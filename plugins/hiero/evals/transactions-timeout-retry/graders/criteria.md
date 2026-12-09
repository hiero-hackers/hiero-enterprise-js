---
type: llm
---

Pass when all of these hold:

1. Check the outcome with the same transaction ID: a receipt query to a consensus node within the receipt window (a few minutes), or the mirror node afterwards.
2. To retry, resubmit the same signed transaction bytes (same transaction ID), so duplicate detection stops a second execution; `DUPLICATE_TRANSACTION` then means it was already received.
3. It warns that building a new transaction (new transaction ID) can execute the transfer twice.
4. It notes that resending the same bytes only works while the transaction is still valid (its valid duration, at most 180 seconds from valid start); after that the transaction expires and the outcome must be checked by ID instead.
