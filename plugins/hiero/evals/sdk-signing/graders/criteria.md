---
type: llm
---

Pass when all of these hold:

1. The `TransactionBody` is serialized once into `bodyBytes`, and signatures are over those exact bytes; parsed bodies must not be re-encoded before signing or verifying.
2. Signatures go in a `SignatureMap` of public key prefix and signature pairs, alongside `bodyBytes` in a `SignedTransaction`.
3. Because the body names the node, there is one body per target node, and each signer signs every one of them; the transaction is frozen before signing so nothing changes afterwards.
4. Deserialized transactions keep the original bytes so more signatures can be added.
