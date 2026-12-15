import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Temporary P2.2 persistence: stores the database as one JSON file in the app's userData folder.
 * Uses write-to-temp + rename so a crash mid-write cannot corrupt the file.
 * Replaced by SQLite + Drizzle in P2.3.
 */
export function createJsonStorage(filePath: string): Pick<Storage, 'getItem' | 'setItem'> {
  return {
    getItem(key: string): string | null {
      try {
        const raw = readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const val = parsed[key];
        return typeof val === 'string' ? val : null;
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string): void {
      mkdirSync(dirname(filePath), { recursive: true });
      const tmp = `${filePath}.tmp`;
      writeFileSync(tmp, JSON.stringify({ [key]: value }), 'utf8');
      renameSync(tmp, filePath);
    },
  };
}
