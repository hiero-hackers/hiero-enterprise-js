<!-- Copied from docs/mirror/client.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# The client

`@hiero-hackers/enterprise-mirror` reads the mirror node's REST API. Reads are free and need no account or key, and the package has no dependencies: it only needs a global `fetch`, which Node.js 18+, browsers and React Native all have.

```sh
npm install @hiero-hackers/enterprise-mirror
```

The package is published to GitHub Packages; see [Getting started](../getting-started.md#install) for the `.npmrc`.

## Create a client

Create **one** client and share it, with the repositories built on it. They share its rate limiter, so separate clients would each get the full request rate.

```ts
import {
  AccountRepository,
  createMirrorNodeClient,
  createMirrorRepositories,
} from "@hiero-hackers/enterprise-mirror";

const mirror = createMirrorNodeClient({ network: "testnet" });

// One repository…
const accounts = new AccountRepository(mirror);

// …or all of them at once
const { transactionRepository, tokenRepository } = createMirrorRepositories(mirror);
```

| Config field                     | Environment variable                        | Default                                                                        |
| -------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| `network`                        | `HIERO_NETWORK`                             | `mainnet`, `testnet` or `previewnet`, `hedera-` prefix allowed                 |
| `mirrorNodeUrl`                  | `HIERO_MIRROR_NODE_URL`                     | From `network`; set it for any other network, with its scheme                  |
| `mirrorNodeTimeoutMs`            | `HIERO_MIRROR_NODE_TIMEOUT_MS`              | 10000                                                                          |
| `mirrorNodeMaxRetries`           | `HIERO_MIRROR_NODE_MAX_RETRIES`             | 3                                                                              |
| `mirrorNodeRetryOn404`           | `HIERO_MIRROR_NODE_RETRY_ON_404`            | `false`; see [New entities](#new-entities)                                     |
| `mirrorNodeMaxConcurrent`        | `HIERO_MIRROR_NODE_MAX_CONCURRENT`          | 25 requests in flight; `Infinity` turns it off                                 |
| `mirrorNodeMaxRequestsPerSecond` | `HIERO_MIRROR_NODE_MAX_REQUESTS_PER_SECOND` | none                                                                           |
| `observer`                       | none                                        | See [Request events](#request-events)                                          |

- `createMirrorNodeClient()` with no config reads the environment, on Node.js only. It doesn't load `.env` files.
- `mirrorNodeUrl` wins over `network`. For a local [Solo](https://solo.hiero.org) network, it is the mirror node's REST port-forward, such as `http://localhost:5551`.
- `new MirrorNodeClient(url, { timeoutMs, maxRetries, retryOn404, maxConcurrent, maxRequestsPerSecond, observer })` builds a client from a URL directly.
- In browsers and React Native, pass the config: there is no environment, and `createMirrorNodeClient()` throws `CONFIG_INVALID`. Nothing needs installing or polyfilling, and the package is about 13 kB gzipped.

## Rate limits and retries

The client limits its own request rate, so large reads stay under the mirror node's limits instead of waiting out HTTP 429s.

- It retries HTTP 429 and 5xx (except 501) and timeouts up to `maxRetries` times, with backoff, and honours `Retry-After` up to 5 seconds. A server asking for a longer wait gets its error back at once.
- `maxConcurrent` caps requests in flight; the rest queue. `maxRequestsPerSecond` caps the sustained rate, such as 50.
- Invalid values throw `CONFIG_INVALID` when the client is created.

## New entities

An account, token or transaction can return HTTP 404 for a few seconds after it reaches consensus, until the mirror node imports it. To read one right after core creates it, use `withRetryOn404()`, which retries the 404 with the same budget and backoff as a 429:

```ts
import { MirrorNodeClient } from "@hiero-hackers/enterprise-mirror";

declare const mirror: MirrorNodeClient;
declare const newAccountId: string;

const account = await mirror.withRetryOn404().queryAccount(newAccountId);
```

The view shares the client's rate limiter, and other queries on the client still fail fast on a real 404. `mirrorNodeRetryOn404: true` does the same for every query on a client, so a lookup for something that doesn't exist costs `maxRetries + 1` requests: use it only for a client that reads nothing but new entities. A 404 that lasts ends as `NOT_FOUND`.

## Request events

The client queues and retries internally, so callers only see a promise. An `observer` reports what happens underneath, for example to show a loading spinner or a "retrying" banner:

```ts
import { createMirrorNodeClient } from "@hiero-hackers/enterprise-mirror";

let inFlight = 0;

const mirror = createMirrorNodeClient({
  network: "testnet",
  observer: {
    onRequestStart: () => inFlight++,
    onRetry: ({ status, delayMs }) =>
      console.warn(`mirror node ${status ?? "timeout"}, retrying in ${delayMs} ms`),
    onRequestEnd: ({ errorCode }) => {
      inFlight--;
      if (errorCode) {
        console.error(errorCode);
      }
    },
  },
});
```

- Every `onRequestStart` gets exactly one `onRequestEnd`, whatever the outcome. Retries call `onRetry` and don't start a new pair.
- Observers only receive data: they can't change, block or cancel a request, and one that throws never affects it.
- `errorCode` is set only when the request itself failed. A response that fails schema validation still ends as a success here.
