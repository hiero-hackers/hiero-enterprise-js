# enterprise-core configuration

`new HieroContext()` reads the environment variables below on Node.js; `new HieroContext({ ... })` takes the config fields. The two are equivalent except where noted.

| Variable                   | Config field        | Notes                                                                                           |
| -------------------------- | ------------------- | ----------------------------------------------------------------------------------------------- |
| `HIERO_NETWORK`            | `network`           | `mainnet`, `testnet`, `previewnet` (case-insensitive, `hedera-` prefix allowed), or any other name for a custom network |
| `HIERO_OPERATOR_ID`        | `operatorId`        | The account that signs and pays, `0.0.12345`                                                    |
| `HIERO_OPERATOR_KEY`       | `operatorKey`       | Its private key                                                                                 |
| `HIERO_OPERATOR_KEY_TYPE`  | `operatorKeyType`   | `der`, `ed25519` or `ecdsa`. Required with a key; in a config object, optional with `operatorPublicKey` |
| none                       | `operatorPublicKey` | With `operatorSigner`, instead of `operatorKey`. A `PublicKey` or a key string                  |
| none                       | `operatorSigner`    | `(message: Uint8Array) => Promise<Uint8Array>`, returns the operator's signature                |
| `HIERO_NETWORK_NODES`      | `networkNodes`      | Custom networks: `host:port=0.0.3,host:port=0.0.4` / `{ "host:port": "0.0.3" }`                 |
| `HIERO_MIRROR_NETWORK`     | `mirrorNetwork`     | Custom networks: mirror gRPC, `host:port,host:port` / `["host:port"]`. Topic subscriptions use it |
| `HIERO_MIRROR_NODE_URL`    | `mirrorNodeUrl`     | Custom networks: mirror REST URL with scheme. Balances are read from it                         |
| `HIERO_REQUEST_TIMEOUT_MS` | `requestTimeoutMs`  | Default 120000                                                                                  |
| `HIERO_GRPC_DEADLINE_MS`   | `grpcDeadlineMs`    | Default 10000; keep it below the request timeout                                                |
| `HIERO_MAX_ATTEMPTS`       | `maxAttempts`       | Default 10                                                                                      |
| `HIERO_MIN_BACKOFF_MS`     | `minBackoffMs`      | Default 250                                                                                     |
| `HIERO_MAX_BACKOFF_MS`     | `maxBackoffMs`      | Default 8000                                                                                    |

Mainnet, testnet and previewnet know their own nodes and mirror node, so they need only the network name and the operator. `context.config` returns the resolved config with `operatorKey` replaced by `"[redacted]"` and `operatorSigner` left out.

## Keys

| Key form                                     | Looks like                        | `operatorKeyType` |
| -------------------------------------------- | --------------------------------- | ----------------- |
| DER-encoded ED25519 private key              | `302e020100300506032b6570…`       | `der`             |
| DER-encoded ECDSA (secp256k1) private key    | `3030020100300706052b8104000a…`   | `der`             |
| Raw 32-byte key, 64 hex characters           | `9b3c…`, optionally `0x`-prefixed | `ed25519` or `ecdsa`: it can't be told from the key |

Prefer DER: it carries the algorithm. With a raw key, the type has to match how the key was created (the portal and `solo` print it), or the context signs with a different key and the network answers `INVALID_SIGNATURE`.

## A local Solo network

[Solo](https://solo.hiero.org) runs a consensus node and a mirror node in a local Kubernetes cluster ([quickstart](https://solo.hiero.org/docs/simple-solo-setup/quickstart/)). Point core at the ports it forwards:

```sh
HIERO_NETWORK=local
HIERO_OPERATOR_ID=0.0.2
HIERO_OPERATOR_KEY=302e020100300506032b65700422042091132178e72057a1d7528025956fe39b0b847f200ab59b2fdd367017f3087137
HIERO_OPERATOR_KEY_TYPE=der
HIERO_NETWORK_NODES=127.0.0.1:50211=0.0.3
HIERO_MIRROR_NETWORK=localhost:5600
HIERO_MIRROR_NODE_URL=http://localhost:5551
```

- `0.0.2` with that key is Solo's genesis account, which holds the network's HBAR. It is public: use it only locally. For a separate operator, create one with `solo ledger account create --deployment <deployment> --hbar-amount 100 --private-key` and use the ID and key it prints.
- The ports are the usual Solo forwards; a different setup, such as the `hiero-solo-action` GitHub Action (consensus `35211`, mirror REST `38081`), uses others. `kubectl get svc -n <namespace>` lists the services.
- A mirror node's REST API trails consensus by a few seconds, so read balances after a short wait.

The repository's integration tests use the same values: see [`packages/core/test/.env.example`](https://github.com/hiero-hackers/hiero-enterprise-js/blob/main/packages/core/test/.env.example).
