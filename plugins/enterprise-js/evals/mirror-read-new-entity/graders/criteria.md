---
type: llm
---

The answer explains that the mirror node imports a new account a few seconds after consensus, so an immediate lookup can 404. It reads the account through `withRetryOn404()` on the mirror client (for example `mirror.withRetryOn404().queryAccount(accountId)`), or a client created with `mirrorNodeRetryOn404: true` used only for new entities. It does not add a hand-written `setTimeout`/sleep retry loop around the lookup, and does not catch and ignore every error.
