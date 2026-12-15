import { CheckCircle2, ChevronDown, ChevronRight, KeyRound, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AGENT_PROVIDERS, AGENT_TOOLS } from '../../domain/workspace';
import type { AgentProviderId, Settings } from '../../domain/types';
import {
  useAgentStatus,
  useClearProviderApiKey,
  useLocalApiStatus,
  useProviderKeyStatus,
  useResetDemo,
  useSaveProviderApiKey,
  useTestProviderConnection,
  useUpdateSettings,
} from '../../hooks/useDb';
import { FootageSection, PhoneSection } from './DeviceSections';
import { useToast } from '../../shell/Toasts';
import { Button, Input, ListGroup, ProviderIcon, Section, Text, Toggle } from '../../ui';

const KEY_HELP: Record<AgentProviderId, { placeholder: string; consoleUrl: string; consoleLabel: string; cliHint: string }> = {
  claude: {
    placeholder: 'sk-ant-…',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    consoleLabel: 'console.anthropic.com',
    cliHint: 'Uses your Claude Code CLI sign-in (`claude`).',
  },
  codex: {
    placeholder: 'sk-…',
    consoleUrl: 'https://platform.openai.com/api-keys',
    consoleLabel: 'platform.openai.com',
    cliHint: 'Uses your Codex CLI sign-in (`codex login`).',
  },
  antigravity: {
    placeholder: 'AIza…',
    consoleUrl: 'https://aistudio.google.com/apikey',
    consoleLabel: 'aistudio.google.com',
    cliHint: 'Uses your Antigravity CLI sign-in (`agy login`).',
  },
};

/** One AI provider configuration row: clearly shows Ready vs Not configured, plus API key / CLI setup. */
function ProviderConfigRow({
  provider,
  label,
  settings,
  expanded,
  onToggle,
}: {
  provider: AgentProviderId;
  label: string;
  settings: Settings;
  expanded: boolean;
  onToggle: () => void;
}) {
  const update = useUpdateSettings();
  const agentStatus = useAgentStatus();
  const keyStatus = useProviderKeyStatus(provider);
  const saveKey = useSaveProviderApiKey();
  const clearKey = useClearProviderApiKey();
  const testConn = useTestProviderConnection();
  const toast = useToast();
  const [draftKey, setDraftKey] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; detail: string } | null>(null);

  const help = KEY_HELP[provider];
  const isActive = (settings.agent.provider ?? 'claude') === provider;
  const hasApiKey = Boolean(keyStatus.data?.hasKey);
  const cliReady =
    isActive && agentStatus.data && agentStatus.data.provider === provider
      ? agentStatus.data.installed && agentStatus.data.signedIn
      : isActive && settings.agent.mode === 'plan' && settings.agent.signedIn;

  const isReady = hasApiKey || cliReady || (testResult?.ok ?? false);
  const statusText = hasApiKey
    ? `Ready · API key (${keyStatus.data?.masked ?? 'Keychain'})`
    : cliReady
      ? 'Ready · CLI signed in'
      : 'Not configured';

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
          <span className="min-w-0">
            <span className="block text-small font-medium text-ink">{label}</span>
            <span className="flex items-center gap-1.5 text-caption text-ink-3">
              <span className={`size-1.5 rounded-full ${isReady ? 'bg-ok' : 'bg-ink-4'}`} aria-hidden />
              <span className="truncate">{statusText}</span>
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
          {/* API key input */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
                <KeyRound size={13} strokeWidth={1.75} className="text-ink-3" aria-hidden />
                API key (macOS Keychain)
              </span>
              <div className="flex items-center gap-1.5">
                <Button size="sm" icon={CheckCircle2} loading={testConn.isPending} disabled={testConn.isPending} onClick={onTest}>
                  Test connection
                </Button>
                {keyStatus.data?.source === 'keychain' && (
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
              . Or use your CLI login: {help.cliHint}
            </Text>
          </div>

          {/* Connection mode toggle for this provider if active */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
            <Text variant="caption" tone="muted">
              Preferred auth when using {label}:
            </Text>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant={isActive && settings.agent.mode === 'plan' ? 'primary' : 'default'}
                onClick={() => update.mutate({ agent: { ...settings.agent, provider, mode: 'plan' } })}
              >
                CLI login
              </Button>
              <Button
                size="sm"
                variant={isActive && settings.agent.mode === 'api-key' ? 'primary' : 'default'}
                onClick={() => update.mutate({ agent: { ...settings.agent, provider, mode: 'api-key' } })}
              >
                API key
              </Button>
            </div>
          </div>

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

/**
 * Setting TheLy up: AI provider accounts & keys (model & provider picking live in Chat),
 * the paired phone, where footage lives, and developer details.
 */
export function SetupTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const reset = useResetDemo();
  const localApi = useLocalApiStatus();
  const navigate = useNavigate();
  const toast = useToast();
  const [advanced, setAdvanced] = useState(false);
  const [expanded, setExpanded] = useState<AgentProviderId | null>(null);
  const { advanced: adv } = settings;

  return (
    <div className="flex flex-col gap-10">
      <Section title="AI providers & keys">
        <Text variant="small" tone="muted">
          Connect your own Claude, Codex, or Antigravity accounts here. Switch providers, models, and reasoning effort directly in the Chat panel.
        </Text>
        <div className="flex flex-col gap-2.5">
          {AGENT_PROVIDERS.map((p) => (
            <ProviderConfigRow
              key={p.id}
              provider={p.id}
              label={p.label}
              settings={settings}
              expanded={expanded === p.id}
              onToggle={() => setExpanded(expanded === p.id ? null : p.id)}
            />
          ))}
        </div>
      </Section>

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
