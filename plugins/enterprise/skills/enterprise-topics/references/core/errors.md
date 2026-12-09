<!-- Copied from docs/core/errors.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Errors

Every error core throws is a `HieroError` with a `code`. Errors from a transaction also carry its `transactionId`, and `sdkStatus` holds the network's status, such as `INVALID_SIGNATURE`. `context` names the validator or the `Service.method` that failed, and `cause` holds the original error.

```ts
import { HieroError, TopicService } from "@hiero-hackers/enterprise-core";

declare const topics: TopicService;

try {
  await topics.submitMessage({ topicId: "0.0.5005", message: "hello" });
} catch (error) {
  if (!(error instanceof HieroError)) {
    throw error;
  }

  if (error.code === "INPUT_INVALID") {
    // The caller's mistake: nothing was sent and no fee was charged.
  }

  if (error.sdkStatus === "INVALID_TOPIC_ID") {
    // The network rejected it with a specific status.
  }

  console.error(error.code, error.sdkStatus, error.transactionId);
}
```

## Codes

| `code`                  | Meaning                                                           | What to do                                                                  |
| ----------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `CONFIG_INVALID`        | `new HieroContext()` got bad or missing config                    | Fix the config; it is thrown at startup                                     |
| `INPUT_INVALID`         | Core rejected the input before sending: no transaction, no fee    | The caller's mistake (HTTP 400); retrying it unchanged fails again          |
| `SDK_ERROR`             | The SDK or the network rejected it, at precheck or in the receipt | Read `sdkStatus`; the SDK has already retried transient ones such as `BUSY` |
| `RESULT_MAPPING_FAILED` | The transaction **succeeded**; reading its result failed          | Don't retry, which would submit it again; look it up by `transactionId`     |
| `NOT_FOUND`             | The entity doesn't exist, on `TokenService.getNftInfo`            | HTTP 404                                                                    |
| `UNKNOWN`               | Something other than an `Error` was thrown                        | Log it with `cause`                                                         |

`TIMED_OUT` is reserved: core never throws it, and an SDK timeout arrives as `SDK_ERROR`.

An `INPUT_INVALID` error has an `sdkStatus` too when the network would reject the same input with a specific status, so a 101-byte transaction memo gives `MEMO_TOO_LONG` before anything is sent. A failed `submitBatch` also carries its `innerTransactionIds`.

Map `INPUT_INVALID` to a client error, such as HTTP 400, and check `sdkStatus` before `code` when one status needs its own handling.

## Troubleshooting

**`Missing required Hiero environment variables: …`** (`CONFIG_INVALID`). Core reads `process.env` but doesn't load `.env` files: add `import "dotenv/config"` first, or run `node --env-file=.env`. From the environment, `HIERO_OPERATOR_KEY_TYPE` is required too.

**`No environment variables to read the Hiero config from. …`** `new HieroContext()` ran in a browser or React Native. Pass a config object; see [Platforms](https://hiero-hackers.github.io/hiero-enterprise-js/platforms/#configuration).

**`Invalid operator key. Ensure HIERO_OPERATOR_KEY is valid for type "…".`** The key doesn't parse as that type, such as an ECDSA DER key (`3030…`) with type `ed25519`, or a key with quotes or a line break pasted into it.

**`Unknown network "…". Provide networkNodes …`** The network isn't `mainnet`, `testnet` or `previewnet`, and no consensus nodes were given; see [Custom networks](https://hiero-hackers.github.io/hiero-enterprise-js/core/configuration/#custom-networks-and-solo).

**`Invalid mirrorNodeUrl "localhost:5551". …`** Include the scheme: `http://localhost:5551`.

**`sdkStatus: "INVALID_SIGNATURE"` on every transaction.** The operator key doesn't match the account, most often a raw key with the wrong `operatorKeyType`. Compare `context.operatorPublicKey.toString()` with the account's key on the mirror node or HashScan; see [Keys](https://hiero-hackers.github.io/hiero-enterprise-js/core/configuration/#keys).

**`sdkStatus: "INVALID_SIGNATURE"` on some transactions.** A key besides the operator's has to sign: another account whose funds move, an account being updated or deleted, a token key, or a `payer`. Add it with `additionalSigners` or `externalSigners`; see [Signing](signing.md#other-keys-per-transaction).

**`sdkStatus: "PAYER_ACCOUNT_NOT_FOUND"`.** The operator account doesn't exist on this network, such as a testnet account used against mainnet, or a Solo account after the network was recreated.

**`sdkStatus: "INSUFFICIENT_PAYER_BALANCE"`.** The payer can't cover the fee. On testnet, refill it from the [Hedera portal](https://portal.hedera.com).

**`max attempts of … was reached … DEADLINE_EXCEEDED`** (`SDK_ERROR`, no `sdkStatus`). No consensus node answered. Locally, check that Solo's port-forwards are running and match `networkNodes`; in a browser, `networkNodes` must list gRPC-web proxies.

**A balance doesn't show a transfer that just succeeded.** Balances come from the mirror node, which trails consensus by a few seconds.

**The script finishes but the process doesn't exit.** Call `context.close()`; see [Lifecycle](https://hiero-hackers.github.io/hiero-enterprise-js/core/lifecycle/).
