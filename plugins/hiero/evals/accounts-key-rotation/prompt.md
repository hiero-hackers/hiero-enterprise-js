---
name: accounts-key-rotation
description: Rotating an account key signed only by the old key fails with INVALID_SIGNATURE.
tags: [hiero-accounts]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

I'm rotating a Hedera account's key with a CryptoUpdate that sets the new key. I sign it with the account's current key and it fails with INVALID_SIGNATURE. The payer is the same account. What's wrong?
