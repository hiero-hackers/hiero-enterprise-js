<!-- Copied from docs/core/configuration.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Configuration

`HieroContext` holds the SDK client and the operator account that signs and pays. Configure it in one of two ways:

- **From the environment, on Node.js only.** `new HieroContext()` reads the `HIERO_*` variables below from `process.env`. It doesn't load `.env` files: import `dotenv/config` first, or run `node --env-file=.env`.
- **From an object, anywhere.** `new HieroContext({ ... })` takes the config fields. Browsers and React Native have no environment, so there `new HieroContext()` throws `CONFIG_INVALID`; see [Platforms](../platforms.md).

```ts
import { HieroContext } from "@hiero-hackers/enterprise-core";

const context = new HieroContext({
  network: "testnet",
  operatorId: "0.0.12345",
  operatorKey: process.env.OPERATOR_KEY!,
  operatorKeyType: "der",
});
```

## Settings

| Variable                   | Config field        | Notes                                                                                                   |
| -------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------- |
| `HIERO_NETWORK`            | `network`           | `mainnet`, `testnet` or `previewnet` (case-insensitive, `hedera-` prefix allowed), or any other name for a custom network |
| `HIERO_OPERATOR_ID`        | `operatorId`        | The account that signs and pays, such as `0.0.12345`                                                    |
| `HIERO_OPERATOR_KEY`       | `operatorKey`       | Its private key                                                                                         |
| `HIERO_OPERATOR_KEY_TYPE`  | `operatorKeyType`   | `der`, `ed25519` or `ecdsa`. Required with a key; optional with `operatorPublicKey`                     |
| none                       | `operatorPublicKey` | With `operatorSigner`, in place of `operatorKey`; see [Signing](signing.md)                             |
| none                       | `operatorSigner`    | `(message: Uint8Array) => Promise<Uint8Array>`, returns the operator's signature                        |
| `HIERO_NETWORK_NODES`      | `networkNodes`      | Custom networks: `host:port=0.0.3,host:port=0.0.4` in the environment, `{ "host:port": "0.0.3" }` in an object |
| `HIERO_MIRROR_NETWORK`     | `mirrorNetwork`     | Custom networks: the mirror node's gRPC address, `host:port`, for topic subscriptions                   |
| `HIERO_MIRROR_NODE_URL`    | `mirrorNodeUrl`     | Custom networks: the mirror node's REST URL, with its scheme. Balances are read from it                 |
| `HIERO_REQUEST_TIMEOUT_MS` | `requestTimeoutMs`  | Default 120000                                                                                          |
| `HIERO_GRPC_DEADLINE_MS`   | `grpcDeadlineMs`    | Default 10000; keep it below the request timeout                                                        |
| `HIERO_MAX_ATTEMPTS`       | `maxAttempts`       | Default 10                                                                                              |
| `HIERO_MIN_BACKOFF_MS`     | `minBackoffMs`      | Default 250                                                                                             |
| `HIERO_MAX_BACKOFF_MS`     | `maxBackoffMs`      | Default 8000                                                                                            |

From the environment, the network, operator ID, key and key type are all required. A numeric variable that isn't a positive number throws `CONFIG_INVALID`. `context.config` is a copy with the key replaced by `"[redacted]"`, so it is safe to log.

## Keys

| Key form                                  | Looks like                        | `operatorKeyType`                                    |
| ----------------------------------------- | --------------------------------- | ---------------------------------------------------- |
| DER-encoded ED25519 private key           | `302e020100300506032b6570…`       | `der`                                                |
| DER-encoded ECDSA (secp256k1) private key | `3030020100300706052b8104000a…`   | `der`                                                |
| Raw 32-byte key, 64 hex characters        | `9b3c…`, optionally `0x`-prefixed | `ed25519` or `ecdsa`: the key itself doesn't say which |

Prefer the DER form with type `der`: it says which algorithm the key is. A raw key with the wrong `operatorKeyType` often parses without an error into a different public key, and the network then rejects every transaction with `INVALID_SIGNATURE`. `context.operatorPublicKey` shows the key the context signs with, to compare with the account's key on the mirror node or [HashScan](https://hashscan.io).

## Custom networks and Solo

For a network other than mainnet, testnet or previewnet, give core the consensus nodes and the mirror node. For a local [Solo](https://solo.hiero.org) network ([quickstart](https://solo.hiero.org/docs/simple-solo-setup/quickstart/)):

```sh
HIERO_NETWORK=local
HIERO_OPERATOR_ID=0.0.2
HIERO_OPERATOR_KEY=302e020100300506032b65700422042091132178e72057a1d7528025956fe39b0b847f200ab59b2fdd367017f3087137
HIERO_OPERATOR_KEY_TYPE=der
HIERO_NETWORK_NODES=127.0.0.1:50211=0.0.3
HIERO_MIRROR_NETWORK=localhost:5600
HIERO_MIRROR_NODE_URL=http://localhost:5551
```

- `0.0.2` with that key is Solo's genesis account, which holds the network's HBAR. The key is public: use it only locally. For a separate operator, run `solo ledger account create --deployment <deployment> --hbar-amount 100 --private-key` and use the ID and key it prints.
- The ports above are Solo's usual port-forwards. Other setups use others, such as the `hiero-solo-action` GitHub Action (consensus `35211`, mirror REST `38081`): `kubectl get svc -n <namespace>` lists the services.
- Without `mirrorNodeUrl`, the SDK uses port 5551 for a local mirror node. A local mirror's rest-java (8084) and web3 (8545) requests keep their own ports.
- Browsers and React Native reach the nodes through gRPC-web proxies instead; see [Platforms](../platforms.md#local-and-custom-networks).

See [`custom-network.ts`](https://github.com/hiero-hackers/hiero-enterprise-js/blob/main/samples/examples/src/network/custom-network.ts).
