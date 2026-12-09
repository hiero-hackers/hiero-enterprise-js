---
name: enterprise-core-setup
description: Set up and use @hiero-hackers/enterprise-core correctly. Covers HieroContext configuration from HIERO_* environment variables or a config object (mainnet, testnet, previewnet, a local Solo network), its lifecycle, signing (operatorKey, or operatorPublicKey with operatorSigner for wallets, KMS and HSMs; additionalSigners and externalSigners per transaction), scheduled variants, TransactionOptions, HieroError codes and sdkStatus, and transaction listeners. Use when configuring or wiring enterprise-core into an app or server, handling its errors, logging transactions, signing with other keys, or debugging CONFIG_INVALID, INPUT_INVALID or INVALID_SIGNATURE errors.
---

# Setting up enterprise-core

`@hiero-hackers/enterprise-core` sends transactions to a Hiero network through typed services. Everything goes through one `HieroContext`: it holds the SDK client and the operator account that signs and pays. Install it with the SDK, a peer dependency (the `enterprise-js-quickstart` skill covers the registry setup):

```sh
npm install @hiero-hackers/enterprise-core @hiero-ledger/sdk
```

## Configure the context

**From the environment (Node.js only).** `new HieroContext()` reads `process.env`. It does not load a `.env` file: import `dotenv/config` (or use `node --env-file=.env`) first.

```sh
HIERO_NETWORK=testnet              # mainnet, testnet, previewnet, or any name for a custom network
HIERO_OPERATOR_ID=0.0.12345
HIERO_OPERATOR_KEY=302e0201...     # the operator's private key
HIERO_OPERATOR_KEY_TYPE=der        # der, ed25519 or ecdsa: required
```

**From an object.** Use this in browsers and React Native, which have no environment, and whenever config comes from somewhere else:

```ts
import { HieroContext } from "@hiero-hackers/enterprise-core";

const context = new HieroContext({
  network: "testnet",
  operatorId: "0.0.12345",
  operatorKey: process.env.OPERATOR_KEY!,
  operatorKeyType: "der",
});
```

- **Key type.** `der` keys (hex starting `302e` for ED25519, `3030` for ECDSA) say which algorithm they are, so prefer them. A raw 64-hex-character key can be either algorithm, and the wrong `operatorKeyType` often parses without error into a different public key. The network then rejects every transaction with `INVALID_SIGNATURE`. Check `context.operatorPublicKey.toString()` against the account's key.
- **Local Solo network.** Any other network name needs the consensus nodes, and usually the mirror node:

  ```sh
  HIERO_NETWORK=local
  HIERO_NETWORK_NODES=127.0.0.1:50211=0.0.3     # host:port=nodeAccountId, comma-separated
  HIERO_MIRROR_NETWORK=localhost:5600           # mirror gRPC: topic subscriptions
  HIERO_MIRROR_NODE_URL=http://localhost:5551   # mirror REST: balances; include the scheme
  ```

  The object fields are `networkNodes: { "127.0.0.1:50211": "0.0.3" }`, `mirrorNetwork: ["localhost:5600"]` and `mirrorNodeUrl`. Ports depend on how Solo was deployed and port-forwarded (the `hiero-solo-action` CI setup serves the mirror REST API on 38081): check them rather than assuming. Solo's genesis account `0.0.2` with its well-known DER key is the usual local operator.
- **Tuning (optional):** `HIERO_REQUEST_TIMEOUT_MS` (default 120000), `HIERO_GRPC_DEADLINE_MS` (10000), `HIERO_MAX_ATTEMPTS` (10), `HIERO_MIN_BACKOFF_MS` (250), `HIERO_MAX_BACKOFF_MS` (8000). They map to the config fields of the same names.

[references/configuration.md](references/configuration.md) has every field, and a Solo walkthrough.

## Lifecycle

Create **one** context per application at startup, build the services from it, share them across requests, and call `context.close()` on shutdown. A context per request leaks gRPC connections, and a script that never closes it keeps the process alive.

```ts
import {
  AccountService,
  HieroContext,
  TopicService,
} from "@hiero-hackers/enterprise-core";

export const context = new HieroContext();
export const accounts = new AccountService(context);
export const topics = new TopicService(context);

process.on("SIGTERM", () => context.close());
```

The [Express](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/express-sample), [Fastify](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/fastify-sample) and [NestJS](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/nest-sample) samples wire it into each framework's startup and shutdown hooks. `context.config` is a copy with the key redacted, safe to log; `context.client` is the SDK client, for anything the services don't wrap.

## Services

| Service           | Covers                                                                    |
| ----------------- | ------------------------------------------------------------------------- |
| `AccountService`  | Accounts, HBAR/token/NFT transfers, allowances, balances, signatures      |
| `TokenService`    | Fungible tokens and NFTs: create, mint, burn, freeze, KYC, fees, airdrops |
| `TopicService`    | Topics: create, update, delete, submit messages, subscribe                |
| `FileService`     | Files: create, append, update, delete, read                               |
| `ContractService` | Contracts: deploy, execute, call, simulate, estimate gas                  |
| `ScheduleService` | Scheduled transactions: sign, cancel, get info                            |
| `NetworkService`  | Receipts, records, version, fee estimates, atomic batches                 |

Write methods take one options object and return plain data (IDs as strings or SDK ID objects, plus `transactionId` and `status`). Read the method's type declaration for its exact options instead of guessing: they're in `node_modules/@hiero-hackers/enterprise-core/dist/index.d.ts`.

### Transaction options

Every write method's options also accept `TransactionOptions`:

| Option                                    | Use                                                                    |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `maxTransactionFee`                       | Cap the fee (HBAR number or `Hbar`); default 2 HBAR                    |
| `transactionMemo`                         | Memo on the transaction record (max 100 bytes)                         |
| `payer`                                   | Another account pays; its key must sign                                |
| `transactionId`                           | Submit under an exact ID agreed in advance (`0.0.5@1700000000.000000123`) |
| `additionalSigners`                       | Extra `PrivateKey`s that must sign                                     |
| `externalSigners`                         | `{ publicKey, sign }` signers: KMS, HSM, wallet                        |
| `legacySignatures`                        | Signatures produced offline                                            |
| `transactionValidDuration`, `nodeAccountIds`, `regenerateTransactionId`, `highVolume` | Advanced submission control |

### Scheduled variants

Many write methods have a `schedule…` twin, such as `scheduleCreateAccount` or `scheduleTransferHbar`, that stores the transaction on the network for other keys to sign later instead of executing it. It takes the same options plus `payerAccountId`, `adminKey` and `scheduleMemo`: as a second argument on most methods, merged into the options on some (`scheduleTransfer`, `scheduleTransferHbar`), so check the signature. It returns the `scheduleId`. Other parties add their signatures with `ScheduleService.sign({ scheduleId, additionalSigners })` (or `externalSigners`), and the transaction runs once its keys have signed.

## Signing

- **Operator.** `operatorKey` signs every transaction and paid query. Where the private key must stay elsewhere (a browser or phone, a wallet, KMS, HSM or a backend), pass `operatorPublicKey` and `operatorSigner` instead. They are code-only, never read from the environment:

  ```ts
  import { HieroContext } from "@hiero-hackers/enterprise-core";
  import { PublicKey } from "@hiero-ledger/sdk";

  declare const kms: { sign(message: Uint8Array): Promise<Uint8Array> };

  const context = new HieroContext({
    network: "testnet",
    operatorId: "0.0.12345",
    operatorPublicKey: PublicKey.fromString("302a3005..."),
    operatorSigner: (message) => kms.sign(message), // returns the signature bytes
  });
  ```

  Pass `operatorKey`, or the pair, never both. Never put a private key in browser or mobile code: bundlers inline it where users can read it.
- **Other keys, per transaction.** When a transaction needs keys besides the operator's (moving another account's HBAR, an account's own key on update or delete, a token's admin or supply key), add them with `additionalSigners: [privateKey]` or `externalSigners: [{ publicKey, sign }]`. A missing signature comes back from the network as `INVALID_SIGNATURE`.

```ts
import { AccountService, HieroContext } from "@hiero-hackers/enterprise-core";
import { PrivateKey } from "@hiero-ledger/sdk";

const context = new HieroContext();
const accounts = new AccountService(context);
const aliceKey = PrivateKey.fromStringDer(process.env.ALICE_KEY!);

// Alice's HBAR moves, so Alice signs; the operator pays the fee.
await accounts.transferHbar("0.0.2002", 5, "0.0.2001", {
  additionalSigners: [aliceKey],
});
```

## Errors

Core throws `HieroError` for everything. Branch on `code`, then on `sdkStatus`:

| `code`                  | Meaning                                                              | What to do                                                   |
| ----------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| `CONFIG_INVALID`        | `new HieroContext()` got bad or missing config                       | Fix the config; thrown at startup                            |
| `INPUT_INVALID`         | Core rejected the options **before sending**: no fee, no transaction | A client error (HTTP 400); don't retry unchanged             |
| `SDK_ERROR`             | The SDK or the network failed it: a precheck or receipt status       | Read `sdkStatus`; the SDK already retried transient ones like `BUSY` |
| `RESULT_MAPPING_FAILED` | The transaction **succeeded**, mapping its result failed             | Never retry; look it up by `transactionId`                   |
| `NOT_FOUND`             | The entity doesn't exist (e.g. `TokenService.getNftInfo`)            | HTTP 404                                                     |
| `UNKNOWN`               | Something other than an `Error` was thrown                           | Log with `cause`                                             |

`TIMED_OUT` is declared but core doesn't throw it today: an SDK timeout arrives as `SDK_ERROR`.

- `sdkStatus` is the network status string, such as `"INVALID_SIGNATURE"` or `"INSUFFICIENT_PAYER_BALANCE"`. On `INPUT_INVALID` it is the status the network would have returned for the same input, when there is one, so `switch` statements ported from SDK code handle both. An empty or malformed ID has none.
- `transactionId` is set once a transaction was built and sent; `context` names the validator or `Service.method`; `cause` holds the original SDK error.

```ts
import { HieroError, HieroErrorCodes } from "@hiero-hackers/enterprise-core";

function httpStatus(error: unknown): number {
  if (!(error instanceof HieroError)) return 500;
  if (error.code === HieroErrorCodes.InputInvalid) return 400;
  if (error.code === HieroErrorCodes.NotFound) return 404;
  if (error.sdkStatus === "INSUFFICIENT_PAYER_BALANCE") return 402;
  return 502; // the network rejected it; log error.transactionId
}
```

## Listeners

Register a `TransactionListener` on the context to log, trace or measure every transaction **and query** the services send:

```ts
import {
  HieroContext,
  type TransactionListener,
} from "@hiero-hackers/enterprise-core";

const context = new HieroContext();

const logger: TransactionListener = {
  onAfterTransaction(event) {
    const outcome = event.error ? `failed: ${event.error.message}` : event.status;
    console.log(`${event.serviceName}.${event.methodName} ${outcome} in ${event.durationMs} ms`, event.transactionId);
  },
};

context.addTransactionListener(logger);
```

- `onBeforeTransaction` runs before submission; `onAfterTransaction` after the receipt, or with `error` set when it failed. The event's `error` is the raw SDK error, not the `HieroError` the caller gets.
- `INPUT_INVALID` errors happen before anything is sent, so **listeners never see them**: log those where you catch them.
- Listeners observe only: they can't change the outcome. One that throws is reported as a `HIERO_LISTENER_ERROR` process warning (`console.warn` in browsers), and the rest still run.
- `removeTransactionListener(listener)` removes it.

## Browsers and React Native

Pass a config object, sign through `operatorPublicKey` + `operatorSigner`, and on React Native import `react-native-get-random-values` before anything else. A custom network's `networkNodes` must list gRPC-web proxies, not gRPC ports. For anything but a Node.js script or server, including Next.js and other frameworks that run code on both sides, use the `enterprise-js-platforms` skill. See also the core README's [Browsers and React Native](https://github.com/hiero-hackers/hiero-enterprise-js/blob/main/packages/core/README.md#browsers-and-react-native) section and the Vite and Expo samples.

## When something fails

[references/troubleshooting.md](references/troubleshooting.md) lists the real error messages, what causes each and the fix: missing variables, key type mismatches, unknown networks, `INVALID_SIGNATURE`, insufficient balance, stale balances, and a process that won't exit.
