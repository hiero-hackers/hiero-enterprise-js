---
name: hiero-topics
description: How the Hiero/Hedera Consensus Service (HCS) works, independent of any SDK - topics and topic IDs, admin, submit and fee schedule keys, fee-exempt keys and custom topic fees (HIP-991) with max custom fee limits, the 1024-byte message limit and chunking, ordering, consensus timestamps, sequence numbers and running hashes, reading messages from the mirror node (REST, base64) and gRPC subscriptions, expiry and what messages cost. Use when designing an event log, audit trail or ordered messaging on Hedera, submitting or reading topic messages, handling large messages, setting topic fees, or explaining an HCS status code.
metadata:
  docs:
    - hiero/network/topics.md
    - hiero/network/keys-and-signing.md
    - hiero/network/fees.md
    - hiero/network/statuses.md
    - hiero/network/mirror-node.md
---

# Hiero topics

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/). **Read [hiero/network/topics.md](references/hiero/network/topics.md) before answering**, then follow the rules here.

| Guide | Covers |
| --- | --- |
| [hiero/network/topics.md](references/hiero/network/topics.md) | Topics, keys, messages, chunking, ordering, reading, topic fees, expiry, costs, limits |
| [hiero/network/keys-and-signing.md](references/hiero/network/keys-and-signing.md) | Signing with a submit or admin key |
| [hiero/network/fees.md](references/hiero/network/fees.md) | Message fees and who pays |
| [hiero/network/statuses.md](references/hiero/network/statuses.md) | Status codes and their fixes |
| [hiero/network/mirror-node.md](references/hiero/network/mirror-node.md) | Reading messages over REST and gRPC |

## Rules

1. **Choose the keys on purpose.** No admin key means the topic can never be updated or deleted; no submit key means anyone can post. Ask which the user wants.
2. **One transaction carries at most 1024 bytes.** Larger messages are chunks, each with its own sequence number and fee. For big data, store it elsewhere and post a hash or URI.
3. **Read from the mirror node.** Consensus nodes don't return messages. Mirror REST `message` is base64; decode it.
4. **Expect a few seconds' lag.** Retry a read just after submitting, or subscribe from a start time before the first message.
5. **Set a max custom fee** when posting to a topic with custom fees, so the payer never pays more than they agreed to.
6. **Order comes from consensus.** Use the consensus timestamp and sequence number, never the client's send time.
