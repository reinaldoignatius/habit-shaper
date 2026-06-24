CREATE TABLE `quotes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`text` varchar(500) NOT NULL,
	`author` varchar(255) NOT NULL,
	`display_order` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `quotes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `habits` ADD `untracked_at` timestamp;--> statement-breakpoint
CREATE INDEX `idx_habits_user_id` ON `habits` (`user_id`);