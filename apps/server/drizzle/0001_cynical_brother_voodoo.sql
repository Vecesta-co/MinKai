CREATE TABLE `provider_keys` (
	`provider_id` text PRIMARY KEY NOT NULL,
	`envelope` text NOT NULL,
	`last4` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
