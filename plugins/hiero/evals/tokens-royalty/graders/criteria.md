---
type: llm
---

Pass when all of these hold:

1. The royalty is a custom royalty fee set on the token (it needs a fee collector; changing it later needs a fee schedule key).
2. The network takes the royalty from the HBAR or fungible tokens the NFT's sender (the seller) receives in the same transfer, not as an extra charge to the buyer.
3. The sale must move the NFT and the payment in one `CryptoTransfer`; split into two transactions, no royalty is collected.
4. When the NFT moves with no fungible value exchanged, a fallback fee applies if one is set, charged to the NFT's receiver; with no fallback fee, nothing is charged.
