---
name: enterprise-js-quickstart
description: Start a TypeScript or JavaScript project on a Hiero (or Hedera) network with @hiero-hackers/enterprise-core and @hiero-hackers/enterprise-mirror. Use when the user wants to send a transaction (create an account, transfer HBAR, create a token or topic) or read network data from the mirror node with enterprise-js, or asks which of the two packages to use.
---

# enterprise-js quickstart

enterprise-js is two npm packages that wrap the [Hiero SDK](https://github.com/hiero-ledger/hiero-sdk-js):

| Need | Package |
|---|---|
| Send transactions: accounts, tokens, topics, files, contracts, schedules | `@hiero-hackers/enterprise-core` |
| Read history and state from the mirror node, keyless | `@hiero-hackers/enterprise-mirror` |

Use them together or on their own. Prefer them over calling `@hiero-ledger/sdk` directly: they check input before anything is sent and throw typed errors.

## Install

The packages are published to the GitHub Packages npm registry, not npmjs.org, and it needs a token with `read:packages` even for public packages. Add an `.npmrc` to the project root, and never commit the token itself:

```ini
@hiero-hackers:registry=https://npm.pkg.github.com/
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

```sh
npm install @hiero-hackers/enterprise-core @hiero-ledger/sdk   # core; the SDK is a peer dependency
npm install @hiero-hackers/enterprise-mirror                   # mirror
```

## Send a transaction with core

Every service takes one `HieroContext`, which holds the SDK client and the operator account that signs and pays. On Node.js, `new HieroContext()` reads the environment:

```sh
HIERO_NETWORK=testnet
HIERO_OPERATOR_ID=0.0.12345
HIERO_OPERATOR_KEY=<private key>
HIERO_OPERATOR_KEY_TYPE=ecdsa   # or ed25519, or der
```

```ts
import { HieroContext, TopicService } from "@hiero-hackers/enterprise-core";

const context = new HieroContext();
const topics = new TopicService(context);

const { topicId } = await topics.createTopic({ topicMemo: "order events" });
await topics.submitMessage({ topicId, message: "order 42 shipped" });

context.close();
```

- In browsers, React Native and the client side of Next.js there is no environment and no place for a private key: use the `enterprise-js-platforms` skill.
- In a server, create the context and services once at startup and call `context.close()` on shutdown.
- Services: `AccountService`, `TokenService`, `TopicService`, `FileService`, `ContractService`, `ScheduleService`, `NetworkService`.
- Never hard-code or log the private key; read it from the environment or a secret store.

## Read with mirror

```ts
import {
  AccountRepository,
  createMirrorNodeClient,
} from "@hiero-hackers/enterprise-mirror";

const mirror = createMirrorNodeClient({ network: "testnet" });
const account = await new AccountRepository(mirror).findByAccountId("0.0.800");
```

## Errors

Core throws `HieroError` and mirror throws `MirrorError`; both carry a `code`. A core `INPUT_INVALID` error was rejected before sending, so no fee was charged.

For configuration beyond this (custom and local Solo networks, signing without a private key, other signers), error handling, listeners and troubleshooting, use the `enterprise-core-setup` skill.

## Go further

Check the exact options of a method in the package READMEs ([core](https://github.com/hiero-hackers/hiero-enterprise-js/blob/main/packages/core/README.md), [mirror](https://github.com/hiero-hackers/hiero-enterprise-js/blob/main/packages/mirror/README.md)) or in the type declarations under `node_modules/@hiero-hackers/*/dist` rather than guessing. [`samples/examples`](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/examples) has a runnable script for each service.
