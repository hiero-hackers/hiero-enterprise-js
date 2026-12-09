<!-- Copied from docs/core/lifecycle.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Lifecycle

Create **one** `HieroContext` when your app starts, build the services from it, share them across requests, and call `context.close()` on shutdown.

```ts
import {
  AccountService,
  HieroContext,
  TopicService,
} from "@hiero-hackers/enterprise-core";

export const context = new HieroContext();
export const accounts = new AccountService(context);
export const topics = new TopicService(context);

process.on("SIGTERM", () => context.close());
```

- **Close it.** The context's gRPC connections keep Node.js running until `close()` is called, so a script that never closes it never exits. In a script, close it in a `finally` block.
- **Don't create one per request.** Each context opens its own connections, so a context per request leaks them under load.
- **The SDK client is there when you need it.** `context.client` is the SDK `Client`, for anything the services don't wrap.

The [Express](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/express-sample), [Fastify](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/fastify-sample) and [NestJS](https://github.com/hiero-hackers/hiero-enterprise-js/tree/main/samples/nest-sample) samples hook the context into each framework's startup and shutdown. In Next.js and other full-stack frameworks, keep it in a server-only module; see [Platforms](../platforms.md#nextjs-and-other-full-stack-frameworks).

In a browser or React Native app, create the context when the user's wallet connects and close it when it disconnects.
