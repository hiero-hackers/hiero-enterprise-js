---
name: enterprise-core-setup
description: Set up and use @hiero-hackers/enterprise-core correctly wherever it runs - Node.js servers and scripts, browser apps (Vite, React), React Native and Expo, and Next.js or other frameworks that run code on both server and client. Covers HieroContext configuration (environment variables or a config object, mainnet, testnet, a local Solo network), its lifecycle, where the operator key may live, signing through a wallet or with extra keys, scheduled transactions, HieroError codes, transaction listeners, and troubleshooting errors such as CONFIG_INVALID and INVALID_SIGNATURE. Use when adding enterprise-core to a project, wiring it into an app or server, handling its errors, or debugging a failing setup.
---

# Setting up enterprise-core

The package's README is the reference: it documents everything below, for the version the project uses. **Read it before writing setup code**, then come back to the rules here.

- Installed: `node_modules/@hiero-hackers/enterprise-core/README.md` (and `node_modules/@hiero-hackers/enterprise-mirror/README.md`). It matches the installed version, so prefer it.
- Not installed yet: https://raw.githubusercontent.com/hiero-hackers/hiero-enterprise-js/main/packages/core/README.md
- A method's exact options: its type declarations in `node_modules/@hiero-hackers/enterprise-core/dist/index.d.ts`.

The packages are published to the GitHub Packages registry; the `enterprise-js-quickstart` skill has the install steps.

## 1. Decide where the code runs

Check `package.json` before writing anything; when it's unclear, ask.

| The project has                                                  | It runs in                       | README sections                                                    |
| ---------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------ |
| `express`, `fastify`, `@nestjs/*`, or plain scripts              | Node.js                          | Usage, Configuration, Custom networks                              |
| `vite`, `webpack` or `parcel`, an `index.html`, no server code   | Browser                          | Browsers and React Native                                          |
| `expo` or `react-native`                                         | React Native                     | Browsers and React Native                                          |
| `next`, `@remix-run/*`, `nuxt`, `@sveltejs/kit`                  | Server **and** browser, per file | Next.js and other full-stack frameworks, then the two rows above   |

## 2. Rules

1. **One context per app.** Create `HieroContext` at startup, share its services, and call `context.close()` on shutdown. A script that doesn't close it never exits. (Usage)
2. **Config from the environment only on Node.js.** `new HieroContext()` reads `HIERO_*` and doesn't load `.env` files itself. Browsers and React Native pass a config object. (Configuration)
3. **No private key in a browser, an app or a client bundle.** `VITE_*`, `EXPO_PUBLIC_*` and `NEXT_PUBLIC_*` values are readable by users. There, read with enterprise-mirror, sign the user's writes through their wallet with `operatorPublicKey` + `operatorSigner`, and send the app's writes through your server. (Which side does what, Signing without a private key)
4. **Full-stack frameworks:** core with the app's key only in server-only modules, on the Node.js runtime. (Next.js and other full-stack frameworks)
5. **React Native:** import `react-native-get-random-values` first in the entry file. (Install)
6. **Local or custom networks** need `networkNodes`, plus the mirror node's `mirrorNetwork` and `mirrorNodeUrl` with its scheme. Browsers and apps reach nodes through gRPC-web proxies, not gRPC ports. (Custom networks, Network)
7. **Prefer DER keys with type `der`.** A raw key with the wrong `operatorKeyType` parses into a different key, and every transaction fails with `INVALID_SIGNATURE`. (Configuration)
8. **Other keys sign per call** with `additionalSigners` or `externalSigners`, such as the sender of someone else's HBAR or a token's admin key. (Signing)
9. **Handle errors by `code`, then `sdkStatus`.** `INPUT_INVALID` means nothing was sent: don't retry, report it as the caller's mistake. Never retry `RESULT_MAPPING_FAILED`: the transaction succeeded. (Errors)
10. **Listeners don't see `INPUT_INVALID`**, because nothing was sent: log those where you catch them. (Transaction listeners)
11. **Don't promise untested runtimes:** edge runtimes, Bun and Deno haven't been tried. (Untested runtimes)

## 3. When it fails

Match the error message or `sdkStatus` against the README's **Troubleshooting** section before changing code.
