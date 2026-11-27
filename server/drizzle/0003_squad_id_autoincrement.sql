CREATE TABLE `__new_squads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`game_id` integer NOT NULL,
	`host_id` integer NOT NULL,
	`title` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`player_limit` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`joined_player_ids` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`host_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "squads_player_limit_check" CHECK(typeof("__new_squads"."player_limit") = 'integer' and "__new_squads"."player_limit" between 2 and 10),
	CONSTRAINT "squads_status_check" CHECK("__new_squads"."status" in ('active', 'cancelled')),
	CONSTRAINT "squads_time_check" CHECK("__new_squads"."ends_at" > "__new_squads"."starts_at")
);
--> statement-breakpoint
INSERT INTO `__new_squads` ("id", "game_id", "host_id", "title", "starts_at", "ends_at", "player_limit", "status", "joined_player_ids")
SELECT "id", "game_id", "host_id", "title", "starts_at", "ends_at", "player_limit", "status", "joined_player_ids"
FROM `squads`;
--> statement-breakpoint
DROP TABLE `squads`;
--> statement-breakpoint
ALTER TABLE `__new_squads` RENAME TO `squads`;
