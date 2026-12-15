import { ArrowLeft, ArrowRight, CheckCircle2, FileText, KeyRound, Moon, Sun, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { addDays } from '../../domain/dates';
import type { AgentProviderId, Format, Platform, Settings, VoiceReference } from '../../domain/types';
import { AGENT_PROVIDERS, scriptChoiceOf } from '../../domain/workspace';
import {
  useAgentStatus,
  useChooseReferenceFile,
  useDb,
  useFinishFirstRun,
  useProviderKeyStatus,
  useSaveProviderApiKey,
  useTestProviderConnection,
  useToday,
  useUpdateSettings,
} from '../../hooks/useDb';
import { useCreateIdea, useMakeIt } from '../../hooks/useIdeas';
import { useTheme } from '../../hooks/useTheme';
import { Button, DecisionCard, DecisionGroup, Field, Input, ListGroup, LoadError, PlatformIcon, ProviderIcon, Section, Skeleton, Text, TheLyLogo } from '../../ui';

const KEY_HELP: Record<AgentProviderId, { placeholder: string; url: string; label: string }> = {
  claude: { placeholder: 'sk-ant-…', url: 'https://console.anthropic.com/settings/keys', label: 'console.anthropic.com' },
  codex: { placeholder: 'sk-…', url: 'https://platform.openai.com/api-keys', label: 'platform.openai.com' },
  antigravity: { placeholder: 'AIza…', url: 'https://aistudio.google.com/apikey', label: 'aistudio.google.com' },
};

const FORMAT_OPTIONS: { id: Format; title: string; consequence: string; platforms: Platform[] }[] = [
  { id: 'long-video', title: 'YouTube long video', consequence: 'Timed script, shot list, edit handoff, and Publish kit.', platforms: ['youtube'] },
  { id: 'short', title: 'Short-form vertical', consequence: 'TikTok / Reels / Shorts script with 2-second hook pacing.', platforms: ['tiktok', 'reels'] },
  { id: 'article', title: 'Article / newsletter', consequence: 'Draft doc with LinkedIn or Medium publish kit.', platforms: ['linkedin'] },
];

/**
 * 90-second 3-step first-run onboarding:
 * 1. Connect AI (in-app Keychain API key OR existing CLI plan)
 * 2. Seed Voice & Language (Auto/ID/EN + 1-3 reference scripts/subtitles + optional YouTube channel)
 * 3. First Video (lands straight on a live piece ready to draft)
 */
export function WelcomeScreen() {
  const db = useDb();
  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading" />;
  return <Welcome settings={db.data.settings} />;
}

function Welcome({ settings }: { settings: Settings }) {
  const navigate = useNavigate();
  const today = useToday();
  const update = useUpdateSettings();
  const finish = useFinishFirstRun();
  const createIdea = useCreateIdea();
  const makeIt = useMakeIt();
  const agentStatus = useAgentStatus();
  const pickFile = useChooseReferenceFile();
  const saveKey = useSaveProviderApiKey();
  const testConn = useTestProviderConnection();
  const { theme, toggleTheme } = useTheme();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const activeProvider: AgentProviderId = settings.agent.provider ?? 'claude';
  const mode = settings.agent.mode;
  const keyStatus = useProviderKeyStatus(activeProvider);
  const [draftKey, setDraftKey] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; detail: string } | null>(null);

  // Step 2: Voice & Language
  const [language, setLanguage] = useState<'auto' | 'id' | 'en'>('auto');
  const [audience, setAudience] = useState('');
  const [register, setRegister] = useState('');
  const [refs, setRefs] = useState<VoiceReference[]>([]);
  const [youtubeChannel, setYoutubeChannel] = useState('');
  const [fileError, setFileError] = useState<string>();

  // Step 3: First piece
  const [firstTitle, setFirstTitle] = useState('');
  const [firstFormat, setFirstFormat] = useState<Format>('long-video');
  const [submitting, setSubmitting] = useState(false);

  const help = KEY_HELP[activeProvider];
  const switchProvider = (provider: AgentProviderId) => {
    setDraftKey('');
    setTestResult(null);
    update.mutate({ agent: { ...settings.agent, provider } }, { onSuccess: () => void agentStatus.refetch() });
  };
  const switchMode = (nextMode: 'plan' | 'api-key') => {
    setTestResult(null);
    update.mutate({ agent: { ...settings.agent, mode: nextMode } }, { onSuccess: () => void agentStatus.refetch() });
  };

  const onSaveAndTest = () => {
    const trimmed = draftKey.trim();
    if (!trimmed) return;
    setTestResult(null);
    saveKey.mutate(
      { provider: activeProvider, apiKey: trimmed },
      {
        onSuccess: () => {
          setDraftKey('');
          testConn.mutate(activeProvider, {
            onSuccess: (res) => setTestResult(res),
            onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : 'Test failed.' }),
          });
        },
        onError: (err) => setTestResult({ ok: false, detail: err instanceof Error ? err.message : "Couldn't save key." }),
      },
    );
  };

  const onAttachRef = () => {
    setFileError(undefined);
    pickFile.mutate(undefined, {
      onSuccess: (file) => {
        if (!file) return;
        setRefs((prev) => [...prev, { id: `ref-${Date.now()}`, name: file.name, text: file.text, kind: 'file' as const }].slice(0, 3));
      },
      onError: (err) => setFileError(err instanceof Error ? err.message : "Couldn't read that file."),
    });
  };

  const onSkip = async () => {
    setSubmitting(true);
    try {
      await finish.mutateAsync(null);
      navigate('/ideas', { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const onFinish = async () => {
    setSubmitting(true);
    try {
      const channelSource = youtubeChannel.trim();
      await finish.mutateAsync({
        scriptChoice: scriptChoiceOf(settings.templates),
        voice: {
          audience: audience.trim(),
          words: [],
          language,
          register: register.trim() || undefined,
          references: refs.length > 0 ? refs : undefined,
        },
        weeklyHours: settings.weeklyHours,
        daysOff: settings.daysOff,
        durations: settings.durations,
        topic: channelSource ? { name: 'Channel inspiration', sources: [channelSource] } : undefined,
      });

      const title = firstTitle.trim();
      if (title) {
        const ideaId = await createIdea.mutateAsync({ title, suggestedFormat: firstFormat });
        const fmt = FORMAT_OPTIONS.find((f) => f.id === firstFormat) ?? FORMAT_OPTIONS[0];
        const pieceIds = await makeIt.mutateAsync({
          ideaId,
          pieces: [{ format: firstFormat, platforms: fmt?.platforms ?? ['youtube'], publishDate: addDays(today, 7) }],
        });
        const firstId = pieceIds[0];
        navigate(firstId ? `/pieces/${firstId}` : '/ideas', { replace: true });
        return;
      }
      navigate('/ideas', { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels = ['Connect AI', 'Seed voice', 'First piece'] as const;

  return (
    <main className="h-full overflow-auto bg-bg">
      <div className="mx-auto flex max-w-ideas flex-col gap-6 p-6 pb-16 sm:p-8">
        {/* Hero lockup + theme toggle + skip */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <TheLyLogo size={36} />
            <div className="flex flex-col gap-0.5">
              <h1 className="text-page tracking-tight text-ink">Welcome to TheLy</h1>
              <Text variant="small" tone="muted">
                Step {step} of 3 · {stepLabels[step - 1]}
              </Text>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              icon={theme === 'dark' ? Sun : Moon}
              aria-label={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
              onClick={toggleTheme}
            />
            <Button variant="ghost" size="sm" disabled={finish.isPending || submitting} onClick={() => void onSkip()}>
              Skip for now
            </Button>
          </div>
        </div>

        {/* 3-step studio progress bar */}
        <div className="grid grid-cols-3 gap-2" aria-label="Onboarding progress">
          {stepLabels.map((label, idx) => {
            const num = (idx + 1) as 1 | 2 | 3;
            const active = num <= step;
            return (
              <div key={label} className="flex flex-col gap-1.5">
                <span className={`h-1 rounded-full transition-colors ${active ? 'bg-cta' : 'bg-sunken'}`} />
                <span className={`font-mono text-micro ${num === step ? 'font-medium text-ink' : 'text-ink-3'}`}>
                  {num}. {label}
                </span>
              </div>
            );
          })}
        </div>

        {step === 1 && (
          <div className="flex flex-col gap-6">
            <Section title="Choose your AI provider">
              <DecisionGroup legend="Bring your own AI. TheLy never charges markups or sells credits.">
                {AGENT_PROVIDERS.map((p) => (
                  <DecisionCard
                    key={p.id}
                    name="welcome-provider"
                    value={p.id}
                    checked={activeProvider === p.id}
                    onChange={() => switchProvider(p.id)}
                    leading={<ProviderIcon provider={p.id} size={16} />}
                    title={p.label}
                    consequence={p.summary}
                  />
                ))}
              </DecisionGroup>
            </Section>

            <Section title="How do you want to connect?">
              <DecisionGroup legend="Pick API key for zero terminal setup, or use an already-installed CLI plan.">
                <DecisionCard
                  name="welcome-mode"
                  value="api-key"
                  checked={mode === 'api-key'}
                  onChange={() => switchMode('api-key')}
                  title="API key (no terminal needed)"
                  consequence="Paste your key once. Stored encrypted in macOS Keychain."
                />
                <DecisionCard
                  name="welcome-mode"
                  value="plan"
                  checked={mode === 'plan'}
                  onChange={() => switchMode('plan')}
                  title="Your subscription / CLI plan"
                  consequence="Uses your existing Claude Code, Codex, or Antigravity CLI sign-in."
                />
              </DecisionGroup>

              {mode === 'api-key' ? (
                <ListGroup>
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <KeyRound className="size-4 text-ink-muted" />
                      <Text as="span" variant="small">
                        {keyStatus.data?.hasKey
                          ? `Key ready: ${keyStatus.data.masked ?? 'saved'}`
                          : 'Paste your API key below'}
                      </Text>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <Input
                          type="password"
                          aria-label="API key"
                          placeholder={help.placeholder}
                          value={draftKey}
                          onChange={(e) => setDraftKey(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter' && draftKey.trim()) onSaveAndTest(); }}
                        />
                      </div>
                      <Button size="sm" variant="primary" loading={saveKey.isPending || testConn.isPending} disabled={!draftKey.trim() || saveKey.isPending || testConn.isPending} onClick={onSaveAndTest}>
                        {saveKey.isPending || testConn.isPending ? 'Testing…' : 'Save & test'}
                      </Button>
                      {keyStatus.data?.hasKey && !draftKey.trim() && (
                        <Button size="sm" icon={CheckCircle2} disabled={testConn.isPending} onClick={() => testConn.mutate(activeProvider, { onSuccess: setTestResult })}>
                          Test
                        </Button>
                      )}
                    </div>
                    {testResult && (
                      <Text variant="small" tone={testResult.ok ? 'default' : 'secondary'}>
                        {testResult.ok ? '✓ ' : '✗ '}{testResult.detail}
                      </Text>
                    )}
                    <Text variant="caption" tone="muted">
                      Get a key at <a href={help.url} target="_blank" rel="noreferrer" className="underline">{help.label}</a>.
                    </Text>
                  </div>
                </ListGroup>
              ) : (
                <ListGroup>
                  <div className="flex items-center justify-between gap-4">
                    <Text variant="small" tone="secondary">
                      {agentStatus.data?.detail ?? 'Checking CLI status…'}
                    </Text>
                    <Button size="sm" disabled={agentStatus.isFetching} onClick={() => void agentStatus.refetch()}>
                      {agentStatus.isFetching ? 'Checking…' : 'Check again'}
                    </Button>
                  </div>
                </ListGroup>
              )}
            </Section>

            <div className="flex items-center justify-end gap-3">
              <Button variant="primary" icon={ArrowRight} onClick={() => setStep(2)}>
                Next: Seed your voice
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-6">
            <Section title="Default language">
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant={language === 'auto' ? 'primary' : 'default'} onClick={() => setLanguage('auto')}>
                  Auto (match my prompt)
                </Button>
                <Button size="sm" variant={language === 'id' ? 'primary' : 'default'} onClick={() => setLanguage('id')}>
                  Bahasa Indonesia
                </Button>
                <Button size="sm" variant={language === 'en' ? 'primary' : 'default'} onClick={() => setLanguage('en')}>
                  English
                </Button>
              </div>
              <Text variant="caption" tone="muted">
                You can always switch between English and Bahasa Indonesia in chat without touching settings.
              </Text>
            </Section>

            <Section title="Your audience & tone (optional)">
              <Field label="Who do you make videos for?">
                <Input value={audience} placeholder="e.g. Indonesian developers & tech enthusiasts" onChange={(e) => setAudience(e.target.value)} />
              </Field>
              <Field label="Speaking register">
                <Input
                  value={register}
                  placeholder={language === 'id' ? 'e.g. Bahasa Indonesia santai (aku/kamu + istilah tech Inggris)' : 'e.g. Direct, conversational, no corporate hype'}
                  onChange={(e) => setRegister(e.target.value)}
                />
              </Field>
            </Section>

            <Section title={`Voice reference files (${refs.length}/3, optional)`}>
              <Text variant="caption" tone="muted">
                Attach 1–3 past scripts or YouTube/CapCut subtitle files (.txt, .md, .srt, .vtt, .docx, .rtf) so the agent sounds like you from video #1.
              </Text>
              {refs.length > 0 && (
                <ListGroup>
                  {refs.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText className="size-4 shrink-0 text-ink-muted" />
                        <Text as="span" variant="small">{r.name}</Text>
                      </span>
                      <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove ${r.name}`} onClick={() => setRefs(refs.filter((x) => x.id !== r.id))} />
                    </div>
                  ))}
                </ListGroup>
              )}
              {refs.length < 3 && (
                <div>
                  <Button size="sm" icon={Upload} disabled={pickFile.isPending} onClick={onAttachRef}>
                    {pickFile.isPending ? 'Reading…' : 'Attach reference file'}
                  </Button>
                </div>
              )}
              {fileError && <Text variant="caption" tone="secondary">{fileError}</Text>}
            </Section>

            <Section title="YouTube channel to watch (optional)">
              <Field label="Your channel or a favorite reference channel" hint="Paste @handle or a YouTube channel URL. TheLy pulls new videos via public RSS.">
                <Input value={youtubeChannel} placeholder="@JagatReview or https://www.youtube.com/@..." onChange={(e) => setYoutubeChannel(e.target.value)} />
              </Field>
            </Section>

            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(1)}>Back</Button>
              <Button variant="primary" icon={ArrowRight} onClick={() => setStep(3)}>Next: First video</Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-6">
            <Section title="What's the next video you want to make?">
              <Field label="Working title or topic" hint="Leave blank to jump straight into Ideas instead.">
                <Input
                  value={firstTitle}
                  placeholder="e.g. Why Temperature = 0 Doesn't Make LLMs Deterministic"
                  onChange={(e) => setFirstTitle(e.target.value)}
                />
              </Field>
              <DecisionGroup legend="Format">
                {FORMAT_OPTIONS.map((f) => (
                  <DecisionCard
                    key={f.id}
                    name="first-format"
                    value={f.id}
                    checked={firstFormat === f.id}
                    onChange={() => setFirstFormat(f.id)}
                    leading={f.platforms[0] ? <PlatformIcon platform={f.platforms[0]} size={15} /> : undefined}
                    title={f.title}
                    consequence={f.consequence}
                  />
                ))}
              </DecisionGroup>
            </Section>

            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(2)}>Back</Button>
              <Button variant="primary" loading={submitting || finish.isPending} disabled={submitting || finish.isPending} onClick={() => void onFinish()}>
                {submitting ? 'Setting up…' : firstTitle.trim() ? 'Create piece & open studio' : 'Open Ideas'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
