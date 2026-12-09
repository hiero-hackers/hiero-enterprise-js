<!-- Copied from docs/mirror/repositories.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Repositories

Each repository covers one area of the mirror node REST API. Together they cover every path and operation in the vendored spec except `contracts/results/{id}/prestate`, which no public network serves yet. The mirror node's gRPC and Rosetta APIs are out of scope; for topic subscriptions over gRPC, use core's `TopicService`.

| Repository              | Covers                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `AccountRepository`     | Accounts by ID, alias or EVM address; current, past and network-wide balances; token holdings; staking rewards; airdrops; allowances; hooks |
| `TransactionRepository` | Transactions, network-wide or by account, filtered by type, result and time                                                             |
| `TokenRepository`       | Token metadata, now or in the past; token search; tokens held by an account; holders and snapshots                                      |
| `NftRepository`         | NFTs by owner, token or serial, and each serial's transaction history                                                                   |
| `TopicRepository`       | Topic metadata and messages by topic, sequence number or timestamp                                                                      |
| `ContractRepository`    | Contracts, execution results, event logs, storage, call traces, opcodes, and read-only calls                                            |
| `ScheduleRepository`    | Scheduled transactions: signatures, executed or deleted state, expiry                                                                   |
| `NetworkRepository`     | Exchange rates, supply, staking, nodes, the fee schedule, and fee estimates for unsubmitted transactions                                |
| `BlockRepository`       | Blocks by number or hash, and block lists                                                                                               |

Methods named `find…` or `list…` that return many results return a [`Page`](pagination.md). One that returns a single entity rejects with `NOT_FOUND` when it doesn't exist; see [Errors](errors.md).

## Common questions

| Question                                          | Call                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| An account's HBAR and token balances              | `accountRepository.getBalance(accountId)`: `tinybars`, and `tokens` with `tokenId` and `balance`             |
| An account's balance at a past moment             | `accountRepository.getBalance(accountId, { timestamp })`                                                     |
| An account by alias or EVM address                | `accountRepository.findAccount(idOrAliasOrEvmAddress)`, or `findByAlias`, `findByEvmAddress`                 |
| An account's transactions since a moment          | `transactionRepository.findByAccount(accountId, { timestamp: { gte } })`                                     |
| Every transfer on the network in a time window    | `transactionRepository.find({ transactionType: "CRYPTOTRANSFER", timestamp: { gte, lt } })`                  |
| A transaction by ID                               | `transactionRepository.findById(transactionId)`; `findAllById` for its child and scheduled rows too         |
| Tokens an account holds, with balances            | `accountRepository.findTokens(accountId)`                                                                    |
| A token's name, decimals, supply and keys         | `tokenRepository.findById(tokenId)`                                                                          |
| Who holds a token                                 | `tokenRepository.findHolders(tokenId, { accountBalance: { gt: 0 } })`                                        |
| NFTs a wallet holds                               | `nftRepository.findByOwner(accountId)`; `findByOwnerAndType(accountId, tokenId)` for one collection          |
| One NFT and its history                           | `nftRepository.findBySerial(tokenId, serial)`, `findTransactions(tokenId, serial)`                           |
| A topic's messages                                | `topicRepository.findByTopicId(topicId, { sequenceNumber: { gt } })`; messages are base64, see [Amounts](amounts.md#topic-messages) |
| Allowances an account granted                     | `accountRepository.findCryptoAllowances`, `findTokenAllowances`, `findNftAllowances`                         |
| Airdrops waiting for an account to claim          | `accountRepository.findPendingAirdrops(accountId)`; `findOutstandingAirdrops` for ones it sent               |
| Whether a scheduled transaction has executed      | `scheduleRepository.findById(scheduleId)`: `executedTimestamp`, `signatures`                                 |
| A contract call's result, without a transaction   | `contractRepository.call({ to, data })`; add `estimate: true` for a gas estimate                             |
| A contract's event logs                           | `contractRepository.findLogs(contractId, { topic0, timestamp })`                                             |
| The HBAR to USD rate                              | `networkRepository.findExchangeRates()`                                                                      |
| What a transaction would cost, before sending it  | `networkRepository.estimateFees(transactionBytes)`                                                           |

Each method's options and result are typed: check them in the [API reference](https://hiero-hackers.github.io/hiero-enterprise-js/api/) or `node_modules/@hiero-hackers/enterprise-mirror/dist/index.d.ts` rather than guessing.

## Filters

```ts
import {
  createMirrorNodeClient,
  createMirrorRepositories,
  timestampRange,
} from "@hiero-hackers/enterprise-mirror";

const mirror = createMirrorNodeClient({ network: "mainnet" });
const { accountRepository, tokenRepository, transactionRepository } =
  createMirrorRepositories(mirror);

// A type and a time window, across the whole network
const transfers = await transactionRepository.find({
  transactionType: "CRYPTOTRANSFER",
  timestamp: timestampRange({ from: new Date("2026-01-01"), to: new Date("2026-01-02") }),
  limit: 100,
});

// Several IDs at once: all matches come back
const trio = await accountRepository.list({
  accountId: ["0.0.98", "0.0.800", "0.0.801"],
});

// Balance thresholds, in the smallest unit: 1 USDC or more, at 6 decimals
const holders = await tokenRepository.findHolders("0.0.456858", {
  accountBalance: { gte: 1_000_000 },
});

// Past state
const then = await accountRepository.findByAccountId("0.0.98", {
  timestamp: "1700000000.000000000",
});

console.log(transfers.data.length, trio.data.length, holders.data.length, then.balance);
```

- Timestamps are consensus timestamps, `"seconds.nanoseconds"` strings; [`toConsensusTimestamp` and `timestampRange`](amounts.md#timestamps) build them from a `Date`.
- Range filters take `eq`, `ne`, `gt`, `gte`, `lt` and `lte`. ID filters take one ID, an array or a range.
- `order` sorts by the endpoint's primary key, such as account ID for balance lists: sort by balance yourself.
- Contract log filters on `topic0`–`topic3` need a time window of 7 days or less.

## Contracts

`contractRepository.call` runs a read-only call through the mirror node. It is the API's only POST, but it is still free, needs no key and goes through the same rate limiter:

```ts
import {
  ContractRepository,
  createMirrorNodeClient,
} from "@hiero-hackers/enterprise-mirror";

const contracts = new ContractRepository(createMirrorNodeClient({ network: "mainnet" }));

// decimals() on USDC, through the token's ERC-20 facade
const { result } = await contracts.call({
  to: "0x000000000000000000000000000000000006f89a",
  data: "0x313ce567",
});

console.log(parseInt(result, 16)); // 6
```

Addresses, call data, hashes, slots and topics are `0x` hex strings. Amounts and gas are in tinybars.
