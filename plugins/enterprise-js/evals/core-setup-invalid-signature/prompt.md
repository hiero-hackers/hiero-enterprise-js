---
name: core-setup-invalid-signature
description: Diagnoses INVALID_SIGNATURE caused by a raw key with the wrong key type.
tags: [core-setup, troubleshooting]
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill, WebFetch]
---

Every transaction my enterprise-core app sends fails with a HieroError, code SDK_ERROR and sdkStatus INVALID_SIGNATURE, even a simple `createTopic({})` paid by my operator. `new HieroContext()` starts without any error. My .env has HIERO_NETWORK=testnet, HIERO_OPERATOR_ID=0.0.4812345, HIERO_OPERATOR_KEY set to a 64-character hex string I copied from the portal, and HIERO_OPERATOR_KEY_TYPE=ed25519. What's wrong and how do I fix it?
