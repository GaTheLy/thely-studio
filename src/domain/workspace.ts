// Workspace and first-run rules: template defaults from one answer, scripted source
// suggestions, a brand voice from three questions, and the agent's tool list.
import type { AgentProviderId, BrandVoice, Settings } from './types';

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

/** Scripted "Suggest sources": public places that discuss the topic. The creator adds or skips each one. */
export function suggestSources(topic: string): string[] {
  const t = topic.trim();
  if (!t) return [];
  const known = SOURCES.find(([re]) => re.test(t))?.[1];
  if (known) return known;
  const slug = t.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return [`r/${slug}`, `"${t}" on YouTube`, `Google News: ${t}`];
}

/** "Desks on a budget" → "Desks": the short name insights use ("Desk posts get 3x the saves"). */
export const shortNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * A brand voice from the first-run questions. The three words become the first rule;
 * a pasted sample sets how long sentences run. The creator answered, so it's theirs.
 */
export function voiceFromAnswers(audience: string, words: string[], sample = ''): BrandVoice {
  const w = words.map((x) => x.trim().toLowerCase()).filter(Boolean);
  const rules: string[] = [];
  if (w.length) rules.push(`Sound ${w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1) ?? ''}` : w[0] ?? ''}.`);
  const sentences = sample.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  if (sentences.length >= 2) {
    const avg = Math.round(sentences.reduce((n, s) => n + s.split(/\s+/).length, 0) / sentences.length);
    rules.push(`Keep sentences around ${avg} words, like your sample.`);
  }
  return { audience: audience.trim(), rules, avoid: [], author: 'user', basedOn: null };
}

export const AGENT_PROVIDERS: { id: AgentProviderId; label: string; shortLabel: string; summary: string }[] = [
  { id: 'claude', label: 'Claude Code', shortLabel: 'Claude Code', summary: 'Uses your Claude plan or ANTHROPIC_API_KEY through Claude Code CLI.' },
  { id: 'codex', label: 'OpenAI Codex', shortLabel: 'Codex', summary: 'Uses your OpenAI / Codex CLI login or OPENAI_API_KEY.' },
  { id: 'antigravity', label: 'Google Antigravity', shortLabel: 'Antigravity', summary: 'Uses your Antigravity CLI login (Gemini models).' },
];

export const providerLabel = (id: AgentProviderId | undefined): string =>
  AGENT_PROVIDERS.find((p) => p.id === (id ?? 'claude'))?.shortLabel ?? 'Claude Code';

/** The agent's tools (docs/DOMAIN.md). The real cde-mcp exposes the same names. */
export const AGENT_TOOLS = [
  'research_topic', 'save_find', 'propose_plan', 'make_pieces', 'suggest_ideas', 'write_brief', 'update_idea', 'create_content', 'add_output', 'reschedule',
  'save_draft', 'suggest_edit', 'propose_variations', 'set_shot_list', 'set_cut_list', 'add_task', 'enter_results', 'get_analytics',
  'search_workspace', 'update_strategy',
] as const;
