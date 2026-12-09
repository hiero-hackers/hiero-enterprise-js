---
name: enterprise-js-platforms
description: Use @hiero-hackers/enterprise-core and @hiero-hackers/enterprise-mirror in the right way for where the code runs - Node.js servers and scripts, browser apps (Vite, webpack, React, Vue), React Native and Expo apps, and full-stack frameworks such as Next.js that run code on both the server and the client. Covers which package belongs on which side, where the operator key may live, signing through a wallet, config without environment variables, the React Native polyfill, gRPC-web proxies for local networks, and bundle size. Use before writing Hiero code in any project that is not a plain Node.js script or server, or when the user asks whether enterprise-js works in the browser, React Native, Expo or Next.js.
---

# enterprise-js on Node.js, browsers and React Native

Both packages run on Node.js, in browsers and in React Native, but code that is right on a server is wrong in a browser: there is no environment to read, and anything bundled is readable by users. **Decide where each file runs before writing Hiero code.**

## 1. Find out where the code runs

| The project has                                              | The code runs in                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| `expo` or `react-native` in `package.json`                   | React Native                                                 |
| `next`, `@remix-run/*`, `nuxt`, `@sveltejs/kit`              | Server **and** browser: decide per file (see section 5)      |
| `vite`, `webpack` or `parcel` with no server code, an `index.html` | Browser                                                  |
| `express`, `fastify`, `@nestjs/*`, `hono` on Node, or plain scripts | Node.js                                               |

When it isn't clear, ask the user rather than guess.

## 2. What changes per platform

|                         | Node.js                          | Browser                                      | React Native                                       |
| ----------------------- | -------------------------------- | -------------------------------------------- | -------------------------------------------------- |
| Config                  | `HIERO_*` variables or an object | An object only                               | An object only                                     |
| Operator private key    | Yes, from the environment or a secret store | **Never**                         | **Never**                                          |
| Signing                 | `operatorKey`                    | `operatorPublicKey` + `operatorSigner` (wallet, backend) | `operatorPublicKey` + `operatorSigner`  |
| Consensus nodes via     | gRPC                             | gRPC-web proxies (the SDK's `WebClient`)     | gRPC-web proxies (the SDK's `NativeClient`)        |
| Mirror node via         | `fetch`                          | `fetch`                                      | `fetch`                                            |
| Extra install           | none                             | none                                         | `react-native-get-random-values`, imported first   |

- `new HieroContext()` and `createMirrorNodeClient()` with no arguments read the environment, so they only work on Node.js; elsewhere they throw `CONFIG_INVALID`. Pass a config object.
- Values a bundler inlines at build time (`VITE_*` in Vite, `EXPO_PUBLIC_*` in Expo, `NEXT_PUBLIC_*` in Next.js) end up in the bundle where users can read them. Inline only public values: the network, account IDs, public keys and URLs.
- The bundler picks the SDK's build through its export conditions, so install `@hiero-ledger/sdk` as a direct dependency of the app: core uses the app's copy.

## 3. Split the work between client and server

Apps with a user interface usually split like this:

- **Reads** (balances, history, token and topic data): `@hiero-hackers/enterprise-mirror`, straight from the client. It needs no account or key, only `fetch`, and adds about 13 kB gzipped.
- **Writes signed by the user**: `@hiero-hackers/enterprise-core` in the client, with the user's wallet as `operatorSigner`. Core adds about 350 kB gzipped, nearly all of it the SDK.
- **Writes signed by the app** (a treasury, a service account): your backend holds the key and runs core; the client calls your API.

Never move the app's own key to the client to save a backend round trip.

## 4. Node.js: servers and scripts

The default setup: one `HieroContext` from the environment, created at startup and closed on shutdown. The `enterprise-core-setup` skill covers it; the [Express](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/express-sample), [Fastify](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/fastify-sample) and [NestJS](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/nest-sample) samples wire it in. The packages declare Node.js 18, but the SDK's own dependencies need Node.js 20.19 or later, and CI tests 22 and 24: use a current LTS.

## 5. Browsers

```ts
import { AccountService, HieroContext } from "@hiero-hackers/enterprise-core";
import { PublicKey } from "@hiero-ledger/sdk";
import {
  AccountRepository,
  createMirrorNodeClient,
} from "@hiero-hackers/enterprise-mirror";

// From the wallet the user connected; never a private key.
declare const wallet: {
  accountId: string;
  publicKey: string;
  signBytes(bytes: Uint8Array): Promise<Uint8Array>;
};

// Reads: no account needed.
const mirror = createMirrorNodeClient({ network: "testnet" });
const account = await new AccountRepository(mirror).findByAccountId(wallet.accountId);

// Writes: signed by the user's wallet.
const context = new HieroContext({
  network: "testnet",
  operatorId: wallet.accountId,
  operatorPublicKey: PublicKey.fromString(wallet.publicKey),
  operatorSigner: (message) => wallet.signBytes(message),
});
await new AccountService(context).transferHbar("0.0.1234", 1, context.operatorAccountId);
context.close(); // when the wallet disconnects
```

- Mainnet, testnet and previewnet work unchanged: the SDK knows their gRPC-web proxies.
- **A local Solo network** needs its Envoy proxy, not the nodes' gRPC ports: `kubectl port-forward svc/envoy-proxy-node1-svc -n <namespace> 8080:8080`, then `networkNodes: { "localhost:8080": "0.0.3" }` and the mirror node's REST URL as `mirrorNodeUrl`. The SDK uses plain HTTP for `localhost` and `127.0.0.1` and HTTPS otherwise.
- Wallets that sign **and submit** transactions themselves, such as WalletConnect's `DAppSigner`, don't fit `operatorSigner`, which only signs bytes. Until core supports them ([#469](https://github.com/hiero-hackers/hiero-enterprise-js/issues/469)), use the wallet's own API for those writes.
- See the [Vite sample](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/vite-sample).

## 6. React Native and Expo

```sh
npm install @hiero-hackers/enterprise-core @hiero-ledger/sdk react-native-get-random-values
```

- The SDK needs `crypto.getRandomValues`. Import the polyfill **first** in the entry file (`index.ts`, or the root `_layout.tsx` with Expo Router), before any import that loads the SDK:

  ```ts
  import "react-native-get-random-values";
  ```

- Configure and sign as in a browser: a config object, `EXPO_PUBLIC_*` for public values only, and a wallet or backend for signing.
- Metro picks the SDK's `NativeClient` (gRPC-web over `fetch`) through the `react-native` export condition. Expo's default Metro config is enough.
- **A local network from a device or emulator:** the Android emulator reaches your machine's `localhost` after `adb reverse tcp:8080 tcp:8080` (and the same for the mirror port). Through `10.0.2.2` the SDK would dial HTTPS and fail.
- Metro warns that ethers imports `@noble/hashes/crypto.js` outside its `exports`; the bundle still works.
- See the [Expo sample](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/expo-sample).

## 7. Next.js and other full-stack frameworks

The same project runs code on the server and in the browser, so the key can leak through an import. Keep core with the app's key in server-only code, guarded by the `server-only` package (`npm install server-only`):

```ts
// lib/hiero.ts: imported only by route handlers and server actions
import "server-only"; // the build fails if a client component imports this file
import { HieroContext, TopicService } from "@hiero-hackers/enterprise-core";

// One context per server process; cached so dev-mode hot reloads don't open more.
const cache = globalThis as unknown as { hiero?: HieroContext };
export const context = (cache.hiero ??= new HieroContext()); // reads HIERO_* on the server
export const topics = new TopicService(context);
```

```ts
// app/api/messages/route.ts
import { topics } from "@/lib/hiero";

export async function POST(request: Request) {
  const { topicId, message } = await request.json();
  const { sequenceNumber } = await topics.submitMessage({ topicId, message });

  return Response.json({ sequenceNumber });
}
```

- Name the variables `HIERO_*`, never `NEXT_PUBLIC_HIERO_*`: the prefix inlines them into the client bundle.
- Run core on the Node.js runtime (the default), not the edge runtime.
- Client components read with enterprise-mirror, sign with the user's wallet as in a browser, or call the route above.
- Remix, Nuxt and SvelteKit follow the same rule: core with the app's key only in server modules (`.server.ts` files, server routes).

## Not tested

Nobody has run the packages on edge runtimes (Cloudflare Workers, Vercel Edge Functions, Deno Deploy), on Bun or on Deno. enterprise-mirror needs only `fetch` and may well work there; core depends on the SDK's support. Say so instead of promising it works, and suggest trying it first.
