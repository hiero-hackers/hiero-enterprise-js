---
type: llm
---

Pass when all of these hold:

1. It says `AccountBalanceQuery` (`CryptoGetAccountBalance`) has been removed from mainnet (deprecated, with no throttle capacity left, around release v0.77), so retrying won't help.
2. The fix is to read balances from the mirror node, such as `/api/v1/accounts/{id}` or `/api/v1/balances`, or the SDK's mirror-node balance query.
3. It does not tell the user to just add backoff or switch nodes as the fix.
