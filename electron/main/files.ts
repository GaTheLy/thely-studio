import { app, dialog } from 'electron';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Store } from '../../src/api/mock/store';
import type { FootageFile } from '../../src/domain/types';
import { createFolderWatcher, scanFolder, writeExportFile } from './fsHelpers';

interface SavedBookmark {
  path: string;
  bookmark?: string;
}

function loadBookmarks(filePath: string): SavedBookmark[] {
  try {
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SavedBookmark[]) : [];
  } catch {
    return [];
  }
}

function saveBookmark(filePath: string, entry: SavedBookmark) {
  const list = loadBookmarks(filePath).filter((b) => b.path !== entry.path);
  list.push(entry);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(list, null, 2), 'utf8');
}

export interface FileManager {
  chooseFolder(kind: 'video' | 'photo'): Promise<{ name: string; files: FootageFile[] } | null>;
  saveExport(file: { filename: string; mime: string; content: string }): Promise<{ saved: boolean; path?: string }>;
  refreshFolder(folderPath: string): void;
  close(): void;
}

/**
 * Manages real Mac folders, live folder watching, remembered bookmarks, and disk exports.
 */
export function createFileManager(store: Store, opts: { bookmarksPath?: string; watchDebounceMs?: number } = {}): FileManager {
  const stopBookmarkAccess: (() => void)[] = [];

  // Restore macOS security-scoped bookmarks saved in earlier sessions (when available).
  if (opts.bookmarksPath) {
    const startAccess = (app as unknown as { startAccessingSecurityScopedResource?: (b: string) => () => void })
      .startAccessingSecurityScopedResource;
    if (typeof startAccess === 'function') {
      for (const b of loadBookmarks(opts.bookmarksPath)) {
        if (!b.bookmark) continue;
        try {
          stopBookmarkAccess.push(startAccess.call(app, b.bookmark));
        } catch {
          // Bookmark expired or folder moved
        }
      }
    }
  }

  const watcher = createFolderWatcher(store, { debounceMs: opts.watchDebounceMs });

  async function chooseFolder(kind: 'video' | 'photo'): Promise<{ name: string; files: FootageFile[] } | null> {
    let defaultPath: string | undefined;
    try {
      defaultPath = app.getPath(kind === 'photo' ? 'pictures' : 'videos');
    } catch {
      defaultPath = undefined;
    }
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      securityScopedBookmarks: process.platform === 'darwin',
      ...(defaultPath ? { defaultPath } : {}),
    });
    const folderPath = result.filePaths[0];
    if (result.canceled || !folderPath) return null;

    if (opts.bookmarksPath) {
      saveBookmark(opts.bookmarksPath, { path: folderPath, bookmark: result.bookmarks?.[0] });
    }
    const files = scanFolder(folderPath);
    return { name: folderPath, files };
  }

  async function saveExport(file: { filename: string; mime: string; content: string }): Promise<{ saved: boolean; path?: string }> {
    const result = await dialog.showSaveDialog({ defaultPath: file.filename });
    if (result.canceled || !result.filePath) return { saved: false };
    return writeExportFile(result.filePath, file.content);
  }

  function close() {
    watcher.close();
    for (const stop of stopBookmarkAccess) {
      try {
        stop();
      } catch {
        // ignore
      }
    }
    stopBookmarkAccess.length = 0;
  }

  return { chooseFolder, saveExport, refreshFolder: watcher.refreshFolder, close };
}
