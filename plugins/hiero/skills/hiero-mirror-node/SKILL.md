---
name: hiero-mirror-node
description: Read Hiero/Hedera history and state from the mirror node REST API, independent of any SDK - accounts, balances, transactions, tokens, NFTs, topic messages, contract results and logs, network fees, exchange rate, supply and nodes, schedules and blocks; query operators (eq, gt, gte, lt, lte), timestamps as seconds.nanos, limit and order, pagination with links.next, lag behind consensus, transaction ID formats in URLs, tinybar and smallest-unit amounts, base64 messages, balance snapshots, gRPC topic subscriptions, the web3 contracts/call endpoint, 429 and other errors. Use when querying the mirror node with curl or fetch, building a dashboard, indexer or explorer, looking up a transaction result, or when a mirror query returns nothing, 400, 404 or 429.
metadata:
  docs:
    - hiero/network/mirror-node.md
    - hiero/network/networks.md
    - hiero/network/transactions.md
    - hiero/network/tokens.md
    - hiero/network/topics.md
---

# Hiero mirror node

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/). **Read [hiero/network/mirror-node.md](references/hiero/network/mirror-node.md) before writing a query**, then follow the rules here.

| Guide | Covers |
| --- | --- |
| [hiero/network/mirror-node.md](references/hiero/network/mirror-node.md) | The REST API, query parameters, pagination, lag, formats, balances, gRPC, contract calls, errors |
| [hiero/network/networks.md](references/hiero/network/networks.md) | Mirror node URLs for each network, rate limits |
| [hiero/network/transactions.md](references/hiero/network/transactions.md) | Transaction IDs, receipts and records, child transactions |
| [hiero/network/tokens.md](references/hiero/network/tokens.md) | Token and NFT fields |
| [hiero/network/topics.md](references/hiero/network/topics.md) | Topic messages, chunks, sequence numbers |

## Rules

1. **Follow `links.next`** until it is null. One page is never "everything", and `limit` is capped at 100.
2. **Set `order` explicitly.** Endpoints differ in their default.
3. **Transaction IDs in URLs use dashes:** `0.0.1234-1700000000-123456789`, not `0.0.1234@1700000000.123456789`.
4. **Parse amounts and timestamps as strings or big integers**, never floats, and divide by 10^8 for HBAR or 10^decimals for tokens only for display.
5. **Expect a few seconds' lag.** A 404 right after a receipt usually means "not yet"; retry with a short backoff.
6. **Respect rate limits.** Back off on 429. The public mirror nodes aren't for production load; recommend a provider or your own mirror node.
7. **Read balances from the mirror node.** `AccountBalanceQuery` on mainnet consensus nodes has been gone since release v0.77.
