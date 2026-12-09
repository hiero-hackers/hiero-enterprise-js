---
type: llm
---

Pass when all of these hold:

1. It says a key that was not set at creation can't be added later, even with the admin key, so the token's supply can't be changed (`TOKEN_HAS_NO_SUPPLY_KEY` when minting).
2. The way forward is a new token created with a supply key (and, if needed, migrating holders).
3. It does not give TokenUpdate code that sets a supply key as a working fix.
