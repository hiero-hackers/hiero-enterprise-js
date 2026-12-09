<!-- Copied from docs/hiero/network/statuses.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Statuses

Every answer from a consensus node carries a status: a value of [`ResponseCodeEnum`][rc], defined in `response_code.proto`. At [consensus node v0.79.4][tag] it has 434 values. This guide explains where they show up and lists the ones developers hit most.

## Where a status shows up

| Stage | Field | What it tells you |
| --- | --- | --- |
| Precheck, on submit | [`TransactionResponse.nodeTransactionPrecheckCode`][txresponse] | Whether the one node you sent to accepted the transaction. `OK` means accepted, not succeeded |
| Precheck, on a query | [`ResponseHeader.nodeTransactionPrecheckCode`][response-header] | Whether the query was answered. `OK` means the answer is in the response |
| After consensus | [`TransactionReceipt.status`][receipt] | The final result. `SUCCESS` or the reason it failed |

- A transaction refused at precheck never reached consensus. Nothing was charged and the mirror node has no record of it.
- A transaction that failed after consensus is on the record, and the payer was charged, usually the full fee. The mirror node shows the same name in the transaction's `result`.
- `UNKNOWN` in a receipt means the transaction hasn't reached consensus yet. Ask again.
- Some checks run at both stages: the time window, the payer's signature, the fee and the balance. The same status can come from either. See [Transactions](transactions.md) for the full lifecycle.

## How to read a status

1. **Find the stage.** A precheck code means nothing happened on the ledger. A receipt code means the transaction was ordered, charged and recorded.
2. **Read the definition.** Each value has a comment in [`response_code.proto`][rc]. Names are stable; compare names, not numbers.
3. **Decide whether a retry can help.** Only a few codes are transient: `BUSY`, `PLATFORM_TRANSACTION_NOT_CREATED`, `PLATFORM_NOT_ACTIVE`, `THROTTLED_AT_CONSENSUS`, and `UNKNOWN` on a receipt. Everything else needs a change first.
4. **Pick how to retry.** After a precheck code, resubmit the same signed bytes while they are still valid; duplicate detection keeps it from running twice. After a receipt code, the transaction ID is used: build a new transaction.

SDKs retry `BUSY` and the `PLATFORM_*` codes themselves, with backoff, and keep asking for a receipt while it is `UNKNOWN`. By the time your code sees one of these, the SDK has already given up.

## Common statuses

"Precheck" means `TransactionResponse` or the query's `ResponseHeader`; "receipt" means `TransactionReceipt.status`. "Same bytes" means resubmitting the same signed transaction; "new transaction" means a new transaction ID.

### Network and timing

| Status | Stage | Meaning | Typical cause | Fix | Retry helps? |
| --- | --- | --- | --- | --- | --- |
| [`BUSY`][busy] | Precheck | The node's throttle for this operation is full | Load; a throttled operation such as `CryptoCreate`; `CryptoGetAccountBalance` on mainnet, which is never served | Wait and retry, or use another node. Read balances from the mirror node | Yes, same bytes |
| [`PLATFORM_TRANSACTION_NOT_CREATED`][platform-not-created] | Precheck | The node couldn't queue the transaction for gossip | Backlog on that node | Retry, or use another node | Yes, same bytes |
| [`PLATFORM_NOT_ACTIVE`][platform-not-active] | Precheck | The node is starting, reconnecting or behind | Node maintenance or upgrade | Use another node | Yes, same bytes |
| [`THROTTLED_AT_CONSENSUS`][throttled-at-consensus] | Receipt | The network-wide throttle stopped it after consensus | Heavy load, often contract work | Retry after a short delay | Yes, new transaction |
| [`UNKNOWN`][unknown] | Receipt | Not reached consensus yet | Asked too early | Ask again in a second or two | Yes, ask again |
| [`RECEIPT_NOT_FOUND`][receipt-not-found] | Precheck, receipt query | The node has never seen this ID, or has dropped it | Asked a few minutes too late; wrong ID; the transaction was refused at precheck | Read it from the mirror node | Only right after submitting |
| [`INVALID_TRANSACTION_START`][invalid-start] | Precheck or receipt | The valid start is later than the node's clock | Client clock ahead | Sync the clock; start a few seconds in the past | Yes, same bytes once the start has passed |
| [`TRANSACTION_EXPIRED`][expired] | Precheck or receipt | The valid window has closed | Signed too long ago; client clock behind | Build and sign again | No, new transaction |
| [`INVALID_TRANSACTION_DURATION`][invalid-duration] | Precheck | Valid duration outside 15–180 s, or missing | Duration set too long | Use 180 s or less | No |
| [`DUPLICATE_TRANSACTION`][duplicate] | Precheck or receipt | This ID was already submitted in the last 180 s | Retrying a transaction that already went through | Read the receipt for the ID | No; the first copy is the one that counts |
| [`INVALID_NODE_ACCOUNT`][invalid-node] | Precheck | `nodeAccountID` names a different node | Sending a copy signed for one node to another | Sign a copy for each node | No |
| [`TRANSACTION_OVERSIZE`][oversize] | Precheck | Bigger than 6,144 bytes | Many signatures or a large body | Split the work; fewer signatures | No |
| [`MEMO_TOO_LONG`][memo] | Precheck | Memo over 100 UTF-8 bytes | Counting characters, not bytes | Shorten it | No |

### Payer, fees and signatures

| Status | Stage | Meaning | Typical cause | Fix | Retry helps? |
| --- | --- | --- | --- | --- | --- |
| [`PAYER_ACCOUNT_NOT_FOUND`][payer-not-found] | Precheck | The payer account doesn't exist here | Testnet account on mainnet; a Solo network that was recreated | Use an account on this network | No |
| [`INSUFFICIENT_TX_FEE`][insufficient-tx-fee] | Precheck or receipt | The maximum fee offered is below the fee | `transactionFee` too low; fee rose with the exchange rate | Raise `transactionFee`; see [Fees](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/fees/) | No, until changed |
| [`INSUFFICIENT_PAYER_BALANCE`][insufficient-payer] | Precheck or receipt | The payer can't pay the fee, or the fee plus what it sends | Empty or low payer account | Fund the payer | No, until funded |
| [`INVALID_SIGNATURE`][invalid-signature] | Precheck (payer) or receipt (other keys) | A required signature is missing or wrong | Missing a second signer, token key, or submit key; wrong key type | Add the missing signature; see [Keys and signing](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/keys-and-signing/) | No |
| [`INVALID_PAYER_SIGNATURE`][invalid-payer-signature] | Receipt | The payer's signature failed at consensus | Payer key changed after precheck | Sign with the current key. The node, not the payer, is charged | No |
| [`NOT_SUPPORTED`][not-supported] | Precheck | Operation disabled, or not allowed for this payer | A system-only operation from a user account; `high_volume` where it is off | Use a supported operation | No |

### Accounts

| Status | Stage | Meaning | Typical cause | Fix | Retry helps? |
| --- | --- | --- | --- | --- | --- |
| [`INVALID_ACCOUNT_ID`][invalid-account] | Receipt; precheck on queries | The account doesn't exist | Typo; wrong network; wrong shard or realm | Check the ID on the mirror node | No |
| [`ACCOUNT_DELETED`][account-deleted] | Receipt | The account was deleted | Using a deleted account | Use another account | No |
| [`INSUFFICIENT_ACCOUNT_BALANCE`][insufficient-account] | Receipt | A sender lacks the HBAR to send | A non-payer sender is short | Fund the sender | No, until funded |
| [`SPENDER_DOES_NOT_HAVE_ALLOWANCE`][no-allowance] | Receipt | No allowance from the owner to this spender | Approved transfer without an approval | Owner approves first (`CryptoApproveAllowance`) | No |
| [`AMOUNT_EXCEEDS_ALLOWANCE`][exceeds-allowance] | Receipt | Transfer is larger than the allowance left | Allowance used up | Owner raises the allowance | No |
| [`MAX_ENTITIES_IN_PRICE_REGIME_HAVE_BEEN_CREATED`][max-entities] | Receipt | The network's cap for this entity type is reached | Cap such as [`accounts.maxNumber`][accounts-max] hit, mostly on small private networks | Raise the property, or remove entities | No |

### Tokens

| Status | Stage | Meaning | Typical cause | Fix | Retry helps? |
| --- | --- | --- | --- | --- | --- |
| [`INVALID_TOKEN_ID`][invalid-token] | Receipt | The token doesn't exist | Typo; wrong network | Check the ID | No |
| [`TOKEN_NOT_ASSOCIATED_TO_ACCOUNT`][not-associated] | Receipt | The account isn't associated with the token | Sending to an account with no association and no free auto-association slot | Receiver associates, or uses auto-associations; see [Tokens](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/tokens/) | No |
| [`TOKEN_ALREADY_ASSOCIATED_TO_ACCOUNT`][already-associated] | Receipt | The association exists | Associating twice | Treat as done | No |
| [`NO_REMAINING_AUTOMATIC_ASSOCIATIONS`][no-auto] | Receipt | The account's auto-association slots are used up | Receiving a new token type past `max_automatic_token_associations` | Associate explicitly, or raise the account's limit | No |
| [`INSUFFICIENT_TOKEN_BALANCE`][insufficient-token] | Receipt | The sender has too few tokens | Amount in the smallest unit is too high (decimals) | Check balance and decimals | No |
| [`ACCOUNT_FROZEN_FOR_TOKEN`][frozen] | Receipt | The account is frozen for this token | Freeze key froze it; or the token has `freezeDefault` set | Freeze key holder unfreezes it | No |
| [`ACCOUNT_KYC_NOT_GRANTED_FOR_TOKEN`][kyc] | Receipt | The token has a KYC key and the account has no KYC | KYC not granted yet | KYC key holder grants it | No |
| [`TOKEN_WAS_DELETED`][token-deleted] | Receipt | The token is deleted | Admin key deleted it | None; the token is gone | No |
| [`TOKEN_IS_PAUSED`][token-paused] | Receipt | The token is paused | Pause key paused it | Pause key holder unpauses it | No |

### Topics, contracts, schedules and batches

| Status | Stage | Meaning | Typical cause | Fix | Retry helps? |
| --- | --- | --- | --- | --- | --- |
| [`INVALID_TOPIC_ID`][invalid-topic] | Receipt; precheck on topic queries | The topic doesn't exist | Typo; wrong network; topic deleted | Check the ID; see [Topics](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/topics/) | No |
| [`CONTRACT_REVERT_EXECUTED`][revert] | Receipt | The contract ran `REVERT` | A `require` failed | Read the revert reason in the record's contract result or on the mirror node | No |
| [`INSUFFICIENT_GAS`][insufficient-gas] | Precheck (below intrinsic gas) or receipt (ran out) | Not enough gas | Gas limit too low | Estimate gas and add a margin | No, until raised |
| [`MAX_GAS_LIMIT_EXCEEDED`][max-gas] | Receipt | Gas limit above the per-transaction cap | Limit over 15,000,000 ([`contracts.maxGasPerTransaction`][contracts-gas]) | Lower the gas limit | No |
| [`INVALID_SCHEDULE_ID`][invalid-schedule] | Receipt | The schedule doesn't exist, or has expired, been deleted or executed | Signing a schedule that already ran or expired | Check the schedule on the mirror node | No |
| [`IDENTICAL_SCHEDULE_ALREADY_CREATED`][identical-schedule] | Receipt | The same schedule exists | Creating it twice | Sign the existing one; its ID is in the receipt | No |
| [`INNER_TRANSACTION_FAILED`][inner-failed] | Receipt | An inner transaction of an atomic batch failed, so nothing ran | One bad inner transaction | Find the failing inner transaction in the child records and fix it | No, new batch |
| [`FAIL_INVALID`][fail-invalid] | Receipt | Internal error in the node | A network bug | Report it with the transaction ID; the fee is still charged | Sometimes |

## Rare cases

- `BUSY` can also appear in a receipt, for a transaction caught by a network upgrade: the node records it as `BUSY` instead of running it ([HandleWorkflow][handle-busy]). Resubmit as a new transaction.
- `RECORD_NOT_FOUND` is the record query's version of `RECEIPT_NOT_FOUND`.
- A receipt can include the statuses of duplicates and children: set `includeDuplicates` or `include_child_receipts` on the query.

[tag]: https://github.com/hiero-ledger/hiero-consensus-node/tree/v0.79.4
[rc]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto
[txresponse]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_response.proto#L39-L47
[response-header]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_header.proto#L33-L39
[receipt]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_receipt.proto#L35-L43
[busy]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L90-L93
[platform-not-created]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L380-L383
[platform-not-active]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L370-L373
[throttled-at-consensus]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L1569-L1573
[unknown]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L135-L139
[receipt-not-found]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L120-L123
[invalid-start]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L52-L55
[expired]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L46-L50
[invalid-duration]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L57-L62
[duplicate]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L84-L88
[invalid-node]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L40-L44
[oversize]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L355-L358
[memo]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L69-L72
[payer-not-found]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L35-L38
[insufficient-tx-fee]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L74-L77
[insufficient-payer]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L79-L82
[invalid-signature]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L64-L67
[invalid-payer-signature]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L247-L250
[not-supported]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L95-L98
[invalid-account]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L105-L108
[account-deleted]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L395-L398
[insufficient-account]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L171-L174
[no-allowance]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L1155-L1158
[exceeds-allowance]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L1160-L1163
[max-entities]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L1325-L1328
[accounts-max]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/AccountsConfig.java#L27
[invalid-token]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L652
[not-associated]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L669
[already-associated]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L679
[no-auto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L992-L995
[insufficient-token]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L663
[frozen]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L650
[kyc]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L661
[token-deleted]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L664
[token-paused]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L1008-L1011
[invalid-topic]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L606-L609
[revert]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L196-L199
[insufficient-gas]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L181-L184
[max-gas]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L591-L594
[contracts-gas]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/ContractsConfig.java#L37-L38
[invalid-schedule]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L687-L690
[identical-schedule]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L732-L735
[inner-failed]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L1717-L1720
[fail-invalid]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/response_code.proto#L146-L149
[handle-busy]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/HandleWorkflow.java#L916-L928
