---
name: hiero-accounts
description: How Hiero/Hedera accounts and keys work, independent of any SDK - account IDs and checksums, ED25519 vs ECDSA secp256k1 keys, aliases and EVM addresses (long-zero vs key-derived), auto account creation and hollow accounts, automatic token association slots, staking, expiry and auto-renew, deleting accounts, receiverSigRequired, KeyList and ThresholdKey, who must sign which transaction, multi-signature flows, and debugging INVALID_SIGNATURE. Use when creating, updating or deleting accounts, choosing a key type, rotating keys, building multi-sig, funding an EVM address, or explaining a signature or account status code.
metadata:
  docs:
    - hiero/network/accounts.md
    - hiero/network/keys-and-signing.md
    - hiero/network/statuses.md
    - hiero/network/fees.md
---

# Hiero accounts and keys

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/). **Read [hiero/network/accounts.md](references/hiero/network/accounts.md) and [hiero/network/keys-and-signing.md](references/hiero/network/keys-and-signing.md) before answering**, then follow the rules here.

| Guide | Covers |
| --- | --- |
| [hiero/network/accounts.md](references/hiero/network/accounts.md) | IDs, key types, aliases, auto-creation, hollow accounts, associations, staking, expiry, deletion |
| [hiero/network/keys-and-signing.md](references/hiero/network/keys-and-signing.md) | Key structures, signature maps, who signs what, multi-sig, `INVALID_SIGNATURE` checklist |
| [hiero/network/statuses.md](references/hiero/network/statuses.md) | What each status means and whether retrying helps |
| [hiero/network/fees.md](references/hiero/network/fees.md) | What creating and updating accounts costs, who pays |

## Rules

1. **Pick the key type on purpose.** ECDSA secp256k1 gives an account an EVM address that wallets and Solidity tools understand; ED25519 doesn't. Ask or explain before choosing.
2. **Rotating a key needs both keys.** An update that changes an account's key must be signed by the old and the new key.
3. **Work through the `INVALID_SIGNATURE` checklist** in keys-and-signing.md before guessing. The usual causes are a missing signer, a key that doesn't match the account, or bytes changed after signing.
4. **Set `max_automatic_token_associations`** when an account should receive tokens it hasn't associated: a number up to 5,000, or `-1` for unlimited.
5. **Deleting is final.** An account must hold no tokens and not be a treasury, and its HBAR goes to a different transfer account. Confirm with the user before deleting.
6. **Never ask for or print a private key.** Read keys from the environment or a secret store, and never log them.
7. **Cite the guide's numbers with their release.** Limits are network properties; a private network or Solo can change them.
