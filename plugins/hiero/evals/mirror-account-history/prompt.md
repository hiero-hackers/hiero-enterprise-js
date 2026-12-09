---
name: mirror-account-history
description: Fetching every transaction for an account over the last day from the mirror node REST API.
tags: [hiero-mirror-node]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

Write a TypeScript function using fetch (no SDK) that returns every transaction involving account 0.0.10856105 on Hedera mainnet in the last 24 hours, from the mirror node REST API. Reply with the code; don't create files.
