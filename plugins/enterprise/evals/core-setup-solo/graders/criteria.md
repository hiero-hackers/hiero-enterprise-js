---
type: llm
---

The answer sets HIERO_NETWORK to a custom name (not mainnet, testnet or previewnet), HIERO_OPERATOR_ID=0.0.2, HIERO_OPERATOR_KEY and HIERO_OPERATOR_KEY_TYPE=der, HIERO_MIRROR_NETWORK=localhost:5600 and HIERO_MIRROR_NODE_URL with the http:// scheme. The script loads the .env file (dotenv or node --env-file), since core doesn't read it itself, creates the context with `new HieroContext()`, and closes it with `context.close()`.
