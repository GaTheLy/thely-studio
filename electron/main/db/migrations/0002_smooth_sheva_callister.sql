CREATE TABLE `voice_examples` (
	`id` text PRIMARY KEY NOT NULL,
	`piece_id` text NOT NULL,
	`format` text NOT NULL,
	`pillar_id` text,
	`kind` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `voice_examples_piece_id_idx` ON `voice_examples` (`piece_id`);--> statement-breakpoint
CREATE INDEX `voice_examples_format_idx` ON `voice_examples` (`format`);