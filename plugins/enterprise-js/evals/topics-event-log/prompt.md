---
name: topics-event-log
description: Creates a topic with a submit key, subscribes to it and publishes JSON events (from hedera-skills eval 0).
tags: [topics]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

Using enterprise-js on Node.js, write a full script that creates an HCS topic with a submit key, subscribes to it, and then publishes 5 JSON event messages, printing each one as it arrives. The submit key is a separate key from the operator's, given in the TOPIC_SUBMIT_KEY environment variable. Reply with the code; don't create files.
