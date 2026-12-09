---
name: mirror-read-browser-nfts
description: Lists the NFTs a connected wallet holds in a Vite React app.
tags: [mirror-read]
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

I have a Vite + React app on Hiero testnet where the user has connected a wallet, so I know their account ID. Using enterprise-js, write a React hook that loads every NFT the account holds, at most 1,000, and returns each NFT's token ID, serial number and metadata as text. Reply with the code; don't create files.
