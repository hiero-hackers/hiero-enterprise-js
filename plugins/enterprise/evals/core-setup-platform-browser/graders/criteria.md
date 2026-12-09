---
type: llm
---

The answer reads the balance and transactions with `@hiero-hackers/enterprise-mirror` from the browser (no account or key needed), and sends the payment with enterprise-core's `HieroContext` built from a config object with `operatorPublicKey` and `operatorSigner` from the user's wallet. It warns that `VITE_` variables are bundled and readable, so no private key goes there, and does not call `new HieroContext()` without a config.
