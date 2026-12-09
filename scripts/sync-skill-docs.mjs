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
 * between shipped guides keep working; a link to a guide the skill doesn't
 * ship points to the docs site instead. Other files in references/ are
 * removed.
 *
 * A skill without metadata.docs is left alone: it is copied from another
 * project by scripts/vendor-skills.mjs.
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
import { dirname, join, posix, relative } from "node:path";
import { parse } from "yaml";

const check = process.argv.includes("--check");
const SITE = "https://hiero-hackers.github.io/hiero-enterprise-js/";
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

// Point a relative link to a guide the skill doesn't ship at its page on the
// docs site, where core/errors.md#codes is served as core/errors/#codes.
function rewriteLinks(path, content, docs) {
    return content.replace(
        // eslint-disable-next-line security/detect-unsafe-regex -- linear: no nested quantifiers
        /\]\(([\w./-]+\.md)(#[\w-]+)?\)/g,
        (link, target, anchor = "") => {
            const resolved = posix.normalize(
                posix.join(posix.dirname(path), target),
            );
            if (docs.includes(resolved)) {
                return link;
            }

            const page = resolved
                .replace(/(^|\/)index\.md$/, "$1")
                .replace(/\.md$/, "/");

            return `](${SITE}${page}${anchor})`;
        },
    );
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
        if (docs.length === 0) {
            continue;
        }

        const refsDir = join(skillsDir, skill, "references");

        for (const path of docs) {
            const source = join("docs", path);
            if (!existsSync(source)) {
                problems.push(`${skillFile}: docs/${path} doesn't exist`);
                continue;
            }

            const target = join(refsDir, path);
            const content =
                header(path) +
                rewriteLinks(path, readFileSync(source, "utf8"), docs);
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
