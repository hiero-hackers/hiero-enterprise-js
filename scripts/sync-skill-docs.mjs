/**
 * Copy the guides in docs/ into the plugin skills that ship them, so the docs
 * site and the skills say the same thing.
 *
 *   node scripts/sync-skill-docs.mjs           # write the copies
 *   node scripts/sync-skill-docs.mjs --check   # fail if a copy is out of date
 *
 * A skill lists its guides in its SKILL.md frontmatter, as paths under docs/:
 *
 *   metadata:
 *     docs: [platforms.md, core/configuration.md]
 *
 * Each one is copied to the skill's references/ under the same path, so links
 * between the guides keep working. Other files in references/ are removed.
 */
/* eslint-disable security/detect-non-literal-fs-filename -- every path is under the repository, from a directory listing or a skill's frontmatter */
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { parse } from "yaml";

const check = process.argv.includes("--check");
const problems = [];

function listFiles(dir) {
    if (!existsSync(dir)) {
        return [];
    }

    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)));
}

function docsOf(skillFile) {
    const match = /^---\n([\s\S]*?)\n---\n/.exec(
        readFileSync(skillFile, "utf8"),
    );

    return match ? (parse(match[1])?.metadata?.docs ?? []) : [];
}

function header(path) {
    return `<!-- Copied from docs/${path} by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->\n\n`;
}

for (const plugin of readdirSync("plugins")) {
    const skillsDir = join("plugins", plugin, "skills");
    if (!existsSync(skillsDir)) {
        continue;
    }

    for (const skill of readdirSync(skillsDir)) {
        const skillFile = join(skillsDir, skill, "SKILL.md");
        if (!existsSync(skillFile)) {
            continue;
        }

        const docs = docsOf(skillFile);
        const refsDir = join(skillsDir, skill, "references");

        for (const path of docs) {
            const source = join("docs", path);
            if (!existsSync(source)) {
                problems.push(`${skillFile}: docs/${path} doesn't exist`);
                continue;
            }

            const target = join(refsDir, path);
            const content = header(path) + readFileSync(source, "utf8");
            const current = existsSync(target)
                ? readFileSync(target, "utf8")
                : undefined;
            if (current === content) {
                continue;
            }

            if (check) {
                problems.push(`${target} is out of date with ${source}`);
                continue;
            }

            mkdirSync(dirname(target), { recursive: true });
            writeFileSync(target, content);
            console.log(`wrote ${target}`);
        }

        for (const file of listFiles(refsDir)) {
            if (docs.includes(file)) {
                continue;
            }

            if (check) {
                problems.push(
                    `${join(refsDir, file)} isn't in the skill's metadata.docs`,
                );
                continue;
            }

            rmSync(join(refsDir, file));
            console.log(`removed ${join(refsDir, file)}`);
        }
    }
}

if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    if (check) {
        console.error(
            "Run node scripts/sync-skill-docs.mjs to update the copies.",
        );
    }

    process.exit(1);
}

console.log("✓ skill references match docs/");
