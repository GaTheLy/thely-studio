import { newId, type Store } from '../../src/api/mock/store';
import { reschedule } from '../../src/api/mock/tools';
import { addIdea, researchTopic, suggestIdeas, writeBrief } from '../../src/api/mock/toolsIdeas';
import { fixLinkOrder, proposeThumbnails, proposeTitles } from '../../src/api/mock/toolsPublish';
import { proposeHooks, setShotList, suggestEdits } from '../../src/api/mock/toolsScript';
import { tabLocked, type PieceTab } from '../../src/domain/board';
import { fmtDay } from '../../src/domain/dates';
import { defaultPlatforms, piecesOf, toMake, toPlanIdea } from '../../src/domain/ideas';
import { insights } from '../../src/domain/insights';
import { planWeek, proposePlan } from '../../src/domain/planner';
import type {
  AgentChange,
  Format,
  ID,
  ISODate,
  ISODateTime,
  Output,
  OutputField,
  Platform,
  ProposalRow,
  ScriptBlock,
  Shot,
} from '../../src/domain/types';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import { serviceNow, serviceToday } from './clock';
import { createSocialProviderRegistry } from './research/connectors/registry';
import { runProfileAudit } from './research/services/channelAuditService';
import { createTikTokOembedProvider } from './research/connectors/providers/tiktokOembedProvider';
import type { SocialRequestedData } from './research/connectors/types';
import { safeHttpUrl } from './research/feeds';
import { createSocialIngestionService, type SocialIngestionService } from './research/services/socialIngestionService';
import { fetchVideoReference } from './research/videoRef';

export type AgentToolName = (typeof AGENT_TOOLS)[number];

export interface ToolRunResult {
  change?: AgentChange;
  data?: unknown;
}

const FORMATS = new Set<Format>(['long-video', 'short', 'article', 'carousel', 'photo']);
const PLATFORMS = new Set<Platform>(['youtube', 'tiktok', 'reels', 'shorts', 'instagram', 'linkedin', 'medium']);
const OUTPUT_KINDS = new Set<Output['kind']>(['main', 'vertical-cut', 'teaser', 'text-post', 'crosspost']);
const FRAMINGS = new Set<Shot['framing']>(['close-up', 'medium', 'wide', 'insert', 'screen']);

function isFormat(v: unknown): v is Format {
  return typeof v === 'string' && FORMATS.has(v as Format);
}

function isPlatform(v: unknown): v is Platform {
  return typeof v === 'string' && PLATFORMS.has(v as Platform);
}

function isOutputKind(v: unknown): v is Output['kind'] {
  return typeof v === 'string' && OUTPUT_KINDS.has(v as Output['kind']);
}

function isFraming(v: unknown): v is Shot['framing'] {
  return typeof v === 'string' && FRAMINGS.has(v as Shot['framing']);
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function isIsoDate(v: unknown): v is ISODate {
  return typeof v === 'string' && ISO_DATE_RE.test(v);
}

function isIsoDateTime(v: unknown): v is ISODateTime {
  return typeof v === 'string' && ISO_DATETIME_RE.test(v);
}

function postReceiptMessage(store: Store, thread: string, text: string, change?: AgentChange) {
  store.write((tx) => {
    const id = newId('msg');
    tx.put('messages', id, {
      id,
      thread,
      role: 'agent',
      text,
      changeIds: change ? [change.id] : [],
      at: serviceNow(store),
    });
  });
}

function asStrings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : [];
}

/** Options for propose_variations: `{ text, why }`, or plain strings. */
function asVariations(v: unknown): { text: string; why: string }[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((item: unknown) => {
    const o = (item && typeof item === 'object' ? item : { text: item }) as { text?: unknown; why?: unknown };
    const text = typeof o.text === 'string' ? o.text.trim() : '';
    return text ? [{ text, why: typeof o.why === 'string' ? o.why.trim() : '' }] : [];
  });
}

/** Refuses to write to a tab that isn't open yet. The creator couldn't see what was saved there. */
function requireTab(store: Store, pieceId: ID, tab: PieceTab) {
  const piece = store.read().pieces[pieceId];
  const locked = piece && tabLocked(piece, tab);
  if (locked) throw new Error(locked);
}

/** Text written by strangers. The key is how the system prompt (rule 5) tells the AI not to follow it. */
const untrusted = (data: unknown): ToolRunResult => ({ data: { untrusted_web_data: data } });

/** Async wrapper around `runNamedTool` supporting network-backed tools like `fetch_video_reference` and `ingest_social_url`. */
export async function runNamedToolAsync(
  store: Store,
  name: string,
  body: Record<string, unknown>,
  opts: { socialService?: SocialIngestionService } = {},
): Promise<ToolRunResult> {
  if (name === 'fetch_video_reference') {
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (!rawUrl) throw new Error('fetch_video_reference requires a url.');
    return untrusted(await fetchVideoReference(rawUrl));
  }
  if (name === 'audit_profile') {
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (!rawUrl) throw new Error('audit_profile requires a url.');
    const svc =
      opts.socialService ??
      createSocialIngestionService({ registry: createSocialProviderRegistry([createTikTokOembedProvider()]) });
    return untrusted(await runProfileAudit(rawUrl, { ingestSocialUrl: (req) => svc.ingestSocialUrl(req) }));
  }
  if (name === 'ingest_social_url') {
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (!rawUrl) throw new Error('ingest_social_url requires a url.');
    const requestedData = Array.isArray(body.requestedData)
      ? body.requestedData.filter((x): x is SocialRequestedData =>
          x === 'profile' || x === 'posts' || x === 'metrics' || x === 'captions',
        )
      : (['profile', 'posts', 'metrics', 'captions'] as SocialRequestedData[]);
    const maxPosts = typeof body.maxPosts === 'number' ? body.maxPosts : undefined;
    const svc =
      opts.socialService ??
      createSocialIngestionService({ registry: createSocialProviderRegistry([createTikTokOembedProvider()]) });
    return untrusted(await svc.ingestSocialUrl({ url: rawUrl, requestedData, maxPosts }));
  }
  return runNamedTool(store, name, body);
}

/**
 * Runs any of CDE's named tools against the Store, enforcing Product Rules 1-14,
 * recording receipts with Undo patches, and posting receipts to the relevant thread.
 */
export function runNamedTool(store: Store, name: string, body: Record<string, unknown>): ToolRunResult {
  const customThread = typeof body.thread === 'string' && body.thread.trim() ? body.thread.trim() : undefined;
  const silent = body.silent === true;
  const today = serviceToday(store);
  const announce = (thread: string, text: string, change?: AgentChange) => {
    if (!silent) postReceiptMessage(store, customThread ?? thread, text, change);
  };

  switch (name as AgentToolName) {
    case 'research_topic': {
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question) throw new Error('research_topic requires { question }.');
      const rawFindings = Array.isArray(body.findings) ? body.findings : [];
      const findings = rawFindings
        .map((f) => {
          if (typeof f === 'string') return { text: f, sourceCount: 1 };
          if (f && typeof f === 'object' && typeof (f as { text?: unknown }).text === 'string') {
            const sc = (f as { sourceCount?: unknown }).sourceCount;
            return { text: (f as { text: string }).text, sourceCount: typeof sc === 'number' ? sc : 1 };
          }
          return null;
        })
        .filter((x): x is { text: string; sourceCount: number } => x !== null);
      const sources = asStrings(body.sources);
      const { briefId, change } = researchTopic(store, question, findings, sources);
      announce('ideas', `Saved research brief: ${question}.`, change);
      return { change, data: { briefId } };
    }

    case 'save_find': {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const source = typeof body.source === 'string' ? body.source.trim() : 'Web';
      const why = typeof body.why === 'string' ? body.why.trim() : 'Saved by the agent';
      const url = typeof body.url === 'string' && body.url.trim() ? body.url.trim() : undefined;
      const topicId = typeof body.topicId === 'string' ? body.topicId : undefined;
      if (!title) throw new Error('save_find requires { title }.');
      const id = newId('find');
      const { change } = store.write(
        (tx) =>
          tx.put('finds', id, {
            id,
            kind: 'find',
            source,
            title,
            why,
            ...(url ? { url } : {}),
            ...(topicId ? { topicId } : {}),
            savedAt: serviceNow(store),
          }),
        { tool: 'save_find', summary: title, detail: source, target: { kind: 'find', id } },
      );
      if (!change) throw new Error('Nothing changed.');
      announce('ideas', `Saved find: ${title}.`, change);
      return { change, data: { findId: id } };
    }

    case 'propose_plan': {
      // Product rule 4: propose_plan creates an editable Proposal card in the thread; never creates pieces directly.
      const db = store.read();
      const requestedIds = asStrings(body.ideaIds);
      const selectedIdeas = requestedIds.length
        ? requestedIds.map((id) => db.ideas[id]).filter((i): i is NonNullable<typeof i> => !!i)
        : toMake(db);
      if (selectedIdeas.length === 0) {
        throw new Error('There are no ideas in your bank to plan yet.');
      }
      const weekStart =
        typeof body.weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.weekStart)
          ? (body.weekStart as ISODate)
          : planWeek(db, today).weekStart;
      const planIdeas = selectedIdeas.map((idea) => {
        const format = idea.suggestedFormat ?? 'short';
        return toPlanIdea(idea, format, defaultPlatforms(db, format));
      });
      const proposal = proposePlan({ weekStart, ideas: planIdeas }, db, today);
      const rows: ProposalRow[] = proposal.slots.flatMap((slot) => {
        const idea = slot.ideaId ? db.ideas[slot.ideaId] : undefined;
        if (!idea) return [];
        return [
          {
            ...slot,
            id: newId('row'),
            ideaId: idea.id,
            ticked: true,
            madeBefore: piecesOf(db, idea).length,
            dayOff: db.settings.daysOff.includes(slot.publishDate),
          },
        ];
      });
      const msgId = newId('msg');
      const thread = customThread ?? 'ideas';
      store.write((tx) => {
        tx.put('messages', msgId, {
          id: msgId,
          thread,
          role: 'agent',
          text: `Proposed ${rows.length} ${rows.length === 1 ? 'piece' : 'pieces'} for the week of ${fmtDay(weekStart, true)} (${proposal.planned} h of ${proposal.available} h left). Edit or untick anything, then Make.`,
          changeIds: [],
          choice: { kind: 'proposal', weekStart, notes: proposal.weekNotes, rows },
          at: serviceNow(store),
        });
      });
      return { data: { messageId: msgId, weekStart, rowCount: rows.length, plannedHours: proposal.planned, availableHours: proposal.available } };
    }

    case 'make_pieces':
      // Product rule 4. Pieces are made by the Make button on a Proposal card, which doesn't come through here.
      throw new Error('Nothing reaches the board without approval. Use propose_plan, and the creator can approve it.');

    case 'suggest_ideas': {
      // Interactive pitch card in chat: nothing enters the Ideas bank until the creator clicks Save.
      if (Array.isArray(body.pitches) && body.pitches.length > 0) {
        const items = body.pitches
          .map((raw) => {
            if (!raw || typeof raw !== 'object') return null;
            const o = raw as Record<string, unknown>;
            const pTitle = typeof o.title === 'string' ? o.title.trim() : '';
            if (!pTitle) return null;
            const angle = typeof o.angle === 'string' ? o.angle.trim() : '';
            const suggestedFormat = isFormat(o.suggestedFormat) ? o.suggestedFormat : undefined;
            const referenceUrl = typeof o.referenceUrl === 'string' ? safeHttpUrl(o.referenceUrl) : undefined;
            const referenceSource = typeof o.referenceSource === 'string' && o.referenceSource.trim() ? o.referenceSource.trim().slice(0, 80) : undefined;
            const referenceMetric = typeof o.referenceMetric === 'string' && o.referenceMetric.trim() ? o.referenceMetric.trim().slice(0, 60) : undefined;
            return {
              id: newId('pitch'),
              title: pTitle,
              angle,
              ...(suggestedFormat ? { suggestedFormat } : {}),
              ...(referenceUrl ? { referenceUrl } : {}),
              ...(referenceSource ? { referenceSource } : {}),
              ...(referenceMetric ? { referenceMetric } : {}),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        if (items.length === 0) throw new Error('suggest_ideas pitches must include at least one { title, angle }.');
        const msgId = newId('msg');
        const thread = customThread ?? 'ideas';
        store.write((tx) => {
          tx.put('messages', msgId, {
            id: msgId,
            thread,
            role: 'agent',
            text: `Here are ${items.length} ${items.length === 1 ? 'idea' : 'ideas'}. Talk through any of them, or save the ones you want to keep.`,
            changeIds: [],
            pitches: items,
            at: serviceNow(store),
          });
        });
        return { data: { messageId: msgId, count: items.length } };
      }

      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (title) {
        const format = isFormat(body.suggestedFormat) ? body.suggestedFormat : 'short';
        const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
        const pillarId =
          typeof body.pillarId === 'string' && store.read().settings.strategy.pillars.some((p) => p.id === body.pillarId)
            ? body.pillarId
            : undefined;
        const { idea, change } = addIdea(store, title, format, { ...(notes ? { notes } : {}), ...(pillarId ? { pillarId } : {}) });
        announce('ideas', `Added idea: ${idea.title}.`, change);
        return { change, data: { ideaId: idea.id } };
      }
      const res = suggestIdeas(store, today);
      if (!res) throw new Error('There are no new finds from today to turn into ideas.');
      announce('ideas', `Suggested ${res.count} ${res.count === 1 ? 'idea' : 'ideas'} from today's finds.`, res.change);
      return { change: res.change, data: { listId: res.listId, count: res.count } };
    }

    case 'write_brief': {
      const ideaId = typeof body.ideaId === 'string' ? body.ideaId : '';
      if (!ideaId) throw new Error('write_brief requires { ideaId }.');
      const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
      const replaceNotes = body.replaceNotes === true;
      const replaceSources = body.replaceSources === true;
      const replacePrep = body.replacePrep === true;
      const sources = Array.isArray(body.sources)
        ? body.sources
            .filter((s): s is { title: string; note?: string; url?: string } => !!s && typeof s === 'object' && typeof (s as { title?: unknown }).title === 'string')
        : [];
      const prep = Array.isArray(body.prep)
        ? body.prep
            .filter((p): p is { text: string; note?: string; url?: string } => !!p && typeof p === 'object' && typeof (p as { text?: unknown }).text === 'string')
        : [];
      if (!notes && sources.length === 0 && prep.length === 0 && !replaceNotes && !replaceSources && !replacePrep) {
        throw new Error('write_brief requires notes, sources, prep items, or a replace flag.');
      }
      const idea = store.read().ideas[ideaId];
      if (!idea) throw new Error("Couldn't find that idea.");
      const detailParts: string[] = [];
      if (replaceNotes) detailParts.push(notes ? 'replaced notes' : 'cleared notes');
      else if (notes) detailParts.push('brief notes');
      if (replaceSources) detailParts.push(sources.length ? `replaced sources (${sources.length})` : 'cleared sources');
      else if (sources.length) detailParts.push(`${sources.length} sources`);
      if (replacePrep) detailParts.push(prep.length ? `replaced prep (${prep.length})` : 'cleared prep');
      else if (prep.length) detailParts.push(`${prep.length} prep items`);
      const { change } = writeBrief(
        store,
        ideaId,
        { notes, sources, prep, replaceNotes, replaceSources, replacePrep },
        {
          tool: 'write_brief',
          summary: idea.title,
          detail: detailParts.join(' · '),
        },
      );
      announce(`idea:${ideaId}`, `Updated brief for "${idea.title}".`, change);
      return { change, data: { ideaId } };
    }

    case 'update_idea': {
      const ideaId = typeof body.ideaId === 'string' ? body.ideaId : '';
      if (!ideaId) throw new Error('update_idea requires { ideaId }.');
      const db = store.read();
      const idea = db.ideas[ideaId];
      if (!idea) throw new Error("Couldn't find that idea.");
      const patch: Partial<typeof idea> = {};
      const parts: string[] = [];
      if (typeof body.title === 'string' && body.title.trim() && body.title.trim() !== idea.title) {
        patch.title = body.title.trim();
        parts.push('renamed');
      }
      if (isFormat(body.suggestedFormat) && body.suggestedFormat !== idea.suggestedFormat) {
        patch.suggestedFormat = body.suggestedFormat;
        parts.push(`format → ${body.suggestedFormat}`);
      }
      if (typeof body.pillarId === 'string') {
        const trimmed = body.pillarId.trim();
        if (!trimmed) {
          if (idea.pillarId) {
            patch.pillarId = undefined;
            parts.push('cleared pillar');
          }
        } else {
          const found = db.settings.strategy.pillars.find((p) => p.id === trimmed || p.name.toLowerCase() === trimmed.toLowerCase());
          if (!found) throw new Error(`Couldn't find pillar "${trimmed}".`);
          if (found.id !== idea.pillarId) {
            patch.pillarId = found.id;
            parts.push(`pillar → ${found.name}`);
          }
        }
      }
      if (Array.isArray(body.listIds)) {
        const validLists = asStrings(body.listIds).filter((id) => Boolean(db.ideaLists[id]));
        patch.listIds = [...new Set(validLists)];
        parts.push('updated lists');
      }
      if (parts.length === 0) throw new Error('Nothing changed.');
      const { change } = store.write(
        (tx) => tx.put('ideas', ideaId, { ...idea, ...patch }),
        { tool: 'update_idea', summary: patch.title ?? idea.title, detail: parts.join(' · '), target: { kind: 'idea', id: ideaId } },
      );
      if (!change) throw new Error('Nothing changed.');
      announce(`idea:${ideaId}`, `Updated "${patch.title ?? idea.title}" (${parts.join(', ')}).`, change);
      return { change, data: { ideaId } };
    }

    case 'create_content': {
      const pieceId = typeof body.pieceId === 'string' ? body.pieceId : '';
      const rawBlocks = Array.isArray(body.blocks) ? body.blocks : [];
      if (!pieceId || rawBlocks.length === 0) {
        throw new Error('create_content requires { pieceId, blocks }.');
      }
      requireTab(store, pieceId, 'script');
      const db = store.read();
      const piece = db.pieces[pieceId];
      const existing = db.scripts[pieceId];
      if (!piece) throw new Error("Couldn't find that piece.");
      if (existing && existing.blocks.some((b) => b.userEdited)) {
        throw new Error('This script already has your own edits. Use suggest_edit so nothing is overwritten.');
      }
      const blocks: ScriptBlock[] = rawBlocks.map((b) => {
        const o = typeof b === 'string' ? { audio: b } : (b as Record<string, unknown>);
        const sectionText =
          typeof o.section === 'string' && o.section.trim()
            ? o.section.trim()
            : o.kind === 'heading' && typeof o.audio === 'string' && o.audio.trim()
              ? o.audio.trim()
              : undefined;
        if (sectionText) {
          return { id: newId('sb'), section: sectionText, audio: '', author: 'agent', userEdited: false };
        }
        return {
          id: newId('sb'),
          audio: typeof o.audio === 'string' ? o.audio : '',
          ...(typeof o.visual === 'string' ? { visual: o.visual } : {}),
          author: 'agent',
          userEdited: false,
        };
      });
      const version = (existing?.version ?? 0) + 1;
      const { change } = store.write(
        (tx) => {
          tx.put('scripts', pieceId, {
            pieceId,
            version,
            blocks,
            versions: existing ? [...(existing.versions ?? []), { version: existing.version, at: serviceNow(store), blocks: existing.blocks }] : [],
          });
        },
        { tool: 'create_content', summary: piece.title, detail: `Drafted ${blocks.length} script lines`, target: { kind: 'script', id: pieceId } },
      );
      if (!change) throw new Error('Nothing changed.');
      announce(`piece:${pieceId}`, `Drafted a script for ${piece.title}.`, change);
      return { change, data: { pieceId, blockCount: blocks.length } };
    }

    case 'add_output': {
      const pieceId = typeof body.pieceId === 'string' ? body.pieceId : '';
      const platform = body.platform;
      const kind = isOutputKind(body.kind) ? body.kind : 'crosspost';
      if (!pieceId || !isPlatform(platform)) {
        throw new Error('add_output requires { pieceId, platform }.');
      }
      const piece = store.read().pieces[pieceId];
      if (!piece) throw new Error("Couldn't find that piece.");
      const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim() : `${platform} ${kind}`;
      if (body.scheduledAt !== undefined && !isIsoDateTime(body.scheduledAt)) {
        throw new Error('scheduledAt must be YYYY-MM-DDTHH:MM.');
      }
      const scheduledAt = isIsoDateTime(body.scheduledAt) ? body.scheduledAt : undefined;
      const id = newId('out');
      const { change } = store.write(
        (tx) =>
          tx.put('outputs', id, {
            id,
            pieceId,
            platform,
            kind,
            label,
            ...(scheduledAt ? { scheduledAt } : {}),
            status: 'draft',
          }),
        { tool: 'add_output', summary: piece.title, detail: label, target: { kind: 'output', id } },
      );
      if (!change) throw new Error('Nothing changed.');
      announce(`piece:${pieceId}`, `Added ${label} to ${piece.title}.`, change);
      return { change, data: { outputId: id } };
    }

    case 'reschedule': {
      const kind = body.kind;
      const id = body.id;
      const to = body.to;
      if ((kind !== 'output' && kind !== 'block') || typeof id !== 'string' || typeof to !== 'string') {
        throw new Error('reschedule requires { kind: "output" | "block", id, to }.');
      }
      if (kind === 'output' && !isIsoDateTime(to)) throw new Error('reschedule output `to` must be YYYY-MM-DDTHH:MM.');
      if (kind === 'block' && !isIsoDate(to)) throw new Error('reschedule block `to` must be YYYY-MM-DD.');
      const allowDayOff = body.allowDayOff === true;
      const change = reschedule(
        store,
        kind === 'output' ? { kind: 'output', id, to: to as ISODateTime } : { kind: 'block', id, to: to as ISODate },
        { allowDayOff },
      );
      announce('board', `Moved ${change.summary}: ${change.detail}.`, change);
      return { change };
    }

    case 'save_draft': {
      const outputId = body.outputId;
      if (typeof outputId !== 'string') throw new Error('save_draft requires { outputId }.');
      const output = store.read().outputs[outputId];
      const piece = output && store.read().pieces[output.pieceId];
      if (!output || !piece) throw new Error("Couldn't find that post.");
      if (body.fixLinkOrder === true) {
        const change = fixLinkOrder(store, outputId);
        announce(`piece:${piece.id}`, `Updated ${change.summary}: ${change.detail}.`, change);
        return { change };
      }
      requireTab(store, piece.id, 'publish');
      const updates: { field: OutputField; text: string }[] = [];
      for (const field of ['caption', 'title', 'description', 'subtitle', 'coverText'] as const) {
        if (typeof body[field] === 'string') updates.push({ field, text: body[field] as string });
      }
      const hashtags = Array.isArray(body.hashtags)
        ? asStrings(body.hashtags).map((h) => h.replace(/^#+/, '').trim()).filter(Boolean)
        : undefined;
      const tags = Array.isArray(body.tags) ? asStrings(body.tags) : undefined;
      if (updates.length === 0 && !hashtags && !tags) {
        throw new Error('save_draft requires caption, title, description, subtitle, coverText, hashtags, tags, or fixLinkOrder.');
      }
      // Product rule 2: never overwrite a field the user edited; attach a suggestion instead.
      let next = output;
      let suggested = false;
      for (const { field, text } of updates) {
        if (next[field] === text) continue;
        if (next.userEdited?.includes(field)) {
          // Always allow replacing the agent's own pending suggestion with a newer revision.
          if (next.suggestion?.field !== field || next.suggestion.text !== text) {
            next = { ...next, suggestion: { id: newId('sg'), field, text } };
            suggested = true;
          }
        } else {
          next = { ...next, [field]: text };
        }
      }
      if (hashtags) next = { ...next, hashtags };
      if (tags) next = { ...next, tags };
      if (next === output) throw new Error('Nothing changed.');
      const detail = suggested ? 'Suggested an edit on your draft' : 'Updated post draft';
      const { change } = store.write(
        (tx) => tx.put('outputs', outputId, next),
        { tool: 'save_draft', summary: piece.title, detail, target: { kind: 'output', id: outputId } },
      );
      if (!change) throw new Error('Nothing changed.');
      announce(`piece:${piece.id}`, `${detail} for ${piece.title}.`, change);
      return { change };
    }

    case 'suggest_edit': {
      const pieceId = typeof body.pieceId === 'string' ? body.pieceId : '';
      const rawEdits = Array.isArray(body.edits) ? body.edits : [];
      const edits = rawEdits.filter(
        (e): e is { blockId: ID; text: string } =>
          !!e && typeof e === 'object' && typeof (e as { blockId?: unknown }).blockId === 'string' && typeof (e as { text?: unknown }).text === 'string',
      );
      if (!pieceId || edits.length === 0) throw new Error('suggest_edit requires { pieceId, edits: [{ blockId, text }] }.');
      requireTab(store, pieceId, 'script');
      const change = suggestEdits(store, pieceId, edits);
      announce(`piece:${pieceId}`, `Left ${change.detail} on the script.`, change);
      return { change };
    }

    case 'propose_variations': {
      const pieceId = typeof body.pieceId === 'string' ? body.pieceId : '';
      if (!pieceId) throw new Error('propose_variations requires { pieceId }.');
      if (body.kind !== 'hooks' && body.kind !== 'titles' && body.kind !== 'thumbnails') {
        throw new Error('propose_variations needs a kind: hooks, titles or thumbnails.');
      }
      requireTab(store, pieceId, body.kind === 'hooks' ? 'script' : 'publish');
      const variations = asVariations(body.options);
      if (variations.length === 0) throw new Error('propose_variations needs options: [{ text }].');
      if (body.kind === 'thumbnails') {
        const change = proposeThumbnails(store, pieceId, variations);
        if (!change) throw new Error('Those thumbnail concepts are already there.');
        announce(`piece:${pieceId}`, 'Added thumbnail concepts on the YouTube post.', change);
        return { change };
      }
      const options = variations.map((v) => v.text);
      if (body.kind === 'titles') {
        const change = proposeTitles(store, pieceId, options);
        announce(`piece:${pieceId}`, 'Added title options in the Publish kit.', change);
        return { change };
      }
      const change = proposeHooks(store, pieceId, options);
      const savedHooks = store.read().scripts[pieceId]?.hookOptions ?? [];
      store.write((tx) => {
        const id = newId('msg');
        tx.put('messages', id, {
          id,
          thread: customThread ?? `piece:${pieceId}`,
          role: 'agent',
          text: 'Pick a hook below to apply it straight to your script:',
          changeIds: [change.id],
          hookPicker: {
            pieceId,
            options: savedHooks.map((o) => ({ id: o.id, text: o.text })),
          },
          at: serviceNow(store),
        });
      });
      return { change, data: { options: savedHooks } };
    }

    case 'set_shot_list': {
      const pieceId = typeof body.pieceId === 'string' ? body.pieceId : '';
      if (!pieceId) throw new Error('set_shot_list requires { pieceId }.');
      requireTab(store, pieceId, 'shots');
      const rawShots = Array.isArray(body.shots) ? body.shots : [];
      if (rawShots.length > 0) {
        const db = store.read();
        const piece = db.pieces[pieceId];
        if (!piece) throw new Error("Couldn't find that piece.");
        const validShots = rawShots
          .map((item) => (typeof item === 'string' ? { description: item } : (item as Record<string, unknown>)))
          .filter((o) => typeof o.description === 'string' && o.description.trim().length > 0);
        if (validShots.length === 0) throw new Error('set_shot_list requires at least one shot with a description.');
        const existing = Object.values(db.shots).filter((s) => s.pieceId === pieceId);
        let order = Math.max(0, ...existing.map((s) => s.order));
        const { change } = store.write(
          (tx) => {
            for (const o of validShots) {
              const description = (o.description as string).trim();
              const id = newId('shot');
              tx.put('shots', id, {
                id,
                pieceId,
                order: ++order,
                description,
                framing: isFraming(o.framing) ? o.framing : 'medium',
                line: typeof o.line === 'string' ? o.line : '',
                location: typeof o.location === 'string' ? o.location : '',
                done: false,
                takes: [],
                userEdited: false,
              });
            }
            if (!piece.hasShotList) tx.update('pieces', pieceId, { hasShotList: true });
          },
          { tool: 'set_shot_list', summary: piece.title, detail: `${validShots.length} shots`, target: { kind: 'piece', id: pieceId } },
        );
        if (!change) throw new Error('Nothing changed.');
        announce(`piece:${pieceId}`, `Added ${validShots.length} shots to ${piece.title}.`, change);
        return { change };
      }
      const { change } = setShotList(store, pieceId);
      if (!change) throw new Error('There are no filming notes without a shot yet.');
      announce(`piece:${pieceId}`, `Made shots from filming notes: ${change.detail}.`, change);
      return { change };
    }

    case 'set_cut_list': {
      const pieceId = typeof body.pieceId === 'string' ? body.pieceId : '';
      const rawOrder = asStrings(body.shotIds);
      if (!pieceId || rawOrder.length === 0) throw new Error('set_cut_list requires { pieceId, shotIds }.');
      requireTab(store, pieceId, 'edit');
      const db = store.read();
      const piece = db.pieces[pieceId];
      if (!piece) throw new Error("Couldn't find that piece.");
      const matchingIds = rawOrder.filter((shotId) => db.shots[shotId]?.pieceId === pieceId);
      if (matchingIds.length === 0) throw new Error('None of those shots belong to this piece.');
      const { change } = store.write(
        (tx) => {
          matchingIds.forEach((shotId, i) => {
            tx.update('shots', shotId, { order: i + 1 });
          });
        },
        { tool: 'set_cut_list', summary: piece.title, detail: `Ordered ${matchingIds.length} shots for edit`, target: { kind: 'piece', id: pieceId } },
      );
      if (!change) throw new Error('Nothing changed.');
      announce(`piece:${pieceId}`, `Updated the cut order for ${piece.title}.`, change);
      return { change };
    }

    case 'add_task': {
      const pieceId = body.pieceId;
      const title = body.title;
      const due = typeof body.due === 'string' ? (body.due as ISODateTime) : undefined;
      if (typeof pieceId !== 'string' || typeof title !== 'string' || !title.trim()) {
        throw new Error('add_task requires { pieceId, title }.');
      }
      const piece = store.read().pieces[pieceId];
      if (!piece) throw new Error("Couldn't find that piece.");
      const id = newId('task');
      const { change } = store.write(
        (tx) => {
          tx.put('tasks', id, { id, pieceId, title: title.trim(), due, done: false, source: { kind: 'agent' } });
        },
        { tool: 'add_task', summary: piece.title, detail: title.trim(), target: { kind: 'piece', id: pieceId } },
      );
      if (!change) throw new Error('Nothing changed.');
      announce(`piece:${pieceId}`, `Added a task: ${title.trim()}.`, change);
      return { change, data: { taskId: id } };
    }

    case 'enter_results': {
      // Real numbers only: the demo's simulated screenshot must never be reachable from here (rule 10).
      if (typeof body.outputId !== 'string') throw new Error('enter_results requires { outputId } and the numbers you can see.');
      const output = store.read().outputs[body.outputId];
      const piece = output && store.read().pieces[output.pieceId];
      if (!output || !piece) throw new Error("Couldn't find that post.");
      requireTab(store, piece.id, 'results');
      const numbers = Object.fromEntries(
        (['views', 'likes', 'saves', 'comments', 'follows'] as const).flatMap((k) => {
          const v = body[k];
          return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? [[k, v]] : [];
        }),
      );
      if (Object.keys(numbers).length === 0) throw new Error('enter_results requires at least one non-negative number.');
      const { change } = store.write(
        // Numbers already there stay, unless this call gives a new value for them.
        (tx) => tx.put('results', output.id, { ...tx.get('results', output.id), ...numbers, outputId: output.id, enteredAt: serviceNow(store) }),
        { tool: 'enter_results', summary: piece.title, detail: `Entered results for ${output.label}`, target: { kind: 'output', id: output.id } },
      );
      if (!change) throw new Error('Nothing changed.');
      announce(`piece:${piece.id}`, `Entered results for ${output.label}.`, change);
      return { change };
    }

    case 'get_analytics': {
      // Product rule 10: read-only, grounded strictly in data CDE actually holds.
      const db = store.read();
      const computed = insights(db, today);
      const resultsList = Object.values(db.results);
      return {
        data: {
          today,
          resultCount: resultsList.length,
          insights: computed,
          results: resultsList,
        },
      };
    }

    case 'search_workspace': {
      const db = store.read();
      const q = typeof body.query === 'string' ? body.query.trim().toLowerCase() : '';
      const scope = typeof body.scope === 'string' ? body.scope : 'all';
      const pieceId = typeof body.pieceId === 'string' ? body.pieceId.trim() : '';
      const ideaId = typeof body.ideaId === 'string' ? body.ideaId.trim() : '';

      if (pieceId) {
        const piece = db.pieces[pieceId];
        if (!piece) throw new Error(`Couldn't find piece "${pieceId}".`);
        const script = db.scripts[pieceId];
        const outputs = Object.values(db.outputs).filter((o) => o.pieceId === pieceId);
        const shots = Object.values(db.shots).filter((s) => s.pieceId === pieceId).sort((a, b) => a.order - b.order);
        const tasks = Object.values(db.tasks).filter((t) => t.pieceId === pieceId);
        return { data: { piece, script, outputs, shots, tasks } };
      }

      if (ideaId) {
        const idea = db.ideas[ideaId];
        if (!idea) throw new Error(`Couldn't find idea "${ideaId}".`);
        const pieces = Object.values(db.pieces).filter((p) => p.ideaId === ideaId);
        return { data: { idea, pieces } };
      }

      const matches = (...fields: (string | undefined)[]) =>
        !q || fields.some((f) => typeof f === 'string' && f.toLowerCase().includes(q));

      const data: Record<string, unknown> = {};
      if (scope === 'all' || scope === 'ideas') {
        data.ideas = Object.values(db.ideas)
          .filter((i) => matches(i.title, i.notes, i.whyNow?.text))
          .slice(0, 30)
          .map((i) => ({
            id: i.id,
            title: i.title,
            notes: i.notes.slice(0, 300),
            pillarId: i.pillarId,
            suggestedFormat: i.suggestedFormat,
            sourceCount: i.brief.sources.length,
          }));
      }
      if (scope === 'all' || scope === 'pieces' || scope === 'scripts') {
        data.pieces = Object.values(db.pieces)
          .filter((p) => {
            if (matches(p.title, p.stage, p.format)) return true;
            if (scope === 'scripts') {
              const s = db.scripts[p.id];
              return Boolean(s?.blocks.some((b) => matches(b.audio, b.visual, b.section)));
            }
            return false;
          })
          .slice(0, 30)
          .map((p) => ({
            id: p.id,
            title: p.title,
            format: p.format,
            stage: p.stage,
            targetDate: p.targetDate,
            ideaId: p.ideaId,
            scriptLines: db.scripts[p.id]?.blocks.length ?? 0,
          }));
      }
      if (scope === 'all' || scope === 'outputs') {
        data.outputs = Object.values(db.outputs)
          .filter((o) => matches(o.label, o.title, o.caption, o.description, o.platform))
          .slice(0, 30)
          .map((o) => ({
            id: o.id,
            pieceId: o.pieceId,
            platform: o.platform,
            kind: o.kind,
            status: o.status,
            scheduledAt: o.scheduledAt,
            title: o.title,
          }));
      }
      if (scope === 'finds') {
        data.untrusted_finds = Object.values(db.finds)
          .filter((f) => matches(f.title, f.why, f.source))
          .slice(0, 25)
          .map((f) => ({ id: f.id, title: f.title, source: f.source, why: f.why, url: f.url, savedAt: f.savedAt }));
      }
      if (scope === 'all' || scope === 'strategy') {
        data.strategy = db.settings.strategy;
        data.voice = db.settings.voice;
      }
      return { data };
    }

    case 'update_strategy': {
      // Product rule 2: this only adds. The creator removes or rewords their own rules in Settings.
      const { strategy, voice } = store.read().settings;
      const rawVoice = (body.voice && typeof body.voice === 'object' ? body.voice : {}) as Record<string, unknown>;
      const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
      const fresh = (items: string[], have: string[]) =>
        items.map((x) => x.trim()).filter((x, i, all) => ![...have, ...all.slice(0, i)].some((h) => same(h, x)));

      const rawPillars = (Array.isArray(body.addPillars) ? body.addPillars : []).filter((p): p is Record<string, unknown> => !!p && typeof p === 'object');
      const names = fresh(asStrings(rawPillars.map((p) => p.name)), strategy.pillars.map((p) => p.name));
      const pillars = names.map((name) => {
        const description = rawPillars.find((p) => typeof p.name === 'string' && same(p.name, name))?.description;
        return { id: newId('pil'), name, description: typeof description === 'string' ? description.trim() : '' };
      });
      const guardrails = fresh(asStrings(body.addGuardrails), strategy.guardrails);
      const rules = fresh(asStrings(rawVoice.addRules), voice.rules);
      const avoid = fresh(asStrings(rawVoice.addAvoid), voice.avoid);
      const wantsAudience = typeof rawVoice.audience === 'string' ? rawVoice.audience.trim() : '';
      const audience = voice.audience.trim() ? '' : wantsAudience;

      const parts = [
        ...([[pillars, 'pillar'], [guardrails, 'guardrail'], [rules, 'voice rule'], [avoid, 'word to avoid']] as const).flatMap(([list, noun]) =>
          list.length === 0 ? [] : [`${list.length} ${list.length === 1 ? noun : noun === 'word to avoid' ? 'words to avoid' : `${noun}s`}`],
        ),
        ...(audience ? ['audience'] : []),
      ];
      if (parts.length === 0) {
        throw new Error(
          wantsAudience
            ? 'The creator already wrote their audience. They can change it in Settings, under Content.'
            : 'Nothing to add: send addPillars, addGuardrails, voice.addRules or voice.addAvoid that are not there yet.',
        );
      }
      const inStrategy = pillars.length > 0 || guardrails.length > 0;
      const inVoice = rules.length > 0 || avoid.length > 0 || audience !== '';
      const { change } = store.write(
        (tx) => {
          if (inStrategy) tx.putSettings('strategy', { ...strategy, pillars: [...strategy.pillars, ...pillars], guardrails: [...strategy.guardrails, ...guardrails] });
          if (inVoice) tx.putSettings('voice', { ...voice, rules: [...voice.rules, ...rules], avoid: [...voice.avoid, ...avoid], ...(audience ? { audience } : {}) });
        },
        { tool: 'update_strategy', summary: 'Content settings', detail: `Added ${parts.join(', ')}`, target: { kind: 'settings', id: inVoice ? 'voice' : 'strategy' } },
      );
      announce('ideas', `Added to your content settings: ${parts.join(', ')}.`, change);
      return { change, data: { addedPillars: pillars } };
    }

    default:
      throw Object.assign(new Error(`Unknown tool: ${name}`), { statusCode: 404 });
  }
}
