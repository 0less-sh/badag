import { actor } from "rivetkit";
import { db } from "rivetkit/db/drizzle";

import { schema } from "./db/orchestrator/index.ts";
import migrations from "./db/orchestrator/migrations/migrations.ts";

export const TaskOrchestratorDO = actor({
    db: db({ migrations, schema }),
});
