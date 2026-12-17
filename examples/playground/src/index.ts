import { runtime } from "@badag/runtime";

import * as dags from "./dags";

export * from "@badag/runtime/exports";

export default runtime({ dags });
