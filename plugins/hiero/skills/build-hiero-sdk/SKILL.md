---
name: build-hiero-sdk
description: How to architect and build a Hiero-style SDK from scratch in any language - the layered architecture (value types, crypto, execution spine, network stack, service surface), the HAPI protobuf envelope model, transaction and query lifecycles, retry and error semantics, and the conventions shared by the official SDKs. Use whenever the user is building, porting, extending or reviewing an SDK for Hiero/Hedera, adding a transaction or query type, implementing a TCK server or handler, debugging signature, serialization or retry behaviour in an SDK, or asks how the Hiero SDKs work internally.
metadata:
  docs:
    - hiero/sdk/index.md
    - hiero/sdk/protobuf-model.md
    - hiero/sdk/execution-layer.md
    - hiero/sdk/conventions.md
    - hiero/sdk/language-ports.md
    - hiero/sdk/mirror-layer.md
    - hiero/sdk/crypto-details.md
    - hiero/sdk/walkthrough.md
    - hiero/sdk/local-testing.md
    - hiero/sdk/sources.md
    - hiero/network/transactions.md
    - hiero/network/statuses.md
---

# Building a Hiero-style SDK

Adapted from [`build-hiero-sdk`](https://github.com/hiero-ledger/hiero-agentic-support/tree/main/skills/build-hiero-sdk) in hiero-ledger/hiero-agentic-support (Apache-2.0).

**Read [hiero/sdk/index.md](references/hiero/sdk/index.md) first.** It lays out the five layers, the protobuf rules that shape everything and the conventions reviewers enforce, and says which guide to read when.

| Guide | Read when |
| --- | --- |
| [hiero/sdk/protobuf-model.md](references/hiero/sdk/protobuf-model.md) | Designing anything: envelopes, services, receipts, keys, IDs |
| [hiero/sdk/execution-layer.md](references/hiero/sdk/execution-layer.md) | Building Executable, Transaction, Query or Network; debugging retries, signatures, timeouts |
| [hiero/sdk/conventions.md](references/hiero/sdk/conventions.md) | Writing public API, tests, examples, errors, releases |
| [hiero/sdk/language-ports.md](references/hiero/sdk/language-ports.md) | Porting to Go, Rust, C++ or similar |
| [hiero/sdk/mirror-layer.md](references/hiero/sdk/mirror-layer.md) | Topic subscriptions, address-book bootstrap, REST queries, chunk reassembly |
| [hiero/sdk/crypto-details.md](references/hiero/sdk/crypto-details.md) | Keys, signing, mnemonics: DER prefixes, derivation paths |
| [hiero/sdk/walkthrough.md](references/hiero/sdk/walkthrough.md) | Starting from an empty repository |
| [hiero/sdk/local-testing.md](references/hiero/sdk/local-testing.md) | Wiring tests to a local Solo network, CI, the TCK |
| [hiero/sdk/sources.md](references/hiero/sdk/sources.md) | The protos, HIPs, SDK repositories and TCK to verify against |
| [hiero/network/transactions.md](references/hiero/network/transactions.md) | What the network does with a transaction, from the network's side |
| [hiero/network/statuses.md](references/hiero/network/statuses.md) | Which statuses are retryable and when they arrive |

## Rules

1. **The protos win.** When a guide and the HAPI protobufs or the reference SDKs disagree, follow the protos and say so.
2. **Sign bytes, not objects.** Never re-encode a parsed `TransactionBody` before signing or verifying.
3. **Generated types stay internal.** Public signatures use the SDK's own value types.
4. **Prove it end to end.** A new transaction type isn't done until it has a round-trip bytes test, a mock-server test and one integration test against Solo.
