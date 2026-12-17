import type { RuntimeClient } from "@badag/runtime/contract";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";

const link = new RPCLink({
    origin: window.location.origin,
    url: "/api",
});

export const runtimeClient: RuntimeClient = createORPCClient(link);

export const orpc = createTanstackQueryUtils(runtimeClient);
