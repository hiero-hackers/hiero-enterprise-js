/**
 * Copy skills from another project at a release tag, so they match the
 * release users install. plugins/hiero/vendor.json names the repository,
 * the tag and the skills.
 *
 *   node scripts/vendor-skills.mjs            # copy at the tag in vendor.json
 *   node scripts/vendor-skills.mjs v1.3.0     # move to another tag and copy
 *   node scripts/vendor-skills.mjs --check    # fail if a copy differs
 *
 * Each SKILL.md gets a line after its frontmatter saying where it came from,
 * and its name and description are written back as valid YAML: upstream
 * frontmatter can hold an unquoted colon that strict parsers reject.
 * Set GITHUB_TOKEN to avoid the API's rate limit for anonymous requests.
 */
/* eslint-disable security/detect-non-literal-fs-filename -- every path is under plugins/hiero, from vendor.json or a directory listing */
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { stringify } from "yaml";

const check = process.argv.includes("--check");
const tag = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
const PLUGIN = join("plugins", "hiero");
const CONFIG = join(PLUGIN, "vendor.json");
const config = JSON.parse(readFileSync(CONFIG, "utf8"));
if (tag) {
    config.ref = tag;
}

const { repo, ref, skills } = config;
const headers = process.env.GITHUB_TOKEN
    ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
    : {};
const problems = [];

async function get(url) {
    const response = await fetch(url, { headers });
    if (!response.ok) {
        throw new Error(`${url}: ${response.status} ${response.statusText}`);
    }

    return response;
}

function listFiles(dir) {
    if (!existsSync(dir)) {
        return [];
    }

    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)));
}

// Read `key: value` lines, where a value may continue on indented lines.
function looseFrontmatter(text) {
    const fields = new Map();
    let key;
    for (const line of text.split("\n")) {
        const field = /^([\w-]+):\s*(.*)$/.exec(line);
        if (field) {
            key = field[1];
            fields.set(key, field[2]);
        } else if (key && /^\s+\S/.test(line)) {
            fields.set(key, `${fields.get(key)} ${line.trim()}`);
        }
    }

    return fields;
}

function credit(skill, content) {
    const match = /^---\n([\s\S]*?)\n---\n/.exec(content);
    if (!match) {
        throw new Error(`skills/${skill}/SKILL.md upstream has no frontmatter`);
    }

    const fields = looseFrontmatter(match[1]);
    const name = fields.get("name");
    const description = fields.get("description");
    const frontmatter = stringify({ name, description }, { lineWidth: 0 });
    const line = `> Copied from [${repo}](https://github.com/${repo}/tree/${ref}/skills/${skill}) at ${ref} (Apache-2.0) by scripts/vendor-skills.mjs. Change it upstream, not here.\n`;

    return `---\n${frontmatter}---\n\n${line}${content.slice(match[0].length)}`;
}

const tree = await (
    await get(
        `https://api.github.com/repos/${repo}/git/trees/${ref}?recursive=1`,
    )
).json();

for (const skill of skills) {
    const prefix = `skills/${skill}/`;
    const dir = join(PLUGIN, "skills", skill);
    const upstream = tree.tree
        .filter((entry) => entry.type === "blob")
        .map((entry) => entry.path)
        .filter((path) => path.startsWith(prefix));
    if (upstream.length === 0) {
        problems.push(`${repo}@${ref} has no ${prefix}`);
        continue;
    }

    const wanted = new Set();
    for (const path of upstream) {
        const file = path.slice(prefix.length);
        wanted.add(file);
        let content = await (
            await get(
                `https://raw.githubusercontent.com/${repo}/${ref}/${path}`,
            )
        ).text();
        if (file === "SKILL.md") {
            content = credit(skill, content);
        }

        const target = join(dir, file);
        const current = existsSync(target)
            ? readFileSync(target, "utf8")
            : undefined;
        if (current === content) {
            continue;
        }

        if (check) {
            problems.push(`${target} differs from ${repo}@${ref}`);
            continue;
        }

        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, content);
        console.log(`wrote ${target}`);
    }

    for (const file of listFiles(dir)) {
        if (wanted.has(file)) {
            continue;
        }

        if (check) {
            problems.push(`${join(dir, file)} isn't in ${repo}@${ref}`);
            continue;
        }

        rmSync(join(dir, file));
        console.log(`removed ${join(dir, file)}`);
    }
}

if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    if (check) {
        console.error(
            "Run node scripts/vendor-skills.mjs to update the copies.",
        );
    }

    process.exit(1);
}

if (!check && tag) {
    writeFileSync(CONFIG, `${JSON.stringify(config, null, 4)}\n`);
}

console.log(`✓ vendored skills match ${repo}@${ref}`);
