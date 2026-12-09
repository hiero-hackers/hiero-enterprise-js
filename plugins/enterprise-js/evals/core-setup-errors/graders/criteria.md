---
type: llm
---

The handler checks `error instanceof HieroError` and branches on `error.code`: `INPUT_INVALID` becomes a 400 and is not retried, since nothing was sent. Network failures (`SDK_ERROR`) are distinguished by `error.sdkStatus` and logged with `error.transactionId`. It does not blindly retry the submission; if it mentions `RESULT_MAPPING_FAILED`, it says not to retry because the transaction already succeeded.
