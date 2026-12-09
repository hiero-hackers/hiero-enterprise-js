<!-- Copied from docs/mirror/errors.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Errors

Every failure throws a `MirrorError` with a `code`. It is a different class from core's `HieroError`, so `instanceof` tells you which package failed. HTTP failures also carry the `status`, and `cause` holds the original error.

| `code`                        | Meaning                                                                    | What to do                                                                       |
| ----------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `NOT_FOUND`                   | The entity doesn't exist: HTTP 404, or an empty result for a lookup        | A normal answer: handle it, or use `orNull`. Just created? See below             |
| `MIRROR_NODE_HTTP_ERROR`      | Any other HTTP error, after retries                                        | Check `status`: 400 is a bad filter or ID, 429 and 5xx mean the node is overloaded |
| `TIMED_OUT`                   | No response within `mirrorNodeTimeoutMs`, after retries                    | Raise the timeout, or narrow the query                                           |
| `MALFORMED_RESPONSE`          | The body wasn't JSON; with status 200, typically a gateway's HTML page     | Check `mirrorNodeUrl` points at the REST API                                     |
| `MIRROR_NODE_SCHEMA_MISMATCH` | The response didn't have the shape the client expects                      | The mirror node's version may be ahead of the package: report it                 |
| `MIRROR_NODE_ERROR`           | A network failure, such as DNS or a refused connection                     | Check the URL and connectivity                                                   |
| `CONFIG_INVALID`              | Bad config, or an argument that can't be valid, such as a malformed alias  | Fix the input; it is never sent                                                  |

## Missing entities

A missing entity is a normal answer, so `orNull` turns exactly `NOT_FOUND` into `null` and passes every other error on:

```ts
import {
  AccountRepository,
  createMirrorNodeClient,
  MirrorError,
  orNull,
} from "@hiero-hackers/enterprise-mirror";

const accounts = new AccountRepository(createMirrorNodeClient({ network: "testnet" }));

try {
  const account = await orNull(accounts.findAccount("0.0.98"));
  if (account === null) {
    console.log("no such account, or not imported yet");
  }
} catch (error) {
  if (error instanceof MirrorError) {
    console.error(error.code, error.status);
  }

  throw error;
}
```

An entity core has just created can be missing for a few seconds, until the mirror node imports it: read it with [`withRetryOn404()`](client.md#new-entities).

## Troubleshooting

**`MirrorConfig must provide either "mirrorNodeUrl" or "network"`** (`CONFIG_INVALID`). `createMirrorNodeClient()` found no config and no `HIERO_NETWORK` or `HIERO_MIRROR_NODE_URL`, such as in a browser. Pass `{ network }` or `{ mirrorNodeUrl }`.

**`Unknown network "…". Provide a mirrorNodeUrl in the config.`** Only `mainnet`, `testnet` and `previewnet` are known; give any other network's URL.

**`NOT_FOUND` right after core created the entity.** The mirror node trails consensus by a few seconds; use `withRetryOn404()`.

**A balance doesn't show a transfer that just succeeded.** The same delay: balances come from the mirror node.

**`MIRROR_NODE_HTTP_ERROR` with status 429.** The node is rate limiting you after the retries: lower `mirrorNodeMaxRequestsPerSecond` or `mirrorNodeMaxConcurrent`, and share one client.

**`MIRROR_NODE_HTTP_ERROR` with status 400 on a contract log query.** Topic filters need a timestamp window of 7 days or less.

**An amount is off in its last digits.** Something converted a string amount to a `number`; keep it a string or `BigInt`. See [Amounts](amounts.md).
