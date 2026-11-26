CREATE TABLE `games` (
	`id` integer PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`thumbnail_url` text NOT NULL,
	`genre` text NOT NULL,
	`platform` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `squads` (
	`id` integer PRIMARY KEY NOT NULL,
	`game_id` integer NOT NULL,
	`host_id` integer NOT NULL,
	`title` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`player_limit` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`host_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "squads_player_limit_check" CHECK(typeof("squads"."player_limit") = 'integer' and "squads"."player_limit" between 2 and 10),
	CONSTRAINT "squads_status_check" CHECK("squads"."status" in ('active', 'cancelled')),
	CONSTRAINT "squads_time_check" CHECK("squads"."ends_at" > "squads"."starts_at")
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text DEFAULT 'player' NOT NULL,
	CONSTRAINT "users_role_check" CHECK("users"."role" in ('player', 'admin'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);