# Contributing to Hiero Enterprise JS

Thank you for your interest in contributing to Hiero Enterprise JS!

We appreciate your interest in helping us and the rest of our community. We welcome bug reports, feature requests, and code contributions.

**Jump To:**

- [Bug Reports](#bug-reports)
- [Feature Requests](#feature-requests)
- [Code Contributions](#code-contributions)

## Bug Reports

Bug reports are accepted through the [Issues][issues] page.

The [bug][label-bug] label is used to track bugs.

### Before Submitting a Bug Report

Before submitting a bug report, please do the following:

1. Do a search through the existing issues to make sure it has not already been reported. If you find that the bug has already been raised, please give it a +1 to help us to decide which issues we prioritise.

2. If possible, upgrade to the latest release of the library. It's possible the bug has already been fixed in the latest version.

If you have completed these steps and you need to submit a bug report, please read the guidelines below.

### Submitting a Bug Report

Please ensure that your bug report contains the following:

- A short, descriptive title. Other community members should be able to understand the nature of the issue by reading this title.
- A succinct, detailed description of the problem you're experiencing. This should include:
    - Expected behaviour of the library and the actual behaviour exhibited.
    - Any details of your application development environment that may be relevant (Node.js version, framework, network).
    - If applicable, the exception stack-trace.
    - If you are able to create one, include a [Minimal Working Example][mwe] that reproduces the issue.
- [Markdown][markdown] formatting as appropriate to make the report easier to read; for example use code blocks when pasting a code snippet or exception stack-trace.

## Requirements

- `pnpm` (latest) — https://pnpm.io
- `node` (≥22) — https://nodejs.org

## Building the Library

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run unit tests (no network needed)
pnpm test:unit

# Lint (ESLint with type-aware rules); `pnpm lint:fix` auto-fixes
pnpm lint

# Check formatting (CI runs this); `pnpm format` rewrites files
pnpm format:check

# Build the API reference into docs/api (CI fails on any TypeDoc warning)
pnpm docs
```

Once building and testing pass, see the [samples](samples/README.md) for
runnable examples of each package (Express/Fastify/NestJS apps using
core + mirror directly, plus a mirror-node example gallery that needs no
credentials).

## Installing the published packages

Releases are published to the **GitHub Packages npm registry**, not
npmjs.org. GitHub Packages requires authentication even for public
packages, so consumers need two lines of `.npmrc` and a token with
`read:packages`:

```ini
# .npmrc (consumer project root)
@hiero-hackers:registry=https://npm.pkg.github.com/
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

```bash
npm install @hiero-hackers/enterprise-mirror
```

- **CI** — use a repo/org secret holding a token with `read:packages`,
  exported as `NODE_AUTH_TOKEN` in the workflow environment.
- **Local development** — create a classic personal access token with the
  `read:packages` scope and export it as `NODE_AUTH_TOKEN` (or put it in
  your user-level `~/.npmrc`; never commit a token).
- **This monorepo's own workspaces** are unaffected — `workspace:*`
  dependencies resolve locally and never hit the registry.

Publishing happens only in CI (`.github/workflows/release.yml`), on a
version tag, using the workflow's own `GITHUB_TOKEN` — there is no
publish token to manage. Once the publish succeeds the same workflow cuts
a [GitHub Release](https://github.com/hiero-hackers/hiero-enterprise-js/releases)
for the tag, so the Releases tab always mirrors what is on the registry.

### Test quick reference

| What it proves                             | Command                                                                                                                             | Network needed                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| All packages' unit tests                   | `pnpm test:unit`                                                                                                                    | none                                        |
| Mirror unit tests + spec-coverage tripwire | `pnpm --filter @hiero-hackers/enterprise-mirror test`                                                                                       | none                                        |
| Mirror unit tests with coverage gates      | `pnpm --filter @hiero-hackers/enterprise-mirror run test:unit:coverage`                                                                     | none                                        |
| Core SDK end-to-end                        | `pnpm --filter @hiero-hackers/enterprise-core run test:integration`                                                                         | local Solo                                  |
| Mirror write→read round-trips              | `pnpm --filter @hiero-hackers/enterprise-mirror run test:integration`                                                                       | local Solo (self-skips without credentials) |
| Live behavior of every mirror query        | `pnpm --filter @hiero-hackers/examples examples mirror` (also weekly via [`mainnet-smoke`](.github/workflows/mainnet-smoke.yml)) | public mainnet (read-only, keyless)         |
| Upstream OpenAPI spec drift                | weekly [`spec-drift`](.github/workflows/spec-drift.yml) workflow, or `gh workflow run spec-drift.yml`                               | GitHub                                      |
| Response-field completeness                | `node spec/diff-response-fields.mjs` from `packages/mirror` (also a CI step)                                                        | none                                        |
| Packed tarballs work in Node ESM, CJS and a browser bundle | `node test/packed/run.mjs` (packs, so it builds first; also in CI on Node 24, plus a non-blocking Node 18 run, against Solo) | public mainnet mirror; local Solo to also submit a topic message (`HIERO_*` variables set) |
| Core and mirror bundle for browsers and React Native | `node scripts/check-browser-bundle.mjs` after `pnpm run build` (also a CI step; ESLint bans `Buffer`, `process` and Node imports in their `src`) | none |

CI runs the first five automatically (Solo is provisioned in the workflow);
the examples run there against Solo too, with the mainnet-dependent mirror
tours skipped via `EXAMPLES_SKIP=mirror/`.

CI splits these into two jobs. "Build and Test" runs everything that needs no
network (lint, format, build, unit tests, bundle and type checks).
"Integration" starts Solo and runs the rest once that passes. A pull request
that changes only `packages/mirror/`, the Claude Code plugins (`plugins/`,
`.claude-plugin/`, `.claude/`) or Markdown files skips "Integration" and the
TCK; pushes to `main` run everything.

### TCK (Technical Compatibility Kit)

The [`tck/`](tck) adapter lets the shared [Hiero SDK TCK](https://github.com/hiero-ledger/hiero-sdk-tck) drive `enterprise-core`, so its options, validation and errors are checked against the spec. The [`TCK`](.github/workflows/tck.yml) workflow runs it, one `TCK <folder>` job per service folder, on every pull request that touches more than `packages/mirror/`, the Claude Code plugins or Markdown, on every push to `main` and on demand. [`tck/README.md`](tck/README.md) covers running it locally.

A failing `TCK <folder>` job means a test failed that [`tck/known-differences.json`](tck/known-differences.json) doesn't list, or a listed test no longer fails. Open the job summary: "Failed but not in" lists the unexpected failures and "didn't fail; remove them" lists the stale entries. For the details, download the mochawesome report uploaded as `tck-report-<folder>`; the adapter's log is printed in the job's last step.

Fix an unexpected failure in core or the adapter. Add a test to `known-differences.json`, under its folder with a reason, only when core rejects or answers it differently on purpose. A listed test that starts passing must be removed in the same pull request. Tests the adapter can't express are skipped rather than failed; [`tck/README.md`](tck/README.md#skipped-tests) lists why.

To bump the TCK, pin the full commit SHA of a [hiero-sdk-tck release](https://github.com/hiero-ledger/hiero-sdk-tck/releases) tag in the `hiero-ledger/hiero-sdk-tck` step of `tck.yml` and name the tag in the comment after it. The commit pins the suite and the action together. Update the version in `tck/README.md` too, then check the new run for failures to fix or list.

### Running Integration Tests

Integration tests live under [`packages/core/test/integration/`](packages/core/test/integration) and exercise the SDK end-to-end against a live consensus + mirror node. They are designed to run against a local [Solo](https://solo.hiero.org) network.

1. **Bring up a Solo network locally** by following the [Solo quickstart](https://solo.hiero.org/docs/simple-solo-setup/quickstart/) (requires Docker, 12+ GB RAM, and a local Kubernetes cluster — Kind / Minikube / similar).

2. **Copy the env template:**

    ```bash
    cp packages/core/test/.env.example packages/core/test/.env
    ```

    The defaults point at the Solo genesis treasury (`0.0.2`) and the standard Solo node + mirror ports, so no edits are needed for the common case. The test runner auto-loads `packages/core/test/.env` via [`test/utils/setup-env.ts`](packages/core/test/utils/setup-env.ts).

3. **Run the integration suite:**

    ```bash
    pnpm run test:integration

    # or with a coverage report (lcov + text summary written to
    # packages/core/coverage/integration/)
    pnpm run test:integration:coverage
    ```

**Using a custom operator instead of the genesis treasury** — create a fresh account on the Solo deployment, then swap `HIERO_OPERATOR_ID` / `HIERO_OPERATOR_KEY` / `HIERO_OPERATOR_KEY_TYPE` in `.env` for the values Solo prints:

```bash
# ED25519 operator (default)
solo ledger account create --deployment solo-deployment --hbar-amount 100 --private-key --dev

# ECDSA operator — also set HIERO_OPERATOR_KEY_TYPE=ecdsa in .env
solo ledger account create --deployment solo-deployment --hbar-amount 100 --generate-ecdsa-key --private-key --dev
```

Coverage thresholds (80% statements / 70% branches / 80% functions / 80% lines) are enforced by the unit run only; the integration run emits coverage without gating.

### Mirror round-trip tests

The mirror package has its own integration suite,
[`packages/mirror/test/integration/`](packages/mirror/test/integration), which
round-trips entities end-to-end: core _writes_ a topic/token on the network,
the mirror repositories _read_ it back from the mirror node. This is the layer
that catches mirror node response-shape drift — CI runs it against Solo's
mirror node right after the core integration tests, using the same
environment variables:

```bash
pnpm --filter @hiero-hackers/enterprise-mirror run test:integration
```

The suite auto-loads the same `packages/core/test/.env` described above, so
one Solo env file drives both integration suites. Without credentials (no
`.env` and nothing in the shell) it skips itself — `5 skipped` is the
expected local output, not a failure — so plain `pnpm test` runs are
unaffected.

No Solo? The round-trips also work against **testnet** with a funded
[testnet account](https://portal.hedera.com):

```bash
HIERO_NETWORK=testnet \
HIERO_OPERATOR_ID=0.0.xxxx \
HIERO_OPERATOR_KEY=... \
HIERO_OPERATOR_KEY_TYPE=ECDSA \
HIERO_MIRROR_NODE_URL=https://testnet.mirrornode.hedera.com \
pnpm --filter @hiero-hackers/enterprise-mirror run test:integration
```

### Mirror spec coverage & drift

`@hiero-hackers/enterprise-mirror` claims **complete** coverage of the mirror node
REST API, and that claim is enforced rather than aspirational:

- The official OpenAPI spec is vendored at
  [`packages/mirror/spec/openapi.yml`](packages/mirror/spec) (upstream commit
  pinned in `spec/SNAPSHOT`).
- [`spec-coverage.test.ts`](packages/mirror/test/unit/spec-coverage.test.ts)
  diffs every operation and query parameter against the coverage manifest in
  both directions on every build.
- The weekly [`spec-drift`](.github/workflows/spec-drift.yml) workflow diffs
  the snapshot against upstream `main` and opens an issue when the API grows.

### Adding a mirror endpoint

The package is deliberately layered — raw wire type → converter → client
method → repository method — so each concern is testable in isolation.
Adding an endpoint touches one spot in each layer, in this order:

1. **Raw type** in [`src/types/mirror-node.ts`](packages/mirror/src/types/mirror-node.ts) —
   the snake_case shape the API sends (keep it in this file; the field-diff
   tool parses it).
2. **Public type** in the matching `src/types/*.ts` — the camelCase shape
   consumers see. Export both from [`src/types/index.ts`](packages/mirror/src/types/index.ts).
3. **Converter** in [`src/utils/MirrorNodeConverters.ts`](packages/mirror/src/utils/MirrorNodeConverters.ts)
   mapping raw → public. Single-object endpoints also get a **validator**
   in [`src/utils/MirrorNodeValidators.ts`](packages/mirror/src/utils/MirrorNodeValidators.ts).
4. **Query type** in [`src/types/query.ts`](packages/mirror/src/types/query.ts)
   for any filters (reuse `RangeFilter` / `EntityIdFilter` / `TimestampFilter`).
5. **Client method** in the matching `// ───` section of
   [`src/client/MirrorNodeClient.ts`](packages/mirror/src/client/MirrorNodeClient.ts) —
   wrap every path parameter in `segment(...)`, and go through
   `this.request(...)`, never `fetch` directly: rate limiting, retries,
   observer telemetry (#145), and response parsing all assume that single
   transport choke point (a guard test enforces it).
6. **Repository method** in the matching `src/repositories/*.ts` (a thin
   delegator). A brand-new repository also goes in
   [`repositories/factory.ts`](packages/mirror/src/repositories/factory.ts) —
   from there it flows into every adapter automatically.
7. **Mock** entry in [`test/utils/mock-mirror-node.ts`](packages/mirror/test/utils/mock-mirror-node.ts)
   (the mapped type makes a missing method a compile error).
8. **Tests**: a URL-exactness + conversion case, a repository-forwarding
   case, and — for a new endpoint or parameter — an update to
   [`test/spec/coverage-manifest.ts`](packages/mirror/test/spec/coverage-manifest.ts).

Then `pnpm --filter @hiero-hackers/enterprise-mirror test` — the spec-coverage and
field-diff checks tell you immediately if a layer was missed. The refresh
runbook for the vendored spec itself lives in
[`packages/mirror/spec/README.md`](packages/mirror/spec/README.md).

## Naming & Structure Conventions

These are not machine-checked; reviewers look for them in pull requests.

| Thing | Convention | Example |
| --- | --- | --- |
| Class-bearing source file | PascalCase, named after the class | `MirrorNodeClient.ts` |
| Function-only / type module | lowercase, in a domain directory | `config.ts`, `types/account.ts` |
| Cross-domain function modules | `src/utils/` (PascalCase modules) | `utils/MirrorNodeConverters.ts` |
| Source directory | every multi-file dir has an `index.ts` barrel; the root index exports via barrels only | `repositories/index.ts` |
| Unit test | `*.test.ts`, mirrors `src/` path, named after the implementation file | `test/unit/utils/Units.test.ts` |
| Large-surface unit tests | facet suffix on the implementation name | `MirrorNodeClient.pagination.test.ts` |
| Cross-cutting unit suites | `test/unit/` root, descriptive kebab name | `spec-coverage.test.ts` |
| Integration test | `*.spec.ts`, grouped by feature domain | `test/integration/account/…` |
| Cross-domain integration flows | `test/integration/` root | `key-types.spec.ts` |
| Sample directory / package | `<thing>-sample` / `hiero-<thing>-sample`, version `1.0.0` | `express-sample` |
| Shared types | in `src/types/`, exported via the `types/index.ts` barrel | `types/page.ts` |
| Companion types (one class's options) | stay in the class's file; named type re-exports use `export type` | `export type { MirrorNodeClientOptions }` |


## Verifying the Published Type Surface

The `.d.ts` / `.d.cts` files under each package's `dist/` are generated,
and their correctness is a chain — each link has a one-command local
check (all from the repo root; CI runs every one of these on push):

| Claim | Check | Pass looks like |
|---|---|---|
| Source types compile (strict) | `pnpm --filter @hiero-hackers/enterprise-mirror exec tsc --noEmit` | no output |
| Packed `exports` serve matching JS + declarations in every consumer mode | `cd packages/mirror && npx @arethetypeswrong/cli --pack` | all 🟢, "No problems found" |
| Wire types match the mirror node OpenAPI spec, field by field | `cd packages/mirror && node spec/diff-response-fields.mjs` | exit 0 |
| Converters behave, not just typecheck | `pnpm --filter @hiero-hackers/enterprise-mirror test` | all tests pass |
| Types survive real mainnet responses | `HIERO_MIRROR_NODE_URL=https://mainnet.mirrornode.hedera.com pnpm --filter @hiero-hackers/examples examples mirror` | live figures, no `undefined`/`NaN` |

The same applies to `core` — substitute the package name in the first
two commands. The samples typecheck against the **built** `dist`
declarations, so a full `pnpm run build` followed by per-package
`tsc --noEmit` re-validates the exact surface an npm consumer sees.

## Skills and agents

The repository is a [Claude Code plugin marketplace](https://code.claude.com/docs/en/plugins): [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) lists the plugins under `plugins/`. Skills and agents live in one of two places, depending on who they are for:

| For | Where | Loaded |
|---|---|---|
| People building with the packages | `plugins/enterprise/`: `skills/<name>/SKILL.md`, `agents/<name>.md`, `evals/<case>/` | after installing the plugin (see the [README](README.md#skills-and-agents)) |
| Anyone building on a Hiero network, with any SDK | `plugins/hiero/`: `skills/<name>/SKILL.md` | after installing the plugin |
| Contributors to this repository | `.claude/skills/<name>/SKILL.md`, `.claude/agents/<name>.md` | when Claude Code opens the repository |

Nothing under `plugins/` is published to npm.

### Writing a skill

A skill is a directory with a `SKILL.md`, plus any `references/` files it links to. Its frontmatter needs:

- `name`: the directory name, lowercase words joined by hyphens, at most 64 characters.
- `description`: what the skill does and when to use it, at most 1024 characters. The agent reads only this to decide whether to load the skill, so name the tasks and terms a user would mention.

Write facts once, as a guide in [`docs/`](docs), which is also the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/). A skill ships the guides it needs: list them in its frontmatter as `metadata: { docs: [platforms.md, core/errors.md] }`, and `node scripts/sync-skill-docs.mjs` copies them into the skill's `references/`, where its `SKILL.md` links to them. A link to a guide the skill doesn't ship is rewritten to the guide's page on the docs site. Never edit a copy: edit the guide and run the script, and CI fails when a copy is out of date. The `SKILL.md` itself holds only what routes the agent: which guide to read when, and a short list of rules it must not get wrong. When an agent needs a fact no guide has, add it to a guide, not the skill. A pull request that changes an API a guide covers updates the guide.

Code in a guide is checked: every ` ```ts ` block in `docs/` and in each `SKILL.md` must compile on its own, as a module, against the built packages. Declare what a block uses but doesn't create, such as `declare const topics: TopicService;`, and put placeholders in strings. A block that can't compile alone opts out with `<!-- check-code: skip -->` on the line before its fence; keep that rare, so the docs can't drift from the API.

#### Guides for the `hiero` plugin

The `hiero` plugin's guides live in [`docs/hiero/`](docs/hiero/index.md) and describe the network, not these packages, so they follow extra rules:

- **Network facts, not library code.** Explain what the network does in terms of the HAPI protobuf types (`CryptoCreateTransactionBody`, `TokenAssociate`) and the mirror node REST API. A short example in any SDK is fine when it makes a point clearer; mark which SDK it is, and don't use enterprise-core or enterprise-mirror there.
- **Every number has a source.** Limits, fees, durations and defaults change between releases. Link the line they come from: a consensus node config or source file at a release tag, a protobuf, a HIP, the mirror node OpenAPI spec, or a docs.hedera.com page. Say which release you checked, for example "as of consensus node v0.79.4".
- **Say what is configurable.** Many limits are network properties (`ledger.*`, `tokens.*`, `consensus.*`) that a private network or Solo can change. Name the property.
- **The code wins.** When docs.hedera.com and the consensus node code disagree, follow the code and say so.
- **Lead with the mistake.** Each guide ends with the mistakes people make and the status code each one causes.
- **Don't copy text.** docs.hedera.com has no license, so use it for facts and link it, but write the guide in your own words. Text from Apache-2.0 projects can be adapted with credit in [NOTICE](NOTICE).

#### Skills copied from other projects

The `hiero-cli` skill is copied from [hiero-ledger/hiero-cli](https://github.com/hiero-ledger/hiero-cli/tree/main/skills) at the release tag in [`plugins/hiero/vendor.json`](plugins/hiero/vendor.json), because it describes that CLI's commands and must match the release users install. It has no `metadata.docs`, so the sync script leaves it alone. Never edit it by hand: move it to another release with `node scripts/vendor-skills.mjs <tag>`. CI runs it with `--check`.

`npx skills add` also finds `.claude/skills`, so give contributor skills `metadata: { internal: true }` to keep them out of users' installs.

An agent file needs a `name` (lowercase words joined by hyphens) and a `description`; see [subagents](https://code.claude.com/docs/en/sub-agents) for the optional fields.

### Checking and trying it

```bash
# Marketplace entries, plugin versions and every skill's and agent's frontmatter (a CI step)
node scripts/check-plugins.mjs

# Copy the docs/ guides into the skills that list them (CI runs it with --check)
node scripts/sync-skill-docs.mjs

# Check the hiero-cli skill matches its release (a CI step; set GITHUB_TOKEN to avoid rate limits)
node scripts/vendor-skills.mjs --check

# Type-check the TypeScript blocks in docs/ and the skills (a CI step; build first)
pnpm run build && node scripts/check-docs-code.mjs

# Claude Code's own checks, warnings included
claude plugin validate --strict .
claude plugin validate --strict plugins/enterprise
claude plugin validate --strict plugins/hiero

# Load a plugin from your checkout for one session, without installing it
claude --plugin-dir plugins/enterprise
```

To try the install as a user would, push your branch and add the marketplace from it: `/plugin marketplace add <you>/hiero-enterprise-js#<branch>`, then `/plugin install enterprise@hiero-enterprise-js`. Remove it afterwards with `/plugin marketplace remove hiero-enterprise-js`.

### Evals

Evals check that the agent loads a skill when it should and does the task right with it. They use [`claude plugin eval`](https://code.claude.com/docs/en/plugin-evals): each case is a directory under `plugins/<plugin>/evals/` with a `prompt.md` (the task, with `max_turns`, `allowed_tools` and other settings in its frontmatter) and one or more `graders/*.md`. Useful grader types:

- `tool_used` with `tool: Skill` and an `input_match` on the skill name: the skill was loaded.
- `regex` on the reply: an exact import or call is there. It can also read a file the agent wrote (`target: { source: file, path: … }`), but then the case needs `Write` in `allowed_tools` and the run `--allow-tools Write`, so prefer asking for the code in the reply.
- `llm` with criteria in the body: a judge model checks the reply.

[`quickstart-topic`](plugins/enterprise/evals/quickstart-topic) is a complete case, and [`near-miss-ethereum`](plugins/hiero/evals/near-miss-ethereum) checks that no skill loads when it shouldn't. Run the suite, or one case, from the plugin directory:

```bash
cd plugins/enterprise
claude plugin eval .                            # every case
claude plugin eval . --case quickstart-topic    # one case (a glob; repeating --case keeps only the last)
claude plugin eval . --tag core-setup          # cases with a tag
claude plugin eval . -j 4                       # four runs at a time
```

The `hiero` plugin's cases are in [`plugins/hiero/evals/`](plugins/hiero/evals), tagged with the skill they test, and run the same way from `plugins/hiero`.

Each case runs three times with the plugin and three times without, and reports both scores; a skill earns its place when the first is clearly higher. The runs use your own Claude account, so they cost tokens and are not part of CI. Results land in `evals/results/`, which git ignores. A new skill comes with at least one case.

### Versions

Both plugins are versioned in lockstep with the packages: the `version` in each `plugins/*/.claude-plugin/plugin.json` equals the root `package.json` version, `scripts/check-plugins.mjs` fails otherwise, and the release PR bumps it (see [RELEASE.md](RELEASE.md)). Claude Code compares this version to decide whether an installed plugin has an update, so skill changes reach users with the next release, together with the API they describe. Don't set a version in `marketplace.json`.

## Feature Requests

Feature requests are also submitted through the [Issues][issues] page.

As with Bug Reports, please do a search of the open requests first before submitting a new one to avoid duplicates. If you do find a feature request that represents your suggestion, please give it a +1.

**NOTE:** If you intend to implement this feature, please submit the feature request _before_ working on any code changes. This will allow maintainers to assess the idea, discuss the design with you and ensure that it makes sense to include such a feature in the library.

Feature requests are labeled as [enhancements][label-enhancement].

### Submitting a Feature Request

Open an [issue][issues] with the following:

- A short, descriptive title. Other community members should be able to understand the nature of the issue by reading this title.
- A detailed description of the proposed feature. Explain why you believe it should be added to the library. Illustrative example code may also be provided to help explain how the feature should work.
- [Markdown][markdown] formatting as appropriate to make the request easier to read.
- If you plan to implement this feature yourself, please let us know that you'd like the issue to be assigned to you.

## Code Contributions

Code contributions are handled using [Pull Requests][pull-requests]. Please keep the following in mind when considering a code contribution:

- The library is released under the [Apache 2.0 License][license].

    Any code you submit will be released under this license.

- For anything other than small or quick changes, you should always start by reviewing the [Issues][issues] page to ensure that nobody else is already working on the same issue.

    If you're working on a bug fix, check to see whether the bug has already been reported. If it has but no one is assigned to it, ask one of the maintainers to assign it to you before beginning work. If you're confident the bug hasn't been reported yet, create a new [Bug Report](#bug-reports) and ask us to assign it to you.

    If you are thinking about adding entirely new functionality, open a [Feature Request](#feature-requests) to ask for feedback first before beginning work; this is to ensure that nobody else is already working on the feature and to confirm that it makes sense for such functionality to be included in the library.

- All code contributions must be accompanied with new or modified tests that verify that the code works as expected; i.e. that the issue has been fixed or that the functionality works as intended.

### Difficulty Levels

Issues ready to pick up carry the `approved` label and one difficulty label. Each level has an issue template in [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE) that states the expected time and prerequisites:

| Label                                           | Time  | Prerequisites                                        |
| ----------------------------------------------- | ----- | ---------------------------------------------------- |
| [good first issue][label-good-first-issue]      | ~4h   | none                                                 |
| [skill: beginner][label-skill-beginner]         | ~8h   | about one completed good first issue                 |
| [skill: intermediate][label-skill-intermediate] | ~25h  | comfortable with both packages and their conventions |
| [skill: advanced][label-skill-advanced]         | ~30h+ | deep context on core, mirror and the Hiero SDK       |

Comment on the issue to ask a maintainer to assign it to you before you start.

### Coding Standards

- **TypeScript** — strict mode, no implicit `any`
- **ESLint** — `typescript-eslint` recommended rules with Prettier integration
- **Prettier** — enforced formatting (double quotes, 4-space indent, trailing commas, 80-char width), checked in CI by `pnpm format:check`
- **Naming** — `PascalCase` for classes/interfaces, `camelCase` for functions/variables
- **Imports** — use `import type` for type-only imports
- **Tests** — use [Vitest](https://vitest.dev/); aim for coverage of all public API methods

### Changelog

[`CHANGELOG.md`](./CHANGELOG.md) records only changes to `@hiero-hackers/enterprise-core` and `@hiero-hackers/enterprise-mirror` that their users would notice. If your PR has one, add an entry under `Unreleased` in the same PR:

- Use the matching section: `Added` (new API), `Changed` (behaviour changes; breaking or surprising ones start with **Behavior change:**), `Deprecated`, `Removed`, `Fixed` or `Security`.
- Say what changed from the user's side and name the actual APIs. For a fix, say what was wrong before with a concrete case. Cover who is affected, migration steps and changed defaults.
- Name the package it applies to, for example "Applies to `@hiero-hackers/enterprise-mirror`."
- End with inline links to the issue and the PR: `[#123](https://github.com/hiero-hackers/hiero-enterprise-js/issues/123) [#130](https://github.com/hiero-hackers/hiero-enterprise-js/pull/130)`.

Docs, the Claude Code plugin and its skills, tests, CI, tooling and dependency bumps don't get an entry.

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <description>

feat:     New feature
fix:      Bug fix
docs:     Documentation
chore:    Maintenance (deps, CI, config)
refactor: Code restructuring
test:     Adding/updating tests
```

### DCO Sign-Off

This project uses the [Developer Certificate of Origin (DCO)](https://developercertificate.org/) to certify that contributors have the right to submit their code.

**Every commit must include a `Signed-off-by` trailer** with your real name and email:

```
Signed-off-by: Jane Doe <jane@example.com>
```

Add it automatically with the `-s` flag:

```bash
git commit -s -m "feat: add scheduled transaction support"
```

If you forgot to sign off, amend the last commit:

```bash
git commit --amend -s --no-edit
```

### GPG Signed Commits

We recommend that all commits are GPG-signed. Follow GitHub's guide to [sign commits with GPG](https://docs.github.com/en/authentication/managing-commit-signature-verification).

```bash
# Enable auto-signing
git config commit.gpgsign true
```

### Pull Request Readiness

Before submitting your pull request, refer to the pull request readiness checklist below:

- [ ] Includes tests to exercise the new behaviour
- [ ] Code is documented, especially public and user-facing constructs
- [ ] Local run of `pnpm run build` succeeds
- [ ] Linting passes: `pnpm run lint`
- [ ] Formatting passes: `pnpm run format:check`
- [ ] Unit tests pass: `pnpm run test:unit`
- [ ] Git commit message is detailed and includes context behind the change
- [ ] Commits are signed off (`git commit -s`) and GPG-signed
- [ ] If the change is related to an existing Bug Report or Feature Request, please include its issue number
- [ ] The pull request has an assignee: the person responsible for it. CI fails a pull request without one. If you can't assign yourself from a fork, a maintainer will.

To contribute, please fork the GitHub repository and submit a pull request to the `main` branch.

### Getting Your Pull Request Merged

All Pull Requests must be approved by at least one maintainer before it can be merged. Maintainers only have limited bandwidth to review Pull Requests so it's not unusual for a Pull Request to go unreviewed for a few days, especially if it's a large or complex one.

[license]: ./LICENSE
[mwe]: https://en.wikipedia.org/wiki/Minimal_Working_Example
[markdown]: https://guides.github.com/features/mastering-markdown/
[issues]: ../../issues
[pull-requests]: ../../pulls
[label-bug]: ../../labels/bug
[label-enhancement]: ../../labels/enhancement
[label-good-first-issue]: ../../labels/good%20first%20issue
[label-skill-beginner]: ../../labels/skill%3A%20beginner
[label-skill-intermediate]: ../../labels/skill%3A%20intermediate
[label-skill-advanced]: ../../labels/skill%3A%20advanced
