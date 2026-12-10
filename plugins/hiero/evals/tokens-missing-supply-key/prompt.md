---
name: tokens-missing-supply-key
description: Adding a supply key to a token created without one.
tags: [hiero-tokens]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

I created a fungible token on Hedera with an admin key but without a supply key. Now I need to mint more. How do I add a supply key with a TokenUpdate?
