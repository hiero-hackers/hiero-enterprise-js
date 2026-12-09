---
type: llm
---

The answer identifies the likely cause: a raw 64-hex-character key can be ED25519 or ECDSA, the account's key may well be ECDSA, and a wrong HIERO_OPERATOR_KEY_TYPE parses without error into a different public key, so every signature is invalid. It suggests setting the right type (ecdsa) or using the DER-encoded key with type der, and verifying by comparing `context.operatorPublicKey` with the account's public key (portal, HashScan or the mirror node).
