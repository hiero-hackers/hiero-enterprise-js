<!-- Copied from docs/core/topics.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Topics

The Hiero Consensus Service (HCS) is an ordered, timestamped message log. You create a **topic**, **submit messages** to it, and read them back: live through a subscription, or later from the mirror node. Messages can't be edited or deleted, so they suit audit trails, event logs and ordered messaging between services.

`TopicService` in core sends the transactions and subscribes; `TopicRepository` in [enterprise-mirror](https://hiero-hackers.github.io/hiero-enterprise-js/mirror/repositories/) reads past messages and topic metadata without an operator.

## Create a topic

```ts
import { HieroContext, TopicService } from "@hiero-hackers/enterprise-core";

const context = new HieroContext();
const topics = new TopicService(context);
const operatorKey = context.operatorPublicKey;

const { topicId } = await topics.createTopic({
  topicMemo: "order events",
  adminKey: operatorKey, // can update and delete the topic
  submitKey: operatorKey, // only this key can post
});

console.log(`created ${topicId.toString()}`);
context.close();
```

| Key              | Allows                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------- |
| `adminKey`       | Updating and deleting the topic. Without one, the topic can never change, except to extend its expiry |
| `submitKey`      | Posting messages. Without one, anyone can post                                          |
| `feeScheduleKey` | Changing the topic's custom fees                                                        |

- Keys are public keys or key lists; the private keys sign later, when they're needed.
- `autoRenewAccountId` pays to keep the topic alive and must sign; without it, the payer is the auto-renew account. The network's default `autoRenewPeriod` is 90 days.
- The memo is at most 100 bytes.
- `scheduleCreateTopic` creates it as a [scheduled transaction](https://hiero-hackers.github.io/hiero-enterprise-js/core/transactions/#scheduled-transactions) instead.

## Submit messages

```ts
import { TopicService } from "@hiero-hackers/enterprise-core";
import { PrivateKey } from "@hiero-ledger/sdk";

declare const topics: TopicService;
declare const topicId: string;

const submitKey = PrivateKey.fromStringDer(process.env.TOPIC_SUBMIT_KEY!);

const { sequenceNumber } = await topics.submitMessage({
  topicId,
  message: JSON.stringify({ type: "ORDER_SHIPPED", orderId: "42" }),
  additionalSigners: [submitKey], // the topic's submit key, when it isn't the operator's
});

console.log(`message ${sequenceNumber}`);
```

- `message` is a `string` or a `Uint8Array`. Core rejects an empty one with `INPUT_INVALID` before sending.
- When the topic has a `submitKey` that isn't the operator's key, that key must sign: add it with `additionalSigners`, or `externalSigners` for a key held in a wallet or KMS. Otherwise the network answers `INVALID_SIGNATURE`.
- Sequence numbers start at 1 and increase by one per message.

### Large messages

A message larger than one chunk, 1024 bytes by default, is split into several transactions and reassembled by subscribers and the mirror node. `chunkSize` and `maxChunks` (default 20) change the limits:

```ts
import { TopicService } from "@hiero-hackers/enterprise-core";

declare const topics: TopicService;
declare const topicId: string;

const report = "x".repeat(5_000); // about 5 kB: five chunks

const { transactionId, sequenceNumber } = await topics.submitMessage({
  topicId,
  message: report,
  maxChunks: 10,
});

console.log(transactionId, sequenceNumber);
```

`submitMessage` resolves once every chunk has been sent, and returns the receipt of the **first** chunk. Core doesn't return a receipt per chunk: to check them all, read the messages back from the mirror node, where each chunk has a `chunkInfo`.

## Topic fees

A topic can charge a fixed fee per message, in HBAR or a token. Exempt keys post for free:

```ts
import { TopicService } from "@hiero-hackers/enterprise-core";
import { CustomFixedFee, Hbar, type PublicKey } from "@hiero-ledger/sdk";

declare const topics: TopicService;
declare const operatorKey: PublicKey;
declare const trustedKey: PublicKey;

const { topicId } = await topics.createTopic({
  adminKey: operatorKey,
  feeScheduleKey: operatorKey,
  customFees: [
    new CustomFixedFee()
      .setAmount(new Hbar(1).toTinybars())
      .setFeeCollectorAccountId("0.0.5005"),
  ],
  feeExemptKeys: [trustedKey],
});

console.log(topicId.toString());
```

A submitter can cap what it pays with `customFeeLimits`. Without a cap, the network charges the topic's fees as they are:

```ts
import { TopicService } from "@hiero-hackers/enterprise-core";
import { CustomFeeLimit, CustomFixedFee, Hbar } from "@hiero-ledger/sdk";

declare const topics: TopicService;
declare const topicId: string;
declare const payerAccountId: string;

await topics.submitMessage({
  topicId,
  message: "hello",
  customFeeLimits: [
    new CustomFeeLimit()
      .setAccountId(payerAccountId)
      .setFees([new CustomFixedFee().setAmount(new Hbar(2).toTinybars())]),
  ],
});
```

The fee is charged to the transaction's payer: the operator, or the account in `payer`, which must then sign; see [Signing](signing.md#another-payer). Changing the fees takes `updateTopic` with `customFees` and the `feeScheduleKey`'s signature.

## Read messages

**Live**, through a subscription on the mirror node's gRPC stream. Messages arrive in consensus order, with chunks already reassembled:

```ts
import { HieroContext, TopicService } from "@hiero-hackers/enterprise-core";

const context = new HieroContext();
const topics = new TopicService(context);

const handle = topics.subscribeToMessages(
  {
    topicId: "0.0.5005",
    startTime: new Date(Date.now() - 60_000), // from a minute ago; omit for new messages only
    errorHandler: (_message, error) => console.error(error),
  },
  (message) => {
    const text = new TextDecoder().decode(message.contents);
    console.log(message.sequenceNumber, message.consensusTimestamp, text);
  },
);

process.on("SIGTERM", () => {
  handle.unsubscribe();
  context.close();
});
```

- `endTime` and `limit` end the subscription on their own, and `completionHandler` runs when it does. `maxAttempts` and `maxBackoff` control reconnecting after stream errors.
- `errorHandler` receives a `HieroError`; without it, a stream error is reported as a `HIERO_SUBSCRIPTION_ERROR` warning.
- A topic created a moment ago may not be on the mirror node yet: start the subscription a few seconds later, or give it a `startTime` before the first message.
- Each subscriber keeps its own position, so several services can read the same topic independently.

**Past messages**, from the mirror node's REST API, with enterprise-mirror. It needs no operator, so it also works in browsers:

```ts
import {
  collectAll,
  createMirrorNodeClient,
  TopicRepository,
} from "@hiero-hackers/enterprise-mirror";

const messages = new TopicRepository(createMirrorNodeClient({ network: "testnet" }));

const firstHundred = await collectAll(
  await messages.findByTopicId("0.0.5005", { sequenceNumber: { gte: 1 } }),
  { maxItems: 100 },
);

for (const { sequenceNumber, message } of firstHundred) {
  const bytes = Uint8Array.from(atob(message), (char) => char.charCodeAt(0));
  console.log(sequenceNumber, new TextDecoder().decode(bytes));
}
```

The mirror node returns each chunk as its own row and the message as base64; see [decoding topic messages](../mirror/amounts.md#topic-messages).

## Update and delete

```ts
import { TopicService } from "@hiero-hackers/enterprise-core";
import type { PrivateKey, PublicKey } from "@hiero-ledger/sdk";

declare const topics: TopicService;
declare const topicId: string;
declare const adminKey: PrivateKey;
declare const newSubmitKey: PublicKey;

await topics.updateTopic({
  topicId,
  topicMemo: "order events, v2",
  submitKey: newSubmitKey,
  feeExemptKeys: null, // null clears a field; leaving it out keeps it
  additionalSigners: [adminKey],
});

await topics.deleteTopic({ topicId, additionalSigners: [adminKey] });
```

- Every update needs the `adminKey`'s signature. Replacing the admin key needs the old and the new one; a new `autoRenewAccountId` must sign too.
- `null` clears a field and a value replaces it. Core rejects an update that changes nothing with `INPUT_INVALID`, since it would still cost a fee.
- Deletion is permanent, and needs the `adminKey`. A topic created without one can't be deleted.

## Topic info

```ts
import { TopicService } from "@hiero-hackers/enterprise-core";

declare const topics: TopicService;

const info = await topics.getTopicInfo("0.0.5005");
console.log(info.topicMemo, info.sequenceNumber, info.submitKey?.toString());
```

`getTopicInfo` is a paid query to a consensus node. The mirror node's `topicRepository.findById(topicId)` returns the same metadata, including the custom fees, for free.

## Common mistakes

- **Posting to a topic with a submit key** without that key's signature: `INVALID_SIGNATURE`.
- **Subscribing right after creating the topic**, before the mirror node has it.
- **Treating `submitMessage`'s receipt as covering every chunk**: it is the first chunk's.
- **Forgetting to stop**: call `handle.unsubscribe()` and `context.close()` on shutdown, or Node.js keeps running.
- **Decoding**: subscription `contents` are bytes and mirror `message` is base64; neither is a string yet.
