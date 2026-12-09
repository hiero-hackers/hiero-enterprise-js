# Hiero Enterprise JS

TypeScript libraries for building apps on [Hiero](https://hiero.org) networks: Node.js services, browser apps and React Native apps.

| Package                            | Use it to                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `@hiero-hackers/enterprise-core`   | Send transactions: accounts, tokens, topics, files, smart contracts and schedules, each behind a typed service |
| `@hiero-hackers/enterprise-mirror` | Read the network's history and state from the mirror node, with no dependencies and no keys                   |

Both wrap the plumbing a production service needs around the [Hiero SDK](https://github.com/hiero-ledger/hiero-sdk-js): a shared client, input checks, typed errors, pagination and rate limiting. Use them together or on their own.

## Guides

- [Getting started](getting-started.md): install the packages, send a first transaction and read it back.
- [Platforms](platforms.md): Node.js, browsers, React Native and full-stack frameworks such as Next.js, and which side of an app does what.
- Core:
    - [Configuration](core/configuration.md): networks, the operator account, keys, a local Solo network.
    - [Lifecycle](core/lifecycle.md): one context per app, and closing it.
    - [Transactions](core/transactions.md): the services, transaction options and scheduled transactions.
    - [Topics](core/topics.md): the Consensus Service: topics, messages, fees, subscriptions.
    - [Signing](core/signing.md): the operator key, signers, and other keys per transaction.
    - [Errors](core/errors.md): error codes, network statuses and troubleshooting.
    - [Listeners](core/listeners.md): logging and tracing every transaction.
- Mirror:
    - [The client](mirror/client.md): networks, rate limits, retries, new entities, request events.
    - [Repositories](mirror/repositories.md): which repository answers which question, and filters.
    - [Pagination](mirror/pagination.md): pages, collecting results, previous pages.
    - [Amounts and timestamps](mirror/amounts.md): lossless amounts, units, timestamps, topic messages.
    - [Errors](mirror/errors.md): error codes, missing entities and troubleshooting.

The [API reference](https://hiero-hackers.github.io/hiero-enterprise-js/api/) lists every export, with each method's options, result and errors.

## For AI coding agents

The repository is a Claude Code plugin marketplace whose skills ship these guides. Install it with `/plugin marketplace add hiero-hackers/hiero-enterprise-js` and `/plugin install enterprise@hiero-enterprise-js`, or for other agents with `npx skills add hiero-hackers/hiero-enterprise-js`.

## How the network works

The [Hiero network](hiero/index.md) section explains the network itself, independent of these packages: networks and endpoints, accounts and keys, transactions, fees and status codes, tokens, topics and the mirror node. Its guides ship in the `hiero` plugin (`/plugin install hiero@hiero-enterprise-js`).
