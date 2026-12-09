---
name: mirror-read-history
description: Prints an account's exact HBAR balance and recent transactions on mainnet.
tags: [mirror-read]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

With enterprise-js, write a Node.js TypeScript script that prints the exact HBAR balance of mainnet account 0.0.800, with all decimals and no rounding, and then the transaction IDs of its last 250 transactions. Reply with the code; don't create files.
