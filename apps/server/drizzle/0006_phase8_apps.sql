CREATE TABLE `apps` (
	`id` text PRIMARY KEY NOT NULL,
	`definition` text NOT NULL,
	`source` text DEFAULT 'imported' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
