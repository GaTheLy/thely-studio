import { useState } from 'react';
import { Navigate } from 'react-router';
import { fmtDay } from '../../domain/dates';
import type { Settings } from '../../domain/types';
import { SCRIPT_CHOICES, scriptChoiceOf, type ScriptChoice } from '../../domain/workspace';
import { useDb, useFinishFirstRun } from '../../hooks/useDb';
import { Button, DecisionCard, DecisionGroup, EmptyState, Field, Input, LoadError, PageHeader, Section, Skeleton, Text, Textarea } from '../../ui';
import { DurationsTable } from '../workspace/DurationsTable';
import { TagEditor } from '../workspace/TagEditor';
import { TopicDraft, type Draft } from '../workspace/TopicDraft';

/**
 * First run, for a creator with no history. Everything here is a starting guess that
 * adjusts later; nothing is saved until "Start with Ideas".
 */
export function WelcomeScreen() {
  const db = useDb();
  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading" />;
  return <Welcome settings={db.data.settings} hasPosts={Object.keys(db.data.outputs).length > 0} />;
}

function Welcome({ settings, hasPosts }: { settings: Settings; hasPosts: boolean }) {
  const finish = useFinishFirstRun();
  const [choice, setChoice] = useState<ScriptChoice>(scriptChoiceOf(settings.templates));
  const [audience, setAudience] = useState('');
  const [words, setWords] = useState(['', '', '']);
  const [sample, setSample] = useState('');
  const [hours, setHours] = useState(String(settings.weeklyHours));
  const [daysOff, setDaysOff] = useState(settings.daysOff);
  const [durations, setDurations] = useState(settings.durations);
  const [topic, setTopic] = useState<Draft>({ name: '', sources: [] });
  const [done, setDone] = useState(false);
  if (done) return <Navigate to="/ideas" replace />;

  const start = () =>
    finish.mutate(
      {
        scriptChoice: choice,
        voice: audience.trim() || words.some((w) => w.trim()) ? { audience, words, sample } : undefined,
        weeklyHours: Number(hours) > 0 ? Number(hours) : settings.weeklyHours,
        daysOff,
        durations,
        topic: topic.name.trim() ? topic : undefined,
      },
      { onSuccess: () => setDone(true) },
    );

  return (
    <main className="h-full overflow-auto bg-bg">
      <div className="mx-auto flex max-w-ideas flex-col gap-10 p-8 pb-16">
        <PageHeader title="Welcome to CDE" subtitle="You don't need any history to start. CDE begins with guesses and adjusts them after your first 3 pieces." />

        <Section title="How do you write scripts?">
          <DecisionGroup legend="This sets how new videos start. Each piece can still switch.">
            {SCRIPT_CHOICES.map((c) => <DecisionCard key={c.id} name="script" value={c.id} checked={choice === c.id} onChange={(v) => setChoice(v as ScriptChoice)} title={c.title} consequence={c.consequence} />)}
          </DecisionGroup>
        </Section>

        {!hasPosts && (
          <Section title="Your voice">
            <Text variant="small" tone="muted">You have no posts yet, so three questions instead. The agent writes captions and scripts to match.</Text>
            <Field label="Who is it for?"><Input value={audience} placeholder="People baking their first loaf" onChange={(e) => setAudience(e.target.value)} /></Field>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="pb-1.5"><Text as="span" variant="small">Three words for how you sound</Text></legend>
              <div className="grid grid-cols-3 gap-2">
                {words.map((w, i) => <Input key={i} aria-label={`Word ${i + 1}`} value={w} placeholder={['warm', 'plain', 'curious'][i]} onChange={(e) => setWords(words.map((x, j) => (j === i ? e.target.value : x)))} />)}
              </div>
            </fieldset>
            <Field label="Something you wrote (optional)" hint="A caption, an email, anything in your own words. It's used once and not stored."><Textarea value={sample} onChange={(e) => setSample(e.target.value)} /></Field>
          </Section>
        )}

        <Section title="Your week">
          <div className="w-40"><Field label="Hours a week"><Input inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} /></Field></div>
          <div className="flex flex-col gap-2">
            <Text variant="small">Days off</Text>
            <TagEditor type="date" items={daysOff} label="Add a day off" addLabel="Add days off" show={(d) => fmtDay(d, true)} onChange={setDaysOff} />
          </div>
          <Text variant="small" tone="muted">How long things take. These are starting guesses, a little slow on purpose, so your first weeks aren't too full.</Text>
          <DurationsTable durations={durations} onChange={setDurations} />
        </Section>

        <Section title="What's working">
          <EmptyState>Patterns show up here after about 5 posts with numbers. Until then CDE won't guess what works for you.</EmptyState>
        </Section>

        <Section title="One thing to research">
          <TopicDraft value={topic} onChange={setTopic} label="A topic you want to keep up with" />
        </Section>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={finish.isPending} onClick={start}>Start with Ideas</Button>
          <Button variant="ghost" disabled={finish.isPending} onClick={() => finish.mutate(null, { onSuccess: () => setDone(true) })}>Skip for now</Button>
          <Text as="span" variant="caption" tone="muted">You can change all of this later in Workspace.</Text>
        </div>
      </div>
    </main>
  );
}
