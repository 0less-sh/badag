import type { JsonObject } from "@badag/core";
import {
    foreignKey,
    index,
    int,
    primaryKey,
    sqliteTable,
    text,
    uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { COMMON_COLUMNS } from "../columns.ts";
import {
    DAG_KEY_MAX_LENGTH,
    DEFAULT,
    LIST_EVENT_TYPE,
    LIST_NODE_STATUS,
    LIST_RUN_STATUS,
    NODE_KEY_MAX_LENGTH,
    NODE_TYPE_MAX_LENGTH,
    REVISION_MAX_LENGTH,
} from "./constants.ts";

// One workflow run. This database belongs to a single Durable Object instance,
// which owns exactly one run, so a plain `id` is the whole key. The id is the
// main database's `dag_runs.id`; SQLite cannot enforce a foreign key across
// databases, so the link is by value.
export const workflowRuns = sqliteTable("workflow_runs", {
    id: int("id").primaryKey(),

    dagKey: text("dag_key", { length: DAG_KEY_MAX_LENGTH }).notNull(),

    // Content identity of the graph spec this run executes.
    revision: text("revision", { length: REVISION_MAX_LENGTH }).notNull(),

    status: text("status", { enum: LIST_RUN_STATUS })
        .notNull()
        .default(DEFAULT.RUN_STATUS),

    input: text("input", { mode: "json" }).$type<Record<string, unknown>>(),

    output: text("output", { mode: "json" }).$type<unknown>(),

    error: text("error"),

    startedAt: int("started_at", { mode: "timestamp_ms" }),
    finishedAt: int("finished_at", { mode: "timestamp_ms" }),

    ...COMMON_COLUMNS,
});

// One row per node in the run's immutable graph snapshot.
//
// `role`, `triggerRule`, and `retries` are resolved from config when the run is
// materialized: they are execution state, not spec data, and storing them keeps
// the scheduler from re-parsing config on every turn. `role` and
// `triggerRule` stay plain text so a bad config value is persisted and fails
// its own node, per ADR 0013.
export const workflowNodes = sqliteTable(
    "workflow_nodes",
    {
        key: text("key", { length: NODE_KEY_MAX_LENGTH }).primaryKey(),

        // Declaration order in the spec, used for deterministic scheduling.
        position: int("position").notNull(),

        type: text("type", { length: NODE_TYPE_MAX_LENGTH }).notNull(),

        role: text("role").notNull(),
        triggerRule: text("trigger_rule").notNull(),
        retries: int("retries").notNull().default(DEFAULT.RETRIES),

        config: text("config", { mode: "json" })
            .$type<JsonObject>()
            .notNull()
            .default({}),

        status: text("status", { enum: LIST_NODE_STATUS })
            .notNull()
            .default(DEFAULT.NODE_STATUS),

        // Number of the current or last attempt; 0 means never started.
        attempt: int("attempt").notNull().default(0),

        output: text("output", { mode: "json" }).$type<unknown>(),
        error: text("error"),
        reason: text("reason"),

        // Labels a router selected. The set of active labels for the run is the
        // union of these values across all nodes.
        routes: text("routes", { mode: "json" })
            .$type<string[]>()
            .notNull()
            .default([]),

        // Set when a router named this node directly instead of activating an
        // outgoing label.
        targeted: int("targeted", { mode: "boolean" }).notNull().default(false),

        // Next time the orchestrator must look at this node: a delay wake-up,
        // a sensor poll, a trigger poll, or a retry.
        wakeAt: int("wake_at", { mode: "timestamp_ms" }),

        startedAt: int("started_at", { mode: "timestamp_ms" }),
        finishedAt: int("finished_at", { mode: "timestamp_ms" }),

        ...COMMON_COLUMNS,
    },
    (t) => [
        index("workflow_nodes_status_idx").on(t.status),
        index("workflow_nodes_wake_idx").on(t.wakeAt),
        uniqueIndex("workflow_nodes_position_idx").on(t.position),
    ]
);

// The graph edges copied into the run. An empty label (the default) means the
// edge is always route-active; a non-empty label activates it.
export const workflowEdges = sqliteTable(
    "workflow_edges",
    {
        fromKey: text("from_key", { length: NODE_KEY_MAX_LENGTH }).notNull(),
        toKey: text("to_key", { length: NODE_KEY_MAX_LENGTH }).notNull(),
        label: text("label").notNull().default(""),
    },
    (t) => [
        primaryKey({ columns: [t.fromKey, t.toKey, t.label] }),
        index("workflow_edges_downstream_idx").on(t.fromKey),
        index("workflow_edges_upstream_idx").on(t.toKey),
        foreignKey({
            columns: [t.fromKey],
            foreignColumns: [workflowNodes.key],
            name: "workflow_edges_from_fk",
        }).onDelete("cascade"),
        foreignKey({
            columns: [t.toKey],
            foreignColumns: [workflowNodes.key],
            name: "workflow_edges_to_fk",
        }).onDelete("cascade"),
    ]
);

// Every try at a node, terminal or not. The current attempt also lives on
// `workflow_nodes`, so status reads do not need this history.
export const workflowAttempts = sqliteTable(
    "workflow_attempts",
    {
        id: int("id").primaryKey({ autoIncrement: true }),

        nodeKey: text("node_key", { length: NODE_KEY_MAX_LENGTH }).notNull(),

        attempt: int("attempt").notNull(),

        status: text("status", { enum: LIST_NODE_STATUS }).notNull(),

        output: text("output", { mode: "json" }).$type<unknown>(),
        error: text("error"),

        startedAt: int("started_at", { mode: "timestamp_ms" }),
        finishedAt: int("finished_at", { mode: "timestamp_ms" }),

        createdAt: COMMON_COLUMNS.createdAt,
    },
    (t) => [
        uniqueIndex("workflow_attempts_node_attempt_idx").on(
            t.nodeKey,
            t.attempt
        ),
        index("workflow_attempts_node_created_idx").on(t.nodeKey, t.createdAt),
        foreignKey({
            columns: [t.nodeKey],
            foreignColumns: [workflowNodes.key],
            name: "workflow_attempts_node_fk",
        }).onDelete("cascade"),
    ]
);

// Append-only audit trail. Events are not needed to resume a run; they answer
// what happened and in which order.
export const workflowEvents = sqliteTable(
    "workflow_events",
    {
        id: int("id").primaryKey({ autoIncrement: true }),

        type: text("type", { enum: LIST_EVENT_TYPE }).notNull(),

        nodeKey: text("node_key", { length: NODE_KEY_MAX_LENGTH }),
        attempt: int("attempt"),

        data: text("data", { mode: "json" }).$type<Record<string, unknown>>(),

        createdAt: COMMON_COLUMNS.createdAt,
    },
    (t) => [index("workflow_events_created_idx").on(t.createdAt)]
);
