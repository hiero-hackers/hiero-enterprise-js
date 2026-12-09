---
name: core-setup-solo
description: Configures enterprise-core for a local Solo network through environment variables.
tags: [core-setup]
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill, WebFetch]
---

I run a local Solo network: the consensus node is at 127.0.0.1:50211 (node account 0.0.3), the mirror node's gRPC is localhost:5600 and its REST API is localhost:5551. My operator is 0.0.2 with a DER-encoded private key. Show me the `.env` file and the TypeScript that creates the enterprise-core `HieroContext` from it in a Node.js script. Reply with the code; don't create files.
