---
name: hiero-transactions
description: How a Hiero/Hedera transaction travels and what it costs, independent of any SDK - the lifecycle (freeze, sign, submit, precheck, consensus, receipt, record), transaction IDs, valid start and the 180-second valid duration, node account IDs, duplicate detection, receipts vs records, child transactions, size and memo limits, scheduled transactions, atomic batches, throttles and BUSY, USD-based fees charged in HBAR, max transaction fee, free and paid queries, gas, and the response codes (INSUFFICIENT_TX_FEE, TRANSACTION_EXPIRED, INVALID_TRANSACTION_START, DUPLICATE_TRANSACTION and more). Use when a transaction fails or behaves unexpectedly, when explaining a status code, estimating or debugging fees, retrying safely, or designing signing flows that span time or people.
metadata:
  docs:
    - hiero/network/transactions.md
    - hiero/network/fees.md
    - hiero/network/statuses.md
    - hiero/network/keys-and-signing.md
    - hiero/network/mirror-node.md
---

# Hiero transactions, fees and statuses

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/). **Read [hiero/network/transactions.md](references/hiero/network/transactions.md) before answering**, and [hiero/network/statuses.md](references/hiero/network/statuses.md) when a status code is involved.

| Guide | Covers |
| --- | --- |
| [hiero/network/transactions.md](references/hiero/network/transactions.md) | Lifecycle, IDs, valid start and duration, duplicates, receipts and records, limits, scheduling, batches, throttles |
| [hiero/network/fees.md](references/hiero/network/fees.md) | How fees are computed and charged, who pays, max fee, query fees, typical prices, gas |
| [hiero/network/statuses.md](references/hiero/network/statuses.md) | Where each status appears, what it means, the fix, and whether a retry helps |
| [hiero/network/keys-and-signing.md](references/hiero/network/keys-and-signing.md) | Which keys must sign, signature errors |
| [hiero/network/mirror-node.md](references/hiero/network/mirror-node.md) | Looking up a transaction's result after the fact |

## Rules

1. **Precheck `OK` is not success.** Only the receipt's status says whether the transaction did what it should. Always get the receipt.
2. **Retry with the same bytes, not a new transaction.** After a timeout, resubmitting the same signed bytes is safe: duplicate detection stops a second execution. Building a new transaction can execute twice.
3. **Read the phase.** A precheck failure usually costs nothing and can often be fixed and resent; a receipt failure was charged. The statuses guide says which is which.
4. **`INSUFFICIENT_TX_FEE` and `INSUFFICIENT_PAYER_BALANCE` are different.** Raise the max fee for the first; fund the payer for the second.
5. **Signing that takes time needs scheduling.** Signatures collected over more than 180 seconds expire; use a scheduled transaction instead.
6. **Fees are in USD.** Quote a fee in dollars with the date checked, not a fixed HBAR amount, and link the official fee table.
7. **Read old receipts from the mirror node.** Consensus nodes keep receipts for about 3 minutes.
