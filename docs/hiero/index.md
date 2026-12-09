# The Hiero network

How a Hiero network works, written for developers and for the coding agents that help them. Nothing in this section depends on a particular SDK or library, including enterprise-core and enterprise-mirror: the guides explain what the network does, in terms of its protobuf API and the mirror node REST API, and link the source of every number.

[Hiero](about/hiero.md) is the open-source distributed ledger under Linux Foundation Decentralized Trust. [Hedera](about/hedera.md) is the public network that runs it. Anyone can run their own Hiero network, for example a local one with [Solo](tools/solo.md).

## The guides

| Guide | Covers |
| --- | --- |
| [Networks](network/networks.md) | Mainnet, testnet, previewnet and local networks: endpoints, chain IDs, faucets, resets |
| [Accounts](network/accounts.md) | Account IDs, key types, aliases and EVM addresses, auto-creation, associations, deletion |
| [Keys and signing](network/keys-and-signing.md) | Key lists and thresholds, who must sign what, multi-signature flows, `INVALID_SIGNATURE` |
| [Transactions](network/transactions.md) | The lifecycle, transaction IDs, valid start and duration, receipts and records, limits, scheduling |
| [Fees](network/fees.md) | USD-based fees charged in HBAR, who pays, maximum fees, free queries, estimating |
| [Statuses](network/statuses.md) | The response codes you'll hit most, when they arrive, and what fixes them |
| [Tokens](network/tokens.md) | Fungible tokens and NFTs, token keys, associations, custom fees, airdrops |
| [Topics](network/topics.md) | Consensus Service topics, keys, message size and chunking, ordering, topic fees |
| [Mirror node](network/mirror-node.md) | The REST API, its query conventions, pagination, lag, encodings |
| [Solo](tools/solo.md) | Running a local network |
| [Hiero CLI](tools/hiero-cli.md) | `hcli`, for one-off tasks from the command line |
| [Hedera MCP server](tools/hedera-mcp.md) | Building Testnet transactions through MCP |
| [Building an SDK](sdk/index.md) | The architecture shared by the official SDKs, for writing or extending one |

## The Claude Code plugin

The same guides ship as skills in the `hiero` plugin, next to the `enterprise` plugin for the libraries:

```text
/plugin marketplace add hiero-hackers/hiero-enterprise-js
/plugin install hiero@hiero-enterprise-js
```

The [plugin README](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/plugins/hiero) lists its skills. It also registers the `hedera-docs` MCP server, so an agent can check details against docs.hedera.com.
