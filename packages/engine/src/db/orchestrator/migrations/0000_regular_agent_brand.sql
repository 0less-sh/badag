CREATE TABLE `workflow_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`node_key` text(100) NOT NULL,
	`attempt` integer NOT NULL,
	`status` text NOT NULL,
	`output` text,
	`error` text,
	`started_at` integer,
	`finished_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`node_key`) REFERENCES `workflow_nodes`(`key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workflow_attempts_node_attempt_idx` ON `workflow_attempts` (`node_key`,`attempt`);--> statement-breakpoint
CREATE INDEX `workflow_attempts_node_created_idx` ON `workflow_attempts` (`node_key`,`created_at`);--> statement-breakpoint
CREATE TABLE `workflow_edges` (
	`from_key` text(100) NOT NULL,
	`to_key` text(100) NOT NULL,
	`label` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`from_key`, `to_key`, `label`),
	FOREIGN KEY (`from_key`) REFERENCES `workflow_nodes`(`key`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`to_key`) REFERENCES `workflow_nodes`(`key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `workflow_edges_downstream_idx` ON `workflow_edges` (`from_key`);--> statement-breakpoint
CREATE INDEX `workflow_edges_upstream_idx` ON `workflow_edges` (`to_key`);--> statement-breakpoint
CREATE TABLE `workflow_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`node_key` text(100),
	`attempt` integer,
	`data` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `workflow_events_created_idx` ON `workflow_events` (`created_at`);--> statement-breakpoint
CREATE TABLE `workflow_nodes` (
	`key` text(100) PRIMARY KEY NOT NULL,
	`position` integer NOT NULL,
	`type` text(50) NOT NULL,
	`role` text NOT NULL,
	`trigger_rule` text NOT NULL,
	`retries` integer DEFAULT 0 NOT NULL,
	`config` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempt` integer DEFAULT 0 NOT NULL,
	`output` text,
	`error` text,
	`reason` text,
	`routes` text DEFAULT '[]' NOT NULL,
	`targeted` integer DEFAULT false NOT NULL,
	`wake_at` integer,
	`started_at` integer,
	`finished_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `workflow_nodes_status_idx` ON `workflow_nodes` (`status`);--> statement-breakpoint
CREATE INDEX `workflow_nodes_wake_idx` ON `workflow_nodes` (`wake_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `workflow_nodes_position_idx` ON `workflow_nodes` (`position`);--> statement-breakpoint
CREATE TABLE `workflow_runs` (
	`id` integer PRIMARY KEY NOT NULL,
	`dag_key` text(100) NOT NULL,
	`revision` text(64) NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`input` text,
	`output` text,
	`error` text,
	`started_at` integer,
	`finished_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
