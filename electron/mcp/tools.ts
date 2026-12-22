import { isBoardThread, isIdeasThread } from '../../src/domain/chatSessions';
import { AGENT_TOOLS } from '../../src/domain/workspace';

export type AgentToolName = (typeof AGENT_TOOLS)[number];

export interface McpToolDef {
  name: AgentToolName;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

const TOOL_SPECS: Record<AgentToolName, Omit<McpToolDef, 'name'>> = {
  research_topic: {
    description: 'Save a research brief (findings and sources) to Finds.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'The research question or topic.' },
        findings: {
          type: 'array',
          items: { type: 'string' },
          description: 'Key findings grounded in real sources.',
        },
        sources: { type: 'array', items: { type: 'string' }, description: 'Source names or URLs.' },
      },
      required: ['question'],
    },
  },
  save_find: {
    description: 'Save an interesting link, trend, or observation to Finds.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        source: { type: 'string' },
        why: { type: 'string', description: 'Why this fits the creator (grounded in data TheLy has).' },
        url: { type: 'string' },
        topicId: { type: 'string' },
      },
      required: ['title'],
    },
  },
  propose_plan: {
    description: 'Propose a schedule of pieces for the week as an editable Proposal card. Never creates pieces directly (the creator approves first).',
    inputSchema: {
      type: 'object',
      properties: {
        ideaIds: { type: 'array', items: { type: 'string' }, description: 'Optional idea IDs to include; omit to use unmade ideas in the bank.' },
        weekStart: { type: 'string', description: 'Optional Monday ISO date (YYYY-MM-DD).' },
      },
    },
  },
  make_pieces: {
    description: 'Create pieces in Queued only after the creator has explicitly approved a proposal.',
    inputSchema: {
      type: 'object',
      properties: {
        rows: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              ideaId: { type: 'string' },
              title: { type: 'string' },
              format: { type: 'string', enum: ['long-video', 'short', 'article', 'carousel', 'photo'] },
              platforms: { type: 'array', items: { type: 'string' } },
              publishDate: { type: 'string', description: 'ISO date YYYY-MM-DD.' },
            },
            required: ['ideaId', 'publishDate'],
          },
        },
      },
      required: ['rows'],
    },
  },
  suggest_ideas: {
    description:
      'Pitch brainstormed ideas as an interactive card in chat (`pitches` — nothing is saved until the creator clicks Save), OR save one specific idea to the Ideas bank (`title` — only when the creator explicitly asks to save it).',
    inputSchema: {
      type: 'object',
      properties: {
        pitches: {
          type: 'array',
          description: 'Preferred for brainstorming/exploring: list of ideas to pitch in chat so the creator can Talk or Save the ones they like.',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Short, concrete idea title.' },
              angle: { type: 'string', description: 'One-sentence angle or why it is worth covering.' },
              suggestedFormat: { type: 'string', enum: ['long-video', 'short', 'article', 'carousel', 'photo'] },
              referenceUrl: { type: 'string', description: 'Optional real URL to the original trending video/article backing this pitch (never fabricated).' },
              referenceSource: { type: 'string', description: 'Optional short source label (e.g. "youtube.com", "@channel", "theverge.com").' },
              referenceMetric: { type: 'string', description: 'Optional real observed metric (e.g. "420k views") — omit if unknown.' },
            },
            required: ['title', 'angle'],
          },
        },
        title: { type: 'string', description: 'Only when the creator explicitly asks to save one idea directly to the Ideas bank.' },
        notes: { type: 'string', description: 'Optional brief description or notes to save with the idea.' },
        pillarId: { type: 'string', description: 'Optional content pillar ID.' },
        suggestedFormat: { type: 'string', enum: ['long-video', 'short', 'article', 'carousel', 'photo'] },
      },
    },
  },
  write_brief: {
    description:
      'Add or update an idea’s brief description (notes), research sources, or prep tasks. Appends by default; set replaceNotes, replaceSources, or replacePrep to true when the creator explicitly asks to replace or clear existing items (every change has 1-click Undo).',
    inputSchema: {
      type: 'object',
      properties: {
        ideaId: { type: 'string' },
        notes: { type: 'string', description: 'Brief description or notes to add (or replace when replaceNotes is true).' },
        sources: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, note: { type: 'string' }, url: { type: 'string' } }, required: ['title'] } },
        prep: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, note: { type: 'string' }, url: { type: 'string' } }, required: ['text'] } },
        replaceNotes: { type: 'boolean', description: 'When true, replace existing notes with `notes` (or clear if omitted/empty).' },
        replaceSources: { type: 'boolean', description: 'When true, replace existing sources with `sources` (or clear all sources if omitted/empty).' },
        replacePrep: { type: 'boolean', description: 'When true, replace existing prep items with `prep` (or clear all prep items if omitted/empty).' },
      },
      required: ['ideaId'],
    },
  },
  update_idea: {
    description: 'Update an existing idea’s title, suggested format, content pillar, or lists (with receipt and Undo).',
    inputSchema: {
      type: 'object',
      properties: {
        ideaId: { type: 'string' },
        title: { type: 'string' },
        suggestedFormat: { type: 'string', enum: ['long-video', 'short', 'article', 'carousel', 'photo'] },
        pillarId: { type: 'string', description: 'Content pillar ID, or empty string to clear.' },
        listIds: { type: 'array', items: { type: 'string' } },
      },
      required: ['ideaId'],
    },
  },
  create_content: {
    description: 'Draft a script for a piece whose script has no user edits yet. Never overwrites user-edited lines.',
    inputSchema: {
      type: 'object',
      properties: {
        pieceId: { type: 'string' },
        blocks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              section: { type: 'string', description: 'Section heading text (leave audio empty for headings).' },
              audio: { type: 'string' },
              visual: { type: 'string' },
            },
          },
        },
      },
      required: ['pieceId', 'blocks'],
    },
  },
  add_output: {
    description: 'Add another platform post (vertical cut, teaser, cross-post) to an existing piece.',
    inputSchema: {
      type: 'object',
      properties: {
        pieceId: { type: 'string' },
        platform: { type: 'string', enum: ['youtube', 'tiktok', 'reels', 'shorts', 'instagram', 'linkedin', 'medium'] },
        kind: { type: 'string', enum: ['main', 'vertical-cut', 'teaser', 'text-post', 'crosspost'] },
        label: { type: 'string' },
        scheduledAt: { type: 'string', description: 'Local ISO date-time YYYY-MM-DDTHH:MM.' },
      },
      required: ['pieceId', 'platform'],
    },
  },
  reschedule: {
    description: 'Move a scheduled post (output) or work block to a new date/time. Respects days off unless allowDayOff is true.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['output', 'block'] },
        id: { type: 'string' },
        to: { type: 'string', description: 'YYYY-MM-DDTHH:MM for output, YYYY-MM-DD for block.' },
        allowDayOff: { type: 'boolean' },
      },
      required: ['kind', 'id', 'to'],
    },
  },
  save_draft: {
    description:
      'Draft or update a post’s Publish Kit fields (caption, title, description, subtitle, coverText, hashtags, tags) or fix teaser link order. Attaches a suggestion instead of overwriting user-edited text fields.',
    inputSchema: {
      type: 'object',
      properties: {
        outputId: { type: 'string' },
        caption: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string', description: 'YouTube video description.' },
        subtitle: { type: 'string', description: 'Medium article subtitle.' },
        coverText: { type: 'string', description: 'Carousel or photo cover text.' },
        hashtags: { type: 'array', items: { type: 'string' }, description: 'Hashtags without or with leading #.' },
        tags: { type: 'array', items: { type: 'string' }, description: 'YouTube tags.' },
        fixLinkOrder: { type: 'boolean' },
      },
      required: ['outputId'],
    },
  },
  suggest_edit: {
    description: 'Attach non-destructive rewrite suggestions to specific script blocks without changing user text.',
    inputSchema: {
      type: 'object',
      properties: {
        pieceId: { type: 'string' },
        edits: {
          type: 'array',
          items: { type: 'object', properties: { blockId: { type: 'string' }, text: { type: 'string' } }, required: ['blockId', 'text'] },
        },
      },
      required: ['pieceId', 'edits'],
    },
  },
  propose_variations: {
    description:
      'Save options the creator can pick from. hooks: up to 3 opening lines for the script. titles: for the YouTube or LinkedIn post. thumbnails: concepts for the YouTube post. Leave out what is there now; it is always kept.',
    inputSchema: {
      type: 'object',
      properties: {
        pieceId: { type: 'string' },
        kind: { type: 'string', enum: ['hooks', 'titles', 'thumbnails'] },
        options: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string', description: 'The hook, the title, or the words on the thumbnail.' },
              why: { type: 'string', description: 'Thumbnails only: what the picture shows and why it could work. Never an invented number.' },
            },
            required: ['text'],
          },
        },
      },
      required: ['pieceId', 'kind', 'options'],
    },
  },
  set_shot_list: {
    description: 'Generate shots from script filming notes or add explicit shots to a piece.',
    inputSchema: {
      type: 'object',
      properties: {
        pieceId: { type: 'string' },
        shots: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              description: { type: 'string' },
              framing: { type: 'string', enum: ['close-up', 'medium', 'wide', 'insert', 'screen'] },
              line: { type: 'string' },
              location: { type: 'string' },
            },
            required: ['description'],
          },
        },
      },
      required: ['pieceId'],
    },
  },
  set_cut_list: {
    description: 'Set the edit/cut order of shots for a piece.',
    inputSchema: {
      type: 'object',
      properties: {
        pieceId: { type: 'string' },
        shotIds: { type: 'array', items: { type: 'string' } },
      },
      required: ['pieceId', 'shotIds'],
    },
  },
  add_task: {
    description: 'Add a task (e.g. after-posting link task or prep task) to a piece.',
    inputSchema: {
      type: 'object',
      properties: {
        pieceId: { type: 'string' },
        title: { type: 'string' },
        due: { type: 'string', description: 'Optional ISO date-time YYYY-MM-DDTHH:MM.' },
      },
      required: ['pieceId', 'title'],
    },
  },
  enter_results: {
    description: 'Record 48-hour results for one post (views, likes, saves, comments, follows). Send only numbers you have really seen; the others stay as they are.',
    inputSchema: {
      type: 'object',
      required: ['outputId'],
      properties: {
        outputId: { type: 'string' },
        views: { type: 'number' },
        likes: { type: 'number' },
        saves: { type: 'number' },
        comments: { type: 'number' },
        follows: { type: 'number' },
      },
    },
  },
  get_analytics: {
    description: 'Read computed insights and recorded post results from TheLy (read-only; only real data TheLy has).',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  search_workspace: {
    description:
      'Read-only lookup across the creator’s workspace (ideas, board pieces, scripts, posts, finds, pillars, and brand voice). Use this to check for overlap, read another piece’s script, or inspect an idea before editing.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional keyword filter across titles, notes, and text.' },
        scope: {
          type: 'string',
          enum: ['all', 'ideas', 'pieces', 'scripts', 'outputs', 'finds', 'strategy'],
          description: 'Which slice of the workspace to inspect (default: all).',
        },
        pieceId: { type: 'string', description: 'Optional specific piece ID to return full script, shots, and outputs for.' },
        ideaId: { type: 'string', description: 'Optional specific idea ID to return full notes, sources, and prep for.' },
      },
    },
  },
  update_strategy: {
    description: 'Add content pillars, update guardrails, or refine the creator’s brand voice in Settings > Content.',
    inputSchema: {
      type: 'object',
      properties: {
        addPillars: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              description: { type: 'string' },
            },
            required: ['name'],
          },
        },
        guardrails: { type: 'array', items: { type: 'string' }, description: 'Topics or angles to avoid.' },
        voice: {
          type: 'object',
          properties: {
            audience: { type: 'string' },
            rules: { type: 'array', items: { type: 'string' } },
            avoid: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
  },
  fetch_video_reference: {
    description:
      'Fetch public metadata (title/caption, channel, view count, duration, description) and available captions/transcript for a YouTube or TikTok video URL so you can break down why it worked and remix fresh, non-plagiarized angles.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Public video URL (YouTube watch, Shorts, youtu.be, or TikTok).' },
      },
      required: ['url'],
    },
  },
  ingest_social_url: {
    description:
      'Ingest and persist structured profile or post/Reel data from a TikTok or Instagram URL (profile or individual post/Reel), returning normalized metrics, captions/transcripts, provenance, and explicit missing-field reasons.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Public TikTok or Instagram profile or post/Reel URL.' },
        requestedData: {
          type: 'array',
          items: { type: 'string', enum: ['profile', 'posts', 'metrics', 'captions'] },
          description: 'Optional list of data dimensions to request (defaults to all).',
        },
        maxPosts: { type: 'number', description: 'Optional max posts to retrieve for profile URLs (1-30, default 15).' },
      },
      required: ['url'],
    },
  },
  audit_profile: {
    description:
      'Audit a public YouTube, TikTok, or Instagram profile URL ("Audit Profile" / "Bedah Channel"). Fetches recent posts (free YouTube RSS or configured TikTok/Instagram provider) and returns pre-computed deterministic stats: median views/likes, top 3 outliers with exact multipliers, bottom 3 underperformers, posting cadence, format breakdown, and an honest data-coverage note.',
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Public profile URL (youtube.com/@handle, youtube.com/channel/UC..., tiktok.com/@user, or instagram.com/user/).',
        },
      },
      required: ['url'],
    },
  },
};

export const MCP_TOOLS: McpToolDef[] = AGENT_TOOLS.map((name) => ({
  name,
  ...TOOL_SPECS[name],
}));

const IDEAS_THREAD_TOOLS = new Set<AgentToolName>([
  'research_topic',
  'save_find',
  'suggest_ideas',
  'write_brief',
  'update_idea',
  'propose_plan',
  'make_pieces',
  'get_analytics',
  'search_workspace',
  'update_strategy',
  'fetch_video_reference',
  'ingest_social_url',
  'audit_profile',
]);

const BOARD_THREAD_TOOLS = new Set<AgentToolName>([
  'propose_plan',
  'make_pieces',
  'suggest_ideas',
  'create_content',
  'add_output',
  'reschedule',
  'add_task',
  'get_analytics',
  'search_workspace',
  'update_strategy',
  'fetch_video_reference',
  'ingest_social_url',
  'audit_profile',
]);

const PIECE_THREAD_TOOLS = new Set<AgentToolName>([
  'research_topic',
  'save_find',
  'write_brief',
  'create_content',
  'add_output',
  'reschedule',
  'save_draft',
  'suggest_edit',
  'propose_variations',
  'set_shot_list',
  'set_cut_list',
  'add_task',
  'enter_results',
  'get_analytics',
  'search_workspace',
  'fetch_video_reference',
  'ingest_social_url',
  'audit_profile',
]);

/**
 * Returns only the MCP tool definitions relevant to the active thread so each turn
 * sends significantly fewer tool-schema tokens. When `thread` is omitted (e.g. external
 * MCP clients), returns all tools.
 */
export function mcpToolsForThread(thread?: string): McpToolDef[] {
  if (!thread) return MCP_TOOLS;
  if (isIdeasThread(thread) || thread.startsWith('idea:')) {
    return MCP_TOOLS.filter((t) => IDEAS_THREAD_TOOLS.has(t.name));
  }
  if (isBoardThread(thread)) {
    return MCP_TOOLS.filter((t) => BOARD_THREAD_TOOLS.has(t.name));
  }
  if (thread.startsWith('piece:')) {
    return MCP_TOOLS.filter((t) => PIECE_THREAD_TOOLS.has(t.name));
  }
  return MCP_TOOLS;
}
