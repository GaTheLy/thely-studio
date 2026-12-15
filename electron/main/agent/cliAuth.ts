import { shell } from 'electron';
import { spawn } from 'node:child_process';
import type { AgentProviderId } from '../../../src/domain/types';
import { buildAgyEnv, findAgyExecutable } from './antigravityProvider';
import { buildClaudeEnv, findClaudeExecutable } from './claudeProvider';
import { buildCodexEnv, findCodexExecutable } from './codexProvider';

const LOGIN_TIMEOUT_MS = 3 * 60 * 1000;

/**
 * Triggers the official browser-based OAuth login for Claude Code, Codex, or Antigravity
 * with zero Terminal commands required. Opens the authorize URL in the default browser
 * if the CLI prints one instead of opening it automatically.
 */
export function startCliBrowserLogin(provider: AgentProviderId): Promise<{ ok: boolean; detail: string }> {
  let bin: string | undefined;
  let args: string[];
  let env: NodeJS.ProcessEnv;
  let label: string;

  if (provider === 'claude') {
    bin = findClaudeExecutable();
    args = ['auth', 'login'];
    env = buildClaudeEnv('plan') as NodeJS.ProcessEnv;
    label = 'Claude Code';
  } else if (provider === 'codex') {
    bin = findCodexExecutable();
    args = ['login'];
    env = buildCodexEnv();
    label = 'OpenAI Codex';
  } else {
    bin = findAgyExecutable();
    args = ['login'];
    env = buildAgyEnv();
    label = 'Google Antigravity';
  }

  if (!bin) {
    return Promise.resolve({
      ok: false,
      detail: `${label} is not installed on this Mac yet. You can paste an API key below instead.`,
    });
  }

  const exe = bin;
  return new Promise((resolve) => {
    const child = spawn(exe, args, {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let openedUrl = false;
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      resolve({ ok: false, detail: 'Sign-in timed out. Try clicking Sign in again.' });
    }, LOGIN_TIMEOUT_MS);

    const inspectChunk = (chunk: string) => {
      if (openedUrl) return;
      const match = /https:\/\/[^\s"'<>]+/i.exec(chunk);
      if (match?.[0]) {
        openedUrl = true;
        void shell.openExternal(match[0]).catch(() => undefined);
      }
    };

    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => inspectChunk(chunk));

    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      stderr += chunk;
      inspectChunk(chunk);
    });

    child.once('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, detail: err.message || `Couldn't start ${label} sign-in.` });
    });

    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ ok: true, detail: `Signed in to ${label}.` });
      } else {
        resolve({
          ok: false,
          detail: stderr.trim().split('\n')[0] || `${label} sign-in was cancelled.`,
        });
      }
    });
  });
}
