---
name: core-setup-platform-nextjs
description: Adds topic messages to a Next.js app signed by the app's own operator account.
tags: [core-setup, platforms]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill, WebFetch]
---

My Next.js 15 app (App Router) needs a "Post update" button on a client component that submits a message to our Hiero topic 0.0.5005 with enterprise-js. The message is paid and signed by our company's operator account, whose ID and private key we have. Show me how to set it up: where the code goes, the environment variables, and the button. Reply with the code; don't create files.
