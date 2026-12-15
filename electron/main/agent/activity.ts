import type { AgentActivity } from '../../../src/api/types';

const TOOL_LABELS: Record<string, string> = {
  research_topic: 'Saving a research brief…',
  save_find: 'Saving a find…',
  propose_plan: 'Planning your week…',
  make_pieces: 'Making pieces…',
  suggest_ideas: 'Adding an idea…',
  write_brief: 'Updating research…',
  create_content: 'Drafting the script…',
  add_output: 'Adding a post…',
  reschedule: 'Moving a post…',
  save_draft: 'Drafting the post…',
  suggest_edit: 'Adding a script suggestion…',
  propose_variations: 'Brainstorming options…',
  set_shot_list: 'Building the shot list…',
  set_cut_list: 'Ordering the edit…',
  add_task: 'Adding a task…',
  enter_results: 'Recording results…',
  get_analytics: 'Checking your results…',
  WebSearch: 'Searching the web…',
  WebFetch: 'Reading a page…',
};

/** Maps a raw MCP/CLI tool name into a calm, plain-English status line for creators. */
export function activityForTool(rawToolName: string): AgentActivity {
  const short = rawToolName.startsWith('mcp__cde__') ? rawToolName.slice('mcp__cde__'.length) : rawToolName;
  return {
    phase: 'tool',
    label: TOOL_LABELS[short] ?? 'Working on your studio…',
  };
}
