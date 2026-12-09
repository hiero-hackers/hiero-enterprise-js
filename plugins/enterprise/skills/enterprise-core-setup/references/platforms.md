<!-- Copied from docs/platforms.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Platforms

Both packages run on Node.js, in browsers and in React Native. Where the code runs decides how you configure core, where the keys live, and which package does what.

| Your project                                            | Runtime                  | Read                                                                  |
| ------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------- |
| A script, CLI or server: Express, Fastify, NestJS       | Node.js                  | [Configuration](core/configuration.md), [Lifecycle](core/lifecycle.md) |
| Vite, webpack or esbuild for the browser, no server     | Browser                  | [Which side does what](#which-side-does-what), [Browsers and React Native](#browsers-and-react-native) |
| React Native or Expo                                    | React Native             | The same, and [the polyfill](#install)                                |
| Next.js, Remix, Nuxt, SvelteKit                         | Node.js **and** browser  | [Full-stack frameworks](#nextjs-and-other-full-stack-frameworks)       |
| Cloudflare Workers, Vercel Edge, Deno, Bun              | Untested                 | [Untested runtimes](#untested-runtimes)                               |

## Which side does what

Code in a browser or app is readable by its users, so an app with a user interface usually splits the work:

- **Reads**, such as balances and history: [`@hiero-hackers/enterprise-mirror`](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/packages/mirror) from the client. It needs no account or key, only `fetch`, and is about 13 kB gzipped.
- **Writes the user signs**: core in the client, signing through the user's wallet; see [Signing without a private key](#signing-without-a-private-key).
- **Writes the app signs**, from a treasury or service account: core on your server, with the key. The client calls your API.

## Browsers and React Native

Core runs on the SDK's own builds for browsers and React Native. The [Vite sample](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/vite-sample) and the [Expo sample](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/expo-sample) put the steps below together.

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

| Condition      | Set by                                   | SDK `Client`                          |
| -------------- | ---------------------------------------- | ------------------------------------- |
| `browser`      | Vite; esbuild with `platform: "browser"` | `WebClient`: gRPC-web over `fetch`    |
| `react-native` | Metro (Expo, React Native)               | `NativeClient`: gRPC-web over `fetch` |
| none           | Node.js                                  | `NodeClient`: gRPC                    |

Both also read the mirror node over `fetch`. Install the SDK in your app, so core and your code share one copy: core declares it as a peer dependency.

### Configuration

Core reads `HIERO_*` environment variables only on Node.js, so pass a config object: `new HieroContext({ ... })`. Values your bundler inlines at build time, such as Vite's `import.meta.env.VITE_*` or Expo's `process.env.EXPO_PUBLIC_*`, end up in the bundle where users can read them. Inline only public values: the network, account IDs, public keys and URLs.

### Signing without a private key

Users can read code that runs in their browser or on their phone, so don't ship an operator private key there. Pass `operatorPublicKey` and `operatorSigner` instead of `operatorKey`:

```ts
import { HieroContext } from "@hiero-hackers/enterprise-core";

declare const wallet: {
  publicKey: string;
  sign(message: Uint8Array): Promise<Uint8Array>;
};

const context = new HieroContext({
  network: "testnet",
  operatorId: "0.0.12345",
  operatorPublicKey: wallet.publicKey, // a PublicKey, or a key string
  operatorSigner: (message) => wallet.sign(message),
});
```

The context signs every transaction and paid query through `operatorSigner` and never sees the private key; see [Signing](core/signing.md).

### Local and custom networks

Browsers and React Native can't open gRPC connections, so the SDK reaches consensus nodes through gRPC-web proxies. It knows them for mainnet, testnet and previewnet, so `network: "testnet"` works unchanged. For any other network, `networkNodes` lists the proxies instead of the nodes' gRPC ports. On a local [Solo](https://solo.hiero.org) network, that's the Envoy proxy in front of each node (service port 8080), in the namespace Solo deployed into:

```sh
kubectl port-forward svc/envoy-proxy-node1-svc -n solo 8080:8080
```

```ts
import { HieroContext } from "@hiero-hackers/enterprise-core";

declare const wallet: {
  publicKey: string;
  sign(message: Uint8Array): Promise<Uint8Array>;
};

const context = new HieroContext({
  network: "local",
  networkNodes: { "localhost:8080": "0.0.3" },
  mirrorNodeUrl: "http://localhost:5551",
  operatorId: "0.0.2",
  operatorPublicKey: wallet.publicKey,
  operatorSigner: (message) => wallet.sign(message),
});
```

The SDK uses plain HTTP for `localhost` and `127.0.0.1`, and HTTPS for public hosts. An Android emulator reaches your machine's `localhost` through `adb reverse tcp:8080 tcp:8080` (and the same for the mirror node's port). Through `10.0.2.2` the SDK would dial HTTPS.

### Bundle size

An app that uses core bundles about 2 MB of JavaScript (350 kB gzipped), nearly all of it the SDK. The SDK's entry point registers every transaction and query class, so that `Transaction.fromBytes()` works ([hiero-ledger/hiero-sdk-js#4560](https://github.com/hiero-ledger/hiero-sdk-js/issues/4560)), and bundlers can't drop the classes an app doesn't use. A lean entry point that would let them is [hiero-ledger/hiero-sdk-js#4630](https://github.com/hiero-ledger/hiero-sdk-js/issues/4630). For reads alone, `@hiero-hackers/enterprise-mirror` has no dependencies.

## Next.js and other full-stack frameworks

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

## Untested runtimes

The packages haven't been run on edge runtimes (Cloudflare Workers, Vercel Edge Functions, Deno Deploy), Bun or Deno. Enterprise-mirror needs only `fetch`; core depends on the SDK's support there. Say so when you use them, and test before relying on them.
