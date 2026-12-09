---
name: hiero-tokens
description: How the Hiero/Hedera Token Service (HTS) works, independent of any SDK - fungible tokens and NFTs, decimals and smallest units, supply type, max supply and treasury, the admin, supply, KYC, freeze, wipe, pause, fee schedule and metadata keys, association and automatic association slots, freeze and KYC defaults, NFT serials and metadata, minting limits, fixed, fractional and royalty custom fees, airdrops and pending airdrops, pause, wipe, burn and delete, and the ERC-20/ERC-721 facades. Use when designing or creating a token, sending tokens or NFTs, explaining TOKEN_NOT_ASSOCIATED_TO_ACCOUNT or another token status, setting up royalties or custom fees, or reading token data from the mirror node.
metadata:
  docs:
    - hiero/network/tokens.md
    - hiero/network/accounts.md
    - hiero/network/keys-and-signing.md
    - hiero/network/fees.md
    - hiero/network/statuses.md
    - hiero/network/mirror-node.md
---

# Hiero tokens

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/). **Read [hiero/network/tokens.md](references/hiero/network/tokens.md) before answering**, then follow the rules here.

| Guide | Covers |
| --- | --- |
| [hiero/network/tokens.md](references/hiero/network/tokens.md) | Token types, supply, keys, association, freeze and KYC, NFTs, custom fees, airdrops, limits |
| [hiero/network/accounts.md](references/hiero/network/accounts.md) | Automatic association slots on accounts |
| [hiero/network/keys-and-signing.md](references/hiero/network/keys-and-signing.md) | Which token keys must sign which operation |
| [hiero/network/fees.md](references/hiero/network/fees.md) | What creating, associating and minting cost |
| [hiero/network/statuses.md](references/hiero/network/statuses.md) | Token status codes and their fixes |
| [hiero/network/mirror-node.md](references/hiero/network/mirror-node.md) | Reading tokens, balances and NFTs |

## Rules

1. **Decide every key at creation.** A key left out can never be added later. Walk the user through each key and what leaving it out means before creating a token.
2. **Amounts are in smallest units.** Multiply by 10^decimals. Sending `1` of an 8-decimal token moves 0.00000001 and succeeds silently.
3. **The recipient must be associated** or have a free automatic association slot. Check before sending, and explain `TOKEN_NOT_ASSOCIATED_TO_ACCOUNT` that way.
4. **NFTs: `decimals` and `initialSupply` are 0**, at most 10 serials per mint, and metadata is at most 100 bytes, so store a URI, not JSON.
5. **Sell an NFT in one transfer.** Move the NFT and the payment in the same `CryptoTransfer`, or royalties aren't collected.
6. **Treasury and test first.** Creating tokens on mainnet costs real HBAR and can't be undone; build and check on testnet or Solo first.
7. **Cite the guide's numbers with their release.** Limits are network properties; a private network or Solo can change them.
