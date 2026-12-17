import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vite-plus/test";

import { parseCliArgs } from "./cli.ts";
import { normalizeProjectName, scaffoldProject } from "./scaffold.ts";

const packageDirectory = path.resolve(
    fileURLToPath(new URL("..", import.meta.url))
);

const runtimeMigrationsDirectory = path.resolve(
    packageDirectory,
    "../runtime/src/db/main/migrations"
);

const templateMigrationsDirectory = path.join(
    packageDirectory,
    "template/migrations"
);

const temporaryDirectories: string[] = [];

const createTemporaryDirectory = (): string => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "create-badag-test-"));

    temporaryDirectories.push(directory);

    return directory;
};

describe("create-badag", () => {
    afterEach(() => {
        for (const directory of temporaryDirectories.splice(0)) {
            rmSync(directory, { force: true, recursive: true });
        }
    });

    describe(normalizeProjectName, () => {
        it("produces a Worker-safe slug", () => {
            expect({
                normalization: [
                    normalizeProjectName("My App"),
                    normalizeProjectName("  Badag_Worker  "),
                    normalizeProjectName("..."),
                ],
            }).toStrictEqual({
                normalization: ["my-app", "badag-worker", "badag-app"],
            });
        });

        it("caps names at the Worker name limit", () => {
            const name = normalizeProjectName("a".repeat(80));

            expect(name).toHaveLength(63);
        });
    });

    describe(parseCliArgs, () => {
        it("parses the destination and flags", () => {
            expect(
                parseCliArgs(["my-app", "--force", "--no-install"])
            ).toStrictEqual({
                destination: "my-app",
                force: true,
                help: false,
                noInstall: true,
                version: false,
            });
        });

        it("accepts a destination after --", () => {
            expect(parseCliArgs(["--", "--weird-name"])).toMatchObject({
                destination: "--weird-name",
            });
        });

        it("rejects unknown options and extra destinations", () => {
            expect(() => parseCliArgs(["--unknown"])).toThrow("Unknown option");
            expect(() => parseCliArgs(["one", "two"])).toThrow(
                "at most one destination"
            );
        });
    });

    describe(scaffoldProject, () => {
        it("writes the starter with pinned latest Badag packages", () => {
            const root = createTemporaryDirectory();
            const targetDirectory = path.join(root, "my-dag-worker");

            scaffoldProject({
                projectName: "my-dag-worker",
                targetDirectory,
                workerName: "my-dag-worker",
            });

            // SAFETY: scaffoldProject wrote this package.json from the
            // starter template, and the fields below are asserted on it.
            const manifest = JSON.parse(
                readFileSync(
                    path.join(targetDirectory, "package.json"),
                    "utf-8"
                )
            ) as {
                dependencies: Record<string, string>;
                name: string;
                scripts: Record<string, string>;
            };

            expect(manifest.name).toBe("my-dag-worker");
            expect({
                badagPackages: [
                    manifest.dependencies["@badag/runtime"],
                    manifest.dependencies["@badag/sdk"],
                    manifest.dependencies["@badag/vite"],
                ],
                dev: manifest.scripts.dev,
                migrate: manifest.scripts["db:migrate"],
            }).toStrictEqual({
                badagPackages: ["latest", "latest", "latest"],
                dev: "cf dev",
                migrate:
                    "cf d1 migrations apply 00000000-0000-4000-8000-000000000000 --local --dir migrations",
            });
        });

        it("copies the starter files and replaces placeholders", () => {
            const root = createTemporaryDirectory();
            const targetDirectory = path.join(root, "my-dag-worker");
            scaffoldProject({
                projectName: "my-dag-worker",
                targetDirectory,
                workerName: "my-dag-worker",
            });

            const cloudflareConfig = readFileSync(
                path.join(targetDirectory, "cloudflare.config.ts"),
                "utf-8"
            );

            expect({
                cloudflareConfig: {
                    placeholder: cloudflareConfig.includes("__WORKER_NAME__"),
                    workerName: cloudflareConfig.includes(
                        'const WORKER_NAME = "my-dag-worker";'
                    ),
                },
                dag: readFileSync(
                    path.join(targetDirectory, "src/dags/daily-pricing.ts"),
                    "utf-8"
                ).includes("dag("),
                gitignore: {
                    exists: existsSync(
                        path.join(targetDirectory, ".gitignore")
                    ),
                    sourceExists: existsSync(
                        path.join(targetDirectory, "gitignore")
                    ),
                },
                migrations: readdirSync(
                    path.join(targetDirectory, "migrations")
                ),
                readme: readFileSync(
                    path.join(targetDirectory, "README.md"),
                    "utf-8"
                ).includes("Badag Starter"),
                targetDirectory,
            }).toStrictEqual({
                cloudflareConfig: {
                    placeholder: false,
                    workerName: true,
                },
                dag: true,
                gitignore: {
                    exists: true,
                    sourceExists: false,
                },
                migrations: readdirSync(runtimeMigrationsDirectory)
                    .filter((file) => file.endsWith(".sql"))
                    .toSorted(),
                readme: true,
                targetDirectory,
            });
        });

        it("refuses a non-empty target unless forced", () => {
            const root = createTemporaryDirectory();
            const targetDirectory = path.join(root, "existing");

            mkdirSync(targetDirectory);
            writeFileSync(path.join(targetDirectory, "keep.txt"), "keep");

            expect(() =>
                scaffoldProject({
                    projectName: "existing",
                    targetDirectory,
                    workerName: "existing",
                })
            ).toThrow("Target directory is not empty");

            expect(() =>
                scaffoldProject({
                    force: true,
                    projectName: "existing",
                    targetDirectory,
                    workerName: "existing",
                })
            ).not.toThrow();
            expect(
                readFileSync(path.join(targetDirectory, "keep.txt"), "utf-8")
            ).toBe("keep");
        });
    });

    describe("template migrations", () => {
        it("stay in sync with the runtime main migrations", () => {
            const runtimeFiles = readdirSync(runtimeMigrationsDirectory)
                .filter((file) => file.endsWith(".sql"))
                .toSorted();

            const templateFiles = readdirSync(templateMigrationsDirectory)
                .filter((file) => file.endsWith(".sql"))
                .toSorted();

            expect(templateFiles).toStrictEqual(runtimeFiles);

            for (const file of runtimeFiles) {
                expect(
                    readFileSync(
                        path.join(templateMigrationsDirectory, file),
                        "utf-8"
                    )
                ).toBe(
                    readFileSync(
                        path.join(runtimeMigrationsDirectory, file),
                        "utf-8"
                    )
                );
            }
        });
    });
});
