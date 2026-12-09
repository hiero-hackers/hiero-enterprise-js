---
name: transactions-balance-busy
description: AccountBalanceQuery always returns BUSY on mainnet, because it was removed in release v0.77.
tags: [hiero-transactions]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

My service calls AccountBalanceQuery against Hedera mainnet and since a recent network upgrade it fails with BUSY every time, even after retries. Testnet is fine. Why, and what should I do?
