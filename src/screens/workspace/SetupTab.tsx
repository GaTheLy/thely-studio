import { CheckCircle2, ChevronDown, ChevronRight, KeyRound, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AGENT_EFFORTS, AGENT_PROVIDERS, AGENT_TOOLS, modelsForProvider } from '../../domain/workspace';
import type { AgentEffort, AgentProviderId, Settings } from '../../domain/types';
import {
  useAgentStatus,
  useClearProviderApiKey,
  useLocalApiStatus,
  useProviderKeyStatus,
  useProviderModels,
  useResetDemo,
  useSaveProviderApiKey,
  useTestProviderConnection,
  useUpdateSettings,
} from '../../hooks/useDb';
import { FootageSection, PhoneSection } from './DeviceSections';
import { useToast } from '../../shell/Toasts';
import { Button, DecisionCard, DecisionGroup, Input, ListGroup, ProviderIcon, Section, Text, Toggle } from '../../ui';

const KEY_HELP: Record<AgentProviderId, { placeholder: string; consoleUrl: string; consoleLabel: string }> = {
  claude: { placeholder: 'sk-ant-…', consoleUrl: 'https://console.anthropic.com/settings/keys', consoleLabel: 'console.anthropic.com' },
  codex: { placeholder: 'sk-…', consoleUrl: 'https://platform.openai.com/api-keys', consoleLabel: 'platform.openai.com' },
  antigravity: { placeholder: 'AIza…', consoleUrl: 'https://aistudio.google.com/apikey', consoleLabel: 'aistudio.google.com' },
};

/**
 * Setting CDE up, once: how the agent runs and its sign-in (CLI plan OR zero-terminal API key),
 * the paired phone, where footage lives, and (folded away, rule 14) the developer details.
 */
export function SetupTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const reset = useResetDemo();
  const localApi = useLocalApiStatus();
  const agentStatus = useAgentStatus();
  const navigate = useNavigate();
  const toast = useToast();
  const [advanced, setAdvanced] = useState(false);
  const [draftKey, setDraftKey] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const { agent, advanced: adv } = settings;
  const activeProvider: AgentProviderId = agent.provider ?? 'claude';
  const activeModel = agent.models?.[activeProvider] ?? 'default';
  const activeEffort: AgentEffort = agent.effort ?? 'medium';
  const liveModels = useProviderModels(activeProvider, agent.mode);
  const modelOptions = liveModels.data && liveModels.data.length > 0 ? liveModels.data : modelsForProvider(activeProvider, agent.mode);
  const [customModel, setCustomModel] = useState('');
  const keyStatus = useProviderKeyStatus(activeProvider);
  const saveKey = useSaveProviderApiKey();
  const clearKey = useClearProviderApiKey();
  const testConn = useTestProviderConnection();
  const realAgent = agentStatus.data != null && agentStatus.data.provider !== 'mock';
  const help = KEY_HELP[activeProvider];

  const switchProvider = (provider: AgentProviderId) => {
    setDraftKey('');
    setTestResult(null);
    update.mutate({ agent: { ...agent, provider } }, { onSuccess: () => void agentStatus.refetch() });
  };

  const switchMode = (mode: 'plan' | 'api-key') => {
    setTestResult(null);
    update.mutate({ agent: { ...agent, mode } }, { onSuccess: () => void agentStatus.refetch() });
  };

  const recheck = () =>
    void agentStatus.refetch().then((res) => {
      if (res.data && res.data.signedIn !== agent.signedIn) {
        update.mutate({ agent: { ...agent, signedIn: res.data.signedIn } });
      }
    });

  const onSaveKey = () => {
    const trimmed = draftKey.trim();
    if (!trimmed) return;
    setTestResult(null);
    saveKey.mutate(
      { provider: activeProvider, apiKey: trimmed },
      {
        onSuccess: () => {
          setDraftKey('');
          toast({ text: 'API key encrypted and saved in macOS Keychain.' });
        },
        onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : "Couldn't save key." }),
      },
    );
  };

  const onTest = () => {
    setTestResult(null);
    testConn.mutate(activeProvider, {
      onSuccess: (res) => setTestResult(res),
      onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : 'Connection failed.' }),
    });
  };

  return (
    <div className="flex max-w-ideas flex-col gap-10">
      <Section title="How the agent runs">
        <DecisionGroup legend="Which AI provider runs your agent? Every provider uses the same tools, receipts and Undo.">
          {AGENT_PROVIDERS.map((p) => (
            <DecisionCard
              key={p.id}
              name="agent-provider"
              value={p.id}
              checked={activeProvider === p.id}
              onChange={() => switchProvider(p.id)}
              leading={<ProviderIcon provider={p.id} size={16} />}
              title={p.label}
              consequence={p.summary}
            />
          ))}
        </DecisionGroup>
        <DecisionGroup legend="How do you want to connect? TheLy never adds markup or sells credits—you use your own AI directly.">
          <DecisionCard
            name="agent-mode"
            value="api-key"
            checked={agent.mode === 'api-key'}
            onChange={() => switchMode('api-key')}
            title="API key (no terminal needed)"
            consequence="Paste your own key once. Encrypted in macOS Keychain; works immediately with no CLI install."
          />
          <DecisionCard
            name="agent-mode"
            value="plan"
            checked={agent.mode === 'plan'}
            onChange={() => switchMode('plan')}
            title="Your subscription / CLI plan"
            consequence="Uses your existing Claude Code, Codex, or Antigravity CLI sign-in on this Mac."
          />
        </DecisionGroup>

        {agent.mode === 'api-key' ? (
          <ListGroup>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <KeyRound className="size-4 text-ink-muted" />
                  <Text as="span" variant="small">
                    {keyStatus.data?.hasKey
                      ? `Key ready (${keyStatus.data.source === 'keychain' ? 'macOS Keychain' : 'environment'}): ${keyStatus.data.masked ?? 'saved'}`
                      : 'No API key saved yet.'}
                  </Text>
                </span>
                <div className="flex items-center gap-2">
                  <Button size="sm" icon={CheckCircle2} loading={testConn.isPending} disabled={testConn.isPending || !keyStatus.data?.hasKey} onClick={onTest}>
                    {testConn.isPending ? 'Testing…' : 'Test connection'}
                  </Button>
                  {keyStatus.data?.source === 'keychain' && (
                    <Button
                      size="sm"
                      variant="destructive-ghost"
                      icon={Trash2}
                      disabled={clearKey.isPending}
                      onClick={() => clearKey.mutate(activeProvider, { onSuccess: () => { setTestResult(null); toast({ text: 'Removed saved API key.' }); } })}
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
                    aria-label="API key"
                    placeholder={`Paste new key (${help.placeholder})`}
                    value={draftKey}
                    onChange={(e) => setDraftKey(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && draftKey.trim()) onSaveKey(); }}
                  />
                </div>
                <Button size="sm" variant="primary" loading={saveKey.isPending} disabled={!draftKey.trim() || saveKey.isPending} onClick={onSaveKey}>
                  {saveKey.isPending ? 'Saving…' : 'Save key'}
                </Button>
              </div>
              {testResult && (
                <Text variant="small" tone={testResult.ok ? 'default' : 'secondary'}>
                  {testResult.ok ? '✓ ' : '✗ '}{testResult.detail}
                </Text>
              )}
              <Text variant="caption" tone="muted">
                Get your own key from{' '}
                <a href={help.consoleUrl} target="_blank" rel="noreferrer" className="underline">
                  {help.consoleLabel}
                </a>
                . Stored encrypted in your Mac's Keychain—never sent anywhere except the provider you chose.
              </Text>
            </div>
          </ListGroup>
        ) : (
          <ListGroup>
            <div className="flex items-center justify-between gap-4">
              <Text variant="small" tone="secondary">
                {realAgent && agentStatus.data
                  ? agentStatus.data.detail
                  : agent.signedIn
                    ? 'You signed in through the CLI itself. TheLy never sees your login.'
                    : 'Signed out. Sign in through your CLI once; TheLy picks it up automatically.'}
              </Text>
              {realAgent ? (
                <Button size="sm" disabled={agentStatus.isFetching} onClick={recheck}>
                  {agentStatus.isFetching ? 'Checking…' : 'Check again'}
                </Button>
              ) : agent.signedIn ? (
                <Button size="sm" onClick={() => update.mutate({ agent: { ...agent, signedIn: false } })}>Sign out</Button>
              ) : (
                <Button size="sm" onClick={() => update.mutate({ agent: { ...agent, signedIn: true } })}>I've signed in</Button>
              )}
            </div>
          </ListGroup>
        )}

        <ListGroup>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Text variant="small">Model</Text>
              <div className="flex flex-wrap gap-1.5">
                {modelOptions.map((opt) => (
                  <Button
                    key={opt.id}
                    size="sm"
                    variant={activeModel === opt.id ? 'primary' : 'default'}
                    onClick={() =>
                      update.mutate({
                        agent: { ...agent, models: { ...(agent.models ?? {}), [activeProvider]: opt.id } },
                      })
                    }
                  >
                    <span>{opt.label}</span>
                    {opt.id !== 'default' && (
                      <span className="ml-1.5 font-mono text-micro opacity-75">{opt.id}</span>
                    )}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <div className="min-w-0 flex-1">
                  <Input
                    aria-label="Custom model ID"
                    placeholder={`Or enter custom model ID (current: ${activeModel})`}
                    value={customModel}
                    onChange={(e) => setCustomModel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customModel.trim()) {
                        update.mutate({
                          agent: { ...agent, models: { ...(agent.models ?? {}), [activeProvider]: customModel.trim() } },
                        });
                        setCustomModel('');
                        toast({ text: `Model set to ${customModel.trim()}.` });
                      }
                    }}
                  />
                </div>
                <Button
                  size="sm"
                  disabled={!customModel.trim()}
                  onClick={() => {
                    const next = customModel.trim();
                    if (!next) return;
                    update.mutate({
                      agent: { ...agent, models: { ...(agent.models ?? {}), [activeProvider]: next } },
                    });
                    setCustomModel('');
                    toast({ text: `Model set to ${next}.` });
                  }}
                >
                  Use ID
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Text variant="small">Reasoning effort</Text>
              <div className="flex flex-wrap items-center gap-1.5">
                {AGENT_EFFORTS.map((e) => (
                  <Button
                    key={e.id}
                    size="sm"
                    variant={activeEffort === e.id ? 'primary' : 'default'}
                    onClick={() => update.mutate({ agent: { ...agent, effort: e.id } })}
                  >
                    {e.label}
                  </Button>
                ))}
                <Text variant="caption" tone="muted">
                  {AGENT_EFFORTS.find((e) => e.id === activeEffort)?.note}
                </Text>
              </div>
            </div>
          </div>
        </ListGroup>
      </Section>

      <PhoneSection settings={settings} />
      <FootageSection settings={settings} />

      <section className="flex flex-col gap-4">
        <div><Button variant="ghost" icon={advanced ? ChevronDown : ChevronRight} aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>Advanced</Button></div>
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
              <Button variant="destructive-ghost" onClick={() => reset.mutate('seed', { onSuccess: () => toast({ text: "Demo data is back to Mira's studio." }) })}>Reset demo data</Button>
              <Button variant="destructive-ghost" onClick={() => reset.mutate('empty', { onSuccess: () => navigate('/welcome') })}>Start empty</Button>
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
