// Workspace and first-run rules: template defaults from one answer, scripted source
// suggestions, a brand voice from three questions, and the agent's tool list.
import type { AgentEffort, AgentProviderId, BrandVoice, Settings } from './types';

export type ScriptChoice = 'doc' | 'two-column' | 'timed' | 'none';

export const SCRIPT_CHOICES: { id: ScriptChoice; title: string; consequence: string }[] = [
  { id: 'doc', title: 'Like a doc', consequence: 'Headings and paragraphs. Filming notes can sit under a line.' },
  { id: 'two-column', title: 'Two columns', consequence: 'What you say on the left, what we see on the right.' },
  { id: 'timed', title: 'Timed, with a shot list', consequence: 'A time on every line, and a shot list for the shoot.' },
  { id: 'none', title: "I don't script", consequence: 'Videos start without a script. You can add one to any piece later.' },
];

/** "How do you write scripts?" sets the video templates. Articles stay a doc; photos keep their shot list. */
export function applyScriptChoice(templates: Settings['templates'], choice: ScriptChoice): Settings['templates'] {
  const video = { doc: { scriptStyle: 'doc', shotList: false }, 'two-column': { scriptStyle: 'two-column', shotList: false }, timed: { scriptStyle: 'timed', shotList: true }, none: { scriptStyle: 'none', shotList: false } } as const;
  const v = video[choice];
  return {
    ...templates,
    'long-video': { ...templates['long-video'], ...v },
    short: { ...templates.short, ...v },
  };
}

/** The script choice the templates currently say, for showing it again. */
export const scriptChoiceOf = (templates: Settings['templates']): ScriptChoice => templates['long-video'].scriptStyle as ScriptChoice;

const SOURCES: [RegExp, string[]][] = [
  [/bak|bread|cake|pastry|sourdough/i, ['r/Breadit', 'r/Baking', 'King Arthur Baking blog', 'The Fresh Loaf forum']],
  [/fit|gym|workout|run|strength|yoga/i, ['r/Fitness', 'r/bodyweightfitness', 'Stronger by Science', 'r/running']],
  [/tech|gadget|phone|laptop|app|software|tool/i, ['The Verge', 'r/technology', 'Hacker News', 'Wirecutter']],
  [/cook|recipe|food|kitchen/i, ['r/Cooking', 'Serious Eats', 'r/MealPrepSunday']],
  [/money|finance|budget|invest/i, ['r/personalfinance', 'r/Frugal', 'Morning Brew']],
  [/desk|home office|setup|workspace/i, ['r/battlestations', 'r/HomeOffice', 'Wirecutter']],
];

const ID_SOURCES: [RegExp, string[]][] = [
  [/tech|gadget|phone|hp|laptop|app|software|ai|ml|coding|dev/i, ['Google News: teknologi', 'Hacker News', 'The Verge', 'https://www.youtube.com/@JagatReview']],
  [/money|finance|uang|saham|invest|bisnis|cuan/i, ['Google News: keuangan', 'Google News: investasi Indonesia', 'CNBC Indonesia']],
  [/cook|masak|resep|food|kuliner|kopi/i, ['Google News: kuliner', 'Serious Eats', 'Google News: resep']],
  [/fit|gym|workout|lari|olahraga|sehat/i, ['Google News: kesehatan', 'Stronger by Science', 'Google News: olahraga']],
];

/** Default spoken words-per-second for script timing: Bahasa Indonesia words are longer (~2.1 wps vs 2.6 in English). */
export function defaultWpsForLanguage(language?: string): number {
  return language?.toLowerCase().startsWith('id') ? 2.1 : 2.6;
}

export function isIndonesianLanguage(language?: string): boolean {
  return Boolean(language?.toLowerCase().startsWith('id'));
}

/** Scripted "Suggest sources": public places that discuss the topic. Avoids ISP-blocked Reddit defaults for Indonesian workspaces. */
export function suggestSources(topic: string, language?: string): string[] {
  const t = topic.trim();
  if (!t) return [];
  if (isIndonesianLanguage(language)) {
    const knownId = ID_SOURCES.find(([re]) => re.test(t))?.[1];
    if (knownId) return knownId;
    return [`Google News: ${t}`, `"${t}" on YouTube`, 'Hacker News'];
  }
  const known = SOURCES.find(([re]) => re.test(t))?.[1];
  if (known) return known;
  const slug = t.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return [`r/${slug}`, `"${t}" on YouTube`, `Google News: ${t}`];
}

/** "Math for machine learning" → "Math": the short name insights use ("Math posts get 3x the saves"). */
export const shortNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * A brand voice from the first-run questions. The three words become the first rule;
 * a pasted sample sets sentence length AND is preserved verbatim in `samples` for agent style mimicry.
 */
export function voiceFromAnswers(
  audience: string,
  words: string[],
  sample = '',
  opts: { language?: string; register?: string } = {},
): BrandVoice {
  const w = words.map((x) => x.trim().toLowerCase()).filter(Boolean);
  const rules: string[] = [];
  if (w.length) rules.push(`Sound ${w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1) ?? ''}` : w[0] ?? ''}.`);
  const trimmedSample = sample.trim();
  const sentences = trimmedSample.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  if (sentences.length >= 2) {
    const avg = Math.round(sentences.reduce((n, s) => n + s.split(/\s+/).length, 0) / sentences.length);
    rules.push(`Keep sentences around ${avg} words, like your sample.`);
  }
  const samples = trimmedSample ? [trimmedSample.slice(0, 2000)] : [];
  return {
    audience: audience.trim(),
    rules,
    avoid: [],
    author: 'user',
    basedOn: null,
    ...(opts.language ? { language: opts.language } : {}),
    ...(opts.register?.trim() ? { register: opts.register.trim() } : {}),
    ...(samples.length ? { samples } : {}),
  };
}

export const AGENT_PROVIDERS: { id: AgentProviderId; label: string; shortLabel: string; summary: string }[] = [
  { id: 'claude', label: 'Claude Code', shortLabel: 'Claude Code', summary: 'Uses your Claude plan or ANTHROPIC_API_KEY through Claude Code CLI.' },
  { id: 'codex', label: 'OpenAI Codex', shortLabel: 'Codex', summary: 'Uses your OpenAI / Codex CLI login or OPENAI_API_KEY.' },
  { id: 'antigravity', label: 'Google Antigravity', shortLabel: 'Antigravity', summary: 'Uses your Antigravity CLI login (Gemini models).' },
];

export const providerLabel = (id: AgentProviderId | undefined): string =>
  AGENT_PROVIDERS.find((p) => p.id === (id ?? 'claude'))?.shortLabel ?? 'Claude Code';

export interface ModelOption {
  id: string;
  label: string;
  shortLabel: string;
  note: string;
}

export const AGENT_EFFORTS: { id: AgentEffort; label: string; shortLabel: string; note: string }[] = [
  { id: 'low', label: 'Low', shortLabel: 'Low', note: 'Fastest replies, minimal thinking' },
  { id: 'medium', label: 'Medium', shortLabel: 'Med', note: 'Balanced speed and writing depth' },
  { id: 'high', label: 'High', shortLabel: 'High', note: 'Deepest reasoning for complex scripts' },
];

export function modelsForProvider(provider: AgentProviderId, mode: 'plan' | 'api-key'): ModelOption[] {
  if (provider === 'claude') {
    return [
      { id: 'default', label: 'Default (CLI / Auto)', shortLabel: 'Auto', note: 'Uses your Claude Code default' },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', shortLabel: 'Sonnet 5.5', note: 'claude-sonnet-5-5 · Best speed & intelligence' },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', shortLabel: 'Opus 5.5', note: 'claude-opus-5-5 · Long-form & deep writing' },
      { id: 'claude-fable-5-2', label: 'Claude Fable 5.2', shortLabel: 'Fable 5.2', note: 'claude-fable-5-2 · Heavy reasoning & agentic' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', shortLabel: 'Haiku 5.5', note: 'claude-haiku-5-5 · Fastest & lowest cost' },
    ];
  }
  if (provider === 'codex') {
    return [
      { id: 'default', label: 'Default (CLI / Auto)', shortLabel: 'Auto', note: 'Uses your Codex CLI default' },
      { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', shortLabel: 'GPT-6.2 Sol', note: 'gpt-6.2-sol · Recommended everyday flagship' },
      { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', shortLabel: 'GPT-6.3 Astra', note: 'gpt-6.3-astra · Deepest complex reasoning' },
      { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', shortLabel: 'GPT-6.1 Terra', note: 'gpt-6.1-terra · Fast writing & vision' },
      { id: 'gpt-6-luna', label: 'GPT-6 Luna', shortLabel: 'GPT-6 Luna', note: 'gpt-6-luna · Ultra-efficient & low cost' },
    ];
  }
  if (mode === 'api-key') {
    return [
      { id: 'default', label: 'Default (Auto)', shortLabel: 'Auto', note: 'Recommended Gemini API default' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', shortLabel: '2.5 Pro', note: 'gemini-2.5-pro · Strongest long-form writing' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', shortLabel: '2.5 Flash', note: 'gemini-2.5-flash · Fast + thinking budget' },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', shortLabel: '2.0 Flash', note: 'gemini-2.0-flash · Lightweight & instant' },
    ];
  }
  return [
    { id: 'default', label: 'Default (CLI / Auto)', shortLabel: 'Auto', note: 'Uses your Antigravity CLI default' },
    { id: 'gemini-4-neon-medium', label: 'Gemini 4 Neon', shortLabel: 'Gemini 4 Neon', note: 'gemini-4-neon-medium · Flagship Gemini' },
    { id: 'gemini-4-carbon-medium', label: 'Gemini 4 Carbon', shortLabel: 'Gemini 4 Carbon', note: 'gemini-4-carbon-medium · Balanced daily driver' },
    { id: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen', shortLabel: 'Gemini 4 Hydro', note: 'gemini-4-hydrogen-medium · Lightweight & fast' },
    { id: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5', shortLabel: 'Sonnet 5.5', note: 'claude-sonnet-5-5-medium · Via Antigravity' },
    { id: 'claude-opus-5-5-medium', label: 'Claude Opus 5.5', shortLabel: 'Opus 5.5', note: 'claude-opus-5-5-medium · Via Antigravity' },
  ];
}

export function activeModelLabel(provider: AgentProviderId, mode: 'plan' | 'api-key', modelId?: string): string {
  const list = modelsForProvider(provider, mode);
  const found = list.find((m) => m.id === (modelId || 'default'));
  if (found) return found.shortLabel;
  return modelId || list[0]?.shortLabel || 'Default';
}

/** The agent's tools (docs/DOMAIN.md). The real cde-mcp exposes the same names. */
export const AGENT_TOOLS = [
  'research_topic', 'save_find', 'propose_plan', 'make_pieces', 'suggest_ideas', 'write_brief', 'update_idea', 'create_content', 'add_output', 'reschedule',
  'save_draft', 'suggest_edit', 'propose_variations', 'set_shot_list', 'set_cut_list', 'add_task', 'enter_results', 'get_analytics',
  'search_workspace', 'update_strategy', 'fetch_video_reference', 'ingest_social_url', 'audit_profile',
] as const;
