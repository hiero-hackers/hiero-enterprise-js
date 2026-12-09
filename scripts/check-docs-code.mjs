/**
 * Type-check every TypeScript code block in the guides against the built
 * packages, so a renamed option or a changed result fails CI instead of
 * reaching users through the docs site and the plugin skills.
 *
 *   pnpm run build && node scripts/check-docs-code.mjs
 *
 * - Checks ```ts and ```typescript blocks in docs/ (the docs site, and the
 *   guides the skills ship) and in each plugin skill's SKILL.md. The copies in
 *   a skill's references/ are skipped: scripts/sync-skill-docs.mjs keeps them
 *   equal to docs/.
 * - Each block compiles alone, as a module. Declare what it uses but doesn't
 *   create, such as `declare const topics: TopicService;`.
 * - A block that can't compile alone opts out with `<!-- check-code: skip -->`
 *   on the line before its fence.
 */
/* eslint-disable security/detect-non-literal-fs-filename -- every path is under the repository, from a directory listing */
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";

// Inside samples/examples, which depends on both packages and the SDK, so
// imports resolve the way they do in a user's project.
const WORK_DIR = resolve("samples/examples/.docs-code");
const SKIP = "<!-- check-code: skip -->";

// Modules a guide imports that the samples don't install.
const AMBIENT_MODULES = ["server-only"];

for (const pkg of ["core", "mirror"]) {
    if (!existsSync(`packages/${pkg}/dist/index.d.ts`)) {
        console.error(
            `✗ packages/${pkg} isn't built: run pnpm run build first`,
        );
        process.exit(1);
    }
}

function markdownFiles() {
    const docs = readdirSync("docs", { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
        .map((entry) => join(entry.parentPath, entry.name))
        .filter((path) => !path.startsWith(join("docs", "api")));

    const skills = readdirSync("plugins").flatMap((plugin) => {
        const dir = join("plugins", plugin, "skills");

        return existsSync(dir)
            ? readdirSync(dir)
                  .map((skill) => join(dir, skill, "SKILL.md"))
                  .filter((path) => existsSync(path))
            : [];
    });

    return [...docs, ...skills].sort();
}

// Each ts block with the 1-based line of its first code line.
function codeBlocks(path) {
    const lines = readFileSync(path, "utf8").split("\n");
    const blocks = [];

    let start = -1;

    for (const [i, line] of lines.entries()) {
        if (start === -1) {
            if (/^```(ts|typescript)\s*$/.test(line)) {
                start = i;
            }

            continue;
        }

        if (line !== "```") {
            continue;
        }

        if (lines.at(start - 1)?.trim() !== SKIP) {
            blocks.push({
                line: start + 2,
                code: lines.slice(start + 1, i).join("\n"),
            });
        }

        start = -1;
    }

    return blocks;
}

rmSync(WORK_DIR, { recursive: true, force: true });
mkdirSync(WORK_DIR, { recursive: true });

const sources = new Map();
let count = 0;

for (const path of markdownFiles()) {
    for (const block of codeBlocks(path)) {
        const file = join(WORK_DIR, `block-${++count}.ts`);
        // A trailing export makes the block a module, so blocks don't share
        // names and top-level await works. It doesn't shift line numbers.
        writeFileSync(file, `${block.code}\nexport {};\n`);
        sources.set(file, { path, line: block.line });
    }
}

const ambient = join(WORK_DIR, "ambient.d.ts");
writeFileSync(
    ambient,
    AMBIENT_MODULES.map((name) => `declare module "${name}";`).join("\n"),
);

try {
    const program = ts.createProgram([...sources.keys(), ambient], {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
        types: ["node"],
        strict: true,
        skipLibCheck: true,
        noEmit: true,
    });

    const errors = ts.getPreEmitDiagnostics(program).map((diagnostic) => {
        const message = ts.flattenDiagnosticMessageText(
            diagnostic.messageText,
            "\n",
        );
        const source =
            diagnostic.file && sources.get(resolve(diagnostic.file.fileName));
        if (!source) {
            return { text: `error TS${diagnostic.code}: ${message}` };
        }

        const { line, character } =
            diagnostic.file.getLineAndCharacterOfPosition(
                diagnostic.start ?? 0,
            );

        return {
            path: source.path,
            line: source.line + line,
            column: character + 1,
            text: `error TS${diagnostic.code}: ${message}`,
        };
    });

    for (const error of errors) {
        if (!error.path) {
            console.error(`✗ ${error.text}`);
            continue;
        }

        console.error(
            `✗ ${error.path}:${error.line}:${error.column} ${error.text}`,
        );
        if (process.env.GITHUB_ACTIONS) {
            const text = error.text.replaceAll("\n", "%0A");
            console.log(
                `::error file=${error.path},line=${error.line},col=${error.column}::${text}`,
            );
        }
    }

    if (errors.length > 0) {
        process.exitCode = 1;
    } else {
        console.log(
            `✓ ${count} code blocks in ${new Set([...sources.values()].map((s) => s.path)).size} files type-check`,
        );
    }
} finally {
    rmSync(WORK_DIR, { recursive: true, force: true });
}
