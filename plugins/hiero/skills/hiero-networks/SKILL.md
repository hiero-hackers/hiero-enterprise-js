---
name: hiero-networks
description: Pick a Hiero/Hedera network and connect to it - mainnet, testnet, previewnet or a local Solo network - with the right mirror node REST and gRPC URLs, JSON-RPC relay (Hashio) URLs, EVM chain IDs (295, 296, 297, 298), consensus node address book, faucets and Portal accounts, testnet and previewnet resets, public rate limits and HashScan links. Use when configuring a client, wallet, Hardhat or Foundry for Hedera, when an account or entity "disappeared" after a reset, when choosing a network for development, CI or production, or when asked which endpoint or chain ID to use.
metadata:
  docs:
    - hiero/network/networks.md
    - hiero/network/mirror-node.md
    - hiero/network/accounts.md
    - hiero/tools/solo.md
---

# Hiero networks

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/). **Read [hiero/network/networks.md](references/hiero/network/networks.md) before answering**, then follow the rules here.

| Guide | Covers |
| --- | --- |
| [hiero/network/networks.md](references/hiero/network/networks.md) | The four networks, endpoints, chain IDs, address book, faucets, resets, rate limits, Solo ports, which network to use |
| [hiero/network/mirror-node.md](references/hiero/network/mirror-node.md) | What the mirror node serves and how to query it |
| [hiero/network/accounts.md](references/hiero/network/accounts.md) | Account IDs, and auto-created (hollow) accounts from the faucet |
| [hiero/tools/solo.md](references/hiero/tools/solo.md) | Deploying and managing a local network |

## Rules

1. **Copy endpoints and chain IDs from the guide**, never from memory: 295 mainnet, 296 testnet, 297 previewnet, 298 Solo.
2. **Account IDs are per network.** An ID from testnet means nothing on mainnet, and a reset wipes testnet and previewnet IDs. A missing payer after a reset needs a new account for the same key.
3. **Ask Solo for its ports.** Solo's ports change between releases; use `solo deployment config ports`, not an SDK's "local node" preset.
4. **Solo for development and CI, testnet before release, mainnet for production.** Don't recommend previewnet for CI or the public mirror node and Hashio for production load.
5. **Never put a mainnet private key in code, config or a chat.** Use environment variables or a secret store, and test with testnet or Solo accounts.
6. **Say when a fact may be stale.** Faucet amounts, rate limits and reset dates come from Hedera's docs and change; give the date the guide checked them and suggest the `hedera-docs` MCP server for the current value.
