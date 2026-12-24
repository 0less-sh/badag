import { HomeLayout } from "fumadocs-ui/layouts/home";
import { DefaultNotFound } from "fumadocs-ui/layouts/home/not-found";

import { HomePage } from "@/components/home-page";
import { Provider } from "@/components/provider";
import type { ProviderProps } from "@/components/provider";
import { baseOptions } from "@/lib/layout.shared";
import { docsRoute } from "@/lib/shared";

/**
 * The React island of the home page.
 */
export function Home(props: ProviderProps) {
    return (
        <Provider {...props}>
            <HomeLayout
                {...baseOptions()}
                links={[{ text: "Documentation", url: docsRoute }]}
            >
                <HomePage />
            </HomeLayout>
        </Provider>
    );
}

export function NotFound(props: ProviderProps) {
    return (
        <Provider {...props}>
            <HomeLayout
                {...baseOptions()}
                links={[{ text: "Documentation", url: docsRoute }]}
            >
                <DefaultNotFound />
            </HomeLayout>
        </Provider>
    );
}
