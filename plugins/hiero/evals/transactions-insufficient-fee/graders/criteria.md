---
type: llm
---

Pass when all of these hold:

1. It explains `INSUFFICIENT_TX_FEE` means the transaction's maximum fee (`transactionFee`) is below what the network charges, not that the payer lacks HBAR (that would be `INSUFFICIENT_PAYER_BALANCE`).
2. The fix is to raise the max transaction fee on the transaction.
3. It says fees are set in USD and charged in HBAR at the current exchange rate, and gives the token create fee in dollars (about $1), not as a fixed HBAR amount.
