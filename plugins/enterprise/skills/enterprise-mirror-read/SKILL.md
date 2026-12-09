---
name: enterprise-mirror-read
description: Read Hiero (or Hedera) network data from the mirror node with @hiero-hackers/enterprise-mirror instead of calling its REST API by hand - account and token balances, transaction history, NFTs a wallet holds, token holders, topic messages, allowances, airdrops, scheduled transactions, contract results, logs and read-only calls, exchange rates and fee estimates. Covers createMirrorNodeClient and its config, the repositories, pagination with Page, collectAll, paginate and KeysetPaginator, lossless string amounts and unit converters, consensus timestamps, MirrorError codes, rate limits, retries and reading just-created entities. Use when querying the mirror node, showing balances or history in an app, or debugging a mirror read.
metadata:
  docs:
    - mirror/client.md
    - mirror/repositories.md
    - mirror/pagination.md
    - mirror/amounts.md
    - mirror/errors.md
    - getting-started.md
---

# Reading the mirror node with enterprise-mirror

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/). **Read the ones for the task before writing code**, then come back to the rules here.

| Guide                                                          | Covers                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [mirror/repositories.md](references/mirror/repositories.md)    | Which repository and method answers which question, filters, contract calls    |
| [mirror/client.md](references/mirror/client.md)                | Creating the client, networks, rate limits, retries, new entities, events      |
| [mirror/pagination.md](references/mirror/pagination.md)        | `Page`, `collectAll`, `paginate`, `KeysetPaginator`                            |
| [mirror/amounts.md](references/mirror/amounts.md)              | String amounts, unit converters, consensus timestamps, decoding topic messages |
| [mirror/errors.md](references/mirror/errors.md)                | `MirrorError` codes, `orNull`, troubleshooting                                 |
| [getting-started.md](references/getting-started.md)            | Installing from GitHub Packages                                                |

A method's exact options and result are in `node_modules/@hiero-hackers/enterprise-mirror/dist/index.d.ts`.

## Rules

1. **Use a repository, never `fetch` against the REST API.** Start from the question table in repositories.md; every REST operation has a method.
2. **One client per app**, shared by every repository (`createMirrorRepositories`), so they share its rate limiter.
3. **Pass the config outside Node.js:** `createMirrorNodeClient({ network })` or `{ mirrorNodeUrl }`. Only Node.js reads `HIERO_*` from the environment. No key or account is needed, so mirror is what browsers and apps read with.
4. **Keep amounts as strings.** Do arithmetic in `BigInt`, and convert with `tinybarToHbarExact` or `formatUnitsExact` for exact output; `Number(amount)` loses precision on real balances.
5. **Bound every collection:** `collectAll(page, { maxItems })` or `paginate`, never an unbounded `while (page.next)` over a busy account or topic.
6. **Missing is an answer:** wrap single lookups in `orNull` instead of catching every error. Read entities core just created with `withRetryOn404()`.
7. **Handle errors by `MirrorError.code`**, then `status` for `MIRROR_NODE_HTTP_ERROR`. Don't retry yourself: the client already retried 429s, 5xx and timeouts.
8. **Topic messages and metadata are base64:** decode them before showing them.
9. **Writes are core's job:** sending transactions, and subscribing to topics over gRPC, need `@hiero-hackers/enterprise-core`; use the `enterprise-core-setup` skill.

## When it fails

Match the error against the troubleshooting section of [mirror/errors.md](references/mirror/errors.md) before changing code.
