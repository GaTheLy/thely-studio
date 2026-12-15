import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute, join } from 'node:path';
import { Readable } from 'node:stream';
import type { Store } from '../../../src/api/mock/store';

const MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
};

export function mediaMimeType(filePath: string): string | undefined {
  return MIME_BY_EXT[extname(filePath).toLowerCase()];
}

function safeRealPath(p: string): string | null {
  try {
    if (!existsSync(p)) return null;
    const real = realpathSync(p);
    return statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

/**
 * Strict allowlist check: only permits reading files that are explicitly linked on a piece
 * in SQLite (either inside a piece's linked `footageFolder` or in `piece.exports`).
 * Never allows arbitrary filesystem paths or directory traversal.
 */
export function resolveAllowedMediaPath(store: Store, requestedPath: string): string | null {
  if (!requestedPath || !isAbsolute(requestedPath)) return null;
  const target = safeRealPath(requestedPath);
  if (!target || !mediaMimeType(target)) return null;

  const pieces = Object.values(store.read().pieces);
  for (const piece of pieces) {
    if (piece.footageFolder) {
      for (const f of piece.footage ?? []) {
        if (!f.name || basename(f.name) !== f.name) continue;
        const candidate = safeRealPath(join(piece.footageFolder, f.name));
        if (candidate === target) return target;
      }
    }
    if (piece.exports) {
      for (const exp of Object.values(piece.exports)) {
        if (!exp) continue;
        const raw = exp.path ?? exp.name;
        if (!raw || !isAbsolute(raw)) continue;
        const candidate = safeRealPath(raw);
        if (candidate === target) return target;
      }
    }
  }
  return null;
}

/**
 * Custom Electron protocol handler for `cde-media://file?path=...`.
 * Supports HTTP Range requests so `<video controls>` can scrub smoothly.
 */
export function createMediaProtocolHandler(store: Store) {
  return async (request: Request): Promise<Response> => {
    let rawPath: string;
    try {
      const u = new URL(request.url);
      rawPath = u.searchParams.get('path') ?? '';
    } catch {
      return new Response('Bad media URL', { status: 400 });
    }

    const allowed = resolveAllowedMediaPath(store, rawPath);
    if (!allowed) {
      return new Response('Forbidden', { status: 403 });
    }

    const mime = mediaMimeType(allowed) ?? 'application/octet-stream';
    let size: number;
    try {
      size = statSync(allowed).size;
    } catch {
      return new Response('Not found', { status: 404 });
    }

    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Content-Length': String(size),
          'Accept-Ranges': 'bytes',
        },
      });
    }

    const rangeHeader = request.headers.get('range');
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
      if (!match || (!match[1] && !match[2])) {
        return new Response('Invalid range', { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      }
      let start: number;
      let end: number;
      if (!match[1]) {
        const suffix = Number(match[2]);
        if (!Number.isFinite(suffix) || suffix <= 0 || size === 0) {
          return new Response('Range not satisfiable', { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        }
        start = Math.max(0, size - suffix);
        end = size - 1;
      } else {
        start = Number(match[1]);
        end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= size) {
        return new Response('Range not satisfiable', { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      }
      const stream = Readable.toWeb(createReadStream(allowed, { start, end })) as ReadableStream;
      return new Response(stream, {
        status: 206,
        headers: {
          'Content-Type': mime,
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Accept-Ranges': 'bytes',
        },
      });
    }

    const stream = Readable.toWeb(createReadStream(allowed)) as ReadableStream;
    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Length': String(size),
        'Accept-Ranges': 'bytes',
      },
    });
  };
}
