import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findCliExecutable, runCli, startCli, readPathEntries, withExtraPath } from './platform';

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

    const foundClaude = findCliExecutable('claude', {
      platform: 'win32',
      home: 'C:\\Users\\dev',
      env: { PATH: '' },
      exists: (p) => p === claudeExe,
    });
    expect(foundClaude).toBe(claudeExe);
  });

  // Paths are joined the way the computer running this does it, so Mac paths can only be checked on Mac or Linux.
  it.skipIf(process.platform === 'win32')('resolves POSIX binaries via colon-delimited PATH and Homebrew fallback', () => {
    const found = findCliExecutable('agy', {
      platform: 'darwin',
      home: '/Users/dev',
      env: { PATH: '/usr/bin:/bin' },
      exists: (p) => p === '/opt/homebrew/bin/agy',
    });
    expect(found).toBe('/opt/homebrew/bin/agy');
  });
});

describe('Starting a CLI', () => {
  const read = (child: ChildProcess) =>
    new Promise<string>((resolve, reject) => {
      let out = '';
      child.stdout?.on('data', (d) => (out += String(d)));
      child.once('error', reject);
      child.once('close', () => resolve(out));
    });

  it('sends the prompt by stdin, whole, whatever is in it', async () => {
    const prompt = `Line 1 & echo hacked\n"quotes" %PATH% $(whoami)\n${'x'.repeat(200_000)}`;
    expect(await read(startCli(process.execPath, ['-e', 'process.stdin.pipe(process.stdout)'], { stdin: prompt }))).toBe(prompt);
  });

  it('stops a command that takes too long', async () => {
    expect((await runCli(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { timeoutMs: 100 })).code).not.toBe(0);
  });

  it.skipIf(process.platform === 'win32')('stops waiting even when something it started keeps running', async () => {
    const start = Date.now();
    await runCli('/bin/sh', ['-c', 'sleep 5 & sleep 5'], { timeoutMs: 100 });
    expect(Date.now() - start).toBeLessThan(2_000);
  });

  // Run this file on a Windows computer to check the real thing.
  it.runIf(process.platform === 'win32')('Windows: an argument to a .cmd file is never run as a command', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'the ly-'));
    try {
      writeFileSync(join(dir, 'echo.js'), 'process.stdout.write(JSON.stringify(process.argv.slice(2)))');
      writeFileSync(join(dir, 'tool.cmd'), `@echo off\r\n"${process.execPath}" "%~dp0echo.js" %*\r\n`);
      const args = ['-c', 'mcp_servers.cde.command="C:\\\\Program Files\\\\TheLy\\\\TheLy.exe"', 'a & echo hacked> hacked.txt'];
      expect(JSON.parse(await read(startCli(join(dir, 'tool.cmd'), args, { cwd: dir })))).toEqual(args);
      expect(existsSync(join(dir, 'hacked.txt'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
