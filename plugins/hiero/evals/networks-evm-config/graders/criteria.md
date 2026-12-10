---
type: llm
---

Pass when all of these hold:

1. Testnet uses the Hashio relay `https://testnet.hashio.io/api` with chain ID 296.
2. Solo uses chain ID 298 and a relay on localhost; it says to confirm the port with `solo deployment config ports` (or the deploy output), as Solo's ports change between releases. A default of 37546 is fine to show.
3. Testnet funding comes from the Hedera Portal or its faucet; Solo funding comes from Solo's pre-funded accounts, not a faucet.
4. It does not give 297 or 295 as the testnet chain ID, and does not tell the user to put a mainnet key in the config.
