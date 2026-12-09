<!-- Copied from docs/hiero/network/tokens.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Tokens

The Hedera Token Service (HTS) creates and runs tokens natively. A token is a network entity, like an account, created with one `TokenCreateTransactionBody`. No smart contract is involved. Transfers use the same `CryptoTransfer` that moves HBAR.

Numbers in this guide come from consensus node **v0.79.4** unless a line says otherwise. Most are network properties, so a private network or Solo may use other values. See the [limits table](#limits).

## Two token types

`TokenType` has two values ([basic_types.proto][tokentype]):

- **`FUNGIBLE_COMMON`**: interchangeable units with a balance, like a stablecoin or points.
- **`NON_FUNGIBLE_UNIQUE`**: NFTs. One token ID is a collection. Each NFT in it has a serial number.

The type can't change after creation ([token_create.proto][create-type]).

## Decimals and smallest units

The network stores every amount as a whole number of the smallest unit. `decimals` says how many of those make one token: with `decimals = 2`, an amount of `10055` means 100.55 tokens ([token_create.proto][create-decimals]).

- `initialSupply`, mint, burn, wipe, transfer amounts and custom fee amounts are all in the smallest unit.
- `decimals` must be 0 for NFTs, and can't be changed later.
- The mirror node returns `decimals`, `initial_supply`, `total_supply` and `max_supply` as **strings** in `/api/v1/tokens/{tokenId}` ([OpenAPI][mirror-tokeninfo]).

## Supply and treasury

| Field                  | Rule                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| `initialSupply`        | Fungible: minted to the treasury at creation. NFT: must be 0                                                  |
| `supplyType`           | `INFINITE` (default) or `FINITE`. Can't change                                                                |
| `maxSupply`            | Must be 0 for `INFINITE`, and above 0 for `FINITE`. Can't change. For NFTs it caps the number of serials      |
| `treasury`             | Required. Receives the initial supply and every mint. Associated with the token automatically                 |

An NFT token must have a `supplyKey`, since minting is the only way to create serials: without one, the create fails with `TOKEN_HAS_NO_SUPPLY_KEY` ([TokenCreateValidator][create-validator-keys]).

"Infinite" really means at most 2^63 - 1 smallest units ([token_create.proto][create-supply]). The checks above come from [TokenCreateValidator][create-validator].

The treasury is special: it is exempt from the token's custom fees, can't be wiped, and can't dissociate from the token while the token exists.

## Token keys

Each key unlocks one set of operations. A key that is absent, or set to an empty `KeyList`, means that feature is off for good ([token_create.proto][create-keys]).

| Key                | Allows                                                                | Without it                                                       |
| ------------------ | --------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `adminKey`         | Update the token, rotate the other keys, delete the token             | Token is immutable, except to extend its expiry: `TOKEN_IS_IMMUTABLE` |
| `supplyKey`        | Mint and burn (burn only takes from the treasury)                     | Supply is fixed: `TOKEN_HAS_NO_SUPPLY_KEY`                       |
| `kycKey`           | Grant and revoke KYC per account                                      | No KYC checks on this token                                      |
| `freezeKey`        | Freeze and unfreeze an account's holding                              | Holdings can't be frozen                                         |
| `wipeKey`          | Remove tokens from any account except the treasury (burns them)      | Nothing can be wiped: `TOKEN_HAS_NO_WIPE_KEY`                    |
| `pause_key`        | Pause and unpause the whole token                                     | Token can't be paused: `TOKEN_HAS_NO_PAUSE_KEY`                  |
| `fee_schedule_key` | Change the custom fees                                                | Custom fees are fixed forever: `TOKEN_HAS_NO_FEE_SCHEDULE_KEY`   |
| `metadata_key`     | Change the token's `metadata` and each NFT's metadata                 | Metadata can't change (except as below for NFTs in the treasury) |

Rules for changing keys ([token_update.proto][update-keys], [HIP-540][hip-540]):

- **A key that was never set can't be added later**, not even by the admin key.
- Most updates need the `adminKey`. A non-admin key can also replace itself: the current key and the new key both sign.
- Setting a key to an empty `KeyList` removes it, and the feature it controlled is off from then on.
- Removing a key doesn't undo its effects. Accounts frozen before the freeze key was removed stay frozen. A token paused when its pause key is removed stays paused.

Use separate keys for separate roles. A leaked admin key can replace all the others.

## Association

An account must be **associated** with a token before it can hold it. The association is a small record in state (a "token relationship") that holds the balance, freeze status and KYC status for that pair ([token_associate.proto][associate]). It exists so that nobody can push unwanted tokens, and the state they cost, onto an account.

There are two ways to get one.

**Explicit:** `TokenAssociateTransactionBody` lists the account and one or more tokens. The account's key must sign. Repeating an existing association fails with `TOKEN_ALREADY_ASSOCIATED_TO_ACCOUNT`.

**Automatic:** each account has `max_automatic_token_associations` ([crypto_create.proto][auto-assoc-proto]). When a token arrives that the account isn't associated with, the network uses a free slot and associates it on the spot ([AssociateTokenRecipientsStep][assoc-step]).

| Value      | Meaning                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------- |
| `0`        | No automatic associations. The default for `CryptoCreate`                                     |
| `1`…`5000` | That many automatic associations. The cap is `ledger.maxAutoAssociations`, default 5000 ([LedgerConfig][ledger-autoassoc]) |
| `-1`       | Unlimited. The default for accounts created by sending to an alias ([AutoAccountCreator][auto-creator]). Needs `entities.unlimitedAutoAssociationsEnabled`, default `true` ([EntitiesConfig][entities-config]) |

- Since [HIP-904][hip-904], the **sender** (the transaction payer) pays for an automatic association.
- Automatic association is refused for a token with a KYC key (`ACCOUNT_KYC_NOT_GRANTED_FOR_TOKEN`), and for a token with a freeze key and `freezeDefault = true` (`ACCOUNT_FROZEN_FOR_TOKEN`). Those need an explicit association and then KYC or an unfreeze.
- A transfer to an account with no association and `0` slots fails with `TOKEN_NOT_ASSOCIATED_TO_ACCOUNT`. With all slots used, it fails with `NO_REMAINING_AUTOMATIC_ASSOCIATIONS`.

**How many tokens can an account hold?** No fixed limit since [HIP-367][hip-367]. The old per-account cap `tokens.maxPerAccount` (default 1000) applies only when `entities.limitTokenAssociations` is `true`, and its default is `false` ([TokensConfig][tokens-maxperaccount], [EntitiesConfig][entities-config]).

**Cost.** Each association costs about **$0.05**, paid in HBAR ([fees page][docs-fees], checked December 2026). See [Fees](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/fees/).

### Dissociate

`TokenDissociateTransactionBody` removes the association. The account signs. It fails when ([TokenDissociateFromAccountHandler][dissociate-handler]):

- the account still holds units: `TRANSACTION_REQUIRES_ZERO_TOKEN_BALANCES`, or NFTs: `ACCOUNT_STILL_OWNS_NFTS`;
- the account is the token's treasury: `ACCOUNT_IS_TREASURY`;
- the account is frozen for the token: `ACCOUNT_FROZEN_FOR_TOKEN`;
- the token is paused: `TOKEN_IS_PAUSED`.

For a **deleted** token, the account can dissociate even with a balance. The balance is dropped.

## Freeze and KYC

- **Freeze.** A frozen account can't send or receive the token: `ACCOUNT_FROZEN_FOR_TOKEN`. `freezeDefault = true` makes every new association start frozen, so each holder needs an unfreeze first ([token_create.proto][create-freezedefault]). A create with `freezeDefault = true` and no freeze key fails with `TOKEN_HAS_NO_FREEZE_KEY` ([TokenCreateValidator][create-validator-keys]).
- **KYC.** With a `kycKey`, an account can't send or receive the token until the KYC key grants it: `ACCOUNT_KYC_NOT_GRANTED_FOR_TOKEN`. The network only stores a flag; the KYC process itself happens off-ledger.

Both are per account and per token, stored on the association.

## NFTs

- **Serials.** Each mint gives the next serial numbers in the collection, starting at 1. The receipt lists them in `serialNumbers` ([transaction_receipt.proto][receipt-serials]). An NFT ID is `tokenId` + serial, such as `0.0.1234/7`.
- **Metadata.** Each NFT carries up to **100 bytes** of metadata, set at mint (`tokens.nfts.maxMetadataBytes`, [TokensConfig][tokens-nft-metadata]). That fits a URI, such as `ipfs://…`, not the JSON itself. [HIP-412][hip-412] is the usual JSON format behind the URI. Longer metadata fails with `METADATA_TOO_LONG`. An NFT mint with no metadata entries mints nothing and fails with `INVALID_TOKEN_MINT_METADATA`.
- **Batches.** One `TokenMintTransactionBody` mints at most **10** NFTs (`tokens.nfts.maxBatchSizeMint`). Burn, wipe and metadata update have the same default limit of 10 (`tokens.nfts.maxBatchSizeBurn`, `maxBatchSizeWipe`, `maxBatchSizeUpdate`). Over the limit: `BATCH_SIZE_LIMIT_EXCEEDED` ([TokensConfig][tokens-nft-batch], [TokenSupplyChangeOpsValidator][supply-validator]).
- **Changing metadata.** `TokenUpdateNftsTransactionBody` needs the `metadata_key`. The supply key can also update NFTs while they are still in the treasury ([HIP-850][hip-850]).
- **Cost.** Minting is priced per NFT: about $0.02 each ([fees page][docs-fees], checked December 2026).

## Custom fees

A token can charge fees on every transfer of it, set in `custom_fees` at creation ([custom_fees.proto][custom-fees]). They are paid on top of the network fee. Up to **10** per token (`tokens.maxCustomFeesAllowed`): more fails with `CUSTOM_FEES_LIST_TOO_LONG` ([TokensConfig][tokens-customfees]).

| Type           | Applies to       | Charged                                                    | Paid in               |
| -------------- | ---------------- | ---------------------------------------------------------- | --------------------- |
| `FixedFee`     | Both types       | A set amount per transfer, from the sender                 | HBAR or a fungible token |
| `FractionalFee`| Fungible only    | A fraction of the amount moved, with optional min and max  | The token itself      |
| `RoyaltyFee`   | NFTs only        | A fraction of the HBAR or tokens paid for the NFT          | Whatever was paid     |

- **Fractional fees.** By default the receiver gets the amount minus the fee. With `net_of_transfers = true`, the receiver gets the full amount and the sender pays the fee on top ([FractionalFee][custom-fees-fractional]).
- **Royalties.** The network takes the royalty out of the HBAR or fungible tokens that the NFT's **sender** receives in the same transaction ([CustomRoyaltyFeeAssessor][royalty-assessor], [AdjustmentUtils][royalty-credits]). If the sender receives nothing, the optional `fallback_fee` is charged to the NFT's **receiver**. Royalties only work when the NFT and the payment move in one `CryptoTransfer`; a sale split over two transactions escapes them ([RoyaltyFee][custom-fees-royalty]).
- **Fees in another token.** A fixed fee may be paid in a different fungible token. That token's own custom fees can apply too, but only 2 levels deep (`tokens.maxCustomFeeDepth`); deeper fails with `CUSTOM_FEE_CHARGING_EXCEEDED_MAX_RECURSION_DEPTH` ([TokensConfig][tokens-customfees]).
- **Collector association.** The fee collector must be associated with the token the fee is paid in, or creation fails with `TOKEN_NOT_ASSOCIATED_TO_FEE_COLLECTOR`. At creation the network associates it for you for fractional fees and for fixed fees denominated in the new token itself (denominating token `0.0.0`) ([CustomFeesValidator][fees-validator]).
- **Who is exempt.** The treasury, and the collector of a given fee, never pay that fee. With `all_collectors_are_exempt = true`, every collector of the token is exempt from that fee ([HIP-573][hip-573], [CustomFeeExemptions][fee-exemptions]).
- **Changing fees** takes a `TokenFeeScheduleUpdateTransactionBody` signed by the `fee_schedule_key`.
- **Cost.** Creating a token with custom fees costs about $2 instead of $1 ([fees page][docs-fees], checked December 2026).

## Names, symbols, memos and metadata

| Field                | Limit (UTF-8 bytes) | Property                           | Status when too long    |
| -------------------- | ------------------- | ---------------------------------- | ----------------------- |
| `name`               | 100                 | `tokens.maxTokenNameUtf8Bytes`     | `TOKEN_NAME_TOO_LONG`   |
| `symbol`             | 100                 | `tokens.maxSymbolUtf8Bytes`        | `TOKEN_SYMBOL_TOO_LONG` |
| `memo`               | 100                 | `hedera.transaction.maxMemoUtf8Bytes` | `MEMO_TOO_LONG`      |
| `metadata` (token)   | 100                 | `tokens.maxMetadataBytes`          | `METADATA_TOO_LONG`     |

Sources: [TokensConfig][tokens-strings], [HederaConfig][hedera-memo], [TokenAttributesValidator][attributes-validator]. The limits count bytes, not characters: a non-ASCII name fits fewer than 100 characters. `name` and `symbol` are required, may not contain the NUL character, and need not be unique. Two tokens can share a symbol, so identify tokens by ID.

## Expiry and auto-renew

A token has an `expiry`, an `autoRenewAccount` and an `autoRenewPeriod` ([token_create.proto][create-expiry]). The period must lie between `ledger.autoRenewPeriod.minDuration` (2,592,000 s, 30 days) and `ledger.autoRenewPeriod.maxDuration` (8,000,001 s, about 92 days), or the transaction fails with `AUTORENEW_DURATION_NOT_IN_RANGE` ([LedgerConfig][ledger-autorenew]). SDKs usually default it to 90 days (7,776,000 s in [hiero-sdk-js][sdk-renew]).

In practice, **tokens don't expire today**. The network only expires entity types listed in `autoRenew.targetTypes`, which supports only accounts and contracts and is empty by default ([AutoRenewConfig][autorenew-config]). docs.hedera.com also says rent isn't charged for tokens yet ([token properties][docs-token-properties]). Set the fields anyway; they may be enforced later.

## Pause, freeze, wipe, burn, delete

| Operation                    | Needs           | Effect                                                                                      |
| ---------------------------- | --------------- | ------------------------------------------------------------------------------------------- |
| `TokenPause` / `TokenUnpause`| Pause key       | While paused, every operation on the token fails with `TOKEN_IS_PAUSED`, even associate and dissociate ([docs][docs-pause]) |
| `TokenFreezeAccount`         | Freeze key      | One account can't send or receive the token                                                 |
| `TokenBurn`                  | Supply key      | Removes units or serials **from the treasury** and lowers total supply                      |
| `TokenWipe`                  | Wipe key        | Removes units or serials **from another account** and lowers total supply. Not from the treasury: `CANNOT_WIPE_TOKEN_TREASURY_ACCOUNT` |
| `TokenMint`                  | Supply key      | Adds supply to the treasury. Above `maxSupply`: `TOKEN_MAX_SUPPLY_REACHED` ([BaseTokenHandler][max-supply]) |
| `TokenDelete`                | Admin key       | Marks the token deleted. Later operations on it fail with `TOKEN_WAS_DELETED`. Holders can then dissociate |

## Airdrops

`TokenAirdropTransactionBody` ([HIP-904][hip-904], [token_airdrop.proto][airdrop-proto]) sends tokens to accounts that may not be associated yet. For each recipient:

- **Associated already:** the tokens arrive at once.
- **Free automatic slot:** the network associates and delivers at once. The sender pays the association.
- **No free slot, or `receiver_sig_required` set:** the network records a **pending airdrop** instead of failing. The tokens stay with the sender until the recipient claims.

Then:

- **Claim.** The recipient sends `TokenClaimAirdropTransactionBody` and signs. That associates and transfers in one step. The sender must still hold enough tokens at that moment, or the claim fails ([token_claim_airdrop.proto][claim-proto]).
- **Cancel.** The sender sends `TokenCancelAirdropTransactionBody` to withdraw pending airdrops ([token_cancel_airdrop.proto][cancel-proto]).
- **Reject.** A holder who doesn't want tokens already received sends `TokenRejectTransactionBody`. They go back to the treasury, without custom fees. The association stays; dissociate separately ([token_reject.proto][reject-proto]).

A second pending airdrop of the same fungible token from the same sender to the same recipient adds to the first one. One airdrop takes 1 to 10 token transfer lists. A claim or cancel takes at most 10 pending airdrops (`tokens.maxAllowedPendingAirdropsToClaim`, `tokens.maxAllowedPendingAirdropsToCancel`, [TokensConfig][tokens-airdrops]).

The mirror node lists them at `/api/v1/accounts/{id}/airdrops/pending` (received) and `/airdrops/outstanding` (sent) ([OpenAPI][mirror-airdrops]).

## Reading tokens

Use the mirror node, which is free: `/api/v1/tokens/{tokenId}` for the token, `/api/v1/accounts/{id}/tokens` for an account's associations and balances, and `/api/v1/tokens/{tokenId}/nfts` for serials ([OpenAPI][mirror-tokens]). NFT `metadata` comes back as base64 ([OpenAPI][mirror-nft-metadata]). See [Mirror node](mirror-node.md).

## ERC-20 and ERC-721 facades

Every HTS token also has an EVM address. Contracts and EVM wallets can call it with standard ERC-20 calls (fungible) or ERC-721 calls (NFTs), and the network routes the call to the token service ([HIP-218][hip-218]). [HIP-376][hip-376] added `approve` and `transferFrom`, and [HIP-719][hip-719] added `associate()`, `dissociate()` and `isAssociated()` on the token address, so an EVM account can associate itself without a native transaction. Association rules still apply on the EVM side.

## Limits

Defaults as of consensus node v0.79.4. Each is a network property.

| Property                                  | Default      | Meaning                                        | Source |
| ----------------------------------------- | ------------ | ---------------------------------------------- | ------ |
| `tokens.maxCustomFeesAllowed`             | 10           | Custom fees per token                          | [TokensConfig][tokens-customfees] |
| `tokens.maxCustomFeeDepth`                | 2            | Nested custom fee levels                       | [TokensConfig][tokens-customfees] |
| `tokens.maxTokenNameUtf8Bytes`            | 100          | Name length                                    | [TokensConfig][tokens-strings] |
| `tokens.maxSymbolUtf8Bytes`               | 100          | Symbol length                                  | [TokensConfig][tokens-strings] |
| `tokens.maxMetadataBytes`                 | 100          | Token metadata                                 | [TokensConfig][tokens-metadata] |
| `tokens.nfts.maxMetadataBytes`            | 100          | Metadata per NFT                               | [TokensConfig][tokens-nft-metadata] |
| `tokens.nfts.maxBatchSizeMint`            | 10           | NFTs per mint                                  | [TokensConfig][tokens-nft-batch] |
| `tokens.nfts.maxBatchSizeBurn` / `Wipe` / `Update` | 10  | Serials per burn, wipe, metadata update        | [TokensConfig][tokens-nft-batch] |
| `tokens.maxPerAccount`                    | 1000         | Associations per account, only if `entities.limitTokenAssociations` | [TokensConfig][tokens-maxperaccount] |
| `entities.limitTokenAssociations`         | `false`      | Turns the per-account cap on                   | [EntitiesConfig][entities-config] |
| `ledger.maxAutoAssociations`              | 5000         | Highest positive `max_automatic_token_associations` | [LedgerConfig][ledger-autoassoc] |
| `entities.unlimitedAutoAssociationsEnabled` | `true`     | Allows `-1`                                    | [EntitiesConfig][entities-config] |
| `tokens.maxAllowedAirdropTransfersPerTx`  | 10           | Transfers per airdrop                          | [TokensConfig][tokens-airdrops] |
| `tokens.maxAllowedPendingAirdropsToClaim` / `ToCancel` | 10 | Pending airdrops per claim or cancel      | [TokensConfig][tokens-airdrops] |
| `ledger.tokenTransfers.maxLen`            | 10           | Token transfer lists per transfer              | [LedgerConfig][ledger-transfers] |
| `ledger.nftTransfers.maxLen`              | 10           | NFT moves per transfer                         | [LedgerConfig][ledger-transfers] |
| `hedera.transaction.maxMemoUtf8Bytes`     | 100          | Token memo                                     | [HederaConfig][hedera-memo] |
| `ledger.autoRenewPeriod.minDuration` / `maxDuration` | 2,592,000 / 8,000,001 s | Allowed auto-renew period | [LedgerConfig][ledger-autorenew] |

docs.hedera.com states the same values for mainnet where it mentions them ([custom fees][docs-custom-fees], [account properties][docs-account-props]).

## Common mistakes

- **Sending to an account that isn't associated** and has no automatic slots: `TOKEN_NOT_ASSOCIATED_TO_ACCOUNT`, or `NO_REMAINING_AUTOMATIC_ASSOCIATIONS` when its slots are used up. Have the recipient associate first, or use an airdrop, which leaves a pending airdrop instead of failing.
- **Amounts in whole tokens** instead of smallest units. A token with 8 decimals needs `100_000_000` to move 1 token. Sending `1` moves 0.00000001 tokens and **succeeds**, so nothing warns you. Too large an amount gives `INSUFFICIENT_TOKEN_BALANCE`.
- **Expecting to add a key later**, such as a supply key on a token created without one: `TOKEN_HAS_NO_SUPPLY_KEY` (or `TOKEN_IS_IMMUTABLE` for the update). Decide every key at creation; there is no fix for an existing token.
- **Creating an NFT with `initialSupply` or `decimals`** above 0: `INVALID_TOKEN_INITIAL_SUPPLY` or `INVALID_TOKEN_DECIMALS`. Both must be 0; mint the serials afterwards.
- **Setting `maxSupply` with the default `INFINITE` supply type**: `INVALID_TOKEN_MAX_SUPPLY`. Set `supplyType = FINITE`.
- **Minting more than 10 NFTs in one transaction**: `BATCH_SIZE_LIMIT_EXCEEDED`. Split into batches of 10.
- **Putting JSON in NFT metadata**: `METADATA_TOO_LONG`. Store the JSON elsewhere and put its URI (≤100 bytes) on chain.
- **Transfers of a KYC token** to an account without KYC: `ACCOUNT_KYC_NOT_GRANTED_FOR_TOKEN`. Associate explicitly, then grant KYC with the KYC key. Automatic association doesn't work for these tokens.
- **`freezeDefault = true`** and forgetting to unfreeze new holders: `ACCOUNT_FROZEN_FOR_TOKEN`. Unfreeze each account after it associates.
- **A token-denominated custom fee** whose collector isn't associated with that token: `TOKEN_NOT_ASSOCIATED_TO_FEE_COLLECTOR`. Associate the collector first.
- **Dissociating with a balance**: `TRANSACTION_REQUIRES_ZERO_TOKEN_BALANCES` or `ACCOUNT_STILL_OWNS_NFTS`. Transfer or reject the tokens first. A treasury can't dissociate: `ACCOUNT_IS_TREASURY`.
- **Wiping from the treasury**: `CANNOT_WIPE_TOKEN_TREASURY_ACCOUNT`. Burn instead.
- **Associating twice**: `TOKEN_ALREADY_ASSOCIATED_TO_ACCOUNT`. Check `/api/v1/accounts/{id}/tokens?token.id={tokenId}` first, or treat this status as success.
- **Selling an NFT in two transactions** (payment, then NFT): no royalty is collected, and the NFT receiver may pay the fallback fee. Move the NFT and the payment in one `CryptoTransfer`.
- **Treating mirror `decimals` as a number**: it is a string in `/api/v1/tokens/{tokenId}`. Parse it.

[tokentype]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L785-L811
[create-type]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_create.proto#L259-L285
[create-decimals]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_create.proto#L92-L111
[create-supply]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_create.proto#L60-L67
[create-keys]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_create.proto#L29-L57
[create-freezedefault]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_create.proto#L184-L200
[create-expiry]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_create.proto#L202-L248
[create-validator]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/validators/TokenCreateValidator.java#L130-L157
[create-validator-keys]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/validators/TokenCreateValidator.java#L80-L85
[update-keys]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_update.proto#L28-L48
[associate]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_associate.proto#L33-L64
[auto-assoc-proto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/crypto_create.proto#L140-L151
[assoc-step]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/AssociateTokenRecipientsStep.java#L174-L221
[auto-creator]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/AutoAccountCreator.java#L69-L73
[dissociate-handler]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/TokenDissociateFromAccountHandler.java#L116-L145
[receipt-serials]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_receipt.proto#L188
[supply-validator]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/validators/TokenSupplyChangeOpsValidator.java#L145-L158
[max-supply]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/BaseTokenHandler.java#L141
[custom-fees]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/custom_fees.proto#L228-L277
[custom-fees-fractional]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/custom_fees.proto#L50-L102
[custom-fees-royalty]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/custom_fees.proto#L139-L218
[royalty-assessor]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/customfees/CustomRoyaltyFeeAssessor.java#L60-L95
[royalty-credits]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/customfees/AdjustmentUtils.java#L183-L203
[fee-exemptions]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/customfees/CustomFeeExemptions.java#L38-L52
[fees-validator]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/validators/CustomFeesValidator.java#L229-L258
[attributes-validator]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/validators/TokenAttributesValidator.java#L54-L73
[airdrop-proto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_airdrop.proto#L25-L101
[claim-proto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_claim_airdrop.proto#L25-L36
[cancel-proto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_cancel_airdrop.proto#L25-L48
[reject-proto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/token_reject.proto#L25-L67
[tokens-maxperaccount]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TokensConfig.java#L13
[tokens-strings]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TokensConfig.java#L14-L15
[tokens-customfees]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TokensConfig.java#L16-L17
[tokens-nft-metadata]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TokensConfig.java#L20-L21
[tokens-nft-batch]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TokensConfig.java#L22-L24
[tokens-airdrops]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TokensConfig.java#L30-L36
[tokens-metadata]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TokensConfig.java#L37
[entities-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/EntitiesConfig.java#L12-L13
[ledger-autoassoc]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L16
[ledger-autorenew]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L22-L25
[ledger-transfers]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L31-L32
[hedera-memo]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L44
[autorenew-config]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/AutoRenewConfig.java#L9-L21
[mirror-tokeninfo]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L4190-L4254
[mirror-tokens]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L1301-L1500
[mirror-nft-metadata]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L3487-L3490
[mirror-airdrops]: https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L221-L270
[hip-218]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-218.md
[hip-367]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-367.md
[hip-376]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-376.md
[hip-412]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-412.md
[hip-540]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-540.md
[hip-573]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-573.md
[hip-719]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-719.md
[hip-850]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-850.md
[hip-904]: https://github.com/hiero-ledger/hiero-improvement-proposals/blob/main/HIP/hip-904.md
[docs-fees]: https://docs.hedera.com/networks/fees
[sdk-renew]: https://github.com/hiero-ledger/hiero-sdk-js/blob/v2.91.0/src/transaction/Transaction.js#L40
[docs-token-properties]: https://docs.hedera.com/learn/core-concepts/tokens/properties
[docs-custom-fees]: https://docs.hedera.com/learn/core-concepts/tokens/custom-fees
[docs-account-props]: https://docs.hedera.com/learn/core-concepts/accounts/account-properties
[docs-pause]: https://docs.hedera.com/native/tokens/pause
