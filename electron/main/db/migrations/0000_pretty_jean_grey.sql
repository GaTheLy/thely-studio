CREATE TABLE `agent_changes` (
	`id` text PRIMARY KEY NOT NULL,
	`at` text NOT NULL,
	`tool` text NOT NULL,
	`undone` integer NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `agent_changes_at_idx` ON `agent_changes` (`at`);--> statement-breakpoint
CREATE TABLE `app_state` (
	`key` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`piece_id` text NOT NULL,
	`date` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `blocks_piece_id_idx` ON `blocks` (`piece_id`);--> statement-breakpoint
CREATE INDEX `blocks_date_idx` ON `blocks` (`date`);--> statement-breakpoint
CREATE TABLE `finds` (
	`id` text PRIMARY KEY NOT NULL,
	`topic_id` text,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `finds_topic_id_idx` ON `finds` (`topic_id`);--> statement-breakpoint
CREATE TABLE `idea_lists` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ideas` (
	`id` text PRIMARY KEY NOT NULL,
	`pillar_id` text,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ideas_pillar_id_idx` ON `ideas` (`pillar_id`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` text PRIMARY KEY NOT NULL,
	`thread` text NOT NULL,
	`at` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `messages_thread_idx` ON `messages` (`thread`);--> statement-breakpoint
CREATE TABLE `outputs` (
	`id` text PRIMARY KEY NOT NULL,
	`piece_id` text NOT NULL,
	`platform` text NOT NULL,
	`status` text NOT NULL,
	`scheduled_at` text,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `outputs_piece_id_idx` ON `outputs` (`piece_id`);--> statement-breakpoint
CREATE INDEX `outputs_scheduled_at_idx` ON `outputs` (`scheduled_at`);--> statement-breakpoint
CREATE TABLE `pieces` (
	`id` text PRIMARY KEY NOT NULL,
	`idea_id` text NOT NULL,
	`stage` text NOT NULL,
	`format` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `pieces_idea_id_idx` ON `pieces` (`idea_id`);--> statement-breakpoint
CREATE INDEX `pieces_stage_idx` ON `pieces` (`stage`);--> statement-breakpoint
CREATE TABLE `results` (
	`id` text PRIMARY KEY NOT NULL,
	`entered_at` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scripts` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `shots` (
	`id` text PRIMARY KEY NOT NULL,
	`piece_id` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `shots_piece_id_idx` ON `shots` (`piece_id`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`piece_id` text NOT NULL,
	`done` integer NOT NULL,
	`due` text,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tasks_piece_id_idx` ON `tasks` (`piece_id`);--> statement-breakpoint
CREATE TABLE `topics` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
