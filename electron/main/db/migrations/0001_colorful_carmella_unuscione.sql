CREATE TABLE `agent_sessions` (
	`thread` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`session_id` text NOT NULL,
	`updated_at` text NOT NULL
);
