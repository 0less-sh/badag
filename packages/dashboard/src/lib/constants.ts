/** Application-wide dashboard constants shared by libs, hooks, components, and views. */

export const THEME_STORAGE_KEY = "badag-theme";

export const RUNS_LIMIT = 50;

export const RUNS_LIST_INPUT = { limit: RUNS_LIMIT } as const;

export const SCHEDULES_LIST_INPUT = {} as const;

export const RUNNING_POLL_MS = 3000;

export const SCHEDULES_POLL_MS = 30_000;

export const LIVE_REFRESH_DELAY_MS = 150;

export const STREAM_RECONNECT_BASE_MS = 1000;

export const STREAM_RECONNECT_MAX_MS = 8000;

export const RUN_STATUS_FAILED = "failed";
export const RUN_STATUS_RUNNING = "running";
export const RUN_STATUS_SUCCEEDED = "succeeded";
