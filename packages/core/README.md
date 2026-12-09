# @hiero-hackers/enterprise-core

Typed services for sending transactions to a Hiero network.

Each service wraps a part of the [Hiero SDK](https://github.com/hiero-ledger/hiero-sdk-js): accounts, tokens, topics, files, smart contracts, schedules and network queries. Calls are checked before they are sent, signed by your operator account, and return plain objects. For reads from the mirror node, use [`@hiero-hackers/enterprise-mirror`](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/packages/mirror).

## Install

```sh
npm install @hiero-hackers/enterprise-core @hiero-ledger/sdk
```

`@hiero-ledger/sdk` is a peer dependency: your app installs it, and core uses the same copy. Import SDK classes such as `PrivateKey`, `AccountId` or `TransferTransaction` from `@hiero-ledger/sdk`.

## Usage

```ts
import { PrivateKey } from "@hiero-ledger/sdk";
import {
  AccountService,
  AccountType,
  HieroContext,
} from "@hiero-hackers/enterprise-core";

const context = new HieroContext({
  network: "testnet",
  operatorId: "0.0.12345",
  operatorKey: "<your private key>",
  operatorKeyType: "ed25519",
});

const accounts = new AccountService(context);
const key = PrivateKey.generateED25519();

const { accountId } = await accounts.createAccount({
  publicKey: key.publicKey.toStringRaw(),
  keyType: AccountType.ED25519,
  initialBalance: 10,
});

console.log(`created ${accountId}`);
context.close();
```

Every service takes the same `HieroContext`. It holds the SDK client and the operator account; `close()` releases the client's connections.

## Services

| Service | Covers |
|---|---|
| `AccountService` | Accounts, HBAR / token / NFT transfers, allowances, balances, signature checks |
| `TokenService` | Fungible tokens and NFTs: create, mint, burn, freeze, pause, KYC, fees, airdrops |
| `TopicService` | Topics: create, update, delete, submit messages, subscribe |
| `FileService` | Files: create, append, update, delete, read |
| `ContractService` | Smart contracts: deploy, execute, update, delete, read-only calls, mirror node call simulation and gas estimates, relayed Ethereum transactions, hook storage |
| `ScheduleService` | Scheduled transactions: sign, cancel, inspect |
| `NetworkService` | Transaction receipts and records, network version, pseudo-random numbers, node address book, fee estimates, atomic batches |

Many write methods have a `schedule…` version that returns a schedule ID instead of executing, so other keys can sign it later with `ScheduleService.sign`.

## Configuration

Pass a config object to `new HieroContext({ ... })`, or, on Node.js, call it with no arguments to read the environment. Browsers and React Native have no environment, so there `new HieroContext()` throws `CONFIG_INVALID`; see [Browsers and React Native](#browsers-and-react-native).

| Variable | Config field | Notes |
|---|---|---|
| `HIERO_NETWORK` | `network` | `mainnet`, `testnet`, `previewnet` or a custom name |
| `HIERO_OPERATOR_ID` | `operatorId` | The account that signs and pays |
| `HIERO_OPERATOR_KEY` | `operatorKey` | Its private key |
| `HIERO_OPERATOR_KEY_TYPE` | `operatorKeyType` | `ed25519`, `ecdsa` or `der`. Required: a raw key doesn't say which algorithm it uses |
| `HIERO_NETWORK_NODES` | `networkNodes` | Custom networks only |
| `HIERO_MIRROR_NETWORK` | `mirrorNetwork` | Custom networks only |
| `HIERO_MIRROR_NODE_URL` | `mirrorNodeUrl` | Custom networks only |
| `HIERO_REQUEST_TIMEOUT_MS` | `requestTimeoutMs` | Optional. Default 120000 |
| `HIERO_GRPC_DEADLINE_MS` | `grpcDeadlineMs` | Optional. Default 10000 |
| `HIERO_MAX_ATTEMPTS` | `maxAttempts` | Optional. Default 10 |
| `HIERO_MIN_BACKOFF_MS` | `minBackoffMs` | Optional. Default 250 |
| `HIERO_MAX_BACKOFF_MS` | `maxBackoffMs` | Optional. Default 8000 |

To sign without holding the private key, pass `operatorPublicKey` and `operatorSigner` in place of `operatorKey`. They are code-only; see [Signing without a private key](#signing-without-a-private-key).

A numeric variable that is not a positive number throws a `CONFIG_INVALID` error. `context.config` is a copy with the key replaced by `"[redacted]"`, so it is safe to log.

## Balances

Balances come from the mirror node, because consensus nodes no longer answer balance queries:

```ts
const { tinybars } = await accounts.getAccountBalance("0.0.1234");
const { balance, decimals } = await accounts.getTokenBalance("0.0.1234", "0.0.5678");
```

A new account or transfer shows up a few seconds after it reaches consensus.

## Custom networks

For a network other than mainnet, testnet or previewnet, such as a local [Solo](https://github.com/hiero-ledger/solo) network, give it the consensus nodes and the mirror node:

```ts
const context = new HieroContext({
  network: "local",
  networkNodes: { "127.0.0.1:50211": "0.0.3" },
  mirrorNetwork: ["localhost:5600"],
  mirrorNodeUrl: "http://localhost:5551",
  operatorId: "0.0.2",
  operatorKey: "302e...",
  operatorKeyType: "der",
});
```

- `networkNodes`: the consensus nodes, as `"host:port": "accountId"`. In the environment: `HIERO_NETWORK_NODES="127.0.0.1:50211=0.0.3"`.
- `mirrorNetwork`: the mirror node's gRPC address, used for topic subscriptions and balances. In the environment: `HIERO_MIRROR_NETWORK="localhost:5600"`.
- `mirrorNodeUrl`: the mirror node's REST URL, which balances are read from. Without it the SDK uses port 5551 for a local mirror node; Solo serves REST on 38081. On a local mirror node, rest-java (8084) and web3 (8545) requests keep their own ports.

See [`custom-network.ts`](../../samples/examples/src/network/custom-network.ts).

## Browsers and React Native

Core runs in browsers and React Native on the SDK's own builds for them. The [Vite sample](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/vite-sample) and the [Expo sample](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/expo-sample) put the steps below together.

### Install

The same two packages. React Native also needs a `crypto.getRandomValues` polyfill, as the [SDK's React Native guide](https://github.com/hiero-ledger/hiero-sdk-js#react-native-support) asks:

```sh
npm install @hiero-hackers/enterprise-core @hiero-ledger/sdk
npm install react-native-get-random-values   # React Native only
```

Import the polyfill first in your app's entry file, before core or the SDK:

```ts
import "react-native-get-random-values";
```

### Which SDK build

Core imports `@hiero-ledger/sdk` but doesn't bundle it, so your bundler resolves the SDK through its export conditions:

| Condition | Set by | SDK `Client` |
|---|---|---|
| `browser` | Vite; esbuild with `platform: "browser"` | `WebClient`: gRPC-web over `fetch` |
| `react-native` | Metro (Expo, React Native) | `NativeClient`: gRPC-web over `fetch` |
| none | Node.js | `NodeClient`: gRPC |

Both also read the mirror node over `fetch`. Install the SDK in your app, so core and your code share one copy: core declares it as a peer dependency.

### Network

Browsers and React Native can't open gRPC connections, so the SDK reaches consensus nodes through gRPC-web proxies. It knows them for mainnet, testnet and previewnet, so `network: "testnet"` works unchanged. For any other network, `networkNodes` lists the proxies instead of the nodes' gRPC ports. On a local [Solo](https://github.com/hiero-ledger/solo) network, that's the Envoy proxy in front of each node (service port 8080), in the namespace Solo deployed into:

```sh
kubectl port-forward svc/envoy-proxy-node1-svc -n solo 8080:8080
```

```ts
const context = new HieroContext({
  network: "local",
  networkNodes: { "localhost:8080": "0.0.3" },
  mirrorNodeUrl: "http://localhost:38081",
  // operator, see below
});
```

The SDK uses plain HTTP for `localhost` and `127.0.0.1`, and HTTPS for public hosts. An Android emulator reaches your machine's `localhost` through `adb reverse tcp:8080 tcp:8080` (and the same for the mirror node port). Through `10.0.2.2` the SDK would dial HTTPS.

### Configuration

Core reads `HIERO_*` environment variables only on Node.js, so pass a config object: `new HieroContext({ ... })`. Values your bundler inlines at build time, such as Vite's `import.meta.env.VITE_*` or Expo's `process.env.EXPO_PUBLIC_*`, end up in the bundle where users can read them. Inline only public values: the network, account IDs, public keys and URLs.

### Signing without a private key

Users can read code that runs in their browser or on their phone, so don't ship an operator private key there. Pass `operatorPublicKey` and `operatorSigner` instead of `operatorKey`:

```ts
const context = new HieroContext({
  network: "testnet",
  operatorId: "0.0.12345",
  operatorPublicKey: wallet.publicKey, // a PublicKey, or a key string
  operatorSigner: (message) => wallet.sign(message), // returns Promise<Uint8Array>
});
```

The context signs every transaction and paid query through `operatorSigner` and never sees the private key. The signer can be a wallet that returns signatures, a KMS or HSM, or your backend. `operatorKeyType` is optional here: without it, a public key string is read as DER, or as raw ED25519 or ECDSA bytes by length. Wallets that sign and submit the transaction themselves, such as WalletConnect's `DAppSigner`, don't fit this shape yet: see [#469](https://github.com/hiero-hackers/hiero-enterprise-js/issues/469).

### Bundle size

An app that uses core bundles about 2 MB of JavaScript (350 kB gzipped), nearly all of it the SDK. The SDK's entry point registers every transaction and query class, so that `Transaction.fromBytes()` works ([hiero-ledger/hiero-sdk-js#4560](https://github.com/hiero-ledger/hiero-sdk-js/issues/4560)), and bundlers can't drop the classes an app doesn't use. A lean entry point that would let them is [hiero-ledger/hiero-sdk-js#4630](https://github.com/hiero-ledger/hiero-sdk-js/issues/4630). For reads alone, [`@hiero-hackers/enterprise-mirror`](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/packages/mirror) has no dependencies.

## Errors

Every error is a `HieroError` with a `code`: `INPUT_INVALID`, `CONFIG_INVALID`, `NOT_FOUND`, `TIMED_OUT`, `SDK_ERROR`, `RESULT_MAPPING_FAILED` or `UNKNOWN`. Errors from a transaction also carry its `transactionId`; a failed `submitBatch` carries its `innerTransactionIds` too. `sdkStatus` holds the network status, such as `INVALID_SIGNATURE`. An `INPUT_INVALID` error has it too when the network would reject the same input with a specific status, so a 101-byte memo gives `MEMO_TOO_LONG` before anything is sent. See [Errors](../../README.md#errors) for an example.

## Guides

The [guides](https://hiero-hackers.github.io/hiero-enterprise-js/) go further: [configuration](https://hiero-hackers.github.io/hiero-enterprise-js/core/configuration/) and keys, the context's [lifecycle](https://hiero-hackers.github.io/hiero-enterprise-js/core/lifecycle/), [signing](https://hiero-hackers.github.io/hiero-enterprise-js/core/signing/) with other keys or a wallet, [errors](https://hiero-hackers.github.io/hiero-enterprise-js/core/errors/) and troubleshooting, transaction [listeners](https://hiero-hackers.github.io/hiero-enterprise-js/core/listeners/), and [platforms](https://hiero-hackers.github.io/hiero-enterprise-js/platforms/) such as Next.js.

## Examples

[`samples/examples`](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/examples) has a runnable script for every service.

## License

Apache-2.0 — see [LICENSE](../../LICENSE)
