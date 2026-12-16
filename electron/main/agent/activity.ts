import type { AgentActivity } from '../../../src/api/types';

const TOOL_LABELS: Record<string, string> = {
  research_topic: 'Saving a research brief…',
  save_find: 'Saving a find…',
  propose_plan: 'Planning your week…',
  make_pieces: 'Making pieces…',
  suggest_ideas: 'Pitching ideas…',
  write_brief: 'Updating research…',
  update_idea: 'Updating the idea…',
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
  search_workspace: 'Checking your workspace…',
  update_strategy: 'Updating your strategy…',
  fetch_video_reference: 'Inspecting reference video…',
  ingest_social_url: 'Analyzing social URL…',
  audit_profile: 'Auditing profile…',
  WebSearch: 'Searching the web…',
  WebFetch: 'Reading a page…',
  search_web: 'Searching the web…',
  read_url_content: 'Reading a page…',
};

/** Maps a raw MCP/CLI tool name into a calm, plain-English status line for creators. */
export function activityForTool(rawToolName: string): AgentActivity {
  const short = rawToolName.startsWith('mcp__cde__') ? rawToolName.slice('mcp__cde__'.length) : rawToolName;
  return {
    phase: 'tool',
    label: TOOL_LABELS[short] ?? 'Working on your studio…',
  };
}
