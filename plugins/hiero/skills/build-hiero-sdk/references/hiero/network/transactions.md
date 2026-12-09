<!-- Copied from docs/hiero/network/transactions.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Transactions

A transaction is a signed protobuf message sent to one consensus node. That node checks it, the network puts it in consensus order, and every node applies it in the same order. The result is a receipt and a record.

Every number below was checked against [consensus node v0.79.4][tag], unless the line says otherwise. Most limits are network properties: Hedera mainnet sets its values in file `0.0.121`, and a private network or Solo can change them. Where docs.hedera.com gives a mainnet value, it matches the code default unless noted.

## Lifecycle

1. **Build.** Fill a [`TransactionBody`][body]: `transactionID`, `nodeAccountID`, `transactionFee` (the most the payer will pay), `transactionValidDuration`, an optional `memo`, and exactly one operation in `data`, such as `cryptoTransfer`.
2. **Freeze.** Serialize the body to `bodyBytes`. Signatures cover these exact bytes, so nothing in the body can change after this. "Freeze" is the SDK word for this step.
3. **Sign.** The payer signs, plus every other key the operation needs. Signatures go in the `sigMap` of a `SignedTransaction`. See [Keys and signing](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/keys-and-signing/).
4. **Submit.** Send the `Transaction` over gRPC to the node named in `nodeAccountID`, for example `CryptoService.cryptoTransfer`.
5. **Precheck.** The node runs [its ingest checks][ingest], in this order: size and parsing, that it is the named node, the time window, duplicates, throttles, the operation's own syntax checks, that the payer exists, the payer's signature, and that the payer can pay. It answers with a [`TransactionResponse`][txresponse]. `OK` only means "this node accepted it and will gossip it".
6. **Consensus.** The node gossips the transaction. The network gives it a consensus timestamp: the median of the times the nodes received it.
7. **Handle.** Every node checks it again against current state ([time window, payer signature, duplicates, full fee][dispatch]) and then executes it. The outcome is a final status, such as `SUCCESS` or `INSUFFICIENT_TOKEN_BALANCE`.
8. **Receipt and record.** Ask any node for the receipt or record by transaction ID, or read it from the [mirror node](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/mirror-node/).

A precheck failure costs the payer nothing: the transaction never reached consensus. A failure after consensus is recorded and is charged; see [Fees](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/fees/).

## Transaction ID

A [`TransactionID`][txid] is the payer's `accountID` plus a `transactionValidStart` timestamp. It is written `0.0.1234@1700000000.123456789`; the mirror node REST API writes the same ID as `0.0.1234-1700000000-123456789`.

- The payer pays all fees and must sign.
- The ID identifies the transaction for receipts, records and duplicate detection. It is not a hash.
- `scheduled` and `nonce` are set by the network only, for scheduled and child transactions. A user transaction that sets either gets [`TRANSACTION_ID_FIELD_NOT_ALLOWED`][checkid].

## Valid start and valid duration

A transaction is valid from `transactionValidStart` for `transactionValidDuration` seconds.

| Rule | Value | Property | Status if broken |
| --- | --- | --- | --- |
| Longest valid duration | 180 s | [`hedera.transaction.maxValidDuration`][maxvalid] | `INVALID_TRANSACTION_DURATION` |
| Shortest valid duration | 15 s | [`hedera.transaction.minValidDuration`][minvalid] | `INVALID_TRANSACTION_DURATION` |
| Life left when a node accepts it | at least 10 s | [`hedera.transaction.minValidityBufferSecs`][buffer] | `TRANSACTION_EXPIRED` |

- The network has no default duration: a body without one fails with `INVALID_TRANSACTION_DURATION`. The SDKs default to 120 s ([docs.hedera.com][modify-fields]).
- The valid start must be earlier than the node's clock. A start in the future gets [`INVALID_TRANSACTION_START`][timebox].
- At precheck the node compares against its own wall clock. At handle it compares against consensus time, without the 10 s buffer. A transaction that expires while waiting for consensus fails with `TRANSACTION_EXPIRED` in the receipt, and [the submitting node pays][dispatch], not the payer.

### Clock skew

The client picks the valid start, so the client's clock matters.

- Client clock ahead of the node's: `INVALID_TRANSACTION_START`.
- Client clock behind by more than the duration minus 10 s (170 s with a 180 s duration): `TRANSACTION_EXPIRED`.
- Keep the client clock in sync (NTP). Setting the valid start a few seconds in the past absorbs small skew.
- A signed transaction is only good for its duration. To collect signatures over hours or days, use a [scheduled transaction](#scheduled-transactions).

## The node account ID

`nodeAccountID` names the one node that may submit the transaction. It is inside the signed body, so it can't be changed after signing. [A node rejects a transaction addressed to another node][ingest] with `INVALID_NODE_ACCOUNT`.

The binding exists because the submitting node is paid the node fee and is held responsible for what it forwards: if it gossips a transaction that fails its checks, [the node pays][dispatch].

To fail over to another node, build and sign one copy of the body per node, all with the same transaction ID. Duplicate detection makes sure at most one copy executes. SDKs do this for you.

## Duplicate detection

A transaction ID can execute once. A node remembers every ID whose valid start is within the last [`hedera.transaction.maxValidDuration`][dedup] (180 s). After that, the ID's valid start has passed anyway, so the ID can't be reused.

- At precheck, a node that has already seen the ID answers [`DUPLICATE_TRANSACTION`][submit].
- If two copies still reach consensus, the first executes. A later copy from the same node fails with `DUPLICATE_TRANSACTION` charged to that node; a copy from a different node [charges the payer][submission-note] the node and network fees, without the service fee.
- When a submission times out and you don't know if it landed, resubmit the **same signed bytes**. You get either a normal result or `DUPLICATE_TRANSACTION`, and either way it executed once. Building a new transaction gives it a new ID and can execute it twice.

## Precheck status and final status

There are two different statuses:

- **Precheck**: `TransactionResponse.nodeTransactionPrecheckCode`, from the one node you sent to. `OK` or a reason it was refused, such as `BUSY`.
- **Final**: `TransactionReceipt.status`, after consensus. `SUCCESS` or a reason it failed, such as `INVALID_SIGNATURE`.

`OK` at precheck is not success. Always read the receipt. [Statuses](statuses.md) lists which codes come at which stage.

## Receipts and records

| | Receipt | Record |
| --- | --- | --- |
| Holds | [Status, new entity IDs, exchange rate, topic sequence number, new NFT serials, `scheduledTransactionID`][receipt] | The receipt plus [consensus timestamp, fee charged, HBAR and token transfers, auto-associations, contract result, parent timestamp][record] |
| Query | `TransactionGetReceipt` | `TransactionGetRecord` |
| Cost | [Free][receipt-query]; it has its own throttle | A query fee (see [Fees](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/fees/)) |

How long a consensus node keeps them:

- Until the transaction's valid start is more than [`hedera.transaction.maxValidDuration`][purge] (180 s) behind consensus time. That is about three minutes, and less if the transaction reached consensus late in its window.
- Before consensus, a node that knows the ID answers the receipt query with status `UNKNOWN`. Ask again.
- A node that has never seen the ID, or has dropped it, answers [`RECEIPT_NOT_FOUND`][receipt-handler] (`RECORD_NOT_FOUND` for records).

The mirror node keeps every transaction for good: `GET /api/v1/transactions/{transactionId}`. It trails consensus by a few seconds. Use it for anything older than a few minutes; see [Mirror node](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/mirror-node/).

Both queries take `includeDuplicates` and `include_child_receipts` / `include_child_records` [flags][receipt-flags].

## Child and preceding transactions

One user transaction can create others, each with its own record:

- **Preceding**: created just before the parent, with a slightly earlier consensus timestamp. The usual case is auto account creation: a transfer to an unused alias first creates the account. The parent's payer pays for both ([docs.hedera.com][auto-create]; see [Accounts](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/accounts/)).
- **Following (children)**: created after the parent, such as the token operations a smart contract runs through the HTS system contract.
- **Scheduled**: when a schedule executes, the executed transaction gets its own record. Its ID is the `ScheduleCreate` ID with `scheduled` set ([basic_types.proto][txid]).

Child IDs reuse the parent's payer and valid start with `nonce` 1, 2, 3 and so on ([docs.hedera.com][properties]). A transaction may create at most [3 preceding and 50 following][consensus-config] records (`consensus.handle.maxPrecedingRecords`, `consensus.handle.maxFollowingRecords`); past that it fails with `MAX_CHILD_RECORDS_EXCEEDED`.

## Limits

| Limit | Default | Property | Status |
| --- | --- | --- | --- |
| Signed transaction size, signatures included | 6,144 bytes | [`hedera.transaction.maxBytes`][maxbytes] | `TRANSACTION_OVERSIZE` |
| `EthereumTransaction` size (HIP-1086 jumbo) | 133,120 bytes | [`jumboTransactions.maxTxnSize`][jumbo] | `TRANSACTION_OVERSIZE` |
| Size when the payer is a system account (0.0.2, 0.0.42–0.0.799) | 133,120 bytes | [`governanceTransactions.maxTxnSize`][governance] | `TRANSACTION_OVERSIZE` |
| Memo | 100 bytes of UTF-8 | [`hedera.transaction.maxMemoUtf8Bytes`][memo] | [`MEMO_TOO_LONG`][checkmemo]; a zero byte gives `INVALID_ZERO_BYTE_IN_STRING` |
| HBAR transfers in one `CryptoTransfer` | 10 | [`ledger.transfers.maxLen`][ledger-transfers] | [`TRANSFER_LIST_SIZE_LIMIT_EXCEEDED`][transfer-validator] |
| Fungible token transfers in one `CryptoTransfer` | 10 | [`ledger.tokenTransfers.maxLen`][ledger-transfers] | `TOKEN_TRANSFER_LIST_SIZE_LIMIT_EXCEEDED` |
| NFT transfers in one `CryptoTransfer` | 10 | [`ledger.nftTransfers.maxLen`][ledger-transfers] | `BATCH_SIZE_LIMIT_EXCEEDED` |
| Balance changes once custom fees are added | 20 | [`ledger.xferBalanceChanges.maxLen`][ledger-xfer] | [`CUSTOM_FEE_CHARGING_EXCEEDED_MAX_ACCOUNT_AMOUNTS`][custom-fee-step] |
| Inner transactions in an atomic batch | 50 | [`atomicBatch.maxNumberOfTransactions`][batch-config] | `BATCH_SIZE_LIMIT_EXCEEDED` |

docs.hedera.com gives the same [6,144-byte][tx-index], [100-byte memo and 180 s][properties] values for mainnet.

## Scheduled transactions

A [`ScheduleCreate`][schedule-create] stores a transaction on the network so its signatures can be collected over time. Other signers add theirs with `ScheduleSign`.

- **Who signs**: every key the inner transaction needs, including the key of the account that pays for it. That payer is `payerAccountID`, or the `ScheduleCreate` payer when unset. Signatures on the `ScheduleCreate` itself count too.
- **When it runs**: as soon as the required keys have signed. With `wait_for_expiry` set, it runs at `expiration_time` instead, and only if the signatures are complete then.
- **Expiry**: without `expiration_time`, a schedule lives [1,800 s (30 min)][ledger-schedule] (`ledger.schedule.txExpiryTimeSecs`). `expiration_time` can be up to [5,356,800 s (62 days)][scheduling-config] ahead (`scheduling.maxExpirationFutureSeconds`, with `scheduling.longTermEnabled`, true by default); further gives [`SCHEDULE_EXPIRATION_TIME_TOO_FAR_IN_FUTURE`][schedule-handler]. A schedule that expires unsigned never runs.
- **What can be scheduled**: the types in [`scheduling.whitelist`][scheduling-config], such as `CryptoTransfer`, `TokenMint`, `ConsensusSubmitMessage` and `ContractCall`.
- **Same schedule twice**: fails with `IDENTICAL_SCHEDULE_ALREADY_CREATED`, and the receipt holds the existing `scheduleID`.
- **Fees**: the `ScheduleCreate` payer pays for the create. When the schedule runs, its payer pays only the service fee of the inner transaction, [no node or network fee][schedule-create].

## Atomic batches

[HIP-551][hip-551] batches are live: the HIP is Final (release v0.66) and [`atomicBatch.isEnabled`][batch-config] is true at v0.79.4. An `AtomicBatch` transaction carries a list of signed inner transactions ([`AtomicBatchTransactionBody`][batch-body]) and runs them all or none.

- Each inner transaction has its own ID, payer and signatures, sets `batch_key`, and sets `nodeAccountID` to `0.0.0` ([checks][batch-handler]).
- The outer transaction is signed by its payer and by every inner `batch_key`. It is a normal transaction, so the 6,144-byte limit covers the whole batch.
- At most 50 inner transactions. `Freeze`, `AtomicBatch`, `ScheduleCreate` and `ScheduleSign` are not allowed inside ([`atomicBatch.blacklist`][batch-config]). At most one contract operation, and it must be last.
- If one inner transaction fails, every change is rolled back and the batch fails with `INNER_TRANSACTION_FAILED`. Each inner payer is still charged for its transaction ([docs.hedera.com][properties]).

## Throttles and BUSY

Each node limits how many transactions of each type it accepts per second. The limits come from the throttle definitions in file [`0.0.123`][files-config] (`files.throttleDefinitions`); each node enforces [its share][throttle-split] of the network-wide number.

- Over the limit, the node answers `BUSY` at precheck. Nothing is charged. Retry after a short wait, or send the copy signed for another node.
- `PLATFORM_TRANSACTION_NOT_CREATED` means the node [couldn't queue the transaction][submit] for gossip; `PLATFORM_NOT_ACTIVE` means the node is starting, reconnecting or behind. Both are transient: retry, or use another node.
- SDKs retry `BUSY` and the `PLATFORM_*` codes themselves, with backoff.
- After consensus there is a second throttle. A transaction it stops fails with `THROTTLED_AT_CONSENSUS` in the receipt. The ID has been used, so retry with a new transaction.
- Smart contract calls are throttled by EVM work (HIP-1249): [`contracts.throttle.throttleByOpsDuration`][contracts-throttle] is true and `contracts.throttle.throttleByGas` is false by default.
- A query type with no throttle group is [always refused][throttle-null] with `BUSY`. On mainnet that is `CryptoGetAccountBalance`: it has no group in the [mainnet throttles][mainnet-throttles] at v0.79.4, after being [deprecated in release v0.77][release-notes]. Read balances from the mirror node.

Mainnet limits are published on [docs.hedera.com][mainnet], for example 10,000 TPS for transfers and 5 TPS for `ConsensusCreateTopic`. Entity creation can also opt in to separate high-volume throttles with variable pricing ([HIP-1313][hip-1313]); see [Fees](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/fees/).

## Common mistakes

| Mistake | Status | Fix |
| --- | --- | --- |
| Treating precheck `OK` as success | A failure in the receipt, such as `INVALID_SIGNATURE` | Always get the receipt or record |
| Client clock ahead of the network | `INVALID_TRANSACTION_START` | Sync the clock; set the valid start a few seconds in the past |
| Signing now and submitting minutes later | `TRANSACTION_EXPIRED` | Sign just before submitting, or use a scheduled transaction |
| Valid duration over 180 s | `INVALID_TRANSACTION_DURATION` | Use 180 s or less |
| Sending a signed transaction to a different node | `INVALID_NODE_ACCOUNT` | Sign a copy for each node you may use |
| Rebuilding a transaction after a timeout | None: it can execute twice | Resubmit the same signed bytes, then read the receipt |
| Retrying a transaction that already landed | `DUPLICATE_TRANSACTION` | Read the receipt for that ID |
| Asking a consensus node for a receipt after a few minutes | `RECEIPT_NOT_FOUND` | Read the transaction from the mirror node |
| Counting the memo in characters | `MEMO_TOO_LONG` | Count UTF-8 bytes; the limit is 100 |
| Too many signatures or too much data | `TRANSACTION_OVERSIZE` | Stay under 6,144 bytes; split the work, or use `FileAppend` for file content |
| More than 10 HBAR transfers in one transfer | `TRANSFER_LIST_SIZE_LIMIT_EXCEEDED` | Split into several transfers, or an atomic batch |
| Setting `scheduled` or `nonce` in the ID | `TRANSACTION_ID_FIELD_NOT_ALLOWED` | Leave them unset |
| Inner batch transaction with a real node ID or no batch key | `INVALID_NODE_ACCOUNT_ID`, `MISSING_BATCH_KEY` | Set `nodeAccountID` to `0.0.0` and set `batch_key` |
| Schedule expiry more than 62 days ahead | `SCHEDULE_EXPIRATION_TIME_TOO_FAR_IN_FUTURE` | Pick an earlier `expiration_time` |
| Resubmitting the same bytes after `THROTTLED_AT_CONSENSUS` | `DUPLICATE_TRANSACTION` | Build a new transaction with a new ID |

[tag]: https://github.com/hiero-ledger/hiero-consensus-node/tree/v0.79.4
[body]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction.proto#L184-L264
[txid]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L380-L441
[txresponse]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_response.proto#L26-L60
[ingest]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/ingest/IngestChecker.java#L301-L392
[dispatch]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/dispatch/DispatchValidator.java#L110-L206
[checkid]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/TransactionChecker.java#L594-L617
[timebox]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/TransactionChecker.java#L552-L585
[maxbytes]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L34-L36
[memo]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L44-L45
[maxvalid]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L47-L48
[minvalid]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L50-L51
[buffer]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L53-L54
[jumbo]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/JumboTransactionsConfig.java#L13-L26
[governance]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/GovernanceTransactionsConfig.java#L9-L12
[checkmemo]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app-spi/src/main/java/com/hedera/node/app/spi/validation/PreCheckValidator.java#L33-L48
[ledger-transfers]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L29-L32
[ledger-xfer]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L26-L27
[ledger-schedule]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L35-L36
[transfer-validator]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/validators/CryptoTransferValidator.java#L119-L157
[custom-fee-step]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/CustomFeeAssessmentStep.java#L219-L226
[batch-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/AtomicBatchConfig.java#L9-L14
[batch-body]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction.proto#L786-L795
[batch-handler]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-util-service-impl/src/main/java/com/hedera/node/app/service/util/impl/handlers/AtomicBatchHandler.java#L100-L131
[consensus-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/ConsensusConfig.java#L12-L15
[scheduling-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/SchedulingConfig.java#L13-L29
[schedule-create]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/schedule_create.proto#L30-L90
[schedule-handler]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-schedule-service-impl/src/main/java/com/hedera/node/app/service/schedule/impl/handlers/ScheduleCreateHandler.java#L255-L268
[dedup]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/state/recordcache/DeduplicationCacheImpl.java#L89-L98
[submit]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/ingest/SubmissionManager.java#L116-L162
[submission-note]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/ingest/SubmissionManager.java#L40-L50
[receipt]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_receipt.proto#L35-L182
[record]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_record.proto#L35-L220
[receipt-query]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_get_receipt.proto#L39-L53
[receipt-flags]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_get_receipt.proto#L88-L106
[purge]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/state/recordcache/RecordCacheImpl.java#L395-L405
[receipt-handler]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-network-admin-service-impl/src/main/java/com/hedera/node/app/service/networkadmin/impl/handlers/NetworkTransactionGetReceiptHandler.java#L76-L104
[files-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/FilesConfig.java#L35-L36
[throttle-split]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/throttle/ThrottleAccumulator.java#L1236-L1243
[throttle-null]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/throttle/ThrottleAccumulator.java#L285-L289
[mainnet-throttles]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/upgrade/throttles.json
[contracts-throttle]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/ContractsConfig.java#L74-L78
[hip-551]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-551.md
[hip-1313]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-1313.md
[modify-fields]: https://docs.hedera.com/native/transactions/modify-fields
[tx-index]: https://docs.hedera.com/native/transactions
[properties]: https://docs.hedera.com/learn/core-concepts/transactions/properties
[auto-create]: https://docs.hedera.com/learn/core-concepts/accounts/auto-account-creation
[mainnet]: https://docs.hedera.com/networks/mainnet
[release-notes]: https://docs.hedera.com/networks/release-notes/services
