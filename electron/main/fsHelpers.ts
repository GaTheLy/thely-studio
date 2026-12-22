import { existsSync, mkdirSync, readdirSync, statSync, watch, writeFileSync, type FSWatcher } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Store } from '../../src/api/mock/store';
import { fileKind } from '../../src/domain/footage';
import type { FootageFile } from '../../src/domain/types';
import { getCachedMediaMetadata, probeMediaFileAsync } from './media/probe';

const localTimestamp = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * Reads a real folder on disk and returns its video/photo files (names, types, modified dates).
 * Never copies or moves any file.
 */
export function scanFolder(folderPath: string): FootageFile[] {
  if (!existsSync(folderPath)) return [];
  let entries;
  try {
    entries = readdirSync(folderPath, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: FootageFile[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const kind = fileKind(entry.name);
    if (!kind) continue;
    try {
      const fullPath = join(folderPath, entry.name);
      const st = statSync(fullPath);
      const meta = getCachedMediaMetadata(fullPath, { mtimeMs: st.mtimeMs, size: st.size }) ?? {};
      files.push({
        name: entry.name,
        kind,
        ...(meta.durationSec !== undefined ? { durationSec: meta.durationSec } : {}),
        ...(meta.fps !== undefined ? { fps: meta.fps } : {}),
        ...(meta.width !== undefined ? { width: meta.width } : {}),
        ...(meta.height !== undefined ? { height: meta.height } : {}),
        at: localTimestamp(st.mtimeMs),
      });
    } catch {
      // Skip files that disappeared mid-scan
    }
  }
  return files.sort((a, b) => a.at.localeCompare(b.at));
}

/** Writes an export payload directly to disk. */
export function writeExportFile(destPath: string, content: string): { saved: true; path: string } {
  mkdirSync(dirname(destPath), { recursive: true });
  writeFileSync(destPath, content, 'utf8');
  return { saved: true, path: destPath };
}

/**
 * Watches all piece footage folders that exist on disk and refreshes `piece.footage`
 * whenever clips are added, renamed, or removed.
 */
export function createFolderWatcher(store: Store, opts: { debounceMs?: number } = {}) {
  const watchers = new Map<string, FSWatcher>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const debounceMs = opts.debounceMs ?? 200;
  let closed = false;

  function probeInBackground(folderPath: string) {
    void (async () => {
      if (!existsSync(folderPath)) return;
      let entries;
      try {
        entries = readdirSync(folderPath, { withFileTypes: true });
      } catch {
        return;
      }
      const candidates = entries.filter((e) => e.isFile() && Boolean(fileKind(e.name)));
      let probedAny = false;
      const CONCURRENCY = 4;
      for (let i = 0; i < candidates.length; i += CONCURRENCY) {
        const batch = candidates.slice(i, i + CONCURRENCY);
        await Promise.all(
          batch.map(async (entry) => {
            const fullPath = join(folderPath, entry.name);
            try {
              const st = statSync(fullPath);
              if (st.size === 0 || getCachedMediaMetadata(fullPath, { mtimeMs: st.mtimeMs, size: st.size })) return;
              await probeMediaFileAsync(fullPath, { mtimeMs: st.mtimeMs, size: st.size });
              probedAny = true;
            } catch {
              // Skip unreadable/vanished file
            }
          }),
        );
      }
      // The database may have closed while the files were being probed.
      if (!probedAny || closed) return;
      const enriched = scanFolder(folderPath);
      const matching = Object.values(store.read().pieces).filter((p) => p.footageFolder === folderPath);
      for (const piece of matching) {
        if (JSON.stringify(piece.footage ?? []) === JSON.stringify(enriched)) continue;
        store.write((tx) => {
          if (tx.get('pieces', piece.id)) tx.update('pieces', piece.id, { footage: enriched });
        });
      }
    })();
  }

  function refreshFolder(folderPath: string) {
    if (!existsSync(folderPath)) return;
    const files = scanFolder(folderPath);
    const matching = Object.values(store.read().pieces).filter((p) => p.footageFolder === folderPath);
    for (const piece of matching) {
      if (JSON.stringify(piece.footage ?? []) === JSON.stringify(files)) continue;
      store.write((tx) => {
        if (tx.get('pieces', piece.id)) {
          tx.update('pieces', piece.id, { footage: files });
        }
      });
    }
    probeInBackground(folderPath);
  }

  function sync() {
    const needed = new Set<string>();
    for (const p of Object.values(store.read().pieces)) {
      if (p.footageFolder && existsSync(p.footageFolder)) {
        needed.add(p.footageFolder);
      }
    }

    for (const [dir, w] of watchers) {
      if (!needed.has(dir)) {
        const t = timers.get(dir);
        if (t) {
          clearTimeout(t);
          timers.delete(dir);
        }
        w.close();
        watchers.delete(dir);
      }
    }

    for (const dir of needed) {
      if (watchers.has(dir)) continue;
      try {
        const watcher = watch(dir, () => {
          const prev = timers.get(dir);
          if (prev) clearTimeout(prev);
          timers.set(
            dir,
            setTimeout(() => {
              timers.delete(dir);
              refreshFolder(dir);
            }, debounceMs),
          );
        });
        watcher.on('error', () => {
          watcher.close();
          watchers.delete(dir);
        });
        watchers.set(dir, watcher);
      } catch {
        // Folder may be unreadable
      }
    }
  }

  for (const p of Object.values(store.read().pieces)) {
    if (p.footageFolder && existsSync(p.footageFolder)) {
      refreshFolder(p.footageFolder);
    }
  }
  sync();
  const unsub = store.subscribe((ev) => {
    if (ev.type === 'changed') sync();
  });

  function close() {
    closed = true;
    unsub();
    for (const t of timers.values()) clearTimeout(t);
    timers.clear();
    for (const w of watchers.values()) w.close();
    watchers.clear();
  }

  return { refreshFolder, close };
}
