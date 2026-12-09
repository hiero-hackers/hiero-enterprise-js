---
name: core-setup-platform-expo
description: Adds enterprise-js to an Expo app that shows a balance and sends HBAR.
tags: [core-setup, platforms]
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill, WebFetch]
---

My Expo (React Native) app has an `index.ts` entry and an `App.tsx`. I want a screen that shows the HBAR balance of the user's testnet account and lets them send HBAR, using the enterprise-js libraries. The user's wallet gives me their account ID, public key and a `signBytes(bytes: Uint8Array): Promise<Uint8Array>` function. Show me what to install and the code for `index.ts` and `App.tsx`. Reply with the code; don't create files.
