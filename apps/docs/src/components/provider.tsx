import { navigate } from "astro:transitions/client";
import { RootProvider } from "fumadocs-ui/provider/astro";
import type { ReactNode } from "react";

import { FrameworkLink } from "@/components/link";
import SearchDialog from "@/components/search";

export interface ProviderProps {
    /** `Astro.url.pathname` without the base path */
    pathname: string;
    /** `Astro.params` */
    params: Record<string, string | undefined>;
    children?: ReactNode;
}

export function Provider({ pathname, params, children }: ProviderProps) {
    return (
        <RootProvider
            pathname={pathname}
            params={params}
            navigate={navigate}
            components={{ Link: FrameworkLink }}
            search={{ SearchDialog }}
        >
            {children}
        </RootProvider>
    );
}

/**
 * For the MDX content, which is an island of its own.
 */
export function ContentProvider({ pathname, params, children }: ProviderProps) {
    return (
        <RootProvider
            pathname={pathname}
            params={params}
            navigate={navigate}
            components={{ Link: FrameworkLink }}
            theme={{ enabled: false }}
            search={{ enabled: false }}
        >
            {children}
        </RootProvider>
    );
}
