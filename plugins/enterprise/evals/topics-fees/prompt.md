---
name: topics-fees
description: Creates a topic with a 1 HBAR fee per message and submits from another account with a fee limit (from hedera-skills eval 2).
tags: [topics]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

With enterprise-js on Node.js, write a script that creates an HCS topic charging a 1 HBAR custom fee per message, then submits a message as a different account (not the operator) with a custom fee limit of 2 HBAR. That account's ID and key are in SENDER_ID and SENDER_KEY. Reply with the code; don't create files.
