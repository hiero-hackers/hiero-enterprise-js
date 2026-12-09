---
name: core-setup-wallet-signer
description: Sets up enterprise-core in a browser app that signs through a wallet instead of holding the private key.
tags: [core-setup]
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill, WebFetch]
---

I'm building a Vite + React app on Hiero testnet with enterprise-core. The user's wallet gives me their account ID, their public key, and an async `signBytes(bytes: Uint8Array): Promise<Uint8Array>` function. Show me how to create the `HieroContext` so transactions are signed by the wallet. Reply with the code; don't create files.
