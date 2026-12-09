---
name: sdk-signing
description: Designing transaction signing for a new Hiero SDK so signatures stay valid.
tags: [build-hiero-sdk]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

I'm writing a Hiero SDK in Kotlin. How should transaction building and signing work so that signatures from several parties stay valid, including when the transaction is serialized, sent to another signer, and submitted later?
