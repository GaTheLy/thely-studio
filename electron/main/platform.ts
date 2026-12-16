import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export interface FindCliOptions {
  env?: NodeJS.ProcessEnv;
  home?: string;
  extraDirs?: string[];
  platform?: NodeJS.Platform;
  exists?: (path: string) => boolean;
}

/** Platform-appropriate PATH delimiter (`;` on Windows, `:` on macOS/Linux). */
export function pathDelimiter(platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' ? ';' : ':';
}

/** Reads PATH entries from an env map (handling Windows' case-insensitive `Path` key). */
export function readPathEntries(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string[] {
  const raw = env['PATH'] ?? (platform === 'win32' ? env['Path'] : undefined) ?? '';
  return raw.split(pathDelimiter(platform)).filter(Boolean);
}

/** Common user CLI installation directories that GUI-launched desktop apps may miss. */
export function defaultCliDirs(
  home: string = homedir(),
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): string[] {
  if (platform === 'win32') {
    const appData = env['APPDATA'] || join(home, 'AppData', 'Roaming');
    const localAppData = env['LOCALAPPDATA'] || join(home, 'AppData', 'Local');
    return [
      join(home, '.local', 'bin'),
      join(appData, 'npm'),
      join(localAppData, 'Microsoft', 'WinGet', 'Links'),
      join(home, 'scoop', 'shims'),
      join(localAppData, 'Programs'),
    ];
  }
  return [
    join(home, '.local', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    join(home, '.npm-global', 'bin'),
  ];
}

/** Returns a cloned env with extra CLI directories ensured on PATH using the OS delimiter. */
export function withExtraPath(
  baseEnv: NodeJS.ProcessEnv = process.env,
  extraDirs: string[] = defaultCliDirs(homedir(), baseEnv),
  platform: NodeJS.Platform = process.platform,
): NodeJS.ProcessEnv {
  const current = readPathEntries(baseEnv, platform);
  const merged = [...new Set([...current, ...extraDirs.filter(Boolean)])].join(pathDelimiter(platform));
  const next: NodeJS.ProcessEnv = { ...baseEnv, PATH: merged };
  if (platform === 'win32' && 'Path' in next) {
    next['Path'] = merged;
  }
  return next;
}

/**
 * Resolves a CLI binary across PATH and standard user install directories on macOS, Linux, and Windows.
 * On Windows, checks `.exe`, `.cmd`, and `.bat` extensions before bare names.
 */
export function findCliExecutable(name: string, opts: FindCliOptions = {}): string | undefined {
  const platform = opts.platform ?? process.platform;
  const env = opts.env ?? process.env;
  const home = opts.home ?? homedir();
  const exists = opts.exists ?? existsSync;
  const dirs = [
    ...readPathEntries(env, platform),
    ...defaultCliDirs(home, env, platform),
    ...(opts.extraDirs ?? []),
  ];
  const suffixes = platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  const seen = new Set<string>();
  for (const dir of dirs) {
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    for (const ext of suffixes) {
      const candidate = join(dir, `${name}${ext}`);
      if (exists(candidate)) return candidate;
    }
  }
  return undefined;
}

/**
 * Node 20+ rejects spawning `.cmd`/`.bat` shims on Windows without `shell: true` (CVE-2024-27980).
 * Only enable `shell` for Windows batch shims; keep `false` everywhere else.
 */
export function needsWindowsShell(binPath: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32' && /\.(cmd|bat)$/i.test(binPath);
}
