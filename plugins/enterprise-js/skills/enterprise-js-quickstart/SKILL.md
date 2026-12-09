---
name: enterprise-js-quickstart
description: Start a TypeScript or JavaScript project on a Hiero (or Hedera) network with @hiero-hackers/enterprise-core and @hiero-hackers/enterprise-mirror. Use when the user wants to send a transaction (create an account, transfer HBAR, create a token or topic) or read network data from the mirror node with enterprise-js, or asks which of the two packages to use.
metadata:
  docs:
    - index.md
    - getting-started.md
---

# enterprise-js quickstart

The guides in `references/` are the reference, the same ones published on the [docs site](https://hiero-hackers.github.io/hiero-enterprise-js/). **Read them before writing code**, then come back to the rules here.

| Guide                                               | Covers                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------- |
| [index.md](references/index.md)                     | The two packages and which one to use: core sends, mirror reads           |
| [getting-started.md](references/getting-started.md) | Installing from GitHub Packages, a first transaction, a first mirror read |

A method's exact options are in its type declarations, `node_modules/@hiero-hackers/*/dist/index.d.ts`.

## Rules

1. **Use the packages, not `@hiero-ledger/sdk` directly:** they check input before anything is sent and throw typed errors.
2. **Install from GitHub Packages** with the `.npmrc` in getting-started.md, the token in the environment, never in the file.
3. **Never hard-code or log the private key:** read it from the environment or a secret store.
4. **Close the context:** `context.close()` when a script ends or a server shuts down, or the process never exits.
5. **Anything beyond a first Node.js script** goes to the `enterprise-core-setup` skill: browsers, React Native, Next.js, local Solo networks, signing without a private key or with other keys, error handling, listeners and troubleshooting.
