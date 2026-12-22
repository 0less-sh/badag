import type { Metadata } from "next";

import { Provider } from "@/components/provider";
import { appName, siteOrigin } from "@/lib/shared";

import "./global.css";

export const metadata: Metadata = {
    metadataBase: new URL(siteOrigin),
    title: {
        default: `${appName} Docs`,
        template: `%s | ${appName}`,
    },
    description:
        "Guides for creating a Badag starter, writing DAGs with @badag/sdk, and running or scheduling them on Cloudflare Workers.",
};

export default function Layout({ children }: LayoutProps<"/">) {
    return (
        <html lang="en" suppressHydrationWarning>
            <body className="flex min-h-screen flex-col">
                <Provider>{children}</Provider>
            </body>
        </html>
    );
}
