import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findCliExecutable, needsWindowsShell, readPathEntries, withExtraPath } from './platform';

describe('cross-platform CLI and PATH helpers', () => {
  it('splits PATH with semicolons and handles Path casing on Windows', () => {
    const entries = readPathEntries({ Path: 'C:\\Windows\\System32;C:\\Users\\dev\\AppData\\Roaming\\npm;' }, 'win32');
    expect(entries).toEqual(['C:\\Windows\\System32', 'C:\\Users\\dev\\AppData\\Roaming\\npm']);

    const merged = withExtraPath({ Path: 'C:\\Windows\\System32' }, ['C:\\Users\\dev\\AppData\\Roaming\\npm'], 'win32');
    expect(merged['PATH']).toBe('C:\\Windows\\System32;C:\\Users\\dev\\AppData\\Roaming\\npm');
    expect(merged['Path']).toBe('C:\\Windows\\System32;C:\\Users\\dev\\AppData\\Roaming\\npm');
  });

  it('finds .exe and .cmd shims on Windows including %APPDATA%\\npm', () => {
    const npmBin = join('C:\\Users\\dev\\AppData\\Roaming', 'npm');
    const codexCmd = join(npmBin, 'codex.cmd');
    const claudeExe = join('C:\\Users\\dev', '.local', 'bin', 'claude.exe');

    const foundCodex = findCliExecutable('codex', {
      platform: 'win32',
      home: 'C:\\Users\\dev',
      env: { APPDATA: 'C:\\Users\\dev\\AppData\\Roaming', PATH: '' },
      exists: (p) => p === codexCmd,
    });
    expect(foundCodex).toBe(codexCmd);
    expect(needsWindowsShell(codexCmd, 'win32')).toBe(true);

    const foundClaude = findCliExecutable('claude', {
      platform: 'win32',
      home: 'C:\\Users\\dev',
      env: { PATH: '' },
      exists: (p) => p === claudeExe,
    });
    expect(foundClaude).toBe(claudeExe);
    expect(needsWindowsShell(claudeExe, 'win32')).toBe(false);
    expect(needsWindowsShell('/opt/homebrew/bin/codex.cmd', 'darwin')).toBe(false);
  });

  it('resolves POSIX binaries via colon-delimited PATH and Homebrew fallback', () => {
    const found = findCliExecutable('agy', {
      platform: 'darwin',
      home: '/Users/dev',
      env: { PATH: '/usr/bin:/bin' },
      exists: (p) => p === '/opt/homebrew/bin/agy',
    });
    expect(found).toBe('/opt/homebrew/bin/agy');
  });
});
