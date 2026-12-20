CREATE TABLE `dag_schedules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`dag_id` integer NOT NULL,
	`cron` text NOT NULL,
	`timezone` text DEFAULT 'UTC' NOT NULL,
	`input` text,
	`next_run_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`dag_id`) REFERENCES `dags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `dag_schedules_dag_idx` ON `dag_schedules` (`dag_id`);--> statement-breakpoint
CREATE INDEX `dag_schedules_next_run_idx` ON `dag_schedules` (`next_run_at`);