<!-- Copied from docs/hiero/network/topics.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Topics

The Hedera Consensus Service (HCS) gives you an ordered, timestamped log. You create a **topic**, submit **messages** to it, and anyone can read them back from a mirror node. The network orders every message, stamps it with a consensus timestamp, numbers it, and chains it into a running hash. Messages can't be edited or deleted. Topics suit audit trails, event logs and ordered messaging between services.

The network doesn't look inside messages. It doesn't validate their content or keep them readable on consensus nodes; that is the mirror node's job.

Numbers in this guide come from consensus node **v0.79.4** and mirror node **v0.168.0** unless a line says otherwise. See the [limits table](#limits).

## Create a topic

`ConsensusCreateTopicTransactionBody` ([consensus_create_topic.proto][create-proto]) creates the topic. Its ID, such as `0.0.5005`, is in the receipt. Every field is optional except `autoRenewPeriod`, which SDKs fill in.

| Field                 | Meaning                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------- |
| `adminKey`            | Can update and delete the topic. Must sign the create. **Absent: the topic is immutable**     |
| `submitKey`           | Must sign every message. **Absent: anyone can post**                                          |
| `fee_schedule_key`    | Can change the topic's custom fees. Absent at creation: fees can never change, and the key can't be added later |
| `fee_exempt_key_list` | Up to 10 keys whose signature skips the custom fees                                           |
| `custom_fees`         | Up to 10 fixed fees charged per message ([below](#topic-fees))                                |
| `memo`                | Up to 100 bytes of UTF-8                                                                      |
| `autoRenewAccount`    | Pays future renewals. Must sign                                                               |
| `autoRenewPeriod`     | Initial lifetime and renewal step                                                             |

An immutable topic (no admin key) can still be **renewed**: an update that only extends `expirationTime` needs no signature. Any other update, and any delete, fails with `UNAUTHORIZED` ([ConsensusDeleteTopicHandler][delete-handler], [ConsensusUpdateTopicHandler][update-handler]).

Removing the admin key later is refused with `AUTORENEW_ACCOUNT_NOT_ALLOWED` while the topic still has an auto-renew account ([ConsensusUpdateTopicHandler][update-autorenew]).

Creating a topic costs about $0.01, or about $2 with custom fees ([fees page][docs-fees], checked December 2026).

## Submit a message

`ConsensusSubmitMessageTransactionBody` ([consensus_submit_message.proto][submit-proto]) carries the `topicID`, the `message` bytes and, for a chunk, `chunkInfo`.

- **Size.** One message holds at most **1024 bytes** (`consensus.message.maxBytesAllowed`, [ConsensusConfig][consensus-config]). The whole signed transaction must also stay under 6144 bytes (`hedera.transaction.maxBytes`, [HederaConfig][hedera-maxbytes]), or the node rejects it with `TRANSACTION_OVERSIZE`.
- **Too large** a message passes precheck and fails at consensus with `MESSAGE_SIZE_TOO_LARGE`, so the payer is still charged ([ConsensusSubmitMessageHandler][submit-size]).
- **Empty** messages are rejected at precheck with `INVALID_TOPIC_MESSAGE` ([ConsensusSubmitMessageHandler][submit-prechecks]).
- **Submit key.** If the topic has one, it must sign. Otherwise: `INVALID_SIGNATURE` ([ConsensusSubmitMessageHandler][submit-key], [DispatchProcessor][dispatch-sig]).
- **Deleted or unknown topic:** `INVALID_TOPIC_ID`.

On success the receipt holds the topic's new `topicSequenceNumber` and `topicRunningHash` ([transaction_receipt.proto][receipt]).

## Large messages: chunks

A message over 1024 bytes is sent as several transactions, one per **chunk**. Each carries a `ConsensusMessageChunkInfo` ([consensus_submit_message.proto][chunk-info]):

| Field                  | Meaning                                    |
| ---------------------- | ------------------------------------------ |
| `initialTransactionID` | The transaction ID of chunk 1, in every chunk |
| `total`                | How many chunks the message has            |
| `number`               | This chunk's position, from 1 to `total`   |

The network checks only a little ([ConsensusSubmitMessageHandler][submit-chunks]):

- `number` must be between 1 and `total`: `INVALID_CHUNK_NUMBER`.
- Every chunk must be paid for by the account in `initialTransactionID`, and chunk 1's own transaction ID must equal `initialTransactionID`: `INVALID_CHUNK_TRANSACTION_ID`.

It doesn't reassemble chunks, check that all arrived, or limit how many there are. Each chunk is a separate message with **its own sequence number**, and chunks from other submitters can land between them. Readers rebuild the message by grouping on `initialTransactionID` and sorting by `number`.

SDKs split for you. In hiero-sdk-js the chunk size is 1024 bytes and the default maximum is 20 chunks, about 20 KB ([Transaction.js][sdk-chunk-size], [TopicMessageSubmitTransaction.js][sdk-max-chunks]). Other SDKs use the same defaults ([docs][docs-submit]). The 20-chunk cap is an SDK setting, not a network limit.

## Order, timestamps and the running hash

- **Consensus timestamp.** Each message gets the nanosecond timestamp of the transaction that carried it. Messages in a topic are ordered by it.
- **Sequence number.** Starts at 1 for a topic's first message and goes up by 1 per successful message, chunks included ([mirror consensus_service.proto][mirror-grpc]).
- **Running hash.** After each message the topic's running hash becomes a SHA-384 hash over the previous running hash, the topic ID, the payer, the consensus timestamp, the sequence number and the SHA-384 of the message. Anyone holding the messages can recompute it and prove that none was dropped, changed or reordered. The current scheme is `runningHashVersion` 3 ([ConsensusSubmitMessageHandler][running-hash]).

Only consensus decides the order. Two messages sent a millisecond apart by different clients can land in either order. Within one client, wait for each receipt if strict order matters.

## Read messages

Consensus nodes **don't serve message history**. Their `ConsensusService` only has `createTopic`, `updateTopic`, `deleteTopic`, `submitMessage` and `getTopicInfo` ([consensus_service.proto][hapi-service]). Messages are read from a mirror node, for free. See [Mirror node](mirror-node.md).

**Live: gRPC subscription.** The mirror node's `ConsensusService.subscribeTopic` streams messages in consensus order, from an optional `consensusStartTime` to an optional `consensusEndTime` or `limit` ([mirror consensus_service.proto][mirror-grpc]). Each response is one chunk, with `message` as bytes and its `chunkInfo`; SDK subscription helpers reassemble. Hedera's endpoints are `mainnet.mirrornode.hedera.com:443` and `testnet.mirrornode.hedera.com:443` ([docs][docs-mirror]).

**Past: REST.** ([OpenAPI][mirror-rest])

| Endpoint                                            | Returns                                    |
| --------------------------------------------------- | ------------------------------------------ |
| `GET /api/v1/topics/{topicId}/messages`             | A page of messages. Filters: `sequencenumber`, `timestamp`, `order`, `limit`, `encoding` |
| `GET /api/v1/topics/{topicId}/messages/{sequenceNumber}` | One message                           |
| `GET /api/v1/topics/messages/{timestamp}`           | One message by consensus timestamp         |
| `GET /api/v1/topics/{topicId}`                      | Topic keys, memo, custom fees, fee-exempt keys |

- `message` is **base64** by default. Add `encoding=utf-8` to get text ([utils.js][mirror-encoding]); only do that if every message is valid UTF-8.
- Each chunk is its own row, with `chunk_info` and its own `sequence_number` ([TopicMessage schema][mirror-topicmessage]).
- `limit` defaults to 25 and is at most 100 ([OpenAPI][mirror-limit]). Follow `links.next` for more.
- The mirror node trails consensus by a few seconds, so a message or topic created a moment ago may not be there yet.

## Topic fees

[HIP-991][hip-991] lets a topic charge a fee for each message, on top of the network fee. Each entry in `custom_fees` is a `FixedCustomFee`: a `FixedFee` in HBAR or a fungible token, plus a collector account ([custom_fees.proto][fixed-custom-fee]).

- **At most 10** fees per topic (`topics.maxCustomFeeEntriesForTopics`) and **10** fee-exempt keys (`topics.maxEntriesForFeeExemptKeyList`) ([TopicsConfig][topics-config]). Over the limit: `CUSTOM_FEES_LIST_TOO_LONG` or `MAX_ENTRIES_FOR_FEE_EXEMPT_KEY_LIST_EXCEEDED`. Duplicate exempt keys: `FEE_EXEMPT_KEY_LIST_CONTAINS_DUPLICATED_KEYS` ([ConsensusCreateTopicHandler][create-checks]).
- **Who pays.** The transaction's payer. A payer that is the fee's collector, or the treasury of the token the fee is paid in, isn't charged that fee ([ConsensusSubmitMessageHandler][submit-fee-filter]).
- **Exempt keys.** If the submit transaction is signed by any key in `fee_exempt_key_list`, no custom fee is charged. The admin, submit and fee schedule keys are **not** exempt unless listed ([FeeExemptKeyList][fee-exempt-list], [consensus_create_topic.proto][create-exempt]).
- **Capping what you pay.** A submitter can set `max_custom_fees` on the `TransactionBody`: a list of `CustomFeeLimit`, each an account and the most it will pay per denomination ([transaction.proto][max-custom-fees]). The network then checks the topic's fees against the payer's limits ([ConsensusSubmitMessageHandler][submit-fee-limits]):
    - a fee above the limit: `MAX_CUSTOM_FEE_LIMIT_EXCEEDED`;
    - a fee in a denomination with no limit listed: `NO_VALID_MAX_CUSTOM_FEE`;
    - `max_custom_fees` on a transaction type that doesn't support it: `MAX_CUSTOM_FEES_IS_NOT_SUPPORTED` ([response_code.proto][rc-max-fees]).

    Without `max_custom_fees`, the payer agrees to whatever the topic charges at consensus time. The fee schedule key can raise the fee between your read and your submit, so set a limit.
- **Changing fees** takes a `ConsensusUpdateTopicTransactionBody` with `custom_fees`, signed by the `fee_schedule_key`. A topic created without that key can't get one later: `FEE_SCHEDULE_KEY_CANNOT_BE_UPDATED` ([ConsensusUpdateTopicHandler][update-feekey]).

## Expiry and auto-renew

A topic has an expiration time, an `autoRenewPeriod` and an optional `autoRenewAccount`. The period must lie between `ledger.autoRenewPeriod.minDuration` (2,592,000 s, 30 days) and `ledger.autoRenewPeriod.maxDuration` (8,000,001 s, about 92 days), or the create fails with `AUTORENEW_DURATION_NOT_IN_RANGE` ([LedgerConfig][ledger-autorenew]). SDKs usually default it to 90 days (7,776,000 s in [hiero-sdk-js][sdk-renew]).

In practice, **topics don't expire today**. The network only expires entity types listed in `autoRenew.targetTypes`, which supports only accounts and contracts and is empty by default ([AutoRenewConfig][autorenew-config]). docs.hedera.com also says rent isn't charged for topics yet ([create topic][docs-create]). The protobuf describes the intended behavior, an `EXPIRED` state with `TOPIC_EXPIRED` and a grace period ([consensus_create_topic.proto][create-expiry]), so set an auto-renew account if the topic must outlive a 90-day window once rent is on.

## Costs

Fees are set in USD and paid in HBAR. Order of magnitude, from the [fees page][docs-fees] (checked December 2026):

| Operation                                    | About   |
| -------------------------------------------- | ------- |
| `ConsensusCreateTopic`                       | $0.01   |
| `ConsensusCreateTopic` with custom fees      | $2.00   |
| `ConsensusSubmitMessage`                     | $0.0008 |
| `ConsensusSubmitMessage` with custom fees    | $0.05   |

The submit price grows with message size. In the simple-fee schedule shipped in v0.79.4's mainnet config, the first 100 bytes are included and each further byte costs 6,800 tinycents ($0.00000068), so a 1 KB message comes to about $0.0008 ([simpleFeesSchedules.json][fee-schedule-submit], [extras][fee-schedule-extras]). A chunked message pays this per chunk. See [Fees](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/fees/).

## Limits

Defaults as of consensus node v0.79.4. Each is a network property.

| Property                                  | Default | Meaning                                  | Source |
| ----------------------------------------- | ------- | ---------------------------------------- | ------ |
| `consensus.message.maxBytesAllowed`       | 1024    | Bytes per message (per chunk)            | [ConsensusConfig][consensus-config] |
| `hedera.transaction.maxBytes`             | 6144    | Bytes per signed transaction             | [HederaConfig][hedera-maxbytes] |
| `hedera.transaction.maxMemoUtf8Bytes`     | 100     | Topic memo                               | [HederaConfig][hedera-memo] |
| `topics.maxCustomFeeEntriesForTopics`     | 10      | Custom fees per topic                    | [TopicsConfig][topics-config] |
| `topics.maxEntriesForFeeExemptKeyList`    | 10      | Fee-exempt keys per topic                | [TopicsConfig][topics-config] |
| `ledger.autoRenewPeriod.minDuration` / `maxDuration` | 2,592,000 / 8,000,001 s | Allowed auto-renew period | [LedgerConfig][ledger-autorenew] |

docs.hedera.com gives the same 1024-byte message limit and 100-byte memo for Hedera's networks ([submit message][docs-submit], [create topic][docs-create]).

## Common mistakes

- **Posting without the submit key's signature**: `INVALID_SIGNATURE`. Have the submit key sign, as well as the payer.
- **Sending more than 1024 bytes in one message** without chunking: `MESSAGE_SIZE_TOO_LARGE`, and the fee is still charged. Let the SDK chunk it, or send a hash and store the data elsewhere.
- **A chunked message too big for the SDK's default 20 chunks**: the SDK throws before sending anything ([TopicMessageSubmitTransaction.js][sdk-max-chunks-check]). Raise its max-chunks setting, or keep large data off the ledger.
- **Building chunks by hand** with a different payer per chunk, or a chunk 1 whose transaction ID isn't `initialTransactionID`: `INVALID_CHUNK_TRANSACTION_ID`.
- **Assuming one message = one sequence number**: a 5-chunk message uses 5. Count logical messages by `initialTransactionID`.
- **Submitting an empty message**: `INVALID_TOPIC_MESSAGE`.
- **Updating or deleting a topic created without an admin key**: `UNAUTHORIZED`. Only extending its expiry works. Create with an admin key if you may ever need to change it.
- **Adding a fee schedule key to a topic that never had one**: `FEE_SCHEDULE_KEY_CANNOT_BE_UPDATED`. Set it at creation.
- **A custom fee above your `max_custom_fees`**: `MAX_CUSTOM_FEE_LIMIT_EXCEEDED`. Read the topic's fees from `/api/v1/topics/{topicId}` and raise your limit, or don't post. A limit list missing the fee's denomination gives `NO_VALID_MAX_CUSTOM_FEE`.
- **Expecting consensus nodes to return messages**: they have no such query. Read from the mirror node.
- **Treating mirror `message` as text**: it is base64. Decode it, or ask for `encoding=utf-8`.
- **Reading right after submitting**: the mirror node is a few seconds behind. Retry, or subscribe with a `consensusStartTime` before your first message.

[create-proto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/consensus_create_topic.proto#L60-L168
[create-exempt]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/consensus_create_topic.proto#L137-L153
[create-expiry]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/consensus_create_topic.proto#L25-L56
[submit-proto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/consensus_submit_message.proto#L71-L95
[chunk-info]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/consensus_submit_message.proto#L35-L54
[receipt]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_receipt.proto#L76-L156
[hapi-service]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/consensus_service.proto#L48-L110
[fixed-custom-fee]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/custom_fees.proto#L325-L351
[fee-exempt-list]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/custom_fees.proto#L369-L390
[max-custom-fees]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction.proto#L769-L776
[rc-max-fees]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L1669-L1699
[submit-prechecks]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusSubmitMessageHandler.java#L101-L109
[submit-key]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusSubmitMessageHandler.java#L112-L126
[submit-fee-limits]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusSubmitMessageHandler.java#L380-L419
[submit-fee-filter]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusSubmitMessageHandler.java#L421-L446
[submit-size]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusSubmitMessageHandler.java#L186-L207
[submit-chunks]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusSubmitMessageHandler.java#L217-L244
[running-hash]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusSubmitMessageHandler.java#L255-L300
[create-checks]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusCreateTopicHandler.java#L66-L73
[delete-handler]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusDeleteTopicHandler.java#L58-L82
[update-handler]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusUpdateTopicHandler.java#L110-L127
[update-autorenew]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusUpdateTopicHandler.java#L158-L169
[update-feekey]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusUpdateTopicHandler.java#L308-L316
[consensus-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/ConsensusConfig.java#L10-L11
[topics-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TopicsConfig.java#L13-L17
[hedera-maxbytes]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L35
[hedera-memo]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L44
[ledger-autorenew]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L22-L25
[autorenew-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/AutoRenewConfig.java#L9-L21
[fee-schedule-submit]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/upgrade/simpleFeesSchedules.json#L190-L198
[fee-schedule-extras]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/upgrade/simpleFeesSchedules.json#L40-L43
[mirror-grpc]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/protobuf/src/main/proto/com/hedera/mirror/api/proto/consensus_service.proto#L14-L49
[mirror-rest]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L1196-L1300
[mirror-topicmessage]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L4449-L4492
[mirror-limit]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L5189-L5199
[mirror-encoding]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/utils.js#L1174-L1182
[sdk-chunk-size]: https://github.com/hiero-ledger/hiero-sdk-js/blob/v2.91.0/src/transaction/Transaction.js#L59
[sdk-max-chunks]: https://github.com/hiero-ledger/hiero-sdk-js/blob/v2.91.0/src/topic/TopicMessageSubmitTransaction.js#L38
[sdk-max-chunks-check]: https://github.com/hiero-ledger/hiero-sdk-js/blob/v2.91.0/src/topic/TopicMessageSubmitTransaction.js#L372-L376
[dispatch-sig]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/DispatchProcessor.java#L388
[sdk-renew]: https://github.com/hiero-ledger/hiero-sdk-js/blob/v2.91.0/src/transaction/Transaction.js#L40
[hip-991]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-991.md
[docs-fees]: https://docs.hedera.com/networks/fees
[docs-submit]: https://docs.hedera.com/native/consensus/submit-message
[docs-create]: https://docs.hedera.com/native/consensus/create-topic
[docs-mirror]: https://docs.hedera.com/operators/mirror-node
