<!-- Copied from docs/core/signing.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Signing

## The operator

The operator signs every transaction and paid query, in one of two ways:

- **With its private key**, `operatorKey`: on servers, read from the environment or a secret store.
- **Through a signer**, `operatorPublicKey` and `operatorSigner`, where the key must stay elsewhere: a user's wallet, a KMS or HSM, or your backend. The context never sees the private key. Both fields are code-only, never read from the environment.

```ts
import { HieroContext } from "@hiero-hackers/enterprise-core";
import { PublicKey } from "@hiero-ledger/sdk";

declare const kms: { sign(message: Uint8Array): Promise<Uint8Array> };

const context = new HieroContext({
  network: "testnet",
  operatorId: "0.0.12345",
  operatorPublicKey: PublicKey.fromString("302a300506032b6570032100…"),
  operatorSigner: (message) => kms.sign(message), // returns the signature bytes
});
```

Pass `operatorKey`, or the pair, never both. `operatorKeyType` is optional with a signer: without it, a public key string is read as DER, or as raw ED25519 or ECDSA bytes by length.

Never put a private key in code that runs in a browser or an app: see [Platforms](https://hiero-hackers.github.io/hiero-enterprise-js/platforms/). Wallets that sign **and submit** transactions themselves, such as WalletConnect's `DAppSigner`, don't fit `operatorSigner`, which only signs bytes; see [#469](https://github.com/hiero-hackers/hiero-enterprise-js/issues/469).

## Other keys, per transaction

Some transactions need keys besides the operator's: moving another account's HBAR or tokens, an account's own key to update or delete it, or a token's admin, supply, freeze, KYC or wipe key. Add them to the call:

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

| Option              | Takes                                                                |
| ------------------- | -------------------------------------------------------------------- |
| `additionalSigners` | `PrivateKey`s                                                        |
| `externalSigners`   | `{ publicKey, sign }` pairs, for keys held by a wallet, KMS or HSM   |
| `legacySignatures`  | `{ publicKey, signature }` for signatures produced offline           |

A missing signature comes back from the network as `INVALID_SIGNATURE`; see [Errors](errors.md#troubleshooting).

## Another payer

`payer` makes another account pay the fee, and `transactionId` submits under an exact ID, whose account pays. Unless that account is the operator, its key must sign, through `additionalSigners` or `externalSigners`.
