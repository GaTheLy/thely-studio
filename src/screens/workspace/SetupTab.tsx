import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AGENT_PROVIDERS, AGENT_TOOLS } from '../../domain/workspace';
import type { AgentProviderId, Settings } from '../../domain/types';
import { useAgentStatus, useLocalApiStatus, useResetDemo, useUpdateSettings } from '../../hooks/useDb';
import { FootageSection, PhoneSection } from './DeviceSections';
import { useToast } from '../../shell/Toasts';
import { Button, DecisionCard, DecisionGroup, ListGroup, Section, Text, Toggle } from '../../ui';

/**
 * Setting CDE up, once: how the agent runs and its sign-in, the paired phone, where footage
 * lives, and (folded away, rule 14) the developer details.
 */
export function SetupTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const reset = useResetDemo();
  const localApi = useLocalApiStatus();
  const agentStatus = useAgentStatus();
  const navigate = useNavigate();
  const toast = useToast();
  const [advanced, setAdvanced] = useState(false);
  const { agent, advanced: adv } = settings;
  const activeProvider: AgentProviderId = agent.provider ?? 'claude';
  const realAgent = agentStatus.data != null && agentStatus.data.provider !== 'mock';

  const switchProvider = (provider: AgentProviderId) =>
    update.mutate({ agent: { ...agent, provider } }, { onSuccess: () => void agentStatus.refetch() });

  const switchMode = (mode: 'plan' | 'api-key') =>
    update.mutate({ agent: { ...agent, mode } }, { onSuccess: () => void agentStatus.refetch() });

  const recheck = () =>
    void agentStatus.refetch().then((res) => {
      if (res.data && res.data.signedIn !== agent.signedIn) {
        update.mutate({ agent: { ...agent, signedIn: res.data.signedIn } });
      }
    });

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
              title={p.label}
              consequence={p.summary}
            />
          ))}
        </DecisionGroup>
        {activeProvider === 'claude' && (
          <DecisionGroup legend="CDE runs your own Claude Code. Which way do you pay for it?">
            <DecisionCard name="agent-mode" value="plan" checked={agent.mode === 'plan'} onChange={() => switchMode('plan')} title="Your Claude plan" consequence="Uses the Claude subscription you already have. Nothing extra to set up." />
            <DecisionCard name="agent-mode" value="api-key" checked={agent.mode === 'api-key'} onChange={() => switchMode('api-key')} title="API key" consequence="Pay per use. You set ANTHROPIC_API_KEY in your shell or Claude Code; CDE never stores it." />
          </DecisionGroup>
        )}
        <ListGroup>
          <div className="flex items-center justify-between gap-4">
            <Text variant="small" tone="secondary">
              {realAgent && agentStatus.data
                ? agentStatus.data.detail
                : agent.signedIn
                  ? 'You signed in through Claude Code itself. CDE never sees your login.'
                  : 'Signed out. Open Claude Code and sign in there; CDE picks it up.'}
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
                    <Text variant="caption" tone="muted">The MCP server Claude Code calls to change your data. In this demo the agent is scripted, so it isn't running.</Text>
                  </>
                )}
              </div>
            </ListGroup>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => reset.mutate('seed', { onSuccess: () => toast({ text: "Demo data is back to Mira's studio." }) })}>Reset demo data</Button>
              <Button onClick={() => reset.mutate('empty', { onSuccess: () => navigate('/welcome') })}>Start empty</Button>
            </div>
            <Text variant="caption" tone="muted">
              {localApi.data?.running
                ? 'Both replace everything saved in CDE. "Start empty" opens first run, as a new creator would see it.'
                : 'Both replace everything in this browser. "Start empty" opens first run, as a new creator would see it.'}
            </Text>
          </div>
        )}
      </section>
    </div>
  );
}
