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

Every service takes the same `HieroContext`. It holds the SDK client and the operator account that signs and pays.

Create one context when your app starts, build the services from it, share them across requests, and call `context.close()` on shutdown. Until then its gRPC connections keep Node.js running, and a context per request leaks them. The [Express](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/express-sample), [Fastify](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/fastify-sample) and [NestJS](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/nest-sample) samples hook it into each framework's startup and shutdown. `context.client` is the SDK client, for anything the services don't wrap.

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

Write methods take one options object, and their result carries the `transactionId` and `status`. Each method's options are typed and documented in the [API reference](../../README.md#api-reference), and in the declarations your editor shows.

Many write methods have a `schedule…` version that stores the transaction on the network instead of executing it, so other keys can sign it later with `ScheduleService.sign({ scheduleId, additionalSigners })`; it runs once every required key has signed. It returns the `scheduleId`, and takes the schedule's `payerAccountId`, `adminKey` and `scheduleMemo` as a second argument, or, on `scheduleTransfer`, `scheduleTransferHbar`, `scheduleTransferToken` and `scheduleTransferNft`, in the options.

### Transaction options

Every write method's options also take these:

| Option | Use |
|---|---|
| `maxTransactionFee` | Cap the fee, in HBAR or as an `Hbar`. Default 2 HBAR |
| `transactionMemo` | A memo on the transaction record, up to 100 bytes |
| `payer` | Another account pays; its key must sign |
| `transactionId` | Submit under an exact ID agreed in advance, such as `0.0.5@1700000000.000000123`; its account pays |
| `additionalSigners`, `externalSigners`, `legacySignatures` | Other keys that sign; see [Signing](#signing) |
| `transactionValidDuration`, `nodeAccountIds`, `regenerateTransactionId`, `highVolume` | Advanced control over submission |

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

Prefer the DER form of the key with type `der`: it says which algorithm it is. A raw key, 64 hex characters, can be either ED25519 or ECDSA, and the wrong `operatorKeyType` often parses without an error into a different public key; the network then rejects every transaction with `INVALID_SIGNATURE`. `context.operatorPublicKey` shows the key the context signs with, to compare with the account's.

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

## Signing

The operator signs every transaction and paid query: with `operatorKey`, or through `operatorSigner` (see [Signing without a private key](#signing-without-a-private-key)). When a transaction needs other keys too, such as moving another account's HBAR, an account's own key to update or delete it, or a token's admin or supply key, add them per call:

```ts
import { PrivateKey } from "@hiero-ledger/sdk";

const aliceKey = PrivateKey.fromStringDer(process.env.ALICE_KEY!);

// Alice's HBAR moves, so Alice signs; the operator pays the fee.
await accounts.transferHbar("0.0.2002", 5, "0.0.2001", {
  additionalSigners: [aliceKey],
});
```

- `additionalSigners`: private keys.
- `externalSigners`: `{ publicKey, sign }` pairs, for keys held by a wallet, KMS or HSM.
- `legacySignatures`: signatures produced offline.

A missing signature comes back from the network as `INVALID_SIGNATURE`.

## Transaction listeners

A listener on the context sees every transaction and query the services send, for logging, metrics or tracing:

```ts
context.addTransactionListener({
  onAfterTransaction(event) {
    const outcome = event.error ? `failed: ${event.error.message}` : event.status;
    console.log(`${event.serviceName}.${event.methodName} ${outcome} in ${event.durationMs} ms`, event.transactionId);
  },
});
```

- `onBeforeTransaction` runs before submission. `onAfterTransaction` runs after the receipt, or with `error` set to the SDK's error when it failed.
- Input that core rejects (`INPUT_INVALID`) is never sent, so listeners don't see it: log it where you catch the error.
- Listeners observe; they can't change the outcome. One that throws is reported as a `HIERO_LISTENER_ERROR` warning (`console.warn` outside Node.js), and the others still run.
- `context.removeTransactionListener(listener)` removes one.

## Browsers and React Native

Core runs in browsers and React Native on the SDK's own builds for them. The [Vite sample](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/vite-sample) and the [Expo sample](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/expo-sample) put the steps below together.

### Which side does what

Code in a browser or app is readable by its users, so an app with a user interface usually splits the work:

- **Reads**, such as balances and history: [`@hiero-hackers/enterprise-mirror`](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/packages/mirror) from the client. It needs no account or key, only `fetch`, and is about 13 kB gzipped.
- **Writes the user signs**: core in the client, signing through the user's wallet; see [Signing without a private key](#signing-without-a-private-key).
- **Writes the app signs**, from a treasury or service account: core on your server, with the key; the client calls your API.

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

### Next.js and other full-stack frameworks

Next.js, Remix, Nuxt and SvelteKit run the same project on the server and in the browser, so an import can carry the key into the client bundle. Keep core with the app's key in server-only modules. In Next.js, guard the module with the [`server-only`](https://www.npmjs.com/package/server-only) package and keep one context per server process:

```ts
// lib/hiero.ts, imported only by route handlers and server actions
import "server-only";
import { HieroContext, TopicService } from "@hiero-hackers/enterprise-core";

// Cached on globalThis so that hot reloads in development don't open more.
const cache = globalThis as unknown as { hiero?: HieroContext };
export const context = (cache.hiero ??= new HieroContext());
export const topics = new TopicService(context);
```

- Name the variables `HIERO_*`, never `NEXT_PUBLIC_*`: that prefix inlines them into the client bundle.
- Run core on the Node.js runtime, the default, not the edge runtime.
- Client components read with enterprise-mirror, sign with the user's wallet, or call a route handler or server action.

### Untested runtimes

The packages haven't been run on edge runtimes (Cloudflare Workers, Vercel Edge Functions, Deno Deploy), Bun or Deno. Enterprise-mirror needs only `fetch`; core depends on the SDK's support there.

## Errors

Every error is a `HieroError` with a `code`: `INPUT_INVALID`, `CONFIG_INVALID`, `NOT_FOUND`, `TIMED_OUT`, `SDK_ERROR`, `RESULT_MAPPING_FAILED` or `UNKNOWN`. Errors from a transaction also carry its `transactionId`; a failed `submitBatch` carries its `innerTransactionIds` too. `sdkStatus` holds the network status, such as `INVALID_SIGNATURE`. An `INPUT_INVALID` error has it too when the network would reject the same input with a specific status, so a 101-byte memo gives `MEMO_TOO_LONG` before anything is sent. See [Errors](../../README.md#errors) for an example.

| `code` | Meaning | What to do |
|---|---|---|
| `CONFIG_INVALID` | `new HieroContext()` got bad or missing config | Fix the config; it is thrown at startup |
| `INPUT_INVALID` | Core rejected the input before sending: no transaction, no fee | The caller's mistake (HTTP 400); retrying unchanged fails again |
| `SDK_ERROR` | The SDK or the network rejected it, at precheck or in the receipt | Read `sdkStatus`; the SDK already retried transient ones such as `BUSY` |
| `RESULT_MAPPING_FAILED` | The transaction **succeeded**; reading its result failed | Don't retry, which would submit it again; look it up by `transactionId` |
| `NOT_FOUND` | The entity doesn't exist, such as on `TokenService.getNftInfo` | HTTP 404 |
| `UNKNOWN` | Something other than an `Error` was thrown | Log it with `cause` |

`TIMED_OUT` is reserved: an SDK timeout arrives as `SDK_ERROR`. `context` names the validator or the `Service.method` that failed, and `cause` holds the original error.

## Troubleshooting

**`Missing required Hiero environment variables: …`** (`CONFIG_INVALID`). Core reads `process.env` but doesn't load `.env` files: add `import "dotenv/config"` first, or run `node --env-file=.env`. From the environment, `HIERO_OPERATOR_KEY_TYPE` is required too.

**`No environment variables to read the Hiero config from. …`** `new HieroContext()` ran in a browser or React Native. Pass a config object.

**`Invalid operator key. Ensure HIERO_OPERATOR_KEY is valid for type "…".`** The key doesn't parse as that type, for example an ECDSA DER key (`3030…`) with type `ed25519`, or a key with quotes or a line break pasted into it.

**`Unknown network "…". Provide networkNodes …`** The network isn't `mainnet`, `testnet` or `previewnet`, and no consensus nodes were given; see [Custom networks](#custom-networks).

**`Invalid mirrorNodeUrl "localhost:5551". …`** Include the scheme: `http://localhost:5551`.

**`sdkStatus: "INVALID_SIGNATURE"` on every transaction.** The operator key doesn't match the account, most often a raw key with the wrong `operatorKeyType`. Compare `context.operatorPublicKey.toString()` with the account's key on the mirror node or HashScan.

**`sdkStatus: "INVALID_SIGNATURE"` on some transactions.** A key besides the operator's has to sign: another account whose funds move, an account being updated or deleted, a token key, or a `payer`. Add it with `additionalSigners` or `externalSigners`.

**`sdkStatus: "PAYER_ACCOUNT_NOT_FOUND"`.** The operator account doesn't exist on this network, such as a testnet account used against mainnet, or a Solo account after the network was recreated.

**`sdkStatus: "INSUFFICIENT_PAYER_BALANCE"`.** The payer can't cover the fee. On testnet, refill it from the [Hedera portal](https://portal.hedera.com).

**`max attempts of … was reached … DEADLINE_EXCEEDED`** (`SDK_ERROR`, no `sdkStatus`). No consensus node answered. Locally, check that Solo's port-forwards are running and match `networkNodes`; in a browser, `networkNodes` must list gRPC-web proxies.

**A balance doesn't show a transfer that just succeeded.** Balances come from the mirror node, which trails consensus by a few seconds.

**The script finishes but the process doesn't exit.** Call `context.close()`.

## Examples

[`samples/examples`](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/examples) has a runnable script for every service.

## License

Apache-2.0 — see [LICENSE](../../LICENSE)
