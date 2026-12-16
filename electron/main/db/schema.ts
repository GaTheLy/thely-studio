import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * One table per record kind in `Tables` (`src/domain/types.ts`), with `id` and key filter
 * fields as real SQLite columns and the full typed row in `data` (JSON).
 * This keeps Phase 1's store, receipts, and Undo `after`-state checks working unchanged.
 */

export const pieces = sqliteTable(
  'pieces',
  {
    id: text('id').primaryKey(),
    ideaId: text('idea_id').notNull(),
    stage: text('stage').notNull(),
    format: text('format').notNull(),
    data: text('data').notNull(),
  },
  (t) => [index('pieces_idea_id_idx').on(t.ideaId), index('pieces_stage_idx').on(t.stage)],
);

export const outputs = sqliteTable(
  'outputs',
  {
    id: text('id').primaryKey(),
    pieceId: text('piece_id').notNull(),
    platform: text('platform').notNull(),
    status: text('status').notNull(),
    scheduledAt: text('scheduled_at'),
    data: text('data').notNull(),
  },
  (t) => [index('outputs_piece_id_idx').on(t.pieceId), index('outputs_scheduled_at_idx').on(t.scheduledAt)],
);

export const blocks = sqliteTable(
  'blocks',
  {
    id: text('id').primaryKey(),
    pieceId: text('piece_id').notNull(),
    date: text('date').notNull(),
    data: text('data').notNull(),
  },
  (t) => [index('blocks_piece_id_idx').on(t.pieceId), index('blocks_date_idx').on(t.date)],
);

export const scripts = sqliteTable('scripts', {
  id: text('id').primaryKey(),
  data: text('data').notNull(),
});

export const shots = sqliteTable(
  'shots',
  {
    id: text('id').primaryKey(),
    pieceId: text('piece_id').notNull(),
    data: text('data').notNull(),
  },
  (t) => [index('shots_piece_id_idx').on(t.pieceId)],
);

export const topics = sqliteTable('topics', {
  id: text('id').primaryKey(),
  data: text('data').notNull(),
});

export const finds = sqliteTable(
  'finds',
  {
    id: text('id').primaryKey(),
    topicId: text('topic_id'),
    data: text('data').notNull(),
  },
  (t) => [index('finds_topic_id_idx').on(t.topicId)],
);

export const tasks = sqliteTable(
  'tasks',
  {
    id: text('id').primaryKey(),
    pieceId: text('piece_id').notNull(),
    done: integer('done').notNull(),
    due: text('due'),
    data: text('data').notNull(),
  },
  (t) => [index('tasks_piece_id_idx').on(t.pieceId)],
);

export const results = sqliteTable('results', {
  id: text('id').primaryKey(),
  enteredAt: text('entered_at').notNull(),
  data: text('data').notNull(),
});

export const messages = sqliteTable(
  'messages',
  {
    id: text('id').primaryKey(),
    thread: text('thread').notNull(),
    at: text('at').notNull(),
    data: text('data').notNull(),
  },
  (t) => [index('messages_thread_idx').on(t.thread)],
);

export const ideas = sqliteTable(
  'ideas',
  {
    id: text('id').primaryKey(),
    pillarId: text('pillar_id'),
    data: text('data').notNull(),
  },
  (t) => [index('ideas_pillar_id_idx').on(t.pillarId)],
);

export const ideaLists = sqliteTable('idea_lists', {
  id: text('id').primaryKey(),
  data: text('data').notNull(),
});

export const voiceExamples = sqliteTable(
  'voice_examples',
  {
    id: text('id').primaryKey(),
    pieceId: text('piece_id').notNull(),
    format: text('format').notNull(),
    pillarId: text('pillar_id'),
    kind: text('kind').notNull(),
    data: text('data').notNull(),
  },
  (t) => [index('voice_examples_piece_id_idx').on(t.pieceId), index('voice_examples_format_idx').on(t.format)],
);

export const agentChanges = sqliteTable(
  'agent_changes',
  {
    id: text('id').primaryKey(),
    at: text('at').notNull(),
    tool: text('tool').notNull(),
    undone: integer('undone').notNull(),
    data: text('data').notNull(),
  },
  (t) => [index('agent_changes_at_idx').on(t.at)],
);

export const appState = sqliteTable('app_state', {
  key: text('key').primaryKey(),
  data: text('data').notNull(),
});

export const agentSessions = sqliteTable('agent_sessions', {
  thread: text('thread').primaryKey(),
  provider: text('provider').notNull(),
  sessionId: text('session_id').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const socialProfiles = sqliteTable(
  'social_profiles',
  {
    id: text('id').primaryKey(),
    platform: text('platform').notNull(),
    platformUserId: text('platform_user_id'),
    username: text('username').notNull(),
    profileUrl: text('profile_url').notNull(),
    provider: text('provider').notNull(),
    fetchedAt: text('fetched_at').notNull(),
    data: text('data').notNull(),
  },
  (t) => [uniqueIndex('social_profiles_platform_username_uq').on(t.platform, t.username)],
);

export const socialPosts = sqliteTable(
  'social_posts',
  {
    id: text('id').primaryKey(),
    platform: text('platform').notNull(),
    platformPostId: text('platform_post_id').notNull(),
    username: text('username'),
    permalink: text('permalink').notNull(),
    publishedAt: text('published_at'),
    provider: text('provider').notNull(),
    fetchedAt: text('fetched_at').notNull(),
    data: text('data').notNull(),
  },
  (t) => [
    uniqueIndex('social_posts_platform_post_id_uq').on(t.platform, t.platformPostId),
    index('social_posts_username_idx').on(t.platform, t.username),
  ],
);

export const socialMetricSnapshots = sqliteTable(
  'social_metric_snapshots',
  {
    id: text('id').primaryKey(),
    postId: text('post_id').notNull(),
    platform: text('platform').notNull(),
    capturedAt: text('captured_at').notNull(),
    views: integer('views'),
    likes: integer('likes'),
    comments: integer('comments'),
    shares: integer('shares'),
    saves: integer('saves'),
    provider: text('provider').notNull(),
    accessMethod: text('access_method').notNull(),
  },
  (t) => [index('social_metric_snapshots_post_id_idx').on(t.postId)],
);

export const socialIngestionJobs = sqliteTable(
  'social_ingestion_jobs',
  {
    id: text('id').primaryKey(),
    url: text('url').notNull(),
    platform: text('platform'),
    urlType: text('url_type'),
    provider: text('provider'),
    accessMethod: text('access_method'),
    status: text('status').notNull(),
    postsRetrieved: integer('posts_retrieved').notNull(),
    message: text('message').notNull(),
    startedAt: text('started_at').notNull(),
    completedAt: text('completed_at').notNull(),
    data: text('data').notNull(),
  },
  (t) => [index('social_ingestion_jobs_started_at_idx').on(t.startedAt)],
);
