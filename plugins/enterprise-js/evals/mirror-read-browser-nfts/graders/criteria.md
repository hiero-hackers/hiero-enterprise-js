---
type: llm
---

The hook uses `@hiero-hackers/enterprise-mirror`, not `fetch` against the REST API and not enterprise-core. It creates the client with a config such as `createMirrorNodeClient({ network: "testnet" })`, not `createMirrorNodeClient()` with no arguments, since a browser has no environment, and creates it once rather than on every render. It reads NFTs with `NftRepository.findByOwner` and caps the total at 1,000, for example `collectAll(page, { maxItems: 1000 })`. It decodes the base64 `metadata` to text before returning it. It uses no private key or operator account.
