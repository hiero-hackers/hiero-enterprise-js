---
type: llm
---

The answer installs `@hiero-hackers/enterprise-core`, `@hiero-ledger/sdk` and `react-native-get-random-values`, and imports the polyfill first in `index.ts`, before anything that loads the SDK. It reads the balance with enterprise-mirror's `createMirrorNodeClient({ network: "testnet" })` (or core's balance query), and sends HBAR with a `HieroContext` created from a config object with `operatorPublicKey` and `operatorSigner` wired to the wallet. It never calls `new HieroContext()` without a config, and puts no private key in the app or in an `EXPO_PUBLIC_` variable.
