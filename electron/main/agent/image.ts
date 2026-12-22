import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export interface TurnImage {
  mediaType: 'image/png' | 'image/jpeg' | 'image/webp';
  base64: string;
}

/** Reads the type from the bytes: a wrong file extension makes the AI companies reject the picture. */
function sniff(b: Buffer): TurnImage['mediaType'] | undefined {
  if (b.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return undefined;
}

/**
 * Loads a screenshot staged in `<workspaceDir>/screenshots`. Only the file's own name is used,
 * so a path can never reach another folder.
 */
export function loadTurnImage(workspaceDir: string, staged: string): TurnImage {
  const path = join(workspaceDir, 'screenshots', basename(staged));
  if (!existsSync(path)) throw new Error("Couldn't find that screenshot any more. Add it again.");
  const bytes = readFileSync(path);
  const mediaType = sniff(bytes);
  if (!mediaType) throw new Error("That file isn't a PNG, JPG or WebP picture. Save the screenshot again and retry.");
  return { mediaType, base64: bytes.toString('base64') };
}
