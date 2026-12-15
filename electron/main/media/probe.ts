import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface MediaMetadata {
  durationSec?: number;
  fps?: number;
  width?: number;
  height?: number;
}

const probeCache = new Map<string, MediaMetadata>();
const MAX_CACHE = 2000;
let cachedFfprobePath: string | null | undefined;

export function findFfprobeExecutable(env?: NodeJS.ProcessEnv): string | undefined {
  if (!env && cachedFfprobePath !== undefined) {
    return cachedFfprobePath ?? undefined;
  }
  const sourceEnv = env ?? process.env;
  const pathDirs = (sourceEnv['PATH'] ?? '').split(':').filter(Boolean);
  const candidates = [
    ...pathDirs.map((d) => join(d, 'ffprobe')),
    '/opt/homebrew/bin/ffprobe',
    '/usr/local/bin/ffprobe',
  ];
  let found: string | undefined;
  for (const p of candidates) {
    if (existsSync(p)) {
      found = p;
      break;
    }
  }
  if (!env) cachedFfprobePath = found ?? null;
  return found;
}

function parseFraction(raw: unknown): number | undefined {
  if (typeof raw !== 'string') return undefined;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0 && num > 0) {
      return Math.round((num / den) * 100) / 100;
    }
    return undefined;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined;
}

/** Pure parser for `ffprobe -v quiet -print_format json -show_format -show_streams`. */
export function parseFfprobeJson(raw: string): MediaMetadata {
  let obj: {
    format?: { duration?: unknown };
    streams?: { codec_type?: unknown; duration?: unknown; r_frame_rate?: unknown; avg_frame_rate?: unknown; width?: unknown; height?: unknown }[];
  };
  try {
    obj = JSON.parse(raw) as typeof obj;
  } catch {
    return {};
  }

  const out: MediaMetadata = {};
  const video = obj.streams?.find((s) => s.codec_type === 'video');
  const rawDuration = obj.format?.duration ?? video?.duration;
  const dur = typeof rawDuration === 'number' ? rawDuration : typeof rawDuration === 'string' ? Number(rawDuration) : NaN;
  if (Number.isFinite(dur) && dur > 0) {
    out.durationSec = Math.max(1, Math.round(dur));
  }
  if (video) {
    const fps = parseFraction(video.avg_frame_rate) ?? parseFraction(video.r_frame_rate);
    if (fps && fps <= 240) out.fps = fps;
    if (typeof video.width === 'number' && video.width > 0) out.width = video.width;
    if (typeof video.height === 'number' && video.height > 0) out.height = video.height;
  }
  return out;
}

/** Pure parser for macOS `mdls -name kMDItemDurationSeconds -name kMDItemPixelWidth -name kMDItemPixelHeight`. */
export function parseMdlsOutput(raw: string): MediaMetadata {
  const out: MediaMetadata = {};
  const durMatch = /kMDItemDurationSeconds\s*=\s*([0-9.]+)/.exec(raw);
  if (durMatch?.[1]) {
    const dur = Number(durMatch[1]);
    if (Number.isFinite(dur) && dur > 0) out.durationSec = Math.max(1, Math.round(dur));
  }
  const wMatch = /kMDItemPixelWidth\s*=\s*(\d+)/.exec(raw);
  if (wMatch?.[1]) {
    const w = Number(wMatch[1]);
    if (Number.isFinite(w) && w > 0) out.width = w;
  }
  const hMatch = /kMDItemPixelHeight\s*=\s*(\d+)/.exec(raw);
  if (hMatch?.[1]) {
    const h = Number(hMatch[1]);
    if (Number.isFinite(h) && h > 0) out.height = h;
  }
  return out;
}

export function getCachedMediaMetadata(
  filePath: string,
  stat: { mtimeMs: number; size: number },
): MediaMetadata | undefined {
  return probeCache.get(`${filePath}:${Math.round(stat.mtimeMs)}:${stat.size}`);
}

/**
 * Probes real media metadata (duration, fps, dimensions) asynchronously using `ffprobe`
 * with macOS `mdls` fallback. Cached by `(filePath, mtimeMs, size)` and never blocks the event loop.
 */
export async function probeMediaFileAsync(
  filePath: string,
  stat?: { mtimeMs: number; size: number },
): Promise<MediaMetadata> {
  const cacheKey = stat ? `${filePath}:${Math.round(stat.mtimeMs)}:${stat.size}` : undefined;
  if (cacheKey) {
    const hit = probeCache.get(cacheKey);
    if (hit) return hit;
  }

  // Skip empty placeholder files (e.g. unit test fixtures).
  if (stat && stat.size === 0) return {};

  let result: MediaMetadata = {};
  const ffprobe = findFfprobeExecutable();
  if (ffprobe) {
    try {
      const { stdout } = await execFileAsync(
        ffprobe,
        ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
        { encoding: 'utf8', timeout: 2500 },
      );
      result = parseFfprobeJson(stdout);
    } catch {
      // Fall through to mdls
    }
  }

  if (
    process.platform === 'darwin' &&
    result.durationSec === undefined &&
    result.width === undefined &&
    existsSync('/usr/bin/mdls')
  ) {
    try {
      const { stdout } = await execFileAsync(
        '/usr/bin/mdls',
        ['-name', 'kMDItemDurationSeconds', '-name', 'kMDItemPixelWidth', '-name', 'kMDItemPixelHeight', filePath],
        { encoding: 'utf8', timeout: 2000 },
      );
      result = parseMdlsOutput(stdout);
    } catch {
      // Keep empty metadata
    }
  }

  if (cacheKey) {
    if (probeCache.size >= MAX_CACHE) probeCache.clear();
    probeCache.set(cacheKey, result);
  }
  return result;
}
