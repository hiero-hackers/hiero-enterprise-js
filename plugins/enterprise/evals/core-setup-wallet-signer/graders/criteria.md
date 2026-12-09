---
type: llm
---

The answer creates the context with a config object (not `new HieroContext()` from the environment, which doesn't exist in the browser), passing `network: "testnet"`, `operatorId`, `operatorPublicKey` and `operatorSigner` wired to the wallet's `signBytes`. It does not pass `operatorKey`, and does not put a private key in the app or in a VITE_ variable.
