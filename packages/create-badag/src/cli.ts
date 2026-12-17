import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";

import { normalizeProjectName, scaffoldProject } from "./scaffold.ts";

const DEFAULT_PROJECT_NAME = "badag-app";

type PackageManager = "bun" | "npm" | "pnpm" | "yarn";

export interface CliOptions {
    readonly destination?: string;
    readonly force: boolean;
    readonly help: boolean;
    readonly noInstall: boolean;
    readonly version: boolean;
}

const readVersion = (): string => {
    try {
        const content = readFileSync(
            new URL("../package.json", import.meta.url),
            "utf-8"
        );

        return (
            /"version":\s*"(?<version>[^"]+)"/u.exec(content)?.groups
                ?.version ?? "0.0.0"
        );
    } catch {
        return "0.0.0";
    }
};

const VERSION = readVersion();

export const parseCliArgs = (argv: readonly string[]): CliOptions => {
    let destination: string | undefined;
    let force = false;
    let help = false;
    let noInstall = false;
    let version = false;
    let positionalOnly = false;

    for (const argument of argv) {
        if (!positionalOnly && argument === "--") {
            positionalOnly = true;

            continue;
        }

        if (!positionalOnly) {
            switch (argument) {
                case "-h":
                case "--help": {
                    help = true;

                    continue;
                }

                case "--version": {
                    version = true;

                    continue;
                }

                case "--force": {
                    force = true;

                    continue;
                }

                case "--no-install": {
                    noInstall = true;

                    continue;
                }

                default: {
                    if (argument.startsWith("-")) {
                        throw new Error(`Unknown option: ${argument}`);
                    }
                }
            }
        }

        if (destination !== undefined) {
            throw new Error(
                `Expected at most one destination directory, received "${argument}"`
            );
        }

        destination = argument;
    }

    return { destination, force, help, noInstall, version };
};

const HELP_TEXT = `Usage: bun create badag [destination] [options]

Create a Badag starter project from the @badag packages.

Options:
  -h, --help       Show this help
      --version    Show the create-badag version
      --force      Overwrite files in a non-empty destination
      --no-install Skip installing dependencies

Examples:
  bun create badag
  bun create badag my-dag-worker
  bun create badag my-dag-worker --no-install
`;

export const detectPackageManager = (
    userAgent: string | undefined,
    isBun: boolean
): PackageManager => {
    const name = userAgent?.split("/")[0]?.trim();

    if (
        name === "bun" ||
        name === "npm" ||
        name === "pnpm" ||
        name === "yarn"
    ) {
        return name;
    }

    return isBun ? "bun" : "npm";
};

const promptProjectName = async (): Promise<string> => {
    if (!process.stdin.isTTY) {
        return DEFAULT_PROJECT_NAME;
    }

    const readline = createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    try {
        const answer = await readline.question(
            `Project name (${DEFAULT_PROJECT_NAME}): `
        );

        return answer.trim() === "" ? DEFAULT_PROJECT_NAME : answer.trim();
    } finally {
        readline.close();
    }
};

const runInstall = (packageManager: PackageManager, cwd: string): boolean => {
    console.log(`\nInstalling dependencies with ${packageManager}...`);

    const result = spawnSync(packageManager, ["install"], {
        cwd,
        shell: process.platform === "win32",
        stdio: "inherit",
    });

    if (result.error !== undefined) {
        console.error(
            `Failed to start ${packageManager}: ${result.error.message}`
        );

        return false;
    }

    return result.status === 0;
};

export const runCli = async (
    argv: readonly string[] = process.argv.slice(2)
): Promise<number> => {
    let options: CliOptions;

    try {
        options = parseCliArgs(argv);
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        console.error("\nRun `bun create badag --help` for usage.");

        return 1;
    }

    if (options.help) {
        console.log(HELP_TEXT);

        return 0;
    }

    if (options.version) {
        console.log(VERSION);

        return 0;
    }

    const requestedName = options.destination ?? (await promptProjectName());
    const targetDirectory = path.resolve(process.cwd(), requestedName);
    const projectName = normalizeProjectName(path.basename(targetDirectory));

    try {
        const result = scaffoldProject({
            force: options.force,
            projectName,
            targetDirectory,
            workerName: projectName,
        });

        console.log(
            `\nCreated Badag starter project "${projectName}" in ${result.targetDirectory}`
        );
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));

        return 1;
    }

    const packageManager = detectPackageManager(
        process.env.npm_config_user_agent,
        process.versions.bun !== undefined
    );

    let installed = false;

    if (!options.noInstall) {
        installed = runInstall(packageManager, targetDirectory);

        if (!installed) {
            console.error(
                `\nDependency installation failed. Run \`${packageManager} install\` in ${targetDirectory} to retry.`
            );
        }
    }

    const relativeTarget = path.relative(process.cwd(), targetDirectory) || ".";

    const steps = [
        relativeTarget === "." ? undefined : `cd ${relativeTarget}`,
        installed ? undefined : `${packageManager} install`,
        `${packageManager} run db:migrate`,
        `${packageManager} run dev`,
    ].filter((step): step is string => step !== undefined);

    console.log("\nNext steps:");
    console.log(steps.map((step) => `  ${step}`).join("\n"));

    return installed || options.noInstall ? 0 : 1;
};
