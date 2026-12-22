import crossSpawn from 'cross-spawn';
import { spawn, type ChildProcess } from 'node:child_process';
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
 * Starts a CLI. On Windows, npm installs them as `.cmd` files, which only run through cmd.exe. cross-spawn escapes
 * the arguments for it; Node's own `shell: true` doesn't, so text in an argument could run as a command.
 * Long or untrusted text (the prompt) still belongs in stdin.
 */
export function startCli(bin: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; stdin?: string } = {}): ChildProcess {
  const child = crossSpawn(bin, args, {
    cwd: opts.cwd,
    env: opts.env,
    stdio: [opts.stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
  });
  if (opts.stdin !== undefined && child.stdin) {
    // The CLI may exit before reading it all; `close` and `error` on the child report that.
    child.stdin.on('error', () => undefined);
    child.stdin.end(opts.stdin);
  }
  return child;
}

/** Stops a CLI. On Windows, ending the `.cmd` alone would leave the program it started running. */
export function stopCli(child: ChildProcess, platform: NodeJS.Platform = process.platform): void {
  if (platform === 'win32' && child.pid) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGTERM');
}

/** Runs a short CLI command to the end. `code` is null when it was stopped for taking too long. `output` is both streams together. */
export function runCli(bin: string, args: string[], opts: { env?: NodeJS.ProcessEnv; timeoutMs: number }): Promise<{ code: number | null; stdout: string; output: string }> {
  return new Promise((resolve, reject) => {
    const child = startCli(bin, args, { env: opts.env });
    const timer = setTimeout(() => {
      stopCli(child);
      // A program it started can keep these open, and then `close` would never come.
      child.stdout?.destroy();
      child.stderr?.destroy();
    }, opts.timeoutMs);
    let stdout = '';
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8');
      stream?.on('data', (chunk: string) => {
        output += chunk;
        if (stream === child.stdout) stdout += chunk;
      });
    }
    child.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, output });
    });
  });
}
