<!-- Copied from docs/hiero/network/fees.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Fees

Every transaction, and most queries, costs a fee. Prices are set in US dollars and charged in HBAR at the network's current exchange rate, so a transaction costs about the same in dollars from day to day while its HBAR price moves.

Every number below was checked against [consensus node v0.79.4][tag], unless the line says otherwise.

## Units

- 1 HBAR = 100,000,000 tinybars. Fees are charged, and `transactionFee` is set, in tinybars.
- Prices are stored in tinycents: 100,000,000 tinycents = 1 US cent, so 10,000,000,000 tinycents = $1 ([fee_schedule.proto][fee-proto]).

## How a fee is computed

As of v0.79.4 every transaction and query is priced with **simple fees** ([HIP-1261][hip-1261], Final, first released in v0.73). Release v0.77 moved the last transactions and queries onto it and removed the old fee calculation ([release notes][release-notes]).

The prices live in a JSON fee schedule in system file **`0.0.113`** ([`files.simpleFeesSchedules`][files-config]). The old fee schedule file, `0.0.111`, was [retired in v0.79][retire-111]; older guides that mention `0.0.111` or "resource-based" fees describe the previous model.

A fee has three parts:

```text
total = node fee + network fee + service fee
```

| Part | Pays for | How it's priced (v0.79.4 schedule) |
| --- | --- | --- |
| Node | The submitting node's checks and gossip | Same for every transaction: a [base of 100,000 tinycents ($0.00001)][schedule-node], plus extras for more than 1 signature or more than 1,350 bytes |
| Network | Consensus, signature checks, storage | The node fee times a [multiplier of 9][schedule-node] |
| Service | Executing the operation | A base fee per transaction type, plus extras such as keys, NFT serials, token types or message bytes |

An "extra" is a per-unit charge with an included count: a `CryptoCreate` includes 1 key, and each extra key adds to the service fee. [docs.hedera.com][fee-model] lists every extra and works through examples.

Two worked examples from the [v0.79.4 schedule][schedule-file]:

- An HBAR `CryptoTransfer` with one signature: service base 0, so the total is 100,000 + 900,000 = 1,000,000 tinycents = **$0.0001**.
- A `CryptoCreate` with one key: 100,000 + 900,000 + 499,000,000 = 500,000,000 tinycents = **$0.05**.

The mainnet file `0.0.113` can be updated between releases, so treat the repository copy as a snapshot.

## From dollars to HBAR

System file **`0.0.112`** ([`files.exchangeRates`][files-config]) holds an [`ExchangeRateSet`][exchange-rate]: a `currentRate` and a `nextRate`, each with `hbarEquiv`, `centEquiv` and an `expirationTime`. The conversion is:

```text
tinybars = tinycents × hbarEquiv / centEquiv
```

Every receipt carries the exchange rate used. The mirror node serves the current one at `GET /api/v1/network/exchangerate` ([docs.hedera.com][rest-network]).

## Who pays

- **The payer** is the account in the `TransactionID`. It signs and pays the whole fee.
- **`transactionFee` is a maximum**, in tinybars. The network [never charges more][body-fee] than this and charges the actual fee, which is usually less.
- Fees go to the fee collection account `0.0.802` and are paid out once a day ([HIP-1259][hip-1259]).

What gets charged depends on how far the transaction got ([docs.hedera.com][fee-model]):

| Outcome | Charged to | Parts |
| --- | --- | --- |
| Rejected at precheck, such as `BUSY` or `INSUFFICIENT_PAYER_BALANCE` | Nobody | None |
| Executed, `SUCCESS` or failed in execution (such as `INSUFFICIENT_TOKEN_BALANCE`) | Payer | All three |
| Reached consensus but not executed (throttled at consensus, a duplicate, the rest of a failed batch) | Payer | Node + network |
| The node should have rejected it (expired, bad payer signature) | The submitting node | Network |

A failed transaction is not free. Check what you can before you submit.

Other payers:

- **Scheduled transactions**: the `ScheduleCreate` payer pays for the create. When the schedule runs, its payer pays only the inner transaction's service fee ([schedule_create.proto][schedule-create]).
- **Atomic batches**: the outer payer pays for the batch, and each inner payer pays for its own transaction, even when the batch fails ([docs.hedera.com][properties]).
- **Auto account creation**: the payer of the transfer also pays for creating the account ([docs.hedera.com][auto-create]).

## INSUFFICIENT_TX_FEE or INSUFFICIENT_PAYER_BALANCE

The [same check][solvency] gives two different answers:

| Status | Means | Fix |
| --- | --- | --- |
| `INSUFFICIENT_TX_FEE` | The `transactionFee` you offered is less than the fee | Raise `transactionFee` |
| `INSUFFICIENT_PAYER_BALANCE` | The payer's balance is less than the fee, or less than the fee plus what the transaction will spend | Fund the payer |

- At precheck the node checks only the node and network parts ([ingest check][solvency-ingest]). A maximum that covers those but not the service fee passes precheck and then fails after consensus with `INSUFFICIENT_TX_FEE`; the payer is charged the node and network parts.
- At precheck, "what the transaction will spend" includes the HBAR the payer sends in a transfer, a new account's initial balance, and a contract call's value plus gas limit × gas price ([additional costs][additional-costs]).
- When precheck answers `INSUFFICIENT_TX_FEE`, the `cost` field of the [`TransactionResponse`][txresponse] holds the fee the node would have accepted.

## Query fees

A paid query carries a payment in its [`QueryHeader`][query-header]: a signed `CryptoTransfer` from the payer to the node's account.

- Ask the price first with `responseType = COST_ANSWER` and no payment. The answer is in `ResponseHeader.cost`.
- Underpaying gives `INSUFFICIENT_TX_FEE` in the query response.
- Most queries cost about **$0.0001**: a base of 84 tinycents plus the node and network fees ([schedule][schedule-getinfo]).

Free queries:

- **`TransactionGetReceipt`** is free and its payment must be empty ([proto][receipt-query]). It has its own throttle bucket.
- **`CryptoGetAccountBalance`** is marked free in the schedule, but on mainnet it has no throttle group at v0.79.4, so nodes answer `BUSY` ([release v0.77][release-notes] deprecated it). Read balances from the mirror node.
- **Mirror node** REST queries cost no HBAR. Use them for balances, history and anything older than a few minutes; see [Mirror node](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/mirror-node/).

## Typical fees

Approximate USD prices for mainnet, from [docs.hedera.com/networks/fees][fees-table] as of 2026-11-30 (mainnet runs v0.79 since 2026-11-18). Each one matches the [v0.79.4 schedule][schedule-file]. The HBAR price depends on the exchange rate at the time.

| Operation | USD |
| --- | --- |
| `CryptoTransfer`, HBAR only | $0.0001 |
| `CryptoCreate` | $0.05 |
| `TokenCreate` | $1.00 |
| `TokenAssociate` | $0.05 |
| `TokenMint`, fungible / one NFT | $0.001 / $0.02 |
| `ConsensusCreateTopic` | $0.01 |
| `ConsensusSubmitMessage` | $0.0008 for 1 KB; $0.00017 up to 100 bytes |
| `ScheduleCreate` | $0.01 |
| `AtomicBatch`, the outer transaction | $0.001 |
| Most queries, such as `CryptoGetInfo` | $0.0001 |
| Each extra signature | $0.00001 in the node fee |

Don't hard-code these. Link the [fee table][fees-table] or the [fee estimator][estimator], and estimate per transaction.

## Estimating a fee

- **Mirror node**: `POST /api/v1/network/fees` takes a protobuf-encoded transaction and returns the node, network and service parts in tinycents ([docs.hedera.com][rest-network]). The SDKs wrap this as a fee estimate query ([docs.hedera.com][fee-estimation]).
- **By hand**: read the schedule in `0.0.113` with `FileGetContents`, add base fee and extras, and convert with `0.0.112`.
- **After the fact**: the record's `transactionFee` and the mirror node's `charged_tx_fee` show what was charged.

Then set `transactionFee` with headroom: the exchange rate moves, and extra signatures or bytes add to the fee.

## High-volume pricing

Entity-creation transactions can set `high_volume = true` in the [`TransactionBody`][body-hv] to use a separate throttle pool ([HIP-1313][hip-1313]). The price there rises with how busy that pool is, and can be far above the normal fee. The record shows the multiplier in `high_volume_pricing_multiplier`. Set a `transactionFee` you can afford. See [docs.hedera.com][high-volume].

## Gas for smart contracts

`ContractCall`, `ContractCreate` and `EthereumTransaction` also pay for gas.

- The gas price comes from the fee schedule: [852 tinycents per gas][schedule-gas], converted to tinybars at the exchange rate. Inside the EVM, `tx.gasprice` is in tinybars ([docs.hedera.com][gas-fees]).
- A `ContractCall` has a service base of 0 and is [exempt from node and network fees][schedule-contractcall], so it pays only for gas.
- The gas limit per transaction is 15,000,000 ([`contracts.maxGasPerTransaction`][contracts-gas]). Above it: `MAX_GAS_LIMIT_EXCEEDED`.
- Unused gas is refunded in full ([`contracts.maxRefundPercentOfGasLimit`][contracts-refund] is 100), so you pay for gas used.
- Too little gas fails with `INSUFFICIENT_GAS`, at precheck when it is below the intrinsic cost, otherwise after execution, with the gas used charged.

## Custom fees

Token and topic custom fees are paid by the sender or submitter to a collector, on top of the network fee. See [Tokens](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/tokens/) and [Topics](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/topics/).

## Common mistakes

| Mistake | Status | Fix |
| --- | --- | --- |
| Leaving `transactionFee` at a low default for an expensive operation, such as `TokenCreate` ($1) | `INSUFFICIENT_TX_FEE` | Set `transactionFee` above the estimate |
| Hard-coding a fee in HBAR | `INSUFFICIENT_TX_FEE` once the exchange rate moves | Estimate in USD and convert, or leave headroom |
| Payer has no HBAR, or not enough for fee plus amount sent | `INSUFFICIENT_PAYER_BALANCE` | Fund the payer; on testnet use the faucet |
| Reading `INSUFFICIENT_PAYER_BALANCE` as "raise the max fee" | `INSUFFICIENT_PAYER_BALANCE` again | Raise the balance, not `transactionFee` |
| Assuming a failed transaction is free | A failure status, with the fee charged | Validate inputs before submitting |
| Using `AccountBalanceQuery` on mainnet | `BUSY` | Read the balance from the mirror node |
| Underpaying a paid query | `INSUFFICIENT_TX_FEE` | Ask with `COST_ANSWER` first |
| Gas limit above 15 million | `MAX_GAS_LIMIT_EXCEEDED` | Lower the gas limit |
| Gas limit too low | `INSUFFICIENT_GAS` | Estimate gas first and add a margin |
| `high_volume` set with a large `transactionFee` | `SUCCESS`, at many times the normal price | Cap `transactionFee` at what you will pay |

[tag]: https://github.com/hiero-ledger/hiero-consensus-node/tree/v0.79.4
[fee-proto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/fees/fee_schedule.proto#L1-L10
[hip-1261]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-1261.md
[hip-1259]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-1259.md
[hip-1313]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-1313.md
[release-notes]: https://docs.hedera.com/networks/release-notes/services
[retire-111]: https://github.com/hiero-ledger/hiero-consensus-node/pull/26487
[files-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/FilesConfig.java#L21-L25
[schedule-file]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/upgrade/simpleFeesSchedules.json
[schedule-node]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/upgrade/simpleFeesSchedules.json#L2-L15
[schedule-gas]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/upgrade/simpleFeesSchedules.json#L28
[schedule-getinfo]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/upgrade/simpleFeesSchedules.json#L138-L142
[schedule-contractcall]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/upgrade/simpleFeesSchedules.json#L638-L643
[exchange-rate]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/exchange_rate.proto#L30-L90
[body-fee]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction.proto#L220-L230
[body-hv]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction.proto#L778-L783
[txresponse]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_response.proto#L26-L60
[query-header]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/query_header.proto#L52-L81
[receipt-query]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_get_receipt.proto#L39-L53
[schedule-create]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/schedule_create.proto#L30-L45
[solvency]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/SolvencyPreCheck.java#L137-L188
[solvency-ingest]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/SolvencyPreCheck.java#L94-L121
[additional-costs]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/SolvencyPreCheck.java#L192-L222
[contracts-gas]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/ContractsConfig.java#L37-L38
[contracts-refund]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/ContractsConfig.java#L80-L81
[fee-model]: https://docs.hedera.com/learn/core-concepts/fee-model
[fees-table]: https://docs.hedera.com/networks/fees
[estimator]: https://hedera.com/fees
[fee-estimation]: https://docs.hedera.com/native/fees/fee-estimation
[rest-network]: https://docs.hedera.com/reference/rest-api/network
[properties]: https://docs.hedera.com/learn/core-concepts/transactions/properties
[auto-create]: https://docs.hedera.com/learn/core-concepts/accounts/auto-account-creation
[high-volume]: https://docs.hedera.com/learn/core-concepts/high-volume-entity-creation
[gas-fees]: https://docs.hedera.com/evm/development/gas-fees
