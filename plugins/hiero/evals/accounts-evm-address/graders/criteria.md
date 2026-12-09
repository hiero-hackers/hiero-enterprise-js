---
type: llm
---

Pass when all of these hold:

1. Sending HBAR to the EVM address works: the network creates an account automatically (auto account creation).
2. The new account is a hollow account: it has the EVM address as its alias but no key yet.
3. It becomes a full account when a transaction that needs its signature is signed with the ECDSA secp256k1 key behind that address, typically with the hollow account as the payer; the network then sets that key on the account.
4. It mentions that the sender pays the creation cost (or that auto-creation has a fee), and does not claim the address must first be registered or that a separate account create is required.
