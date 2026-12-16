import { defineConfig } from "drizzle-kit";

// Migrations for the orchestrator database: task executions per DAG run.
export default defineConfig({
    dialect: "sqlite",
    driver: "durable-sqlite",
    schema: "./src/db/orchestrator/schema.ts",
    out: "./src/db/orchestrator/migrations",
});
