CREATE TABLE `social_ingestion_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`url` text NOT NULL,
	`platform` text,
	`url_type` text,
	`provider` text,
	`access_method` text,
	`status` text NOT NULL,
	`posts_retrieved` integer NOT NULL,
	`message` text NOT NULL,
	`started_at` text NOT NULL,
	`completed_at` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `social_ingestion_jobs_started_at_idx` ON `social_ingestion_jobs` (`started_at`);--> statement-breakpoint
CREATE TABLE `social_metric_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`platform` text NOT NULL,
	`captured_at` text NOT NULL,
	`views` integer,
	`likes` integer,
	`comments` integer,
	`shares` integer,
	`saves` integer,
	`provider` text NOT NULL,
	`access_method` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `social_metric_snapshots_post_id_idx` ON `social_metric_snapshots` (`post_id`);--> statement-breakpoint
CREATE TABLE `social_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`platform_post_id` text NOT NULL,
	`username` text,
	`permalink` text NOT NULL,
	`published_at` text,
	`provider` text NOT NULL,
	`fetched_at` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_posts_platform_post_id_uq` ON `social_posts` (`platform`,`platform_post_id`);--> statement-breakpoint
CREATE INDEX `social_posts_username_idx` ON `social_posts` (`platform`,`username`);--> statement-breakpoint
CREATE TABLE `social_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`platform_user_id` text,
	`username` text NOT NULL,
	`profile_url` text NOT NULL,
	`provider` text NOT NULL,
	`fetched_at` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_profiles_platform_username_uq` ON `social_profiles` (`platform`,`username`);