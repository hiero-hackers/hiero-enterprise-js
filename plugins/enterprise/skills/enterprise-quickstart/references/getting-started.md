<!-- Copied from docs/getting-started.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Getting started

## Install

The packages are published to the GitHub Packages npm registry, not npmjs.org. GitHub Packages needs a token with the `read:packages` scope even for public packages. Add an `.npmrc` to the project root, and keep the token itself in the environment, never in the file:

```ini
@hiero-hackers:registry=https://npm.pkg.github.com/
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Then install what you need:

```sh
npm install @hiero-hackers/enterprise-core @hiero-ledger/sdk   # core; the SDK is a peer dependency
npm install @hiero-hackers/enterprise-mirror                   # mirror
```

Both run on Node.js, in browsers and in React Native. Outside Node.js, read [Platforms](https://hiero-hackers.github.io/hiero-enterprise-js/platforms/) first.

## Send a transaction

Writes need an operator account to sign and pay the fee. On testnet you can create one for free in the [Hedera portal](https://portal.hedera.com). On Node.js, core reads it from the environment:

```sh
HIERO_NETWORK=testnet
HIERO_OPERATOR_ID=0.0.12345
HIERO_OPERATOR_KEY=302e0201...     # the private key, DER-encoded
HIERO_OPERATOR_KEY_TYPE=der        # or ed25519, ecdsa for a raw key
```

Create a topic and post a message to it:

```ts
import { HieroContext, TopicService } from "@hiero-hackers/enterprise-core";

const context = new HieroContext(); // reads the HIERO_* variables
const topics = new TopicService(context);

const { topicId } = await topics.createTopic({ topicMemo: "order events" });
const { sequenceNumber } = await topics.submitMessage({
  topicId,
  message: "order 42 shipped",
});

console.log(`message ${sequenceNumber} on topic ${topicId}`);
context.close();
```

Core doesn't load `.env` files: import `dotenv/config` first, or run `node --env-file=.env`. [Configuration](https://hiero-hackers.github.io/hiero-enterprise-js/core/configuration/) covers every setting.

## Read from the mirror node

Reads need no account:

```ts
import {
  AccountRepository,
  createMirrorNodeClient,
  tinybarToHbarExact,
} from "@hiero-hackers/enterprise-mirror";

const mirror = createMirrorNodeClient({ network: "testnet" });
const account = await new AccountRepository(mirror).findByAccountId("0.0.800");

console.log(`${account.accountId} holds ${tinybarToHbarExact(account.balance)} ℏ`);
```

## Next steps

- [Lifecycle](https://hiero-hackers.github.io/hiero-enterprise-js/core/lifecycle/) before wiring core into a server.
- [Errors](https://hiero-hackers.github.io/hiero-enterprise-js/core/errors/) before handling failures.
- [Repositories](https://hiero-hackers.github.io/hiero-enterprise-js/mirror/repositories/) for which mirror call answers which question.
- [`samples/examples`](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/examples) has a runnable script for every service.
