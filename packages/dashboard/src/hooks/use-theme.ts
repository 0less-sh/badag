import { useSyncExternalStore } from "react";

import { readTheme, subscribeTheme } from "../lib/theme.ts";
import type { Theme } from "../lib/theme.ts";

export const useTheme = (): Theme =>
    useSyncExternalStore(subscribeTheme, readTheme, () => "light");
