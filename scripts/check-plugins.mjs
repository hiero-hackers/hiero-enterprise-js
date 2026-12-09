/**
 * Check the Claude Code plugin marketplace and every skill and agent in the
 * repository, so a broken one fails CI instead of failing to load for users.
 *
 *   node scripts/check-plugins.mjs
 *
 * - Each marketplace entry points at a directory with a plugin.json of the
 *   same name, whose version matches the packages (lockstep).
 * - Each SKILL.md has a `name` matching its directory and a `description`,
 *   within the Agent Skills limits that `npx skills` enforces.
 * - Each agent file has a `name` and a `description`.
 * - Each eval case has a prompt and at least one grader, with valid frontmatter.
 */
/* eslint-disable security/detect-non-literal-fs-filename -- every path is under the repository, from the marketplace or a directory listing */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

const errors = [];

function readJson(path) {
    try {
        return JSON.parse(readFileSync(path, "utf8"));
    } catch (err) {
        errors.push(`${path}: ${err.message}`);

        return undefined;
    }
}

function frontmatter(path) {
    const match = /^---\n([\s\S]*?)\n---\n/.exec(readFileSync(path, "utf8"));
    if (!match) {
        errors.push(`${path}: no YAML frontmatter`);

        return {};
    }

    try {
        return parse(match[1]) ?? {};
    } catch (err) {
        errors.push(`${path}: invalid frontmatter: ${err.message}`);

        return {};
    }
}

function subdirs(dir) {
    if (!existsSync(dir)) {
        return [];
    }

    return readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
}

// eslint-disable-next-line security/detect-unsafe-regex -- linear: each group starts with a hyphen
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function checkSkill(dir, name) {
    const path = join(dir, name, "SKILL.md");
    if (!existsSync(path)) {
        errors.push(`${join(dir, name)}: no SKILL.md`);

        return;
    }

    const meta = frontmatter(path);
    if (meta.name !== name) {
        errors.push(`${path}: name must match the directory, "${name}"`);
    }

    if (!NAME.test(name) || name.length > 64) {
        errors.push(
            `${path}: name must be lowercase words joined by hyphens, at most 64 characters`,
        );
    }

    if (typeof meta.description !== "string" || meta.description === "") {
        errors.push(`${path}: description is required`);
    } else if (meta.description.length > 1024) {
        errors.push(`${path}: description is over 1024 characters`);
    }
}

function checkAgents(dir) {
    if (!existsSync(dir)) {
        return;
    }

    for (const file of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
        const path = join(dir, file);
        const meta = frontmatter(path);
        if (typeof meta.name !== "string" || !NAME.test(meta.name)) {
            errors.push(
                `${path}: name is required, lowercase words joined by hyphens`,
            );
        }

        if (typeof meta.description !== "string" || meta.description === "") {
            errors.push(`${path}: description is required`);
        }
    }
}

function checkEvals(dir) {
    for (const name of subdirs(dir).filter((d) => d !== "results")) {
        const caseDir = join(dir, name);
        if (
            !existsSync(join(caseDir, "prompt.md")) &&
            !existsSync(join(caseDir, "case.yaml"))
        ) {
            errors.push(`${caseDir}: no prompt.md or case.yaml`);
        }

        if (existsSync(join(caseDir, "prompt.md"))) {
            frontmatter(join(caseDir, "prompt.md"));
        }

        const graders = join(caseDir, "graders");
        const graderFiles = existsSync(graders)
            ? readdirSync(graders).filter((f) => f.endsWith(".md"))
            : [];
        if (
            graderFiles.length === 0 &&
            !existsSync(join(caseDir, "case.yaml"))
        ) {
            errors.push(`${caseDir}: no graders`);
        }

        for (const file of graderFiles) {
            const path = join(graders, file);
            if (typeof frontmatter(path).type !== "string") {
                errors.push(`${path}: type is required`);
            }
        }
    }
}

const { version } = readJson("package.json");
const marketplace = readJson(".claude-plugin/marketplace.json") ?? {};
const listed = new Set();

if (!marketplace.name || !marketplace.owner?.name) {
    errors.push(
        ".claude-plugin/marketplace.json: name and owner.name are required",
    );
}

for (const entry of marketplace.plugins ?? []) {
    const where = `.claude-plugin/marketplace.json: plugin "${entry.name}"`;
    if (typeof entry.source !== "string" || !entry.source.startsWith("./")) {
        errors.push(`${where}: source must be a path starting with ./`);
        continue;
    }

    if (entry.version !== undefined) {
        errors.push(`${where}: set the version in plugin.json only`);
    }

    const dir = entry.source.slice(2);
    listed.add(dir);
    const manifest = join(dir, ".claude-plugin", "plugin.json");
    if (!existsSync(manifest)) {
        errors.push(`${where}: ${manifest} does not exist`);
        continue;
    }

    const plugin = readJson(manifest) ?? {};
    if (plugin.name !== entry.name) {
        errors.push(`${manifest}: name must be "${entry.name}"`);
    }

    if (plugin.version !== version) {
        errors.push(
            `${manifest}: version must be ${version}, the packages' version`,
        );
    }

    for (const skill of subdirs(join(dir, "skills"))) {
        checkSkill(join(dir, "skills"), skill);
    }

    checkAgents(join(dir, "agents"));
    checkEvals(join(dir, "evals"));
}

for (const dir of subdirs("plugins")) {
    if (!listed.has(join("plugins", dir))) {
        errors.push(
            `plugins/${dir}: not listed in .claude-plugin/marketplace.json`,
        );
    }
}

// Contributor skills and agents, loaded when the repository is opened.
for (const skill of subdirs(".claude/skills")) {
    checkSkill(".claude/skills", skill);
}

checkAgents(".claude/agents");

if (errors.length > 0) {
    for (const error of errors) {
        console.error(`✗ ${error}`);
    }

    process.exit(1);
}

console.log("✓ marketplace, skills and agents are valid");
