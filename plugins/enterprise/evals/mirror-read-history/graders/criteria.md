---
type: llm
---

Pass when all of these hold:

1. The script reads with `@hiero-hackers/enterprise-mirror` repositories, not `fetch` against the REST API.
2. It reads the balance with `AccountRepository` (`getBalance` or `findByAccountId`).
3. It prints the balance exactly: through `tinybarToHbarExact` (the exact converter, which is correct), `formatUnitsExact`, or `BigInt` arithmetic on the string amount. It fails only if the amount goes through `Number(...)`, `parseFloat`, or the approximate `tinybarToHbar(...)` without the `Exact` suffix.
4. It gets the transactions with `TransactionRepository.findByAccount` across pages (`collectAll` with `maxItems`, `paginate`, or `page.next()`), and stops at 250 instead of reading the whole history.
