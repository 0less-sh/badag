import type { ComponentProps } from "react";

import { withBasePath } from "@/lib/shared";

type FrameworkLinkProps = ComponentProps<"a"> & { prefetch?: boolean };

/**
 * The framework link passed to Fumadocs on Astro, so internal links resolve under
 * the configured base path.
 */
export function FrameworkLink({
    href = "#",
    prefetch: _prefetch,
    ...props
}: FrameworkLinkProps) {
    return <a href={withBasePath(href)} {...props} />;
}
