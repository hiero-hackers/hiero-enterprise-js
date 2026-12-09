# hiero plugin

Skills that teach an AI coding agent how a Hiero network works, independent of any SDK or library. They ship the guides in [`docs/hiero/`](../../docs/hiero/index.md), published at https://hiero-hackers.github.io/hiero-enterprise-js/hiero/. The [root README](../../README.md#skills-and-agents) has the install commands. For building with `@hiero-hackers/enterprise-core` and `enterprise-mirror`, install the [`enterprise`](../enterprise/README.md) plugin as well.

## Skills

| Skill | Use it to |
|---|---|
| [`hiero-networks`](skills/hiero-networks/SKILL.md) | Pick mainnet, testnet, previewnet or Solo, with its endpoints, chain ID, faucet and resets |
| [`hiero-accounts`](skills/hiero-accounts/SKILL.md) | Accounts, key types, aliases and EVM addresses, hollow accounts, signing and `INVALID_SIGNATURE` |
| [`hiero-transactions`](skills/hiero-transactions/SKILL.md) | The transaction lifecycle, receipts, limits, scheduling, fees and status codes |
| [`hiero-tokens`](skills/hiero-tokens/SKILL.md) | Token Service: token types, keys, associations, NFTs, custom fees, airdrops |
| [`hiero-topics`](skills/hiero-topics/SKILL.md) | Consensus Service: topics, keys, messages and chunking, ordering, topic fees |
| [`hiero-mirror-node`](skills/hiero-mirror-node/SKILL.md) | The mirror node REST API: query conventions, pagination, lag, encodings, errors |
| [`hiero-solo`](skills/hiero-solo/SKILL.md) | Run a local network with Solo |
| [`hiero-cli`](skills/hiero-cli/SKILL.md) | The `hcli` command line, copied from [hiero-cli](https://github.com/hiero-ledger/hiero-cli) at the tag in [`vendor.json`](vendor.json) |
| [`hedera-mcp`](skills/hedera-mcp/SKILL.md) | The Hedera hosted Testnet MCP server |
| [`build-hiero-sdk`](skills/build-hiero-sdk/SKILL.md) | Build or extend a Hiero SDK |
| [`hiero-info`](skills/hiero-info/SKILL.md), [`hedera-info`](skills/hedera-info/SKILL.md) | Background on the Hiero project and the Hedera network |

Claude Code loads a skill when your request matches its description, or when you call it as `/hiero:<skill>`.

The plugin also registers the `hedera-docs` MCP server (https://docs.hedera.com/mcp), so an agent can check details against the Hedera documentation.

## Credits

Several skills and guides are adapted from [hiero-agentic-support](https://github.com/hiero-ledger/hiero-agentic-support), and `hiero-cli` is copied from [hiero-cli](https://github.com/hiero-ledger/hiero-cli). Both are Apache-2.0; see [NOTICE](../../NOTICE).

## Versions

The plugin is versioned with the packages, like `enterprise`, so both plugins in the marketplace move together.
