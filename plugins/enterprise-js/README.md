# enterprise-js plugin

Skills and agents that teach an AI coding agent to build on Hiero networks with [`@hiero-hackers/enterprise-core`](../../packages/core/README.md) and [`@hiero-hackers/enterprise-mirror`](../../packages/mirror/README.md). The [root README](../../README.md#skills-and-agents) has the install commands.

## Skills

| Skill | Use it to |
|---|---|
| [`enterprise-js-quickstart`](skills/enterprise-js-quickstart/SKILL.md) | Pick a package, install it, configure a `HieroContext`, and send or read a first transaction |
| [`enterprise-core-setup`](skills/enterprise-core-setup/SKILL.md) | Configure a `HieroContext` for any network, including local Solo; sign with other keys or without a private key; handle `HieroError`s; log with listeners; troubleshoot real errors |
| [`enterprise-js-platforms`](skills/enterprise-js-platforms/SKILL.md) | Use the packages correctly on Node.js, in browsers, in React Native and Expo, and in Next.js: which package on which side, where keys may live, signing through a wallet, local networks |

Claude Code loads a skill when your request matches its description, or when you call it as `/enterprise-js:<skill>`.

## Agents

None yet.

## Versions

The plugin's version in [`.claude-plugin/plugin.json`](.claude-plugin/plugin.json) is the packages' version, and each release describes the API of the packages it ships with. [CONTRIBUTING.md](../../CONTRIBUTING.md#skills-and-agents) covers writing a skill and running the evals.
