<!-- Copied from docs/core/transactions.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Transactions

## Services

| Service           | Covers                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `AccountService`  | Accounts, HBAR / token / NFT transfers, allowances, balances, signature checks                                                  |
| `TokenService`    | Fungible tokens and NFTs: create, mint, burn, freeze, pause, KYC, fees, airdrops                                                |
| `TopicService`    | Topics: create, update, delete, submit messages, subscribe                                                                      |
| `FileService`     | Files: create, append, update, delete, read                                                                                     |
| `ContractService` | Smart contracts: deploy, execute, update, delete, read-only calls, mirror node call simulation and gas estimates, hook storage |
| `ScheduleService` | Scheduled transactions: sign, cancel, inspect                                                                                   |
| `NetworkService`  | Transaction receipts and records, network version, pseudo-random numbers, node address book, fee estimates, atomic batches     |

Every service takes the same `HieroContext`. Write methods take one options object, and their result carries the `transactionId` and `status`. Each method's options are typed and documented in the [API reference](https://hiero-hackers.github.io/hiero-enterprise-js/api/), and in the declarations your editor shows.

## Transaction options

Every write method's options also take these:

| Option                                                                                | Use                                                                                    |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `maxTransactionFee`                                                                   | Cap the fee, in HBAR or as an `Hbar`. Default 2 HBAR                                   |
| `transactionMemo`                                                                     | A memo on the transaction record, up to 100 bytes                                      |
| `payer`                                                                               | Another account pays; its key must sign                                                |
| `transactionId`                                                                       | Submit under an exact ID agreed in advance, such as `0.0.5@1700000000.000000123`; its account pays |
| `additionalSigners`, `externalSigners`, `legacySignatures`                            | Other keys that sign; see [Signing](signing.md)                                        |
| `transactionValidDuration`, `nodeAccountIds`, `regenerateTransactionId`, `highVolume` | Advanced control over submission                                                       |

## Scheduled transactions

Many write methods have a `schedule…` version, such as `scheduleCreateAccount` or `scheduleTransferHbar`, that stores the transaction on the network instead of executing it, so other keys can sign it later. It returns the `scheduleId`.

- It takes the schedule's `payerAccountId`, `adminKey` and `scheduleMemo` as a second argument, or, on `scheduleTransfer`, `scheduleTransferHbar`, `scheduleTransferToken` and `scheduleTransferNft`, in the options.
- Other parties sign with `ScheduleService.sign({ scheduleId, additionalSigners })`, or `externalSigners`.
- The transaction runs once every key it needs has signed. `ScheduleService.getInfo` shows its state and who has signed.

## Balances

Balances come from the mirror node, because consensus nodes no longer answer balance queries:

```ts
import { AccountService } from "@hiero-hackers/enterprise-core";

declare const accounts: AccountService;

const { tinybars } = await accounts.getAccountBalance("0.0.1234");
const { balance, decimals } = await accounts.getTokenBalance("0.0.1234", "0.0.5678");
```

A new account or transfer shows up a few seconds after it reaches consensus.
