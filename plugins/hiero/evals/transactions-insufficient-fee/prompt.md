---
name: transactions-insufficient-fee
description: TokenCreate fails with INSUFFICIENT_TX_FEE although the payer has plenty of HBAR.
tags: [hiero-transactions]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

Creating a token on Hedera fails with INSUFFICIENT_TX_FEE, but the payer account has 500 HBAR. Why, and how do I fix it?
