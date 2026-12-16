import { CheckCircle2, ChevronDown, ChevronRight, KeyRound, LogIn, RefreshCw, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { ProviderFullStatus } from '../../api/types';
import { AGENT_PROVIDERS, AGENT_TOOLS } from '../../domain/workspace';
import type { AgentProviderId, Settings } from '../../domain/types';
import {
  useAllProviderStatuses,
  useCancelProviderCliLogin,
  useClearProviderApiKey,
  useClearSocialApiKey,
  useLocalApiStatus,
  useLoginProviderCli,
  useResetDemo,
  useSaveProviderApiKey,
  useSaveSocialApiKey,
  useSocialKeyStatus,
  useTestProviderConnection,
  useTestSocialApiConnection,
  useUpdateSettings,
} from '../../hooks/useDb';
import { FootageSection, PhoneSection } from './DeviceSections';
import { useToast } from '../../shell/Toasts';
import { Button, Input, ListGroup, PlatformIcon, ProviderIcon, Section, Text, Toggle } from '../../ui';

const KEY_HELP: Record<AgentProviderId, { placeholder: string; consoleUrl: string; consoleLabel: string; cliCmd: string }> = {
  claude: {
    placeholder: 'sk-ant-…',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    consoleLabel: 'console.anthropic.com',
    cliCmd: 'claude',
  },
  codex: {
    placeholder: 'sk-…',
    consoleUrl: 'https://platform.openai.com/api-keys',
    consoleLabel: 'platform.openai.com',
    cliCmd: 'codex login',
  },
  antigravity: {
    placeholder: 'AIza…',
    consoleUrl: 'https://aistudio.google.com/apikey',
    consoleLabel: 'aistudio.google.com',
    cliCmd: 'agy login',
  },
};

function StatusPill({ active, label }: { active: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-chip px-2 py-0.5 text-micro font-medium ${
        active ? 'bg-raised text-ink shadow-ring' : 'bg-sunken text-ink-4'
      }`}
    >
      <span className={`size-1.5 rounded-full ${active ? 'bg-ok' : 'bg-ink-4'}`} aria-hidden />
      <span>{label}</span>
    </span>
  );
}

/** One independent AI provider card: shows CLI and API key status separately; never switches your active Chat provider. */
function ProviderConfigRow({
  provider,
  label,
  status,
  settings,
  expanded,
  onToggle,
  onRefresh,
  refreshing,
}: {
  provider: AgentProviderId;
  label: string;
  status?: ProviderFullStatus;
  settings: Settings;
  expanded: boolean;
  onToggle: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const update = useUpdateSettings();
  const saveKey = useSaveProviderApiKey();
  const clearKey = useClearProviderApiKey();
  const testConn = useTestProviderConnection();
  const loginCli = useLoginProviderCli();
  const cancelLogin = useCancelProviderCliLogin();
  const toast = useToast();
  const [draftKey, setDraftKey] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; detail: string } | null>(null);

  const help = KEY_HELP[provider];
  const cliReady = Boolean(status?.cli.installed && status?.cli.signedIn);
  const apiReady = Boolean(status?.apiKey.hasKey);
  const configured = cliReady || apiReady;
  const preferredMode = settings.agent.modes?.[provider] ?? (apiReady && !cliReady ? 'api-key' : 'plan');

  const setPreferredMode = (mode: 'plan' | 'api-key') => {
    update.mutate({
      agent: {
        ...settings.agent,
        modes: { ...(settings.agent.modes ?? {}), [provider]: mode },
      },
    });
  };

  const onSaveKey = () => {
    const trimmed = draftKey.trim();
    if (!trimmed) return;
    setTestResult(null);
    saveKey.mutate(
      { provider, apiKey: trimmed },
      {
        onSuccess: () => {
          setDraftKey('');
          toast({ text: `${label} API key saved in macOS Keychain.` });
        },
        onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : "Couldn't save key." }),
      },
    );
  };

  const onTest = () => {
    setTestResult(null);
    testConn.mutate(provider, {
      onSuccess: (res) => setTestResult(res),
      onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : 'Connection failed.' }),
    });
  };

  return (
    <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3.5 shadow-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-raised shadow-ring">
            <ProviderIcon provider={provider} size={16} />
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-small font-medium text-ink">{label}</span>
            <span className="flex flex-wrap items-center gap-1.5">
              {!configured ? (
                <StatusPill active={false} label="Not configured" />
              ) : (
                <>
                  <StatusPill active={cliReady} label={cliReady ? 'CLI signed in' : 'CLI off'} />
                  <StatusPill
                    active={apiReady}
                    label={apiReady ? `API key (${status?.apiKey.masked ?? 'saved'})` : 'API key off'}
                  />
                </>
              )}
            </span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-caption text-ink-3">
          <span>{expanded ? 'Hide' : 'Configure'}</span>
          {expanded ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
        </span>
      </button>

      {expanded && (
        <div className="flex flex-col gap-3.5 border-t border-line pt-3">
          {/* Account sign-in (opens browser OAuth, zero Terminal needed) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2 text-caption text-ink-2">
              <span className={`size-2 shrink-0 rounded-full ${cliReady ? 'bg-ok' : 'bg-ink-4'}`} aria-hidden />
              <span className="truncate">
                {loginCli.isPending && !cliReady
                  ? `Waiting for ${label} sign-in in your browser…`
                  : cliReady
                    ? `Signed in with your ${label} account`
                    : status?.cli.installed
                      ? `Not signed in yet`
                      : `${label} app not installed on this Mac (use an API key below)`}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              {!cliReady && status?.cli.installed && !loginCli.isPending && (
                <Button
                  size="sm"
                  variant="primary"
                  icon={LogIn}
                  onClick={() => {
                    setTestResult(null);
                    loginCli.mutate(provider, {
                      onSuccess: (res) => {
                        setTestResult(res);
                        if (res.ok) toast({ text: res.detail });
                      },
                      onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : 'Sign-in failed.' }),
                    });
                  }}
                >
                  Sign in
                </Button>
              )}
              {loginCli.isPending && !cliReady && (
                <Button
                  size="sm"
                  variant="destructive-ghost"
                  icon={X}
                  loading={cancelLogin.isPending}
                  onClick={() => {
                    cancelLogin.mutate(provider, {
                      onSettled: () => {
                        loginCli.reset();
                      },
                    });
                  }}
                >
                  Cancel
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={RefreshCw} loading={refreshing} onClick={onRefresh}>
                Recheck
              </Button>
            </div>
          </div>

          {/* API key */}
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
                <KeyRound size={13} strokeWidth={1.75} className="text-ink-3" aria-hidden />
                {apiReady
                  ? `API key ready (${status?.apiKey.source === 'keychain' ? 'macOS Keychain' : 'environment'}: ${status?.apiKey.masked ?? 'saved'})`
                  : 'API key (macOS Keychain)'}
              </span>
              <div className="flex items-center gap-1.5">
                {apiReady && (
                  <Button size="sm" icon={CheckCircle2} loading={testConn.isPending} onClick={onTest}>
                    Test key
                  </Button>
                )}
                {status?.apiKey.source === 'keychain' && (
                  <Button
                    size="sm"
                    variant="destructive-ghost"
                    icon={Trash2}
                    loading={clearKey.isPending}
                    onClick={() =>
                      clearKey.mutate(provider, {
                        onSuccess: () => {
                          setTestResult(null);
                          toast({ text: `Removed ${label} API key.` });
                        },
                      })
                    }
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  type="password"
                  aria-label={`${label} API key`}
                  placeholder={`Paste API key (${help.placeholder})`}
                  value={draftKey}
                  onChange={(e) => setDraftKey(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && draftKey.trim()) onSaveKey();
                  }}
                />
              </div>
              <Button size="sm" variant="primary" loading={saveKey.isPending} disabled={!draftKey.trim() || saveKey.isPending} onClick={onSaveKey}>
                Save key
              </Button>
            </div>
            <Text variant="caption" tone="muted">
              Get a key at{' '}
              <a href={help.consoleUrl} target="_blank" rel="noreferrer" className="underline">
                {help.consoleLabel}
              </a>
              . Encrypted in your Mac's Keychain.
            </Text>
          </div>

          {/* When BOTH CLI and API key are configured, let the user pick which one this provider prefers */}
          {cliReady && apiReady && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
              <Text variant="caption" tone="muted">
                Both CLI and API key are ready. When using {label}, prefer:
              </Text>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant={preferredMode === 'plan' ? 'primary' : 'default'} onClick={() => setPreferredMode('plan')}>
                  CLI login
                </Button>
                <Button size="sm" variant={preferredMode === 'api-key' ? 'primary' : 'default'} onClick={() => setPreferredMode('api-key')}>
                  API key
                </Button>
              </div>
            </div>
          )}

          {testResult && (
            <Text variant="small" tone={testResult.ok ? 'default' : 'secondary'}>
              {testResult.ok ? '✓ ' : '✗ '}{testResult.detail}
            </Text>
          )}
        </div>
      )}
    </div>
  );
}

function SocialDataSection() {
  const status = useSocialKeyStatus();
  const saveKey = useSaveSocialApiKey();
  const clearKey = useClearSocialApiKey();
  const testConn = useTestSocialApiConnection();
  const toast = useToast();
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const hasKey = Boolean(status.data?.hasKey);

  const onSave = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setTestResult(null);
    saveKey.mutate(trimmed, {
      onSuccess: () => {
        setDraft('');
        setTestResult({ ok: true, detail: 'Verified and saved in macOS Keychain.' });
        toast({ text: 'ScrapeCreators API key verified and saved in macOS Keychain.' });
      },
      onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : "Couldn't verify key." }),
    });
  };

  const onTest = () => {
    setTestResult(null);
    testConn.mutate(undefined, {
      onSuccess: (res) => setTestResult(res),
      onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : 'Connection failed.' }),
    });
  };

  return (
    <Section title="Social data connectors">
      <Text variant="small" tone="muted">
        Optional licensed provider for public TikTok &amp; Instagram profile URLs, post/Reel metrics, and transcripts. Keys are verified before saving.
      </Text>
      <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3.5 shadow-card">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center gap-0.5 rounded-control bg-raised shadow-ring">
              <PlatformIcon platform="tiktok" size={12} />
              <PlatformIcon platform="instagram" size={12} />
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="text-small font-medium text-ink">ScrapeCreators (TikTok &amp; Instagram)</span>
              <span className="flex flex-wrap items-center gap-1.5">
                {!hasKey ? (
                  <StatusPill active={false} label="Not configured" />
                ) : (
                  <StatusPill active label={`API key (${status.data?.masked ?? 'saved'})`} />
                )}
              </span>
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-caption text-ink-3">
            <span>{expanded ? 'Hide' : 'Configure'}</span>
            {expanded ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
          </span>
        </button>

        {expanded && (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
                <KeyRound size={13} strokeWidth={1.75} className="text-ink-3" aria-hidden />
                {hasKey
                  ? `API key ready (${status.data?.source === 'keychain' ? 'macOS Keychain' : 'environment'}: ${status.data?.masked ?? 'saved'})`
                  : 'API key (macOS Keychain)'}
              </span>
              <div className="flex items-center gap-1.5">
                {hasKey && (
                  <Button size="sm" icon={CheckCircle2} loading={testConn.isPending} onClick={onTest}>
                    Test key
                  </Button>
                )}
                {status.data?.source === 'keychain' && (
                  <Button
                    size="sm"
                    variant="destructive-ghost"
                    icon={Trash2}
                    loading={clearKey.isPending}
                    onClick={() =>
                      clearKey.mutate(undefined, {
                        onSuccess: () => {
                          setTestResult(null);
                          toast({ text: 'Removed ScrapeCreators API key.' });
                        },
                      })
                    }
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  type="password"
                  aria-label="ScrapeCreators API key"
                  placeholder="Paste ScrapeCreators API key"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && draft.trim()) onSave();
                  }}
                />
              </div>
              <Button size="sm" variant="primary" loading={saveKey.isPending} disabled={!draft.trim() || saveKey.isPending} onClick={onSave}>
                {saveKey.isPending ? 'Verifying…' : 'Save key'}
              </Button>
            </div>
            <Text variant="caption" tone="muted">
              Get 100 free credits (no credit card required) at{' '}
              <a href="https://scrapecreators.com" target="_blank" rel="noreferrer" className="underline">
                scrapecreators.com
              </a>
              . Encrypted in your Mac&apos;s Keychain.
            </Text>
            {testResult && (
              <Text variant="caption" tone={testResult.ok ? 'secondary' : 'muted'}>
                <span className={testResult.ok ? 'text-ok' : 'text-danger'}>{testResult.ok ? '✓' : '✕'}</span> {testResult.detail}
              </Text>
            )}
          </div>
        )}
      </div>
    </Section>
  );
}

/**
 * Setting TheLy up: independent AI provider accounts & keys (provider, model & effort picking live in Chat),
 * the paired phone, where footage lives, and developer details.
 */
export function SetupTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const reset = useResetDemo();
  const localApi = useLocalApiStatus();
  const allStatuses = useAllProviderStatuses();
  const navigate = useNavigate();
  const toast = useToast();
  const [advanced, setAdvanced] = useState(false);
  const [expanded, setExpanded] = useState<AgentProviderId | null>(null);
  const { advanced: adv } = settings;

  // Automatically recheck account statuses when the creator returns to TheLy from their browser.
  useEffect(() => {
    const onFocus = () => void allStatuses.refetch();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [allStatuses]);

  return (
    <div className="flex flex-col gap-10">
      <Section title="AI providers & keys">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text variant="small" tone="muted">
            Each provider's CLI login and API key are tracked independently. Pick which provider, model, and effort to use in Chat.
          </Text>
          <Button size="sm" variant="ghost" icon={RefreshCw} loading={allStatuses.isFetching} onClick={() => void allStatuses.refetch()}>
            Refresh all
          </Button>
        </div>
        <div className="flex flex-col gap-2.5">
          {AGENT_PROVIDERS.map((p) => (
            <ProviderConfigRow
              key={p.id}
              provider={p.id}
              label={p.label}
              status={allStatuses.data?.[p.id]}
              settings={settings}
              expanded={expanded === p.id}
              onToggle={() => setExpanded(expanded === p.id ? null : p.id)}
              onRefresh={() => void allStatuses.refetch()}
              refreshing={allStatuses.isFetching}
            />
          ))}
        </div>
      </Section>

      <SocialDataSection />
      <PhoneSection settings={settings} />
      <FootageSection settings={settings} />

      <section className="flex flex-col gap-4">
        <div>
          <Button variant="ghost" icon={advanced ? ChevronDown : ChevronRight} aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
            Advanced
          </Button>
        </div>
        {advanced && (
          <div className="flex flex-col gap-5">
            <Text variant="small" tone="muted">For people who like to see how it works. Nothing here is needed day to day.</Text>
            <div className="flex flex-col gap-3">
              <Toggle label="Show a terminal tab in the agent panel" checked={adv.showTerminal} onChange={() => update.mutate({ advanced: { ...adv, showTerminal: !adv.showTerminal } })} />
              <Toggle label="Show the tool count in the status bar" checked={adv.showToolCount} onChange={() => update.mutate({ advanced: { ...adv, showToolCount: !adv.showToolCount } })} />
            </div>
            <ListGroup>
              <div className="flex flex-col gap-1">
                {localApi.data?.running && localApi.data.port ? (
                  <>
                    <Text variant="small" mono>127.0.0.1:{localApi.data.port} · {localApi.data.toolCount} tools · token protected</Text>
                    <Text variant="caption" tone="muted">Local API on your Mac only. cde-mcp connects here so your agent can run tools with Undo.</Text>
                  </>
                ) : (
                  <>
                    <Text variant="small" mono>cde-mcp · {AGENT_TOOLS.length} tools · stdio</Text>
                    <Text variant="caption" tone="muted">The MCP server the CLI agent calls to change your data. In this demo the agent is scripted, so it isn't running.</Text>
                  </>
                )}
              </div>
            </ListGroup>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive-ghost" loading={reset.isPending} onClick={() => reset.mutate('seed', { onSuccess: () => toast({ text: "Demo data is back to Mira's studio." }) })}>
                Reset demo data
              </Button>
              <Button variant="destructive-ghost" loading={reset.isPending} onClick={() => reset.mutate('empty', { onSuccess: () => navigate('/welcome') })}>
                Start empty
              </Button>
            </div>
            <Text variant="caption" tone="muted">
              {localApi.data?.running
                ? 'Both replace everything saved in TheLy. "Start empty" opens first run, as a new creator would see it.'
                : 'Both replace everything in this browser. "Start empty" opens first run, as a new creator would see it.'}
            </Text>
          </div>
        )}
      </section>
    </div>
  );
}
