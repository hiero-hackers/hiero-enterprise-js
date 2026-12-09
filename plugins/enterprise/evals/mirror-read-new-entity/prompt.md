---
name: mirror-read-new-entity
description: Reads an account from the mirror node right after enterprise-core created it.
tags: [mirror-read]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

My Node.js service creates an account with enterprise-core's AccountService and immediately looks the new account up on the testnet mirror node with enterprise-mirror to return its EVM address, but the lookup sometimes fails with NOT_FOUND. How do I fix the lookup? Reply with the code; don't create files.
