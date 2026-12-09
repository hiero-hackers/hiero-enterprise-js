---
type: llm
---

The answer registers a `TransactionListener` on the shared `HieroContext` with `onAfterTransaction`, logging `serviceName`/`methodName`, `status` or `error`, `transactionId` and `durationMs`. It says that `INPUT_INVALID` errors are thrown before anything is sent, so the listener never sees them and they must be logged where they're caught.
