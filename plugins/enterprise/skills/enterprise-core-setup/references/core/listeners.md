<!-- Copied from docs/core/listeners.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Listeners

A listener on the context sees every transaction and query the services send, for logging, metrics or tracing:

```ts
import { HieroContext } from "@hiero-hackers/enterprise-core";

const context = new HieroContext();

context.addTransactionListener({
  onAfterTransaction(event) {
    const outcome = event.error ? `failed: ${event.error.message}` : event.status;
    console.log(
      `${event.serviceName}.${event.methodName} ${outcome} in ${event.durationMs} ms`,
      event.transactionId,
    );
  },
});
```

- `onBeforeTransaction` runs before submission. `onAfterTransaction` runs after the receipt, or with `error` set to the SDK's error when it failed.
- Input that core rejects (`INPUT_INVALID`) is never sent, so listeners don't see it: log it where you catch the error.
- Listeners observe; they can't change the outcome. One that throws is reported as a `HIERO_LISTENER_ERROR` warning (`console.warn` outside Node.js), and the others still run.
- `context.removeTransactionListener(listener)` removes one.
