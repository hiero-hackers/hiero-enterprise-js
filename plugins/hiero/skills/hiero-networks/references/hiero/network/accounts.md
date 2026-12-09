<!-- Copied from docs/hiero/network/accounts.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Accounts

An account holds hbar and tokens, pays transaction fees, and is controlled by a key. This guide covers how the network names accounts, what each account field does, and what stops the common account operations.

Everything here was checked against consensus node v0.79.4 unless a line says otherwise. Defaults are the code defaults. A network can override any `@NetworkProperty` (Hedera mainnet does it in file `0.0.121`). The repository's copy of mainnet's overrides, [`configuration/mainnet/application.properties`][mainnet-props], sets only `ledger.id`. If that copy is current, mainnet runs the code defaults for every property below.

## Account IDs

An account ID is `shard.realm.num`, such as `0.0.1234`. In the protobuf it is an [`AccountID`][proto-accountid]: `shardNum`, `realmNum`, and either an `accountNum` or an `alias`.

- On Hedera mainnet, testnet and previewnet, shard and realm are `0`. A node's shard and realm are `hedera.shard` and `hedera.realm` (default `0`, [HederaConfig][cfg-hedera-shard]). A `CryptoCreateTransactionBody` that asks for another shard or realm fails with `INVALID_ACCOUNT_ID` ([CryptoCreateHandler][create-shard]).
- The network assigns the number. Accounts, tokens, topics, files and contracts share one counter per realm, so `0.0.1234` is only ever one entity ([docs.hedera.com][docs-account-props]).
- Receipts, records and queries always return the number, never the alias ([`AccountID`][proto-accountid]).
- A network holds at most `accounts.maxNumber` accounts, default 100,000,000 ([AccountsConfig][cfg-accounts-max]). Past that, creation fails with `MAX_ENTITIES_IN_PRICE_REGIME_HAVE_BEEN_CREATED` ([CryptoCreateHandler][create-max]).

### Checksums

[HIP-15][hip-15] adds an optional checksum: five lowercase letters after a dash, such as `0.0.123-vfmkw`.

- The checksum is computed from the ID and the network's ledger ID, so the same ID has a different checksum on each network. The ledger IDs are `0x00` mainnet, `0x01` testnet and `0x02` previewnet ([HIP-198][hip-198]); a node's is `ledger.id` ([LedgerConfig][cfg-ledger-id]).
- It is checked only by clients. `AccountID` has no checksum field, so the network never sees it. Its job is to catch a typo, or a testnet ID used on mainnet, before anything is sent.

## Keys

Every account has a `key` ([`CryptoCreateTransactionBody.key`][proto-create-key]). It must hold at least one real public key. It can be a single key or a `KeyList` or `ThresholdKey` of several; see [Keys and signing](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/keys-and-signing/).

The two key types enable different things:

|                                         | ED25519                    | ECDSA secp256k1                                    |
| --------------------------------------- | -------------------------- | -------------------------------------------------- |
| Public key in `Key`                     | 32 bytes                   | 33 bytes, compressed, starting `0x02` or `0x03`    |
| What the signature covers               | the body bytes             | the Keccak-256 hash of the body bytes              |
| EVM address derived from the key        | no                         | yes                                                |
| Ethereum wallets, `EthereumTransaction` | no                         | yes                                                |
| Auto-creation by a transfer             | to a key alias             | to a key alias, or to its EVM address (hollow)     |
| On-chain signature checks               | through system contracts   | `ecrecover` and system contracts                   |

Sources: key lengths in [Ed25519Utils][ed-len] and [Secp256k1Utils][ec-len], hashing in [SignatureVerifierImpl][sig-keccak], EVM and wallet support on [docs.hedera.com][docs-keys].

An ED25519 account still has an EVM address: its long-zero address (next section).

## Aliases and EVM addresses

An account can be named three ways besides its number.

| Name                      | What it is                                                                  | Stored on the account?   |
| ------------------------- | --------------------------------------------------------------------------- | ------------------------ |
| Long-zero address         | 20 bytes: 12 zero bytes, then the account number                            | No, derived              |
| EVM address alias         | 20 bytes: the last 20 bytes of the Keccak-256 hash of an ECDSA public key   | Yes, in `alias`          |
| Key alias (legacy)        | a public key serialized as a protobuf `Key`, from [HIP-32][hip-32]          | Yes, in `alias`          |

Sources: [AliasUtils][alias-utils], [HIP-583][hip-583], [docs.hedera.com][docs-account-props].

- **Every account has a long-zero address.** It is what the EVM sees when the account has no EVM address alias. You can't set it as an alias: `INVALID_ALIAS_KEY` ([CryptoCreateHandler][create-longzero]).
- **The alias is set once, at creation, and never changes.** Set it with `CryptoCreateTransactionBody.alias` ([proto][proto-create-alias]) or by auto-creation (below). A user `CryptoCreate` accepts only an EVM address; a key alias fails with `INVALID_ALIAS_KEY` ([CryptoCreateHandler][create-keyalias]).
- **Aliases are unique.** Creating an account with an alias that a live account already has fails with `ALIAS_ALREADY_ASSIGNED`. That includes a hollow account holding that address ([CryptoCreateHandler][create-alias-taken]).
- **Deleting an account frees its alias**, so the address can be used again ([TokenServiceApiImpl][delete-alias]).
- **Rotating the key doesn't change the alias.** After an ECDSA account changes its key, its EVM address is still the one derived from the old key ([docs.hedera.com][docs-account-props]).
- **The alias form of an ID**, `0.0.<alias bytes in hex>`, is meant for transfers and the balance and info queries. Use the account number everywhere else ([docs.hedera.com][docs-account-props]).

### Signatures on `CryptoCreate`

The new account's key does **not** have to sign a `CryptoCreate`, except in the cases below. An alias must be proven: the key it came from must sign ([HIP-583][hip-583], [CryptoCreateHandler][create-prehandle]).

| `alias`                                     | `receiverSigRequired` | Must sign, besides the payer |
| ------------------------------------------- | --------------------- | ---------------------------- |
| none                                        | false                 | nobody                       |
| none                                        | true                  | the new key                  |
| derived from the new key or the payer's key | false                 | nobody                       |
| derived from the new key                    | true                  | the new key                  |
| derived from another ECDSA key X            | false                 | X                            |
| derived from another ECDSA key X            | true                  | the new key and X            |

## Auto account creation

A `CryptoTransfer` that sends value to an alias with no account creates the account first ([HIP-32][hip-32], [HIP-583][hip-583]). It works for hbar, fungible tokens and NFTs ([HIP-542][hip-542]).

- A **key alias** creates a full account with that key ([AutoAccountCreator][autocreate]).
- An **EVM address** creates a [hollow account](#hollow-accounts) ([AutoAccountCreator][autocreate]).
- The new account starts with: zero balance before the transfer, `autoRenewPeriod` 7,776,000 seconds (90 days, [TokenServiceImpl][three-months] and [AutoAccountCreator][autocreate-base]), `receiverSigRequired` false, and `max_automatic_token_associations` `-1` while `entities.unlimitedAutoAssociationsEnabled` is true, its default ([AutoAccountCreator][autocreate], [EntitiesConfig][cfg-entities]).
- The memo is empty. It used to be `auto-created account` or `lazy-created account` ([HIP-583][hip-583]).
- The transfer's payer pays the account-creation fee on top of the transfer fee ([docs.hedera.com][docs-auto-create]).
- The creation is a child transaction recorded just before the transfer. It has the transfer's transaction ID with the nonce incremented, so its receipt holds the new account ID ([docs.hedera.com][docs-auto-create]). The [mirror node](mirror-node.md) also finds the account by its alias.
- Only a credit can create an account. A debit from an unknown alias fails with `INVALID_ACCOUNT_ID`, and a credit to a long-zero address that doesn't exist fails with `INVALID_ALIAS_KEY` ([TransferExecutor][xfer-unknown]).

## Hollow accounts

A hollow account is what a transfer to an unused EVM address creates. It has a number and the EVM address as its alias, but no usable key: its key is an empty `KeyList` ([AutoAccountCreator][autocreate-hollow]).

- It can receive hbar and tokens. Anything that needs its signature must be signed by the ECDSA key behind its address, and that signature completes it ([HIP-583][hip-583]).
- `CryptoCreate` can't make a hollow account; only a transfer can ([HIP-583][hip-583]).

**Completing it.** Send any transaction that needs the hollow account's signature, signed by the ECDSA key behind its EVM address. Usually the hollow account is the payer ([docs.hedera.com][docs-auto-create]); a transfer that debits it works too ([TransferExecutor][xfer-sigs]). The network then sets the account's key to that ECDSA key and records it as a child `CryptoUpdate` ([HollowAccountCompletions][hollow-complete]).

- The `SignaturePair` must carry the full 33-byte compressed public key as its prefix. The network derives the EVM address from that prefix; with a shorter one it can't, and the transaction fails with `INVALID_SIGNATURE` ([IngestChecker][ingest-hollow], [SignatureExpanderImpl][sig-expand-full]).
- An `EthereumTransaction` sent from the address also completes it ([HIP-583][hip-583]).
- A completed account keeps `max_automatic_token_associations` `-1` ([docs.hedera.com][docs-auto-create]).

## Automatic token associations

An account must be associated with a token before it can hold it. `max_automatic_token_associations` lets a token transfer do that association on the fly ([`CryptoCreateTransactionBody`][proto-create-maxauto], [HIP-23][hip-23], [HIP-904][hip-904]).

| Value     | Meaning                                                                                                   |
| --------- | --------------------------------------------------------------------------------------------------------- |
| `0`       | No automatic associations. Associate with `TokenAssociate` first, or the transfer fails with `TOKEN_NOT_ASSOCIATED_TO_ACCOUNT` |
| `N` > 0   | Up to N automatic associations. After that, `NO_REMAINING_AUTOMATIC_ASSOCIATIONS`                         |
| `-1`      | Unlimited (since v0.56, [HIP-904][hip-904])                                                               |

Limits and defaults:

- `N` can be at most `ledger.maxAutoAssociations`, default 5,000 ([LedgerConfig][cfg-ledger-maxauto]); docs.hedera.com gives the same number for mainnet ([docs][docs-account-props]). Above it, `CryptoCreate` fails with `INVALID_MAX_AUTO_ASSOCIATIONS` and `CryptoUpdate` with `REQUESTED_NUM_AUTOMATIC_ASSOCIATIONS_EXCEEDS_ASSOCIATION_LIMIT` ([CryptoCreateValidator][create-validator], [CryptoUpdateHandler][update-maxauto]).
- `-1` is allowed while `entities.unlimitedAutoAssociationsEnabled` is true (default). Anything below `-1` fails with `INVALID_MAX_AUTO_ASSOCIATIONS` ([CryptoCreateHandler][create-maxauto-pure]).
- If `entities.limitTokenAssociations` is true (default false), `N` is also capped by `tokens.maxPerAccount`, default 1,000 ([EntitiesConfig][cfg-entities], [TokensConfig][cfg-tokens-maxper]).
- Default: `0` for an account made with `CryptoCreate`; `-1` for an auto-created account ([HIP-904][hip-904]).
- An update can't lower `N` below the slots already used, unless it sets `-1`: `EXISTING_AUTOMATIC_ASSOCIATIONS_EXCEED_GIVEN_LIMIT` ([CryptoUpdateHandler][update-maxauto]).
- Manual associations don't use slots ([HIP-904][hip-904]).
- A token with a KYC key, or one that freezes accounts by default, is never auto-associated: `ACCOUNT_KYC_NOT_GRANTED_FOR_TOKEN` or `ACCOUNT_FROZEN_FOR_TOKEN` ([AssociateTokenRecipientsStep][assoc-kyc]).

Fees and rent:

- The sender pays. When a transfer auto-associates, the payer of the transfer is charged an association fee on top ([AssociateTokenRecipientsStep][assoc-fee]). The receiving account doesn't prepay for slots ([HIP-904][hip-904]).
- HIP-904 also has the sender pay rent for the association's first auto-renew period. Rent isn't charged today (see [Expiry and auto-renew](#expiry-and-auto-renew)).

Airdrops to accounts without a free slot become pending; see [Tokens](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/tokens/).

## Staking

An account can stake its whole hbar balance to one node, or to another account, with the `staked_id` oneof in `CryptoCreate` and `CryptoUpdate`: `staked_node_id` or `staked_account_id` ([proto][proto-create-staked]). `decline_reward` keeps it staked but refuses rewards. There is no lock-up. Stake to the node ID, not the node's account ID. A staking period is `staking.periodMins`, default 1,440 (one day, [StakingConfig][cfg-staking]). Details: [docs.hedera.com staking][docs-staking].

## Expiry and auto-renew

Every account stores an expiration time and an `autoRenewPeriod`. The design, from [HIP-16][hip-16], is that an account pays rent when it expires, and is removed after a grace period if it can't.

**This isn't enforced today.** Renewal and expiry run only for the entity types listed in `autoRenew.targetTypes`, and the default is empty ([AutoRenewConfig][cfg-autorenew], [ExpiryValidatorImpl][expiry-off]). Mainnet's overrides don't set it ([mainnet properties][mainnet-props]), and docs.hedera.com says auto-renewal and expiration are not enabled ([docs][docs-account-props]). So accounts don't expire and no rent is charged; the expiration time is only a stored value.

The fields are still validated:

- `CryptoCreate` must set `autoRenewPeriod`, or it fails with `INVALID_RENEWAL_PERIOD` ([CryptoCreateHandler][create-renew]).
- It must be between `ledger.autoRenewPeriod.minDuration`, default 2,592,000 seconds (30 days), and `ledger.autoRenewPeriod.maxDuration`, default 8,000,001 seconds (about 92.6 days) ([LedgerConfig][cfg-ledger-renew]). Outside that: `AUTORENEW_DURATION_NOT_IN_RANGE` ([AttributeValidatorImpl][attr-renew]).
- The account's expiry is its creation time plus `autoRenewPeriod` ([CryptoCreateHandler][create-expiry]).

If a network turns it on by adding `ACCOUNT` to `autoRenew.targetTypes`, an account that can't pay is marked expired and transactions touching it fail with `ACCOUNT_EXPIRED_AND_PENDING_REMOVAL`. It is removed after `autoRenew2.gracePeriod`, default 604,800 seconds (7 days) ([AutoRenew2Config][cfg-grace]).

## Deleting an account

`CryptoDeleteTransactionBody` names the account to delete and a `transferAccountID` that receives its hbar ([proto][proto-delete]). Both are required, even for an empty account; a missing one fails with `ACCOUNT_ID_DOES_NOT_EXIST` ([CryptoDeleteHandler][delete-pure]).

The deleted account's key must sign. The transfer account's key must sign only if it has `receiverSigRequired` ([CryptoDeleteHandler][delete-pre]).

What blocks it ([TokenServiceApiImpl][delete-checks]):

| Condition                                                            | Status                                           |
| -------------------------------------------------------------------- | ------------------------------------------------ |
| The transfer account is the account being deleted                    | `TRANSFER_ACCOUNT_SAME_AS_DELETE_ACCOUNT`        |
| The transfer account doesn't exist                                   | `INVALID_TRANSFER_ACCOUNT_ID`                    |
| The transfer account is deleted                                      | `ACCOUNT_DELETED`                                |
| The transfer account is the fee collection account (`accounts.feeCollectionAccount`, default `0.0.802`) | `TRANSFER_TO_FEE_COLLECTION_ACCOUNT_NOT_ALLOWED` |
| It is the treasury of any token                                      | `ACCOUNT_IS_TREASURY`                            |
| It holds a positive balance of any token, NFTs included              | `TRANSACTION_REQUIRES_ZERO_TOKEN_BALANCES`       |
| It sent airdrops that are still pending                              | `ACCOUNT_HAS_PENDING_AIRDROPS`                   |
| It has hooks                                                         | `TRANSACTION_REQUIRES_ZERO_HOOKS`                |
| It is linked to a consensus node                                     | `ACCOUNT_IS_LINKED_TO_A_NODE`                    |

The fee collection default is in [AccountsConfig][cfg-accounts-fee].

- Associations with a zero balance don't block deletion.
- The account stays in state, marked deleted, and its alias is freed ([TokenServiceApiImpl][delete-alias]). It can't receive transfers ([docs.hedera.com][docs-delete]).

## `receiverSigRequired`

When true, the account's key must sign anything that pays it ([`CryptoCreateTransactionBody`][proto-create-rsr]):

- a `CryptoTransfer` crediting it hbar, tokens or NFTs ([TransferExecutor][xfer-rsr]);
- a `CryptoDelete` or `ContractDelete` that names it as the transfer account;
- a token fee schedule that names it as a custom fee collector.

Without that signature the transaction fails with `INVALID_SIGNATURE`. Airdrops are the exception: the receiver's signature is optional, and an unsigned airdrop becomes pending instead of failing ([TransferExecutor][xfer-rsr]).

Turning it on in a `CryptoCreate` requires the new key to sign ([CryptoCreateHandler][create-rsr]). In `CryptoUpdateTransactionBody`, set `receiverSigRequiredWrapper`; the plain `receiverSigRequired` field is deprecated ([proto][proto-update-rsr]).

## Updating an account

A `CryptoUpdate` needs the account's current key. Changing the key needs the new key's signature as well ([CryptoUpdateHandler][update-pre]). The full signing rules are in [Keys and signing](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/keys-and-signing/).

## Common mistakes

| Mistake                                                                     | Status                                      | Fix                                                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| Sending a token to an account with no association and `max_automatic_token_associations` `0` | `TOKEN_NOT_ASSOCIATED_TO_ACCOUNT`           | Have the receiver `TokenAssociate` first, or set the field to `-1`                    |
| Sending a new token to an account whose auto-association slots are used up  | `NO_REMAINING_AUTOMATIC_ASSOCIATIONS`       | Associate manually, or raise the limit or set `-1`                                    |
| Sending a token with a KYC key to an unassociated account                   | `ACCOUNT_KYC_NOT_GRANTED_FOR_TOKEN`         | Associate manually, then grant KYC                                                    |
| Setting `max_automatic_token_associations` above 5,000                      | `INVALID_MAX_AUTO_ASSOCIATIONS` (create), `REQUESTED_NUM_AUTOMATIC_ASSOCIATIONS_EXCEEDS_ASSOCIATION_LIMIT` (update) | Use `-1` for unlimited                                                                |
| `CryptoCreate` with an EVM address alias, not signed by the key behind it   | `INVALID_SIGNATURE`                         | Sign with the ECDSA key the address came from                                         |
| `CryptoCreate` with an alias that a hollow account already has              | `ALIAS_ALREADY_ASSIGNED`                    | Complete the hollow account instead of creating a new one                             |
| `CryptoCreate` with a key alias or a long-zero address                      | `INVALID_ALIAS_KEY`                         | Use a 20-byte EVM address derived from an ECDSA key                                   |
| Paying from a hollow account with a short signature prefix, or the wrong key | `INVALID_SIGNATURE`                         | Sign with the ECDSA key behind the address, full 33-byte public key as the prefix     |
| No `autoRenewPeriod` on `CryptoCreate`                                      | `INVALID_RENEWAL_PERIOD`                    | Set it; 7,776,000 seconds (90 days) is the usual value                                |
| `autoRenewPeriod` under 30 days or over 8,000,001 seconds                   | `AUTORENEW_DURATION_NOT_IN_RANGE`           | Stay within `ledger.autoRenewPeriod.minDuration` and `maxDuration`                    |
| Paying an account with `receiverSigRequired`, without its signature         | `INVALID_SIGNATURE`                         | Have the receiver sign too                                                            |
| Rotating an account key signed only by the old key                          | `INVALID_SIGNATURE`                         | Sign with the old and the new key                                                     |
| Deleting a token treasury                                                   | `ACCOUNT_IS_TREASURY`                       | Move the treasury role with `TokenUpdate`, or delete the token, first                 |
| Deleting an account that still holds tokens                                 | `TRANSACTION_REQUIRES_ZERO_TOKEN_BALANCES`  | Transfer or burn the balances first                                                   |
| Deleting an account into itself                                             | `TRANSFER_ACCOUNT_SAME_AS_DELETE_ACCOUNT`   | Name a different `transferAccountID`                                                  |
| Using a testnet account against mainnet, or the reverse                     | `PAYER_ACCOUNT_NOT_FOUND`                   | Accounts exist on one network only; use checksums to catch this before sending        |
| Expecting a key rotation to change an ECDSA account's EVM address           | none: the address stays                     | Create a new account if the EVM identity must change                                  |

[mainnet-props]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/configuration/mainnet/application.properties
[proto-accountid]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L205
[proto-create-key]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/crypto_create.proto#L50
[proto-create-rsr]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/crypto_create.proto#L92
[proto-create-maxauto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/crypto_create.proto#L151
[proto-create-staked]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/crypto_create.proto#L153
[proto-create-alias]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/crypto_create.proto#L201
[proto-update-rsr]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/crypto_update.proto#L149
[proto-delete]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/crypto_delete.proto#L40
[cfg-hedera-shard]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L23-L24
[cfg-accounts-max]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/AccountsConfig.java#L27
[cfg-accounts-fee]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/AccountsConfig.java#L22
[cfg-ledger-id]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L19
[cfg-ledger-maxauto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L16
[cfg-ledger-renew]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L22-L25
[cfg-entities]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/EntitiesConfig.java#L12-L13
[cfg-tokens-maxper]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/TokensConfig.java#L13
[cfg-staking]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/StakingConfig.java#L10
[cfg-autorenew]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/AutoRenewConfig.java#L10-L21
[cfg-grace]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/AutoRenew2Config.java#L12
[ed-len]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hapi-utils/src/main/java/com/hedera/node/app/hapi/utils/keys/Ed25519Utils.java#L30-L32
[ec-len]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hapi-utils/src/main/java/com/hedera/node/app/hapi/utils/keys/Secp256k1Utils.java#L127-L130
[sig-keccak]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/signature/impl/SignatureVerifierImpl.java#L68-L77
[sig-expand-full]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/signature/impl/SignatureExpanderImpl.java#L57-L69
[alias-utils]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service/src/main/java/com/hedera/node/app/service/token/AliasUtils.java#L23-L33
[create-shard]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L342-L348
[create-max]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L355-L357
[create-longzero]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L351
[create-keyalias]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L196-L208
[create-alias-taken]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L362-L372
[create-prehandle]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L175-L217
[create-rsr]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L211-L217
[create-maxauto-pure]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L129-L131
[create-renew]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L121-L122
[create-expiry]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L447-L453
[create-validator]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/validators/CryptoCreateValidator.java#L85-L95
[update-pre]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoUpdateHandler.java#L108-L121
[update-maxauto]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoUpdateHandler.java#L314-L331
[delete-pure]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoDeleteHandler.java#L44-L50
[delete-pre]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoDeleteHandler.java#L54-L61
[delete-checks]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/api/TokenServiceApiImpl.java#L726-L770
[delete-alias]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/api/TokenServiceApiImpl.java#L713-L718
[autocreate]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/AutoAccountCreator.java#L58-L79
[autocreate-hollow]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/AutoAccountCreator.java#L116-L122
[autocreate-base]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/AutoAccountCreator.java#L131-L136
[three-months]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/TokenServiceImpl.java#L60
[xfer-sigs]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/TransferExecutor.java#L563-L572
[xfer-rsr]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/TransferExecutor.java#L573-L589
[xfer-unknown]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/TransferExecutor.java#L590-L602
[assoc-kyc]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/AssociateTokenRecipientsStep.java#L187-L195
[assoc-fee]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/AssociateTokenRecipientsStep.java#L197-L212
[hollow-complete]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/steps/HollowAccountCompletions.java#L129-L175
[ingest-hollow]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/ingest/IngestChecker.java#L597-L608
[expiry-off]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/validation/ExpiryValidatorImpl.java#L148-L157
[attr-renew]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/validation/AttributeValidatorImpl.java#L102-L109
[hip-15]: https://hips.hedera.com/hip/hip-15
[hip-16]: https://hips.hedera.com/hip/hip-16
[hip-23]: https://hips.hedera.com/hip/hip-23
[hip-32]: https://hips.hedera.com/hip/hip-32
[hip-198]: https://hips.hedera.com/hip/hip-198
[hip-542]: https://hips.hedera.com/hip/hip-542
[hip-583]: https://hips.hedera.com/hip/hip-583
[hip-904]: https://hips.hedera.com/hip/hip-904
[docs-account-props]: https://docs.hedera.com/learn/core-concepts/accounts/account-properties
[docs-auto-create]: https://docs.hedera.com/learn/core-concepts/accounts/auto-account-creation
[docs-keys]: https://docs.hedera.com/learn/core-concepts/keys
[docs-delete]: https://docs.hedera.com/native/accounts/delete
[docs-staking]: https://docs.hedera.com/learn/core-concepts/staking
