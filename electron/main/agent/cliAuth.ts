import type { ChildProcess } from 'node:child_process';
import type { AgentProviderId } from '../../../src/domain/types';
import { startCli, stopCli, withExtraPath } from '../platform';
import { buildAgyEnv, findAgyExecutable } from './antigravityProvider';
import { buildClaudeEnv, findClaudeExecutable } from './claudeProvider';
import { buildCodexEnv, findCodexExecutable } from './codexProvider';

const LOGIN_TIMEOUT_MS = 2 * 60 * 1000;
const activeLogins = new Map<AgentProviderId, { child: ChildProcess; cancel: () => void }>();

function withSystemPath(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return process.platform === 'win32' ? env : withExtraPath(env, ['/usr/bin', '/bin']);
}

/** Cancels any in-progress browser login for the given provider so the UI never gets stuck. */
export function cancelCliBrowserLogin(provider: AgentProviderId): { ok: boolean } {
  const active = activeLogins.get(provider);
  if (active) {
    active.cancel();
    activeLogins.delete(provider);
  }
  return { ok: true };
}

/** On quit: no sign-in is left waiting for a browser. */
export function cancelAllCliLogins(): void {
  for (const { cancel } of [...activeLogins.values()]) cancel();
}

/**
 * Triggers the official browser-based OAuth login for Claude Code, Codex, or Antigravity
 * with zero Terminal commands required.
 *
 * Each CLI opens the system browser natively with its full OAuth URL (including client_id,
 * PKCE challenge, and localhost callback port). We intentionally do NOT scrape/re-open URLs
 * from stdout chunks, because wrapped or partial chunks truncate query parameters.
 */
export function startCliBrowserLogin(provider: AgentProviderId): Promise<{ ok: boolean; detail: string }> {
  let bin: string | undefined;
  let args: string[];
  let env: NodeJS.ProcessEnv;
  let label: string;

  if (provider === 'claude') {
    bin = findClaudeExecutable();
    args = ['auth', 'login'];
    env = withSystemPath(buildClaudeEnv('plan') as NodeJS.ProcessEnv);
    label = 'Claude Code';
  } else if (provider === 'codex') {
    bin = findCodexExecutable();
    args = ['login'];
    env = withSystemPath(buildCodexEnv());
    label = 'OpenAI Codex';
  } else {
    bin = findAgyExecutable();
    args = ['login'];
    env = withSystemPath(buildAgyEnv());
    label = 'Google Antigravity';
  }

  if (!bin) {
    return Promise.resolve({
      ok: false,
      detail: `${label} is not installed on this Mac yet. You can paste an API key below instead.`,
    });
  }

  cancelCliBrowserLogin(provider);

  const exe = bin;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: { ok: boolean; detail: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (activeLogins.get(provider)?.child === child) {
        activeLogins.delete(provider);
      }
      resolve(result);
    };

    const child = startCli(exe, args, { env });

    const timer = setTimeout(() => {
      stopCli(child);
      finish({ ok: false, detail: 'Sign-in timed out. Try clicking Sign in again.' });
    }, LOGIN_TIMEOUT_MS);

    activeLogins.set(provider, {
      child,
      cancel: () => {
        stopCli(child);
        finish({ ok: false, detail: `${label} sign-in cancelled.` });
      },
    });

    let stderr = '';
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', () => {
      // Drain stdout so the child process never blocks on a full pipe buffer.
    });

    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      stderr += chunk;
    });

    child.once('error', (err) => {
      finish({ ok: false, detail: err.message || `Couldn't start ${label} sign-in.` });
    });

    child.once('close', (code) => {
      if (code === 0) {
        finish({ ok: true, detail: `Signed in to ${label}.` });
      } else {
        finish({
          ok: false,
          detail: stderr.trim().split('\n')[0] || `${label} sign-in was cancelled.`,
        });
      }
    });
  });
}
