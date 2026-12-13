import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import type { ServerEntry } from "@tanstack/react-start/server-entry";

const serverEntry: ServerEntry = createServerEntry(handler);

export * from "./exports";

export default serverEntry;
