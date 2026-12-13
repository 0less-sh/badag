import { RPCHandler } from "@orpc/server/fetch";

import { apiRouter } from "./router.ts";

/** Fetch handler for the engine's RPC API. */
export const apiHandler = new RPCHandler(apiRouter);
