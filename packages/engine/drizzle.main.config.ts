import { defineConfig } from "drizzle-kit";

// Migrations for the main database: DAGs, revisions, tasks, edges, and runs.
export default defineConfig({
    dialect: "sqlite",
    driver: "durable-sqlite",
    schema: "./src/db/main/schema.ts",
    out: "./src/db/main/migrations",
});
