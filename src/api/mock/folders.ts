// Choosing a folder. In the browser demo this is the browser's own folder picker (Chrome and
// Edge): CDE reads each file's name, type and date, and nothing is uploaded or copied. The
// desktop app will use the Mac's folder dialog and read the full path instead.
import { fileKind } from '../../domain/footage';
import type { FootageFile } from '../../domain/types';

interface FileEntry { kind: 'file' | 'directory'; name: string; getFile?: () => Promise<File> }
interface DirHandle { name: string; values(): AsyncIterable<FileEntry> }
type Picker = (options?: { id?: string; mode?: 'read'; startIn?: string }) => Promise<DirHandle>;

const local = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export async function chooseFolder(kind: 'video' | 'photo'): Promise<{ name: string; files: FootageFile[] } | null> {
  const picker = (globalThis as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;
  if (!picker) throw new Error("This browser can't open folders. This browser can't open folders. Use Chrome or Edge for the demo. On your Mac, CDE uses the normal folder picker.");
  let dir: DirHandle;
  try {
    dir = await picker({ id: `cde-${kind}`, mode: 'read', startIn: kind === 'photo' ? 'pictures' : 'videos' });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null; // closed without choosing
    throw e;
  }
  const files: FootageFile[] = [];
  for await (const entry of dir.values()) {
    const k = entry.kind === 'file' ? fileKind(entry.name) : undefined;
    if (!k || !entry.getFile) continue;
    const f = await entry.getFile();
    files.push({ name: entry.name, kind: k, at: local(f.lastModified) });
  }
  return { name: dir.name, files: files.sort((a, b) => a.at.localeCompare(b.at)) };
}
