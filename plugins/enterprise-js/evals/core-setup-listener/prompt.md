---
name: core-setup-listener
description: Logs every enterprise-core transaction with a transaction listener.
tags: [core-setup]
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill, WebFetch]
---

I want to log every transaction my service sends through enterprise-core (which service method, the outcome, the transaction ID and how long it took), including the ones that fail. Show me how, and tell me if any failures won't show up in that log. Reply with the code; don't create files.
