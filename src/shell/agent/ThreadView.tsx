import {
  BarChart3,
  BookOpen,
  Brain,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Globe,
  Lightbulb,
  ListChecks,
  Loader2,
  PenLine,
  RotateCw,
  Scissors,
  Search,
  SlidersHorizontal,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { tabLocked } from '../../domain/board';
import { isBoardThread, isIdeasThread } from '../../domain/chatSessions';
import { fmtDay, timePart } from '../../domain/dates';
import { useAgentActivity, useAgentState, useDb, useSendMessage, useSocialKeyStatus, useStopAgent, useThread, useToday, useUndoChange } from '../../hooks/useDb';
import { useChooseOption, useResearchProgress } from '../../hooks/useIdeas';
import { Banner, Button, Composer, Message, MessageTime, PlatformIcon, Receipt, ReceiptList, Skeleton, Text, type Voice } from '../../ui';
import { RemixVideoDock } from '../../screens/ideas/RemixVideoSheet';
import { useChangeLink } from '../useChangeLink';
import { BriefCard } from './BriefCard';
import { AskHookDock } from './HookPickerCard';
import { ModelPickerMenu } from './ModelPickerMenu';
import { OverloadChoice } from './OverloadChoice';
import { PitchCard } from './PitchCard';
import { ProposalCard } from './ProposalCard';
import { ResearchCard } from './ResearchCard';
import { SocialAnalyzeDock } from './SocialAnalyzeDock';

const EMPTY_SUBTITLE: Record<string, string> = {
  ideas: 'Pick a quick action or ask for ideas, research, or a weekly plan.',
  idea: 'Research this idea, sharpen the angle, or gather references.',
  photo: 'Draft a caption or hook variations for this post.',
  piece: 'Draft the script, test hook variations, tighten pacing, or generate captions.',
  board: 'Ask about your weekly load or reschedule pieces.',
};

const QUICK_PROMPTS: Record<string, string[]> = {
  ideas: ['Brainstorm 6 video ideas', 'Fill my week', "Pitch 3 ideas from this morning's finds"],
  idea: ['Build a research brief & reading list', 'Give me 3 sharp angles for this idea'],
  photo: ['Draft a caption for this post', 'Give me 3 hook captions'],
  piece: ['Write a first draft of the script.', 'Give me 3 hook options', 'Tighten pacing without losing my voice', 'Draft captions for all posts'],
  queued: ['Help me sharpen the angle', 'Build a research brief & reading list'],
  board: ['Check my weekly load', 'What is at risk this week?'],
};

/** Renders a semantic Lucide icon matching an agent activity step label. */
function ActivityIcon({
  label,
  size,
  strokeWidth = 1.9,
  className,
}: {
  label: string;
  size: number;
  strokeWidth?: number;
  className: string;
}) {
  const s = label.toLowerCase();
  const props = { size, strokeWidth, className, 'aria-hidden': true as const };
  if (s.includes('think') || s.includes('review')) return <Brain {...props} />;
  if (s.includes('web')) return <Globe {...props} />;
  if (s.includes('workspace') || s.includes('search')) return <Search {...props} />;
  if (s.includes('page') || s.includes('research') || s.includes('brief')) return <BookOpen {...props} />;
  if (s.includes('audit') || s.includes('result') || s.includes('analytics')) return <BarChart3 {...props} />;
  if (s.includes('video') || s.includes('social')) return <Video {...props} />;
  if (s.includes('idea') || s.includes('pitch') || s.includes('option') || s.includes('brainstorm') || s.includes('find')) return <Lightbulb {...props} />;
  if (s.includes('shot')) return <Clapperboard {...props} />;
  if (s.includes('cut') || s.includes('edit')) return <Scissors {...props} />;
  if (s.includes('draft') || s.includes('script') || s.includes('suggest') || s.includes('reply') || s.includes('post') || s.includes('content')) return <PenLine {...props} />;
  if (s.includes('week') || s.includes('schedule') || s.includes('plan') || s.includes('moving')) return <CalendarDays {...props} />;
  if (s.includes('task')) return <ListChecks {...props} />;
  if (s.includes('strategy')) return <SlidersHorizontal {...props} />;
  return <Sparkles {...props} />;
}

/** Collapsible live step-by-step execution timeline while the agent is running. */
function LiveAgentTimeline({ label, stopping, onStop }: { label: string; stopping: boolean; onStop: () => void }) {
  const [expanded, setExpanded] = useState(true);
  const [steps, setSteps] = useState<string[]>(() => [label]);
  const [elapsedSec, setElapsedSec] = useState(0);

  if (steps.at(-1) !== label) {
    setSteps([...steps, label]);
  }

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => setElapsedSec(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const completed = steps.slice(0, -1);
  const current = steps.at(-1) ?? label;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16 }}
      role="status"
      aria-live="polite"
      className="overflow-hidden rounded-card bg-raised shadow-ring"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        >
          {expanded ? <ChevronDown size={14} className="shrink-0 text-ink-3" aria-hidden /> : <ChevronRight size={14} className="shrink-0 text-ink-3" aria-hidden />}
          <ActivityIcon label={current} size={14} strokeWidth={1.9} className="shrink-0 animate-pulse text-cta" />
          <span className="truncate text-small font-medium text-ink">{current}</span>
        </button>
        <span className="shrink-0 font-mono text-micro tabular-nums text-ink-3">{elapsedSec}s</span>
        <Button size="sm" variant="ghost" loading={stopping} onClick={onStop}>Stop</Button>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="border-t border-line px-3 py-2"
          >
            <ol className="flex flex-col gap-1.5">
              {completed.map((step, idx) => (
                <li key={`${idx}-${step}`} className="flex items-center gap-2 text-caption text-ink-3">
                  <ActivityIcon label={step} size={12} strokeWidth={1.85} className="shrink-0 text-ink-3" />
                  <span className="min-w-0 flex-1 truncate">{step}</span>
                  <Check size={11} strokeWidth={2.25} className="shrink-0 text-ok" aria-hidden />
                </li>
              ))}
              <li className="flex items-center gap-2 text-caption font-medium text-ink">
                <ActivityIcon label={current} size={12} strokeWidth={2} className="shrink-0 text-cta" />
                <span className="min-w-0 flex-1 truncate">{current}</span>
                <Loader2 size={11} className="shrink-0 animate-spin text-cta" aria-hidden />
              </li>
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** The conversation for one thread: messages, research progress, errors and the composer. Fills its parent. `body` replaces the messages (the terminal log), keeping the composer. `voice` gives the composer a mic (the phone's). */
export function ThreadView({ thread, context, body, voice }: { thread: string; context: string; body?: ReactNode; voice?: Voice }) {
  const db = useDb();
  const today = useToday();
  const messages = useThread(thread);
  const state = useAgentState(thread);
  const activity = useAgentActivity(thread);
  const progress = useResearchProgress(thread);
  const send = useSendMessage();
  const undo = useUndoChange();
  const choose = useChooseOption();
  const stop = useStopAgent();
  const socialStatus = useSocialKeyStatus();
  const hasSocialKey = Boolean(socialStatus.data?.hasKey);
  const link = useChangeLink();
  // Errors belong to the thread they happened in, so switching sessions never carries them over.
  const [errorState, setErrorState] = useState<{ thread: string; text: string }>();
  const error = errorState?.thread === thread ? errorState.text : undefined;
  const setError = (text?: string) => setErrorState(text ? { thread, text } : undefined);
  const [dismissedPickerId, setDismissedPickerId] = useState<string>();
  const [remixing, setRemixing] = useState(false);
  const [analyzingSocial, setAnalyzingSocial] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const last = messages.data?.at(-1);
  const working = state.data === 'working';

  // New or growing messages and notes scroll into view, unless a caret asked for a specific receipt.
  useEffect(() => {
    if (!link.selected) {
      const id = requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'end' }));
      return () => cancelAnimationFrame(id);
    }
  }, [last?.id, last?.text, progress.data?.pagesRead, working, activity.data?.label, link.selected, error]);

  // Notes like "Undo would lose your edits" are one-off: fade them out after a few seconds.
  useEffect(() => {
    if (!errorState) return;
    const id = window.setTimeout(() => setErrorState(undefined), 8000);
    return () => window.clearTimeout(id);
  }, [errorState]);

  const list = messages.data ?? [];
  const activeHookMsg = [...list]
    .reverse()
    .find((m) => m.hookPicker && m.hookPicker.options.length > 0 && !m.hookPicker.resolved && m.id !== dismissedPickerId);
  const ideasScope = isIdeasThread(thread);
  const piece = db.data?.pieces[thread.slice('piece:'.length)];
  const promptKey = piece?.format === 'photo'
    ? 'photo'
    : ideasScope
      ? 'ideas'
      : isBoardThread(thread)
        ? 'board'
        : (thread.split(':')[0] ?? 'board');
  // Nothing is offered that the piece's stage would refuse.
  const starters = (QUICK_PROMPTS[promptKey === 'piece' && piece?.stage === 'queued' ? 'queued' : promptKey] ?? QUICK_PROMPTS.board ?? []).filter(
    (p) => !piece || !p.startsWith('Draft') || !tabLocked(piece, 'publish'),
  );
  const emptySubtitle = EMPTY_SUBTITLE[promptKey] ?? EMPTY_SUBTITLE.board;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-4">
        {body ?? (<>
        {!messages.data || !db.data ? (
          <Skeleton rows={4} label="Loading the conversation" />
        ) : list.length === 0 && !progress.data ? (
          <div className="flex flex-col gap-3 rounded-card bg-raised p-4 shadow-ring">
            <div className="flex items-center gap-1.5 text-caption font-medium text-ink">
              <Sparkles size={13} strokeWidth={1.75} className="text-cta" aria-hidden />
              <span>Quick actions</span>
            </div>
            <Text variant="small" tone="muted">{emptySubtitle}</Text>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {starters.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={working || send.isPending}
                  onClick={() => send.mutate({ thread, text: prompt })}
                  className="pressable cursor-pointer rounded-control bg-surface px-2.5 py-1.5 text-left text-caption font-medium text-ink-2 shadow-ring hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          list.map((m, i) => {
            const data = db.data;
            const changes = m.changeIds.flatMap((id) => data.changes[id] ?? []);
            const briefs = (m.attachments ?? []).flatMap((a) => (a.kind === 'brief' && data.finds[a.id] ? [data.finds[a.id]] : []));
            const newDay = i === 0 || list[i - 1]?.at.slice(0, 10) !== m.at.slice(0, 10);
            const prevUser = list[i - 1]?.role === 'user' ? list[i - 1]?.text : undefined;
            const retryPrompt =
              i === list.length - 1 && m.role === 'agent'
                ? m.failedPrompt ?? (/^Error:/i.test(m.text.trim()) || m.text.trim() === 'No reply received.' ? prevUser : undefined)
                : undefined;
            return (
              <div key={m.id} id={m.id} className="flex min-w-0 flex-col gap-5">
                {newDay && <MessageTime>{`${m.at.startsWith(today) ? 'Today' : fmtDay(m.at.slice(0, 10))}, ${timePart(m.at)}`}</MessageTime>}
                <Message
                  role={m.role}
                  after={
                    (changes.length > 0 || briefs.length > 0 || m.choice || (m.pitches && m.pitches.length > 0) || Boolean(m.hookPicker?.resolved && m.hookPicker.resolved !== 'dismissed') || retryPrompt || m.usage) && (
                      <>
                        {m.usage && (
                          <Text variant="caption" tone="faint" mono>
                            {m.usage.inputTokens.toLocaleString()} in
                            {m.usage.cachedInputTokens && m.usage.cachedInputTokens > 0
                              ? ` (${m.usage.cachedInputTokens.toLocaleString()} cached)`
                              : ''}
                            {' · '}
                            {m.usage.outputTokens.toLocaleString()} out tokens{m.usage.model ? ` · ${m.usage.model}` : ''}
                          </Text>
                        )}
                        {retryPrompt && (
                          <div>
                            <Button
                              size="sm"
                              icon={RotateCw}
                              disabled={working}
                              onClick={() => send.mutate({ thread, text: retryPrompt, retryMessageId: m.id })}
                            >
                              Retry
                            </Button>
                          </div>
                        )}
                        {briefs.map((b) => b && <BriefCard key={b.id} brief={b} onPlan={ideasScope ? () => send.mutate({ thread, text: 'Fill my week around this brief' }) : undefined} />)}
                        {m.choice?.kind === 'overload' && <OverloadChoice choice={m.choice} busy={choose.isPending || working} onChoose={(optionId) => choose.mutate({ messageId: m.id, optionId }, { onError: (e) => setError(e.message) })} />}
                        {m.choice?.kind === 'proposal' && <ProposalCard thread={thread} messageId={m.id} db={data} choice={m.choice} busy={choose.isPending || working} onChoose={(optionId) => choose.mutate({ messageId: m.id, optionId }, { onError: (e) => setError(e.message) })} />}
                        {m.hookPicker?.resolved && m.hookPicker.resolved !== 'dismissed' && (
                          <div className="inline-flex items-center gap-1.5 rounded-chip bg-raised px-2.5 py-1 text-caption text-ink-2 shadow-ring">
                            <Check size={12} strokeWidth={2.25} className="text-cta" aria-hidden />
                            <span>
                              Applied Hook {(m.hookPicker.options.findIndex((o) => o.id === m.hookPicker?.resolved) + 1) || 1} to script
                            </span>
                          </div>
                        )}
                        {m.pitches && m.pitches.length > 0 && (
                          <PitchCard
                            items={m.pitches}
                            db={data}
                            busy={working}
                            onTalk={(pitch) =>
                              send.mutate({
                                thread,
                                text: `Tell me more about "${pitch.title}" — what's the core angle and what should I research before deciding?`,
                              })
                            }
                          />
                        )}
                        {changes.length > 0 && (
                          <ReceiptList
                            defaultExpanded={false}
                            forceExpanded={changes.some((c) => link.selected === c.id)}
                            summary={`${changes.length} ${changes.length === 1 ? 'change' : 'changes'} · ${changes.map((c) => c.summary).join(', ')}`}
                          >
                            {changes.map((c) => (
                              <Receipt
                                key={c.id}
                                id={`receipt-${c.id}`}
                                title={c.summary}
                                tool={c.tool}
                                detail={c.detail}
                                undone={c.undone}
                                selected={link.selected === c.id}
                                onOpen={() => link.open(c, data)}
                                onUndo={() => {
                                  setError(undefined);
                                  undo.mutate(c.id, { onError: (e) => setError(e.message) });
                                }}
                              />
                            ))}
                          </ReceiptList>
                        )}
                      </>
                    )
                  }
                >
                  {m.text}
                </Message>
                {m.waiting && <div className="self-end"><Text variant="caption" tone="muted">Waiting for your Mac</Text></div>}
              </div>
            );
          })
        )}
        {progress.data && <ResearchCard progress={progress.data} stopping={stop.isPending} onStop={() => stop.mutate(thread)} />}
        {error && (
          <Banner
            action={
              <Button size="sm" variant="ghost" icon={X} aria-label="Dismiss" onClick={() => setErrorState(undefined)} />
            }
          >
            {error}
          </Banner>
        )}
        </>)}
        <div ref={end} />
      </div>

      <AnimatePresence>
        {working && !progress.data && (
          <div className="px-3 pb-2">
            <LiveAgentTimeline
              key="live-timeline"
              label={activity.data?.label ?? 'Thinking…'}
              stopping={stop.isPending}
              onStop={() => stop.mutate(thread)}
            />
          </div>
        )}
      </AnimatePresence>

      {activeHookMsg?.hookPicker ? (
        <AskHookDock
          pieceId={activeHookMsg.hookPicker.pieceId}
          options={activeHookMsg.hookPicker.options}
          onCustom={(custom) => {
            setDismissedPickerId(activeHookMsg.id);
            send.mutate({ thread, text: custom });
          }}
          onDismiss={() => setDismissedPickerId(activeHookMsg.id)}
        />
      ) : (
        <div className="flex flex-col gap-2 border-t border-line p-3">
          {ideasScope && remixing ? (
            <RemixVideoDock thread={thread} onClose={() => setRemixing(false)} />
          ) : ideasScope && analyzingSocial ? (
            <SocialAnalyzeDock thread={thread} onClose={() => setAnalyzingSocial(false)} />
          ) : (
            <>
              {ideasScope && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => setRemixing(true)}
                    className="pressable inline-flex cursor-pointer items-center gap-1.5 rounded-chip bg-raised px-2.5 py-1 text-caption font-medium text-ink-2 shadow-ring transition-colors hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-50"
                  >
                    <PlatformIcon platform="youtube" size={13} />
                    {hasSocialKey && (
                      <>
                        <PlatformIcon platform="tiktok" size={12} />
                        <PlatformIcon platform="instagram" size={12} />
                      </>
                    )}
                    <span>Remix video</span>
                  </button>
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => setAnalyzingSocial(true)}
                    className="pressable inline-flex cursor-pointer items-center gap-1.5 rounded-chip bg-raised px-2.5 py-1 text-caption font-medium text-ink-2 shadow-ring transition-colors hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-50"
                  >
                    <PlatformIcon platform="youtube" size={13} />
                    {hasSocialKey && (
                      <>
                        <PlatformIcon platform="tiktok" size={12} />
                        <PlatformIcon platform="instagram" size={12} />
                      </>
                    )}
                    <span>Audit Profile</span>
                  </button>
                </div>
              )}
              <Composer
                context={`Context: ${context}`}
                working={working}
                stopping={stop.isPending}
                onStop={() => stop.mutate(thread)}
                disabled={!messages.data}
                voice={voice}
                footerRight={db.data && <ModelPickerMenu settings={db.data.settings} />}
                onSend={(text) => send.mutate({ thread, text })}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
