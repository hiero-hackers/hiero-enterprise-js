---
name: enterprise-topics
description: Work with the Hiero (Hedera) Consensus Service (HCS) using @hiero-hackers/enterprise-core's TopicService and enterprise-mirror's TopicRepository - create, update and delete topics, admin, submit and fee schedule keys, submit messages (including large chunked ones), topic custom fees and fee limits, subscribe to messages in real time, and read past messages from the mirror node. Use for event logs, audit trails, ordered pub/sub messaging, or any topic or HCS question in an enterprise-js project, instead of the raw SDK's TopicCreateTransaction, TopicMessageSubmitTransaction or TopicMessageQuery.
metadata:
  docs:
    - core/topics.md
    - core/signing.md
    - core/errors.md
    - mirror/amounts.md
---

# Topics with enterprise-js

Adapted from the [`hedera-consensus-service`](https://github.com/hedera-dev/hedera-skills/tree/master/plugins/native-services-js/skills/hedera-consensus-service) skill in hedera-dev/hedera-skills (Apache-2.0), rewritten for enterprise-core and enterprise-mirror.

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/). **Read [core/topics.md](references/core/topics.md) before writing code**, then come back to the rules here.

| Guide                                                | Covers                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| [core/topics.md](references/core/topics.md)          | Creating topics and their keys, messages, chunking, fees, subscriptions, reading past messages, updates |
| [core/signing.md](references/core/signing.md)        | `additionalSigners` and `externalSigners` for submit and admin keys, another payer |
| [core/errors.md](references/core/errors.md)          | `HieroError` codes, `INVALID_SIGNATURE` and other troubleshooting              |
| [mirror/amounts.md](references/mirror/amounts.md)    | Decoding base64 topic messages from the mirror node                            |

For setting up `HieroContext` itself, or a browser or React Native app, use the `enterprise-core-setup` skill.

## Rules

1. **Use `TopicService`, not the SDK's topic transactions or `TopicMessageQuery`:** core validates input, throws `HieroError`, and reports to transaction listeners. Import from `@hiero-ledger/sdk` only the types core takes, such as keys, `CustomFixedFee` and `CustomFeeLimit`.
2. **Sign with the topic's keys:** a submit key that isn't the operator's signs each `submitMessage`, and the admin key signs every `updateTopic` and `deleteTopic`, through `additionalSigners` or `externalSigners`.
3. **Large messages chunk on their own.** `submitMessage` sends every chunk but returns the first chunk's receipt; core has no per-chunk receipts, so verify chunks on the mirror node (`chunkInfo`). Say so rather than falling back to the SDK's `executeAll`.
4. **Subscribe with `subscribeToMessages`**, give it an `errorHandler`, and on shutdown call `handle.unsubscribe()` and `context.close()`. A topic created a moment ago needs a few seconds before the mirror node streams it.
5. **Read history with the mirror `TopicRepository`**, which needs no operator and works in browsers. Bound it with `collectAll(page, { maxItems })`, and decode the base64 `message`.
6. **`null` clears, omitted keeps:** in `updateTopic`, `null` clears a field. An update that changes nothing is rejected with `INPUT_INVALID`.
7. **A topic without an `adminKey` is permanent:** it can't be updated, except to extend its expiry, or deleted. Choose before creating it.
8. **Fees fall on the payer:** a topic's custom fees are charged to the transaction's payer; cap them with `customFeeLimits`.

## When it fails

Match the error against the troubleshooting section of [core/errors.md](references/core/errors.md); `INVALID_SIGNATURE` on a submit or update almost always means a topic key didn't sign.
