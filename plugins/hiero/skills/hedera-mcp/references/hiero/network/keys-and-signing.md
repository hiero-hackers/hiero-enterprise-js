<!-- Copied from docs/hiero/network/keys-and-signing.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Keys and signing

Accounts, tokens, topics, files, schedules and contracts are controlled by keys. A transaction is accepted only if it carries signatures that satisfy every key it needs. This guide covers how keys are built, which keys each transaction needs, how signatures travel, and why `INVALID_SIGNATURE` happens.

Everything here was checked against consensus node v0.79.4 unless a line says otherwise. Properties named below are network properties with code defaults; a network can override them.

## Key structure

A [`Key`][proto-key] is one of:

| Kind                      | What it is                                                                       | Satisfied by                                                |
| ------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `ed25519`                 | a 32-byte ED25519 public key                                                     | a signature from that key                                   |
| `ECDSA_secp256k1`         | a 33-byte compressed secp256k1 public key, starting `0x02` or `0x03`             | a signature from that key                                   |
| `keyList`                 | a list of keys                                                                   | every key in the list (N of N)                              |
| `thresholdKey`            | a `threshold` M and a `KeyList` of N keys                                        | any M of the N keys                                         |
| `contractID`              | a contract                                                                       | that contract's code, calling a system contract             |
| `delegatable_contract_id` | a contract                                                                       | the same, and also code reached through `delegatecall`      |

`RSA_3072` and `ECDSA_384` are in the protobuf but not supported ([`Key`][proto-key]). Key lengths: [Ed25519Utils][ed-len], [Secp256k1Utils][ec-len].

Lists and thresholds nest, so one key can express a real policy:

```text
ThresholdKey 2 of 3
├── ED25519   (Alice)
├── ECDSA     (Bob)
└── KeyList   (all of)
    ├── ED25519   (Carol)
    └── ED25519   (Dave)
```

Alice and Bob together pass. So do Alice, Carol and Dave. Carol alone doesn't.

Rules:

- **Nesting is limited to 15 levels.** Deeper keys fail with `BAD_ENCODING` ([AttributeValidator][max-depth], [`Key`][proto-key-depth]).
- **A threshold must be between 1 and the number of keys** ([KeyUtils][key-valid]).
- **The same key twice counts once.** One signature satisfies every copy, and it counts as one toward a threshold ([`Key`][proto-key], [`ThresholdKey`][proto-threshold]).
- **An empty `KeyList` can never be satisfied** ([DefaultKeyVerifier][verifier-empty]). It is the standard way to say "no key": whatever needs that key is disabled ([`KeyList`][proto-keylist]). A hollow account's key is an empty `KeyList` too; see [Accounts](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/accounts/#hollow-accounts).
- **A `KeyList` sometimes means 1 of N.** Deleting a file needs only one key from the file's list ([`Key`][proto-key-file], [FileServiceUtils][file-delete-keys]).
- **Contract keys can't be met by a signature.** A transaction you sign and send never satisfies a `contractID` or `delegatable_contract_id` key ([DefaultKeyVerifier][verifier-contract]). They work only while that contract runs. To let both a person and a contract act, put both in a 1-of-2 `ThresholdKey`.
- `delegatable_contract_id` is the looser form: it also passes when the contract's code runs through `delegatecall` from another contract ([`Key`][proto-key]). Prefer `contractID` unless you need that.

## What gets signed

A transaction on the wire is a [`Transaction`][proto-transaction] whose `signedTransactionBytes` holds a [`SignedTransaction`][proto-signed]: the serialized `TransactionBody` as `bodyBytes`, and a `sigMap`.

- Signatures cover `bodyBytes` exactly. If anything re-serializes the body, even with the same values, the signatures may no longer match. Keep and pass the bytes, not the object.
- ED25519 signs `bodyBytes`. ECDSA secp256k1 signs the Keccak-256 hash of `bodyBytes` ([SignatureVerifierImpl][sig-keccak]). An ECDSA signer that hashes with SHA-256 produces a signature the network rejects.
- The body holds the transaction ID (payer and valid start), the node account ID, the max fee, the valid duration and the memo ([`TransactionBody`][proto-body]). Changing any of them means signing again.
- **The node is part of the body.** A body for node `0.0.3` and one for `0.0.4` are different bytes, and each needs its own signatures. A node rejects a body addressed to another node with `INVALID_NODE_ACCOUNT` ([IngestChecker][ingest-node]).
- A signed transaction is at most `hedera.transaction.maxBytes`, default 6,144 bytes, signatures included ([HederaConfig][cfg-maxbytes], [TransactionChecker][tx-size]). Larger fails with `TRANSACTION_OVERSIZE`. `EthereumTransaction` has a larger "jumbo" limit; see [Transactions](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/transactions/).

## Signature maps and prefixes

A [`SignatureMap`][proto-sigmap] is a list of [`SignaturePair`][proto-sigpair]s. Each pair has a `pubKeyPrefix` and one signature: `ed25519` or `ECDSA_secp256k1`.

- The network matches each public key it needs against the pair whose prefix starts that key ([SignatureExpanderImpl][sig-expand-match]).
- The prefix can be shorter than the key, to save bytes. It can be empty only when exactly one key has to sign ([`SignaturePair`][proto-sigpair-empty]). The full public key is always safe.
- No prefix may be a prefix of another, and no prefix may appear twice. Otherwise the transaction fails at precheck with `KEY_PREFIX_MISMATCH` ([TransactionChecker][tx-prefix], [`SignatureMap`][proto-sigmap]). Adding the same signature twice does this.
- The full public key is required in two cases: completing a hollow account, where the network derives the EVM address from the prefix ([IngestChecker][ingest-hollow]), and signatures that authorize a system contract call ([`SignaturePair`][proto-sigpair-full]).
- Extra signatures are allowed ([`SignedTransaction`][proto-signed]). Each adds bytes and fees; see [Fees](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/fees/).

## Who must sign what

**The payer always signs.** The payer's key is checked when the node first receives the transaction. If it fails, the node answers `INVALID_SIGNATURE` at precheck, nothing reaches consensus, and no fee is charged ([IngestChecker][ingest-payer]).

**Every other required key is checked at consensus.** If one fails, the receipt says `INVALID_SIGNATURE` and the payer has already been charged ([DispatchProcessor][dispatch-charge], [DispatchProcessor][dispatch-sig]).

Besides the payer:

| Transaction                         | Must also sign                                                                                                               | Source                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `CryptoCreate`                      | nobody by default; the new key if `receiverSigRequired`; the key behind an EVM address `alias` that isn't the payer's or the new key's | [CryptoCreateHandler][h-crypto-create], [HIP-583][hip-583] |
| `CryptoUpdate`                      | the account's key; **and** the new key when the key changes                                                                  | [CryptoUpdateHandler][h-crypto-update]     |
| `CryptoDelete`                      | the deleted account's key; the transfer account's key if it has `receiverSigRequired`                                       | [CryptoDeleteHandler][h-crypto-delete]     |
| `CryptoTransfer`                    | every account debited, unless the debit uses an allowance (`isApproval`); every account credited that has `receiverSigRequired` | [TransferExecutor][h-transfer]          |
| `CryptoApproveAllowance`            | each allowance's owner                                                                                                       | [CryptoApproveAllowanceHandler][h-allow]   |
| `TokenCreate`                       | the treasury; the admin key, if set; the auto-renew account, if set; some custom fee collectors                             | [TokenCreateHandler][h-token-create]       |
| `TokenUpdate`                       | the admin key; a new treasury, auto-renew account or admin key also signs; a role key can update itself ([HIP-540][hip-540]) | [TokenUpdateHandler][h-token-update]      |
| `TokenMint`, `TokenBurn`            | the supply key                                                                                                               | [TokenMintHandler][h-token-mint]           |
| `TokenWipe`, freeze, KYC, pause     | the wipe, freeze, KYC or pause key                                                                                           | token handlers                             |
| `TokenDelete`                       | the admin key                                                                                                                | token handlers                             |
| `TokenFeeScheduleUpdate`            | the fee schedule key; new fee collectors that have `receiverSigRequired`                                                    | [TokenFeeScheduleUpdateHandler][h-token-fees] |
| `TokenAssociate`, `TokenDissociate` | the account                                                                                                                  | [TokenAssociateToAccountHandler][h-token-assoc] |
| `ConsensusCreateTopic`              | the admin key, if set; the auto-renew account, if set                                                                        | [ConsensusCreateTopicHandler][h-topic-create] |
| `ConsensusUpdateTopic`              | the admin key (the fee schedule key for fee changes); a new admin key or auto-renew account also signs                      | [ConsensusUpdateTopicHandler][h-topic-update] |
| `ConsensusDeleteTopic`              | the admin key                                                                                                                | [ConsensusDeleteTopicHandler][h-topic-delete] |
| `ConsensusSubmitMessage`            | the submit key, if the topic has one                                                                                         | [ConsensusSubmitMessageHandler][h-topic-submit] |
| `ScheduleCreate`                    | the admin key, if set                                                                                                        | [ScheduleCreateHandler][h-schedule-create] |
| `ContractCreate`                    | the admin key, if set and not a contract key; the auto-renew account, if set                                                | [ContractCreateHandler][h-contract-create] |
| `ContractUpdate`                    | the admin key; a new admin key or auto-renew account also signs                                                             | [ContractUpdateHandler][h-contract-update] |
| `FileCreate`                        | every key in the new file's `KeyList`                                                                                        | [FileCreateHandler][h-file-create]         |
| `FileDelete`                        | any one key of the file's `KeyList`                                                                                          | [FileServiceUtils][file-delete-keys]       |

Notes:

- **The new account's key doesn't sign a plain `CryptoCreate`.** Anyone can create an account with your public key; only you can spend from it ([HIP-583][hip-583]).
- **Rotating a key needs both keys.** The old key proves you control the account; the new key proves the new key is real. The same holds for token, topic and contract admin keys.
- A missing token key gives its own status, such as `TOKEN_HAS_NO_SUPPLY_KEY` or `TOKEN_IS_IMMUTABLE`, rather than `INVALID_SIGNATURE` ([TokenMintHandler][token-no-supply], [TokenDeleteHandler][token-immutable]). See [Tokens](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/tokens/) and [Topics](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/topics/) for those services.

## Multi-signature flow

When several people hold the keys, nobody has all the private keys in one place. The flow is:

1. **Build and freeze.** Fix every body field: payer, valid start, node account IDs, max fee, memo. From here on the bytes must not change.
2. **Serialize.** Write the `Transaction` bytes (one body per node you may submit to) and send them to each signer.
3. **Collect signatures.** Each signer signs the `bodyBytes` of every node's body and adds a `SignaturePair`. Signers can sign in turn on the same bytes, or each return their signatures to be merged.
4. **Submit** to one of the nodes in the body before the transaction expires.

The deadline is short. A transaction is valid from its `transactionValidStart` for `transactionValidDuration` seconds, at most `hedera.transaction.maxValidDuration`, default 180 ([HederaConfig][cfg-valid]). A longer duration fails with `INVALID_TRANSACTION_DURATION`. The node also wants `hedera.transaction.minValidityBufferSecs`, default 10 seconds, of validity left when the transaction arrives; a late one fails with `TRANSACTION_EXPIRED` ([TransactionChecker][tx-timebox]). Moving the valid start later buys time, but a transaction that arrives before its valid start fails with `INVALID_TRANSACTION_START`.

If collecting signatures takes longer than that, use a **scheduled transaction**. `ScheduleCreate` stores the inner transaction on the network, and each signer adds a signature with `ScheduleSign`; it runs once all its keys have signed. A schedule lives for `ledger.schedule.txExpiryTimeSecs`, default 1,800 seconds, unless it sets an expiration time, which can be up to `scheduling.maxExpirationFutureSeconds`, default 5,356,800 seconds (62 days) ([LedgerConfig][cfg-schedule-expiry], [SchedulingConfig][cfg-schedule-max]). A `ScheduleSign` that adds no new valid signature fails with `NO_NEW_VALID_SIGNATURES` ([ScheduleSignHandler][schedule-sign]). See [Transactions](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/transactions/).

Example, signers taking turns on the same bytes (JavaScript, `@hiero-ledger/sdk`):

```js
// Coordinator: build, freeze for one node, serialize.
const tx = await new TransferTransaction()
    .addHbarTransfer(treasury, new Hbar(-10))
    .addHbarTransfer(receiver, new Hbar(10))
    .setNodeAccountIds([AccountId.fromString("0.0.3")])
    .freezeWith(client);
let bytes = tx.toBytes();

// Each signer, in turn: add a signature, pass the bytes on.
const signed = await Transaction.fromBytes(bytes).sign(signerKey);
bytes = signed.toBytes();

// Coordinator: submit before the valid duration runs out.
await Transaction.fromBytes(bytes).execute(client);
```

## Why signature errors happen

| Status                         | What it means                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `INVALID_SIGNATURE`            | A required key isn't satisfied. At precheck it is the payer's key; in a receipt, another key                  |
| `KEY_PREFIX_MISMATCH`          | Two `SignaturePair`s have the same prefix, or one prefix starts another                                       |
| `KEY_REQUIRED`                 | A `CryptoCreate` has no key, or an empty `KeyList` or `ThresholdKey` ([CryptoCreateHandler][key-required]) |
| `BAD_ENCODING`                 | A key is malformed: wrong length, a threshold out of range, or nested more than 15 deep. `CryptoCreate` reports a malformed key as `INVALID_ADMIN_KEY` ([CryptoCreateValidator][create-validator]) |
| `INVALID_NODE_ACCOUNT`         | The body names a different node than the one it was sent to                                                   |
| `TRANSACTION_EXPIRED`          | Signing took longer than the valid duration                                                                   |
| `INVALID_PAYER_SIGNATURE`      | The payer's signature passed when the node received it but failed at consensus, for example because the payer's key changed in between. The node is charged, not the payer ([DispatchValidator][payer-sig-node]) |

### How to debug `INVALID_SIGNATURE`

1. **Precheck or receipt?** At precheck, the payer's key failed and you paid nothing. In the receipt, the payer's key passed and another key failed; you paid the fee.
2. **Does the key you sign with belong to the account?** Read the account's key from the [mirror node](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/mirror-node/) (`/api/v1/accounts/{id}`, field `key`) and compare it with your public key. A common cause is a key parsed as the wrong type, such as an ECDSA key read as ED25519.
3. **What does the key's structure require?** A `KeyList` needs every key. A `ThresholdKey` needs M. Check nested lists too.
4. **Who else must sign this transaction type?** Use the table above. Typical misses: the new key on a key rotation, the treasury on `TokenCreate`, a receiver with `receiverSigRequired`, a token's supply or admin key, a topic's submit key.
5. **Did the body change after signing?** Any change to fee, memo, valid start or node invalidates every signature. Re-serializing can too.
6. **Was it signed for the node it went to?** Each node has its own body. If a signer signed only one node's body and the transaction went to another, the signatures are missing there.
7. **For ECDSA, was the Keccak-256 hash signed?** Signing a SHA-256 hash, or the raw bytes with the wrong scheme, fails.
8. **For a hollow account, is the prefix the full 33-byte key?** The network needs it to derive the EVM address.
9. **Is a contract key involved?** A signature can't satisfy a `contractID` key.

## Common mistakes

| Mistake                                                                  | Status                                 | Fix                                                                        |
| ------------------------------------------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------- |
| Rotating an account, token or topic key signed only by the old key       | `INVALID_SIGNATURE`                    | Sign with the old and the new key                                          |
| Operator key of the wrong type, or for a different account               | `INVALID_SIGNATURE` (precheck)         | Compare the public key with the account's key on the mirror node           |
| Debiting an account other than the payer without its signature           | `INVALID_SIGNATURE`                    | Have that account sign, or use an allowance with `isApproval`              |
| Creating a token without the treasury's signature                        | `INVALID_SIGNATURE`                    | Sign with the treasury account's key                                       |
| Submitting to a topic with a submit key, signed only by the payer        | `INVALID_SIGNATURE`                    | Sign with the submit key                                                   |
| Changing the memo or max fee after collecting signatures                 | `INVALID_SIGNATURE`                    | Freeze first; change nothing after signing                                 |
| Signers signed node `0.0.3`'s body; the transaction went to `0.0.4`      | `INVALID_SIGNATURE`                    | Fix the node list before signing, and sign every node's body               |
| Adding the same signature twice                                          | `KEY_PREFIX_MISMATCH`                  | Add each key's signature once                                              |
| Collecting signatures for longer than 180 seconds                        | `TRANSACTION_EXPIRED`                  | Use `ScheduleCreate` and `ScheduleSign`                                    |
| A `transactionValidDuration` over 180 seconds                            | `INVALID_TRANSACTION_DURATION`         | Stay within `hedera.transaction.maxValidDuration`                          |
| Too many signatures for one transaction                                  | `TRANSACTION_OVERSIZE`                 | Use shorter prefixes, a schedule, or fewer signers                         |
| An ECDSA signature over a SHA-256 hash                                   | `INVALID_SIGNATURE`                    | Sign the Keccak-256 hash of `bodyBytes`                                    |
| Completing a hollow account with a short prefix                          | `INVALID_SIGNATURE`                    | Use the full 33-byte compressed public key as the prefix                   |
| A `ThresholdKey` with threshold 0, or above its key count                | `BAD_ENCODING`, or `INVALID_ADMIN_KEY` on `CryptoCreate` | Use 1 ≤ M ≤ N                                              |
| `CryptoCreate` with an empty `KeyList` as the key                        | `KEY_REQUIRED`                         | Give the account at least one public key                                   |

[proto-key]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1002-L1112
[proto-key-depth]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1052-L1053
[proto-key-file]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1030-L1038
[proto-threshold]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1114-L1143
[proto-keylist]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1145-L1165
[proto-sigpair]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1254-L1323
[proto-sigpair-empty]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1263-L1269
[proto-sigpair-full]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1270-L1278
[proto-sigmap]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/basic_types.proto#L1325-L1341
[proto-transaction]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction.proto#L122-L169
[proto-body]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction.proto#L171-L259
[proto-signed]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hapi/hedera-protobuf-java-api/src/main/proto/services/transaction_contents.proto#L34-L60
[cfg-maxbytes]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L35
[cfg-valid]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/HederaConfig.java#L47-L54
[cfg-schedule-expiry]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/LedgerConfig.java#L35
[cfg-schedule-max]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/SchedulingConfig.java#L15-L22
[ed-len]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hapi-utils/src/main/java/com/hedera/node/app/hapi/utils/keys/Ed25519Utils.java#L30-L32
[ec-len]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hapi-utils/src/main/java/com/hedera/node/app/hapi/utils/keys/Secp256k1Utils.java#L127-L130
[key-valid]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hapi-utils/src/main/java/com/hedera/node/app/hapi/utils/keys/KeyUtils.java#L277-L309
[max-depth]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app-spi/src/main/java/com/hedera/node/app/spi/validation/AttributeValidator.java#L20
[verifier-empty]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/signature/DefaultKeyVerifier.java#L185-L190
[verifier-contract]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/signature/DefaultKeyVerifier.java#L97-L100
[sig-keccak]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/signature/impl/SignatureVerifierImpl.java#L68-L77
[sig-expand-match]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/signature/impl/SignatureExpanderImpl.java#L172-L208
[tx-prefix]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/TransactionChecker.java#L747-L771
[tx-timebox]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/TransactionChecker.java#L563-L584
[tx-size]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/TransactionChecker.java#L492-L514
[ingest-node]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/ingest/IngestChecker.java#L318-L322
[ingest-payer]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/ingest/IngestChecker.java#L585-L623
[ingest-hollow]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/ingest/IngestChecker.java#L597-L608
[dispatch-charge]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/DispatchProcessor.java#L144-L145
[dispatch-sig]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/DispatchProcessor.java#L379-L390
[payer-sig-node]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-app/src/main/java/com/hedera/node/app/workflows/handle/dispatch/DispatchValidator.java#L106-L119
[h-crypto-create]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L171-L218
[key-required]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoCreateHandler.java#L145-L161
[create-validator]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/validators/CryptoCreateValidator.java#L49-L73
[h-crypto-update]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoUpdateHandler.java#L97-L122
[h-crypto-delete]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoDeleteHandler.java#L54-L61
[h-transfer]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/transfer/TransferExecutor.java#L557-L589
[h-allow]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/CryptoApproveAllowanceHandler.java#L125-L163
[h-token-create]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/TokenCreateHandler.java#L71-L90
[h-token-update]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/TokenUpdateHandler.java#L390-L452
[h-token-mint]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/TokenMintHandler.java#L73-L84
[token-no-supply]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/TokenMintHandler.java#L112
[token-immutable]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/TokenDeleteHandler.java#L104
[h-token-fees]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/TokenFeeScheduleUpdateHandler.java#L70-L88
[h-token-assoc]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-token-service-impl/src/main/java/com/hedera/node/app/service/token/impl/handlers/TokenAssociateToAccountHandler.java#L58-L64
[h-topic-create]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusCreateTopicHandler.java#L76-L92
[h-topic-update]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusUpdateTopicHandler.java#L100-L139
[h-topic-delete]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusDeleteTopicHandler.java#L49-L61
[h-topic-submit]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-consensus-service-impl/src/main/java/com/hedera/node/app/service/consensus/impl/handlers/ConsensusSubmitMessageHandler.java#L112-L126
[h-schedule-create]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-schedule-service-impl/src/main/java/com/hedera/node/app/service/schedule/impl/handlers/ScheduleCreateHandler.java#L107-L154
[schedule-sign]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-schedule-service-impl/src/main/java/com/hedera/node/app/service/schedule/impl/handlers/ScheduleSignHandler.java#L84-L90
[h-contract-create]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-smart-contract-service-impl/src/main/java/com/hedera/node/app/service/contract/impl/handlers/ContractCreateHandler.java#L99-L121
[h-contract-update]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-smart-contract-service-impl/src/main/java/com/hedera/node/app/service/contract/impl/handlers/ContractUpdateHandler.java#L74-L93
[h-file-create]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-file-service-impl/src/main/java/com/hedera/node/app/service/file/impl/handlers/FileCreateHandler.java#L90-L95
[file-delete-keys]: https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-file-service-impl/src/main/java/com/hedera/node/app/service/file/impl/utils/FileServiceUtils.java#L150-L163
[hip-540]: https://hips.hedera.com/hip/hip-540
[hip-583]: https://hips.hedera.com/hip/hip-583
