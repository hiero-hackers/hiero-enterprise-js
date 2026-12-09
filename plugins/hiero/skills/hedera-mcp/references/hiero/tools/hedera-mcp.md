<!-- Copied from docs/hiero/tools/hedera-mcp.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Hedera Hosted MCP Server

Adapted from [hiero-agentic-support](https://github.com/hiero-ledger/hiero-agentic-support/tree/main/skills/hedera-mcp) (Apache-2.0).

The Hedera hosted MCP server is an official, Hashgraph-operated Model Context Protocol
endpoint that lets an agent interact with the **Hedera Testnet**. It builds transactions
and answers queries — it never holds or uses your private key.

- **Endpoint:** `https://agentic-testnet-mcp.hedera.com/mcp`
- **Transport:** Streamable HTTP (`type: "http"`)
- **Network:** Hedera **Testnet only**
- **Docs:** https://docs.hedera.com/solutions/ai/hosted-mcp-server

The `hiero` plugin doesn't register this server, because it needs your account ID. Add it yourself as shown in [Adding the server](#adding-the-server). The plugin does ship the `hedera-docs` server, for searching docs.hedera.com.

## How it works: RETURN_BYTES mode

The server operates exclusively in `RETURN_BYTES` mode. It does **not** sign or execute
transactions on-chain. Every transaction-building tool returns the constructed transaction
as **hex-encoded bytes**. Your client is responsible for signing those bytes with your
private key and submitting them to the network using a Hedera SDK.

- **Read-only queries** (balances, account info, token info, …) execute directly and
  return results.
- **State-changing operations** (transfers, token mints, topic messages, contract calls)
  return unsigned transaction bytes for you to sign and submit locally.

> **Never send private keys to the hosted server.** Only your account ID is required.
> The server constructs unsigned transactions; signing happens entirely on your side.

## Authentication

The server needs a single HTTP header to know which account to build transactions for:

| Header | Value | Example |
|--------|-------|---------|
| `x-hedera-account-id` | Your Hedera Testnet account ID | `0.0.12345` |

Get a free Testnet account (with test HBAR) from the Hedera Developer Portal
(https://portal.hedera.com).

## Adding the server

In Claude Code:

```bash
claude mcp add --transport http hedera-testnet https://agentic-testnet-mcp.hedera.com/mcp \
  --header "x-hedera-account-id: 0.0.12345"
```

In another MCP client, use:

```json
{
  "mcpServers": {
    "hedera": {
      "url": "https://agentic-testnet-mcp.hedera.com/mcp",
      "headers": {
        "x-hedera-account-id": "0.0.YOUR_ACCOUNT_ID"
      }
    }
  }
}
```

Common config locations:

- **Claude Code:** `claude mcp add` as above, or a project `.mcp.json`.
- **Cursor:** `~/.cursor/mcp.json` (global) or `.cursor/mcp.json` (project).
- **Claude Desktop:** `claude_desktop_config.json` (OS-dependent path).

## Available tool categories

- **Accounts** — creation, transfers, balances, allowances
- **Tokens / HTS** — fungible and non-fungible token operations
- **Smart contracts / EVM** — deployment and interactions
- **Consensus / HCS** — topic creation and messaging
- **Transactions & queries** — miscellaneous read-only lookups

## Typical workflow

1. Add the server with your Testnet account ID.
2. Ask for a read-only query (e.g. "what's the HBAR balance of 0.0.12345?") — the server
   returns the answer directly.
3. Ask for a state-changing action (e.g. "transfer 5 HBAR to 0.0.6789") — the server
   returns hex-encoded, unsigned transaction bytes.
4. Sign those bytes locally with your private key using a Hedera SDK
   (see [Hiero](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/about/hiero/) for the SDKs) and submit them to Testnet.
5. Verify the result on HashScan (https://hashscan.io, Testnet).

## Notes

- This server is Testnet-only. Do not expect Mainnet operations.
- For official documentation lookups, use the separate `hedera-docs` MCP server, which
  the `hiero` plugin ships.
- For local development networks, see [Solo](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/tools/solo/).
