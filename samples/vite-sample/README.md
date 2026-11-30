# Vite sample

A browser app built with [Vite](https://vite.dev) and TypeScript, no UI framework. It does two things:

- **Reads an account's balance** through `@hiero-hackers/enterprise-mirror`. No account or key needed.
- **Sends HBAR** through `@hiero-hackers/enterprise-core`, with a `HieroContext` that signs through `operatorSigner` instead of holding a private key.

All the code is in [`src/main.ts`](./src/main.ts).

## Run

From the repository root:

```sh
pnpm install && pnpm run build

cp samples/vite-sample/.env.example samples/vite-sample/.env
# set VITE_HIERO_OPERATOR_ID

pnpm --filter hiero-vite-sample dev     # http://localhost:5173
pnpm --filter hiero-vite-sample build   # or build into dist/
```

You can get a free testnet account in the [Hedera Developer Portal](https://portal.hedera.com). Type an account ID to see its balance. To send HBAR, paste the account's DER-encoded private key (`302e…` or `3030…`), a recipient and an amount.

## Configuration

Browsers have no `process.env`, so the app passes its config to `new HieroContext({ ... })` and `createMirrorNodeClient({ ... })`. Vite inlines the `VITE_*` variables from `.env` into the bundle at build time, where anyone can read them:

| Variable | Does |
|---|---|
| `VITE_HIERO_NETWORK` | `testnet` (default), `mainnet`, `previewnet`, or a custom name such as `local` |
| `VITE_HIERO_OPERATOR_ID` | The account that pays for and signs the transfer |
| `VITE_HIERO_NETWORK_NODES` | Custom networks only: the gRPC-web proxies, as JSON |
| `VITE_HIERO_MIRROR_NODE_URL` | Custom networks only: the mirror node REST URL |

No private key goes in `.env`.

## How it signs

A browser app shouldn't hold an operator key: anyone can read the code it runs. `HieroContext` can sign through a function instead:

```ts
const context = new HieroContext({
    network,
    operatorId,
    operatorPublicKey: wallet.publicKey,
    operatorSigner: wallet.sign, // (message: Uint8Array) => Promise<Uint8Array>
});
```

Every transaction the context sends is signed through `operatorSigner`. In a real app, `wallet` is a wallet, a KMS or a backend endpoint that signs for the signed-in user.

Here, `pastedKeyWallet` stands in for it: it wraps a key you paste into the page at runtime, so the key is never in the bundle or in `.env`. That keeps the sample to one file. A small backend that signs would be closer to production, but needs a server, a login and a second process to run.

## Local Solo

Browsers can't speak gRPC, so the SDK's browser client reaches consensus nodes through gRPC-web proxies. Mainnet, testnet and previewnet have them built in. On a local [Solo](https://github.com/hiero-ledger/solo) network, forward the node's Envoy proxy (service port 8080):

```sh
kubectl port-forward svc/envoy-proxy-node1-svc -n solo 8080:8080
```

Then set, in `.env`:

```sh
VITE_HIERO_NETWORK=local
VITE_HIERO_NETWORK_NODES={"localhost:8080":"0.0.3"}
VITE_HIERO_MIRROR_NODE_URL=http://localhost:38081
```

Use the namespace Solo deployed into for `-n`. 38081 is the mirror node REST port Solo forwards. The SDK uses plain HTTP for `localhost` and `127.0.0.1`, and HTTPS for public hosts.

## Bundle size

The production bundle is about 2 MB (350 kB gzipped), nearly all of it the SDK. The SDK's entry point registers every transaction and query class so that `Transaction.fromBytes()` works ([hiero-ledger/hiero-sdk-js#4560](https://github.com/hiero-ledger/hiero-sdk-js/issues/4560)), so bundlers can't drop the ones an app doesn't use. A lean entry point that would let them is [hiero-ledger/hiero-sdk-js#4630](https://github.com/hiero-ledger/hiero-sdk-js/issues/4630). [`vite.config.ts`](./vite.config.ts) raises Vite's chunk size warning limit for that reason. An app that only reads can use `@hiero-hackers/enterprise-mirror` alone, which has no dependencies.
