---
name: hedera-info
description: Background on the Hedera network, the public ledger built on Hiero - mainnet, testnet and previewnet, HBAR and tinybars, the USD-based fee model, the network services (HTS, HCS, smart contracts, files), HashScan, the Hedera Council and the ecosystem organizations. Use when writing about Hedera as a network or product, HBAR, its governance, use cases or the organizations around it. For building against the network (accounts, keys, fees, statuses, endpoints) use hiero-accounts, hiero-transactions and the other network skills instead.
metadata:
  docs:
    - hiero/about/hedera.md
    - hiero/about/hiero.md
---

# Hedera network information

Adapted from [`hedera-info`](https://github.com/hiero-ledger/hiero-agentic-support/tree/main/skills/hedera-info) in hiero-ledger/hiero-agentic-support (Apache-2.0).

Read [hiero/about/hedera.md](references/hiero/about/hedera.md). It covers the networks, HBAR, the fee model, the services, HashScan, the Council and the ecosystem. [hiero/about/hiero.md](references/hiero/about/hiero.md) covers Hiero, the open-source code Hedera runs.

## Rules

1. **Background, not build instructions.** For endpoints, chain IDs, fees and limits, use the `hiero-networks`, `hiero-transactions` and related skills, whose guides cite the source of each number.
2. **Check what changes.** Council members, fee examples, throughput figures and notable deployments go stale. Confirm them with the `hedera-docs` MCP server or [hedera.com](https://hedera.com) before you state them as current.
3. **No price talk.** Don't predict or comment on the HBAR price.
