ALTER TABLE `projects` ADD `graph` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `revision` integer DEFAULT 0 NOT NULL;