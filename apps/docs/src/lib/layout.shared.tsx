import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

import { BadagMark } from "@/components/brand-mark";

import { appName, gitConfig } from "./shared";

export function baseOptions(): BaseLayoutProps {
    return {
        nav: {
            title: (
                <span className="flex items-center gap-2">
                    <BadagMark className="text-fd-primary size-5" />
                    <span>{appName}</span>
                </span>
            ),
        },
        githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
    };
}
