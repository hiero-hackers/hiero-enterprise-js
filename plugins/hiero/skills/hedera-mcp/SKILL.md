---
name: hedera-mcp
description: How to use the Hedera hosted MCP server - the official MCP endpoint that builds unsigned Hedera Testnet transactions (accounts, HTS tokens, HCS topics, smart contracts) and runs read-only queries, in RETURN_BYTES mode. Use when the user wants to work with Hedera Testnet through MCP, asks how to add, configure or authenticate the Hedera MCP server, or needs to sign and submit the bytes it returns.
metadata:
  docs:
    - hiero/tools/hedera-mcp.md
    - hiero/network/keys-and-signing.md
---

# Hedera hosted MCP server

Adapted from [`hedera-mcp`](https://github.com/hiero-ledger/hiero-agentic-support/tree/main/skills/hedera-mcp) in hiero-ledger/hiero-agentic-support (Apache-2.0).

Read [hiero/tools/hedera-mcp.md](references/hiero/tools/hedera-mcp.md). It covers the endpoint, RETURN_BYTES mode, the account header, adding the server and a typical workflow. [hiero/network/keys-and-signing.md](references/hiero/network/keys-and-signing.md) covers signing the returned bytes.

## Rules

1. **Testnet only.** Never suggest it for mainnet work.
2. **Never send a private key** to the server or put one in its configuration. It needs only the account ID header.
3. **Not shipped by this plugin.** The `hiero` plugin ships only the `hedera-docs` MCP server. If `hedera-testnet` tools aren't available, give the `claude mcp add` command from the guide; don't assume the server exists.
4. **Bytes are unsigned.** Sign them locally with the payer's key, submit them, then confirm with a receipt or on HashScan. Don't report a state change as done before that.
