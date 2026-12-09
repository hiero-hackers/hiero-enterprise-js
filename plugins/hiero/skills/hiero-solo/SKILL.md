---
name: hiero-solo
description: Deploy and manage local or multi-node Hiero/Hedera test networks with the solo CLI. Use when the user wants to spin up a local Hiero network to develop or test an app, run a Hedera/Hiero SDK or EVM tooling (Hardhat, Foundry, ethers.js, MetaMask) against a throwaway network, set up consensus nodes, mirror node, JSON-RPC relay, explorer or block node, deploy multi-node test networks, reset or upgrade a local network, or run solo in CI. Also use when the user mentions solo, `solo one-shot`, Falcon values files, hiero-solo-action, or replacing hiero-local-node.
metadata:
  docs:
    - hiero/tools/solo.md
    - hiero/network/networks.md
---

# Hiero Solo

Adapted from [`hiero-solo`](https://github.com/hiero-ledger/hiero-agentic-support/pull/6) in hiero-ledger/hiero-agentic-support (Apache-2.0).

Read [hiero/tools/solo.md](references/hiero/tools/solo.md) before running any `solo` command. [hiero/network/networks.md](references/hiero/network/networks.md) covers how a local network differs from testnet and mainnet.

## Rules

1. **Ask the installed solo, not the guide.** Solo releases about weekly and renames commands, flags and ports. Run `solo --version` and `solo <group> --help` first, and read ports from the deploy output or `solo deployment config ports`.
2. **One-shot for app developers.** `solo one-shot single deploy` is the default. Use the manual steps only to debug a stage or for custom automation.
3. **Check Docker resources first** when a deploy hangs or pods restart: at least 12 GB and 6 CPUs for one node.
4. **Use the generated accounts.** Take operator IDs and keys from `solo one-shot show accounts`, never from mainnet or testnet. Local keys are throwaway; never reuse them elsewhere.
5. **Tear down what you start.** `solo one-shot single destroy` when the user is done, unless they want to keep the network.
6. **Don't run destructive commands unasked.** Destroying, resetting or upgrading a network the user didn't create in this session needs their confirmation.
