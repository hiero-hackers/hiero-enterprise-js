# Troubleshooting enterprise-core

Each entry starts with what the error looks like: `code`, `sdkStatus` when set, and the message. The messages are quoted from core and the network; `…` marks the parts that vary.

## Configuration: `CONFIG_INVALID`, thrown by `new HieroContext()`

**`Missing required Hiero environment variables: - HIERO_NETWORK … - HIERO_OPERATOR_KEY_TYPE …`**
The variables listed aren't in `process.env`. Core doesn't read `.env` files itself: add `import "dotenv/config"` at the top of the entry file, or run `node --env-file=.env`, and check the file is in the working directory. From the environment, all four are required, `HIERO_OPERATOR_KEY_TYPE` included.

**`No environment variables to read the Hiero config from. Pass a HieroConfig object instead, e.g. new HieroContext(config).`**
`new HieroContext()` ran in a browser or React Native, which have no `process`. Pass a config object built from public values, and sign with `operatorPublicKey` + `operatorSigner`.

**`HIERO_OPERATOR_KEY_TYPE must be one of 'ed25519', 'ecdsa', 'der', got "…".`**
A typo in the environment variable. In a config object the same mistake reports as the next error.

**`Invalid operator key. Ensure HIERO_OPERATOR_KEY is valid for type "…".`**
The key doesn't parse as the given type (the message names the environment variable even when the key came from a config object). Common causes: an ECDSA DER key (`3030…`) with type `ed25519`; a key with quotes, whitespace or a line break copied into it; a public key where the private key belongs.

**`Pass either operatorKey, or operatorPublicKey with operatorSigner, not both.`**
Choose one way to sign as the operator.

**`Missing operator credentials. Pass operatorKey, or operatorPublicKey with operatorSigner.`**
No key, or only one of `operatorPublicKey` and `operatorSigner`.

**`Invalid operatorPublicKey. Expected a PublicKey, or a key string matching operatorKeyType.`**
The public key string doesn't parse. Pass a `PublicKey`, or a DER string (`302a…` ED25519, `302d…` ECDSA) and no `operatorKeyType`.

**`Invalid operator account ID "…". Expected the form "0.0.12345".`**
Use the `shard.realm.num` form the portal or Solo printed for the account.

**`Unknown network "…". Provide networkNodes (consensus node addresses) for custom networks (e.g. via HIERO_NETWORK_NODES="127.0.0.1:50211=0.0.3").`**
The network isn't `mainnet`, `testnet` or `previewnet`, and no consensus nodes were given. For Solo, set `HIERO_NETWORK_NODES` / `networkNodes`. Also check for a typo such as `test-net`.

**`Invalid mirrorNodeUrl "localhost:5551". Expected a URL such as "http://localhost:5551".`**
`mirrorNodeUrl` needs the scheme.

**`HIERO_MAX_ATTEMPTS must be a positive number, got "…".`**
The tuning variables (`HIERO_REQUEST_TIMEOUT_MS`, `HIERO_GRPC_DEADLINE_MS`, `HIERO_MAX_ATTEMPTS`, `HIERO_MIN_BACKOFF_MS`, `HIERO_MAX_BACKOFF_MS`) take positive numbers, or nothing for the default.

## Rejected before sending: `INPUT_INVALID`

The message says what is wrong, `context` names the validator, and `sdkStatus` is the status the network would return, when there is one. Nothing was sent and no fee was charged, and listeners weren't called. Fix the input; retrying the same call fails the same way. For example, `topicId cannot be empty.` from `TopicMessageSubmitValidator`.

## Rejected by the network: `SDK_ERROR`

The message reads `transaction 0.0.…@… failed precheck with status … against node account id 0.0.…` (rejected before consensus, no fee charged), or names a receipt status (reached consensus, fee charged). `transactionId` is set either way.

**`sdkStatus: "INVALID_SIGNATURE"`**
A required key didn't sign. Work through, in order:
1. **The operator key doesn't match the account.** A raw 64-hex-character key parses as either ED25519 or ECDSA, so the wrong `operatorKeyType` gives no error, only a different public key, and every transaction fails. Compare `context.operatorPublicKey.toString()` with the account's key (on the mirror node, `/api/v1/accounts/<id>`, or HashScan), and prefer the DER form of the key with type `der`.
2. **Another account's key is missing.** Moving another account's HBAR or tokens, updating or deleting an account, or using a token's admin, supply, freeze, KYC or wipe key needs that key: pass it in `additionalSigners` (or `externalSigners`).
3. **A `payer` or `transactionId` names another account** whose key didn't sign.
4. **The key was rotated.** The account's key changed, and the config still has the old one.

**`sdkStatus: "PAYER_ACCOUNT_NOT_FOUND"`**
The operator account doesn't exist on this network: a testnet ID used against mainnet, or a Solo account after the network was recreated.

**`sdkStatus: "INSUFFICIENT_PAYER_BALANCE"`**
The operator (or `payer`) can't cover the fee. On testnet, refill it from the [Hedera portal](https://portal.hedera.com) faucet.

**`sdkStatus: "INSUFFICIENT_TX_FEE"`**
The fee is above `maxTransactionFee` (2 HBAR by default). Raise it for expensive transactions, such as creating a token with custom fees.

**`max attempts of … was reached for request with last error being: GrpcServiceError: gRPC service failed with: Status: DEADLINE_EXCEEDED`** (no `sdkStatus`)
No consensus node answered. Locally, the port-forward isn't running or `networkNodes` has the wrong port: check them with `kubectl get svc -n <namespace>` and Solo's output. In a browser, `networkNodes` must list gRPC-web proxies, not gRPC ports.

## The transaction succeeded, but: `RESULT_MAPPING_FAILED`

The transaction reached consensus, and core failed to read its result (a record fetch, or a check on the receipt). **Don't retry**: that would submit it again. Use `transactionId` to look up the outcome on the mirror node.

## Other symptoms

**A balance doesn't reflect a transfer that just succeeded.**
Balances come from the mirror node, which trails consensus by a few seconds. Wait and read again; don't treat it as a failure.

**The process doesn't exit when the script is done.**
The context's gRPC connections keep Node running. Call `context.close()` at the end, in a `finally` block.

**`HieroListenerWarning: onAfterTransaction listener threw for TopicService.createTopic: …`**
One of your transaction listeners threw. Core logged it and carried on; fix the listener.

**Many open connections, or memory growing under load.**
A `HieroContext` is being created per request. Create one at startup and share it.
