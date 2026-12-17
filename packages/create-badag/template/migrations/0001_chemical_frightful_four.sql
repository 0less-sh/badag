ALTER TABLE `dag_runs` ADD `error` text;--> statement-breakpoint
ALTER TABLE `dag_runs` ADD `parent_dag_run_id` integer;--> statement-breakpoint
ALTER TABLE `dag_runs` ADD `parent_task_key` text(100);--> statement-breakpoint
ALTER TABLE `dag_runs` ADD `depth` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `dag_runs_parent_task_idx` ON `dag_runs` (`parent_dag_run_id`,`parent_task_key`);--> statement-breakpoint
CREATE INDEX `dag_runs_parent_idx` ON `dag_runs` (`parent_dag_run_id`);