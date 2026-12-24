import * as Twoslash from "fumadocs-twoslash/ui";
import { Step, Steps } from "fumadocs-ui/components/steps";
import { TypeTable } from "fumadocs-ui/components/type-table";
import { DocsBody } from "fumadocs-ui/layouts/docs/page";
import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";
import type { ReactNode } from "react";

import { ContentProvider } from "@/components/provider";
import type { ProviderProps } from "@/components/provider";

export function getMDXComponents(components?: MDXComponents) {
    return {
        ...defaultMdxComponents,
        ...Twoslash,
        Step,
        Steps,
        TypeTable,
        ...components,
    } satisfies MDXComponents;
}

// for the Fumadocs integration, `wrapper` receives the props of `<Content />`
export default getMDXComponents({
    wrapper: ({
        children,
        ...props
    }: ProviderProps & { children?: ReactNode }) => (
        <ContentProvider {...props}>
            <DocsBody>{children}</DocsBody>
        </ContentProvider>
    ),
});
