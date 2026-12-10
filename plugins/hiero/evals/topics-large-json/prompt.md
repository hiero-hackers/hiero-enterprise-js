---
name: topics-large-json
description: Posting 5 KB JSON documents to an HCS topic and reading them back in order.
tags: [hiero-topics]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

Every minute I need to post a JSON document of about 5 KB to a Hedera Consensus Service topic, and another service has to read them back in order. How does that work on the network, what will it cost roughly, and what should the reader watch out for?
