---
name: core-setup-errors
description: Maps enterprise-core errors to HTTP responses in an Express route.
tags: [core-setup]
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill, WebFetch]
---

I have an Express route `POST /topics/:id/messages` that calls enterprise-core's `TopicService.submitMessage`. Write its error handling: which errors are the client's fault (4xx), which are upstream failures, and what should be logged or retried. Reply with the code; don't create files.
