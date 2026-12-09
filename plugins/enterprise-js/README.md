# enterprise-js plugin

Skills and agents that teach an AI coding agent to build on Hiero networks with [`@hiero-hackers/enterprise-core`](../../packages/core/README.md) and [`@hiero-hackers/enterprise-mirror`](../../packages/mirror/README.md). The [root README](../../README.md#skills-and-agents) has the install commands.

## Skills

| Skill | Use it to |
|---|---|
| [`enterprise-js-quickstart`](skills/enterprise-js-quickstart/SKILL.md) | Pick a package, install it, configure a `HieroContext`, and send or read a first transaction |
| [`enterprise-core-setup`](skills/enterprise-core-setup/SKILL.md) | Set up core for where the code runs (Node.js, browsers, React Native, Next.js): config, keys, signing, errors, listeners, troubleshooting |
| [`enterprise-topics`](skills/enterprise-topics/SKILL.md) | The Consensus Service with `TopicService` and the mirror `TopicRepository`: topics and keys, messages and chunking, fees, subscriptions, past messages |
| [`enterprise-mirror-read`](skills/enterprise-mirror-read/SKILL.md) | Read the mirror node with enterprise-mirror: which repository answers which question, pagination, exact amounts, timestamps, errors, new entities |

Claude Code loads a skill when your request matches its description, or when you call it as `/enterprise-js:<skill>`.

## Agents

None yet.

## Versions

The plugin's version in [`.claude-plugin/plugin.json`](.claude-plugin/plugin.json) is the packages' version, and each release describes the API of the packages it ships with. [CONTRIBUTING.md](../../CONTRIBUTING.md#skills-and-agents) covers writing a skill and running the evals.
