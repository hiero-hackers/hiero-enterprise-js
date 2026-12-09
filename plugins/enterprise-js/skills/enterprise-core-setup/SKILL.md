---
name: enterprise-core-setup
description: Set up and use @hiero-hackers/enterprise-core correctly wherever it runs - Node.js servers and scripts, browser apps (Vite, React), React Native and Expo, and Next.js or other frameworks that run code on both server and client. Covers HieroContext configuration (environment variables or a config object, mainnet, testnet, a local Solo network), its lifecycle, where the operator key may live, signing through a wallet or with extra keys, scheduled transactions, HieroError codes, transaction listeners, and troubleshooting errors such as CONFIG_INVALID and INVALID_SIGNATURE. Use when adding enterprise-core to a project, wiring it into an app or server, handling its errors, or debugging a failing setup.
metadata:
  docs:
    - getting-started.md
    - platforms.md
    - core/configuration.md
    - core/lifecycle.md
    - core/transactions.md
    - core/signing.md
    - core/errors.md
    - core/listeners.md
---

# Setting up enterprise-core

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/). **Read the ones for the task before writing setup code**, then come back to the rules here.

| Guide                                                          | Covers                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [getting-started.md](references/getting-started.md)            | Installing from GitHub Packages, a first transaction, a first mirror read |
| [platforms.md](references/platforms.md)                        | Node.js, browsers, React Native, Next.js; which side does what           |
| [core/configuration.md](references/core/configuration.md)      | Environment variables and config fields, keys, custom networks and Solo  |
| [core/lifecycle.md](references/core/lifecycle.md)              | One context per app, closing it, framework wiring                        |
| [core/transactions.md](references/core/transactions.md)        | The services, transaction options, scheduled transactions, balances      |
| [core/signing.md](references/core/signing.md)                  | The operator key or a signer, other keys per call, another payer         |
| [core/errors.md](references/core/errors.md)                    | Error codes, `sdkStatus`, troubleshooting                                |
| [core/listeners.md](references/core/listeners.md)              | Logging and tracing every transaction                                    |

A method's exact options are in its type declarations, `node_modules/@hiero-hackers/enterprise-core/dist/index.d.ts`.

## 1. Decide where the code runs

Check `package.json` before writing anything; when it's unclear, ask. Then read [platforms.md](references/platforms.md).

| The project has                                                | It runs in                       |
| -------------------------------------------------------------- | -------------------------------- |
| `express`, `fastify`, `@nestjs/*`, or plain scripts            | Node.js                          |
| `vite`, `webpack` or `parcel`, an `index.html`, no server code | Browser                          |
| `expo` or `react-native`                                       | React Native                     |
| `next`, `@remix-run/*`, `nuxt`, `@sveltejs/kit`                | Server **and** browser, per file |

## 2. Rules

1. **One context per app.** Create `HieroContext` at startup, share its services, and call `context.close()` on shutdown. A script that doesn't close it never exits. (lifecycle)
2. **Config from the environment only on Node.js.** `new HieroContext()` reads `HIERO_*` and doesn't load `.env` files itself. Browsers and React Native pass a config object. (configuration, platforms)
3. **No private key in a browser, an app or a client bundle.** `VITE_*`, `EXPO_PUBLIC_*` and `NEXT_PUBLIC_*` values are readable by users. There, read with enterprise-mirror, sign the user's writes through their wallet with `operatorPublicKey` + `operatorSigner`, and send the app's writes through your server. (platforms, signing)
4. **Full-stack frameworks:** core with the app's key only in server-only modules, on the Node.js runtime. (platforms)
5. **React Native:** import `react-native-get-random-values` first in the entry file. (platforms)
6. **Local or custom networks** need `networkNodes`, plus the mirror node's `mirrorNetwork` and `mirrorNodeUrl` with its scheme. Browsers and apps reach nodes through gRPC-web proxies, not gRPC ports. (configuration, platforms)
7. **Prefer DER keys with type `der`.** A raw key with the wrong `operatorKeyType` parses into a different key, and every transaction fails with `INVALID_SIGNATURE`. (configuration)
8. **Other keys sign per call** with `additionalSigners` or `externalSigners`, such as the sender of someone else's HBAR or a token's admin key. (signing)
9. **Handle errors by `code`, then `sdkStatus`.** `INPUT_INVALID` means nothing was sent: don't retry, report it as the caller's mistake. Never retry `RESULT_MAPPING_FAILED`: the transaction succeeded. (errors)
10. **Listeners don't see `INPUT_INVALID`**, because nothing was sent: log those where you catch them. (listeners)
11. **Don't promise untested runtimes:** edge runtimes, Bun and Deno haven't been tried. (platforms)

## 3. When it fails

Match the error message or `sdkStatus` against the troubleshooting section of [core/errors.md](references/core/errors.md) before changing code.
