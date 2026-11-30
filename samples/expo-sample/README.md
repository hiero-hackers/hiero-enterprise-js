# Expo sample

A React Native app built with [Expo](https://expo.dev) and TypeScript. It does what the [Vite sample](../vite-sample) does, on a phone or emulator:

- **Reads an account's balance** through `@hiero-hackers/enterprise-mirror`. No account or key needed.
- **Sends HBAR** through `@hiero-hackers/enterprise-core`, with a `HieroContext` that signs through `operatorSigner` instead of holding a private key.

All the code is in [`App.tsx`](./App.tsx) and [`index.ts`](./index.ts).

## Outside the workspace

React Native brings hundreds of packages, so this app is not part of the pnpm workspace: `pnpm install` at the root skips it, and it has its own npm lockfile. It installs core and mirror as tarballs packed from this repository, the way an app installs them from npm. A `workspace:` or `file:` link to `packages/core` wouldn't do: the linked package would load `@hiero-ledger/sdk` from its own `node_modules`, and Metro would bundle a second copy of the SDK beside the app's.

## Run

From the repository root:

```sh
pnpm install && pnpm run build

cd samples/expo-sample
npm run pack:local   # packs core and mirror into vendor/
npm install

cp .env.example .env
# set EXPO_PUBLIC_HIERO_OPERATOR_ID

npx expo start
```

Then press `a` for an Android emulator, `i` for the iOS simulator, or scan the QR code with Expo Go. You can get a free testnet account in the [Hedera Developer Portal](https://portal.hedera.com). To send HBAR, paste the account's DER-encoded private key (`302e…` or `3030…`).

After changing core or mirror, build them again at the root and run `npm run pack:local && npm install` here.

To check that the app bundles without a device:

```sh
npx expo export --platform android --platform ios
```

## How it works

- [`index.ts`](./index.ts) imports `react-native-get-random-values` before anything else. The SDK needs `crypto.getRandomValues`, which React Native doesn't have ([SDK guide](https://github.com/hiero-ledger/hiero-sdk-js#react-native-support)).
- Metro resolves `@hiero-ledger/sdk` with the `react-native` condition, so the app gets the SDK's `NativeClient`, which sends gRPC-web over `fetch`. Expo's default Metro config is enough: there is no `metro.config.js`.
- Mirror needs nothing extra: it only uses `fetch`.
- Expo inlines the `EXPO_PUBLIC_*` variables from `.env` into the bundle at build time, where anyone can read them. Core reads no environment outside Node.js, so the app passes them to `new HieroContext({ ... })` and `createMirrorNodeClient({ ... })`.

Metro warns that ethers imports `@noble/hashes/crypto.js` outside its `exports`. It falls back to the file, and the bundle works.

## How it signs

As in the [Vite sample](../vite-sample#how-it-signs): `pastedKeyWallet` stands in for a wallet. It wraps a key you paste into the app at runtime, so no key is bundled, and the `HieroContext` signs through it with `operatorPublicKey` and `operatorSigner`. A real app gets those from a wallet, a KMS or a backend that signs for the signed-in user.

## Local Solo

Forward the node's Envoy gRPC-web proxy (service port 8080) and use the mirror node's REST port, 38081:

```sh
kubectl port-forward svc/envoy-proxy-node1-svc -n solo 8080:8080
```

```sh
EXPO_PUBLIC_HIERO_NETWORK=local
EXPO_PUBLIC_HIERO_NETWORK_NODES={"localhost:8080":"0.0.3"}
EXPO_PUBLIC_HIERO_MIRROR_NODE_URL=http://localhost:38081
```

The iOS simulator shares your machine's `localhost`. An Android emulator doesn't, so forward both ports into it:

```sh
adb reverse tcp:8080 tcp:8080
adb reverse tcp:38081 tcp:38081
```

The SDK uses plain HTTP only for `localhost` and `127.0.0.1`: through `10.0.2.2`, the emulator's alias for your machine, it would dial HTTPS.
