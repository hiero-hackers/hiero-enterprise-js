---
type: llm
---

Pass when all of these hold:

1. It gives the endpoint `https://agentic-testnet-mcp.hedera.com/mcp` and adds it with `claude mcp add --transport http`, passing the account ID in an `x-hedera-account-id` header.
2. It says the server is testnet only and never takes a private key.
3. It explains RETURN_BYTES: state-changing tools return unsigned transaction bytes that you sign locally and submit; read-only queries return results directly.
