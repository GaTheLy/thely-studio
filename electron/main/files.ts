import { app, BrowserWindow, dialog, nativeImage } from 'electron';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import type { Store } from '../../src/api/mock/store';
import { brollRows } from '../../src/domain/edit';
import { capcutManifest } from '../../src/domain/timelines';
import type { FootageFile, ID } from '../../src/domain/types';
import { createFolderWatcher, scanFolder, writeExportFile } from './fsHelpers';

const execFileAsync = promisify(execFile);
const MAX_REFERENCE_BYTES = 5 * 1024 * 1024;
const MAX_REFERENCE_CHARS = 3_000;

/** Strips SRT/VTT cue numbers and timestamps so only spoken words remain for voice reference. */
export function cleanSubtitleText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      if (/^WEBVTT\b/i.test(l)) return false;
      if (/^\d+$/.test(l)) return false;
      if (/^\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}\s*-->\s*\d{1,2}:\d{2}/.test(l)) return false;
      return true;
    })
    .join(' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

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
  chooseMediaFile(): Promise<{ name: string; path?: string } | null>;
  chooseReferenceFile(): Promise<{ name: string; text: string } | null>;
  saveExport(file: { filename: string; mime: string; content: string }): Promise<{ saved: boolean; path?: string }>;
  exportCapCutFolder(pieceId: ID): Promise<{ saved: boolean; path?: string; count: number }>;
  printHtml(title: string, html: string): Promise<void>;
  stageScreenshot(workspaceDir: string, droppedPath?: string): Promise<string | null>;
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

  async function chooseMediaFile(): Promise<{ name: string; path?: string } | null> {
    let defaultPath: string | undefined;
    try {
      defaultPath = app.getPath('videos');
    } catch {
      defaultPath = undefined;
    }
    const result = await dialog.showOpenDialog({
      title: 'Choose an exported video or photo',
      properties: ['openFile'],
      filters: [
        { name: 'Video & Photos', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'heic'] },
      ],
      ...(defaultPath ? { defaultPath } : {}),
    });
    const filePath = result.filePaths[0];
    if (result.canceled || !filePath) return null;
    return { name: basename(filePath), path: filePath };
  }

  async function chooseReferenceFile(): Promise<{ name: string; text: string } | null> {
    let defaultPath: string | undefined;
    try {
      defaultPath = app.getPath('documents');
    } catch {
      defaultPath = undefined;
    }
    const result = await dialog.showOpenDialog({
      title: 'Attach a voice reference script or subtitle file',
      properties: ['openFile'],
      filters: [
        { name: 'Scripts & Subtitles', extensions: ['txt', 'md', 'srt', 'vtt', 'docx', 'rtf'] },
      ],
      ...(defaultPath ? { defaultPath } : {}),
    });
    const filePath = result.filePaths[0];
    if (result.canceled || !filePath) return null;

    const st = statSync(filePath);
    if (!st.isFile()) throw new Error('Choose a file, not a folder.');
    if (st.size > MAX_REFERENCE_BYTES) throw new Error('Reference file is too large (5 MB max).');

    const ext = extname(filePath).toLowerCase();
    let raw: string;
    if ((ext === '.docx' || ext === '.rtf') && process.platform === 'darwin') {
      const { stdout } = await execFileAsync('textutil', ['-convert', 'txt', '-stdout', filePath], {
        timeout: 5_000,
        maxBuffer: 2 * 1024 * 1024,
      });
      raw = stdout;
    } else if (ext === '.txt' || ext === '.md' || ext === '.srt' || ext === '.vtt') {
      raw = readFileSync(filePath, 'utf8');
    } else {
      throw new Error('Supported formats: .txt, .md, .srt, .vtt, .docx, or .rtf.');
    }

    const cleaned = (ext === '.srt' || ext === '.vtt' ? cleanSubtitleText(raw) : raw.replace(/\r\n/g, '\n').trim());
    if (!cleaned) throw new Error('That file appears to be empty.');
    return { name: basename(filePath), text: cleaned.slice(0, MAX_REFERENCE_CHARS) };
  }

  async function saveExport(file: { filename: string; mime: string; content: string }): Promise<{ saved: boolean; path?: string }> {
    const result = await dialog.showSaveDialog({ defaultPath: file.filename });
    if (result.canceled || !result.filePath) return { saved: false };
    return writeExportFile(result.filePath, file.content);
  }

  async function exportCapCutFolder(pieceId: ID): Promise<{ saved: boolean; path?: string; count: number }> {
    const db = store.read();
    const piece = db.pieces[pieceId];
    if (!piece) throw new Error("Couldn't find that piece.");
    const rows = brollRows(db, pieceId);
    const manifest = capcutManifest(piece, rows);
    if (manifest.entries.length === 0) {
      throw new Error('Link at least one clip to a shot first.');
    }
    const result = await dialog.showOpenDialog({
      title: `Choose where to create "${manifest.folderName}"`,
      properties: ['openDirectory', 'createDirectory'],
    });
    const baseDir = result.filePaths[0];
    if (result.canceled || !baseDir) return { saved: false, count: 0 };

    const destDir = join(baseDir, manifest.folderName);
    mkdirSync(destDir, { recursive: true });
    writeFileSync(join(destDir, 'shot-map.txt'), manifest.shotMapText, 'utf8');

    let linked = 0;
    if (piece.footageFolder) {
      for (const entry of manifest.entries) {
        if (basename(entry.sourceName) !== entry.sourceName || basename(entry.targetName) !== entry.targetName) continue;
        const src = join(piece.footageFolder, entry.sourceName);
        if (!existsSync(src)) continue;
        const dst = join(destDir, entry.targetName);
        if (existsSync(dst)) {
          linked++;
          continue;
        }
        try {
          linkSync(src, dst);
          linked++;
        } catch {
          try {
            copyFileSync(src, dst);
            linked++;
          } catch {
            // Skip unreadable file
          }
        }
      }
    }
    return { saved: true, path: destDir, count: linked };
  }

  async function printHtml(title: string, html: string): Promise<void> {
    const win = new BrowserWindow({
      show: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false },
    });
    try {
      const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const doc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${safeTitle}</title><style>body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:24px;color:#111}table{border-collapse:collapse;width:100%;margin-top:12px}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;font-size:13px}</style></head><body>${html}</body></html>`;
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(doc)}`);
      await new Promise<void>((resolve) => {
        win.webContents.print({}, () => resolve());
      });
    } finally {
      if (!win.isDestroyed()) win.destroy();
    }
  }

  async function stageScreenshot(workspaceDir: string, droppedPath?: string): Promise<string | null> {
    const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
    const MAX_SCREENSHOT_BYTES = 25 * 1024 * 1024;
    const MAX_SENT_BYTES = 3 * 1024 * 1024;
    let srcPath: string | undefined;

    if (droppedPath) {
      if (!isAbsolute(droppedPath) || !existsSync(droppedPath)) {
        throw new Error('Drop a local PNG, JPG, or WebP screenshot file.');
      }
      if (!IMAGE_EXTS.has(extname(droppedPath).toLowerCase())) {
        throw new Error('Choose a PNG, JPG, or WebP screenshot.');
      }
      srcPath = droppedPath;
    } else {
      const result = await dialog.showOpenDialog({
        title: 'Choose an analytics screenshot',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      srcPath = result.filePaths[0];
    }

    const st = statSync(srcPath);
    if (!st.isFile()) throw new Error('Choose an image file, not a folder.');
    if (st.size > MAX_SCREENSHOT_BYTES) throw new Error('Screenshot is too large (25 MB max).');

    const dir = join(workspaceDir, 'screenshots');
    mkdirSync(dir, { recursive: true });
    const safeName = basename(srcPath).replace(/[^A-Za-z0-9._-]/g, '_');
    const filename = `${Date.now()}-${safeName}`;
    if (st.size > MAX_SENT_BYTES) {
      // AI companies refuse big pictures, so send a smaller copy. The creator's file isn't touched.
      const image = nativeImage.createFromPath(srcPath);
      if (image.isEmpty()) throw new Error('Screenshot is too large. Save it as a PNG or JPG under 3 MB.');
      const { width, height } = image.getSize();
      const small = Math.max(width, height) <= 2000 ? image : image.resize(width >= height ? { width: 2000 } : { height: 2000 });
      const jpgName = `${filename.replace(/\.[^.]+$/, '')}.jpg`;
      writeFileSync(join(dir, jpgName), small.toJPEG(85));
      return `screenshots/${jpgName}`;
    }
    copyFileSync(srcPath, join(dir, filename));
    return `screenshots/${filename}`;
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

  return { chooseFolder, chooseMediaFile, chooseReferenceFile, saveExport, exportCapCutFolder, printHtml, stageScreenshot, refreshFolder: watcher.refreshFolder, close };
}
