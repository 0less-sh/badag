import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    statSync,
    writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATE_DIRECTORY = fileURLToPath(
    new URL("../template", import.meta.url)
);

const MAX_NAME_LENGTH = 63;

const PROJECT_NAME_PLACEHOLDER = "__PROJECT_NAME__";
const WORKER_NAME_PLACEHOLDER = "__WORKER_NAME__";

const GITIGNORE_SOURCE = "gitignore";
const GITIGNORE_DESTINATION = ".gitignore";

export interface ScaffoldOptions {
    readonly projectName: string;
    readonly targetDirectory: string;
    readonly workerName: string;
    readonly force?: boolean;
    readonly templateDirectory?: string;
}

export interface ScaffoldResult {
    readonly files: readonly string[];
    readonly projectName: string;
    readonly targetDirectory: string;
    readonly workerName: string;
}

/**
 * Convert a directory or user-supplied name into one slug that is valid as an
 * npm package name and a Cloudflare Worker name.
 */
export const normalizeProjectName = (input: string): string => {
    const slug = input
        .trim()
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/gu, "-")
        .replaceAll(/-+/gu, "-")
        .replaceAll(/^-|-$/gu, "")
        .slice(0, MAX_NAME_LENGTH)
        .replace(/-+$/u, "");

    return slug === "" ? "badag-app" : slug;
};

const replacePlaceholders = (
    content: string,
    options: ScaffoldOptions
): string =>
    content
        .replaceAll(PROJECT_NAME_PLACEHOLDER, options.projectName)
        .replaceAll(WORKER_NAME_PLACEHOLDER, options.workerName);

const copyTemplateDirectory = (
    sourceDirectory: string,
    targetDirectory: string,
    templateRoot: string,
    options: ScaffoldOptions,
    files: string[]
): void => {
    for (const entry of readdirSync(sourceDirectory, { withFileTypes: true })) {
        const sourcePath = path.join(sourceDirectory, entry.name);

        if (entry.isDirectory()) {
            const destinationPath = path.join(targetDirectory, entry.name);

            mkdirSync(destinationPath, { recursive: true });
            copyTemplateDirectory(
                sourcePath,
                destinationPath,
                templateRoot,
                options,
                files
            );

            continue;
        }

        if (!entry.isFile()) {
            continue;
        }

        const outputName =
            entry.name === GITIGNORE_SOURCE
                ? GITIGNORE_DESTINATION
                : entry.name;

        const destinationPath = path.join(targetDirectory, outputName);
        const content = readFileSync(sourcePath, "utf-8");

        writeFileSync(destinationPath, replacePlaceholders(content, options));
        files.push(path.relative(templateRoot, destinationPath));
    }
};

/**
 * Copy the starter template into `targetDirectory` and substitute the project
 * and Worker names.
 */
export const scaffoldProject = (options: ScaffoldOptions): ScaffoldResult => {
    const templateDirectory = path.resolve(
        options.templateDirectory ?? TEMPLATE_DIRECTORY
    );

    const targetDirectory = path.resolve(options.targetDirectory);

    if (!existsSync(templateDirectory)) {
        throw new Error(
            `Template directory does not exist: ${templateDirectory}`
        );
    }

    if (existsSync(targetDirectory)) {
        if (!statSync(targetDirectory).isDirectory()) {
            throw new Error(
                `Target path exists and is not a directory: ${targetDirectory}`
            );
        }

        if (
            !options.force &&
            // An existing empty directory is safe to scaffold into.
            // Non-empty targets require an explicit overwrite.
            readdirSync(targetDirectory).length > 0
        ) {
            throw new Error(
                `Target directory is not empty: ${targetDirectory}. Pass --force to overwrite files.`
            );
        }
    } else {
        mkdirSync(targetDirectory, { recursive: true });
    }

    const files: string[] = [];

    copyTemplateDirectory(
        templateDirectory,
        targetDirectory,
        templateDirectory,
        options,
        files
    );

    return {
        files: files.toSorted(),
        projectName: options.projectName,
        targetDirectory,
        workerName: options.workerName,
    };
};
