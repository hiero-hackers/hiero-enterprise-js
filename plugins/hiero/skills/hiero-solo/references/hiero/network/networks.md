<!-- Copied from docs/hiero/network/networks.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Networks

A Hiero network has two kinds of servers. **Consensus nodes** order and execute transactions. **Mirror nodes** store the results and answer questions about history. You send transactions to a consensus node over gRPC, and you read almost everything back from a mirror node over REST.

Hedera runs three public networks: mainnet, testnet and previewnet. For local work and CI you run your own network with Solo.

Facts below were checked on 2026-12-09, against mirror node v0.168.0, consensus node v0.79.4, Solo v0.100.0 and the live public mirror nodes.

## Hiero and Hedera

- **Hiero** is the open-source code: the consensus node, mirror node, SDKs, JSON-RPC relay and tools. It is a [Linux Foundation Decentralized Trust project](https://hiero.org/), developed at [github.com/hiero-ledger](https://github.com/hiero-ledger).
- **Hedera** is a network that runs that code, governed by the Hedera Council ([docs.hedera.com: Why Hedera](https://docs.hedera.com/learn/getting-started/why-hedera)).
- Anyone can start another network from the same code. A Solo network on your laptop is one.

So "Hiero" names the software and protocol (HAPI, HIPs, the mirror node API), and "Hedera" names a deployment with its own nodes, accounts and HBAR. Everything in these guides applies to any Hiero network. The URLs, chain IDs and faucets are Hedera's.

## The networks

| Network    | Use it for                                                         | Real value? | Reset?                    |
| ---------- | ------------------------------------------------------------------ | ----------- | ------------------------- |
| mainnet    | Production                                                         | Yes         | Never                     |
| testnet    | Testing against the same release as mainnet, shared with everyone | No          | Rarely; see [Resets](#resets) |
| previewnet | Trying features from the next release before testnet gets them     | No          | Yes, without a schedule   |
| Solo       | Local development and CI, on a network only you use                | No          | Whenever you redeploy     |

Testnet runs the release mainnet runs, or the one about to go to mainnet. Previewnet gets new releases first and changes often, so SDKs may not support its newest features yet ([docs.hedera.com: Testnets](https://docs.hedera.com/networks/testnet)).

## Endpoints

| Network    | Mirror node REST                           | Mirror node gRPC                        | JSON-RPC relay (Hashio)             | EVM chain ID | Explorer                       |
| ---------- | ------------------------------------------ | --------------------------------------- | ----------------------------------- | ------------ | ------------------------------ |
| mainnet    | `https://mainnet.mirrornode.hedera.com`    | `mainnet.mirrornode.hedera.com:443`     | `https://mainnet.hashio.io/api`     | 295 (`0x127`) | `https://hashscan.io/mainnet`    |
| testnet    | `https://testnet.mirrornode.hedera.com`    | `testnet.mirrornode.hedera.com:443`     | `https://testnet.hashio.io/api`     | 296 (`0x128`) | `https://hashscan.io/testnet`    |
| previewnet | `https://previewnet.mirrornode.hedera.com` | `previewnet.mirrornode.hedera.com:443`  | `https://previewnet.hashio.io/api`  | 297 (`0x129`) | `https://hashscan.io/previewnet` |
| Solo       | `http://localhost:38081`                   | `localhost:5600` (manual port-forward) | `http://localhost:37546`            | 298 (`0x12a`) | `http://localhost:38080`         |

Sources:

- Mirror REST and gRPC hosts: [docs.hedera.com: Mirror node](https://docs.hedera.com/operators/mirror-node) and [REST API](https://docs.hedera.com/reference/rest-api). All three REST hosts answered on 2026-12-09. The JavaScript SDK v2.91.0 uses `mainnet-public.mirrornode.hedera.com:443` for mainnet gRPC instead ([ClientConstants.js#L229-L231](https://github.com/hiero-ledger/hiero-sdk-js/blob/v2.91.0/src/constants/ClientConstants.js#L229-L231)); that host serves REST too.
- The gRPC API needs TLS on port 443. The old plaintext port 5600 on the public hosts is deprecated ([docs.hedera.com: HCS gRPC API](https://docs.hedera.com/reference/hcs-api)). Port 5600 is still the default for a mirror node you run yourself (`hiero.mirror.grpc.port`, [configuration.md#L451](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L451)).
- Hashio URLs and chain IDs: [docs.hedera.com: JSON-RPC Relay](https://docs.hedera.com/operators/json-rpc). The relay sets the chain ID with `CHAIN_ID` ([relay v0.83.0 configuration.md#L174](https://github.com/hiero-ledger/hiero-json-rpc-relay/blob/v0.83.0/docs/configuration.md?plain=1#L174)). Solo's default is 298, set by `SOLO_CHAIN_ID` ([constants.ts#L89](https://github.com/hiero-ledger/solo/blob/v0.100.0/src/core/constants.ts#L89)).
- HashScan supports all three Hedera networks ([docs.hedera.com: Explorers](https://docs.hedera.com/networks/community-mirror-nodes-explorers)). Pages follow `https://hashscan.io/<network>/account/0.0.2`, `/transaction/...`, `/token/...`.
- Solo ports: see [Local networks](#local-networks-solo).

Hashio is a free, throttled relay for development only. Use your own relay or a commercial one in production ([docs.hedera.com: JSON-RPC Relay](https://docs.hedera.com/operators/json-rpc)).

The public mainnet mirror node is also not meant for production load. Hedera's docs point production users at commercial mirror node providers or at running your own ([docs.hedera.com: Mirror node](https://docs.hedera.com/operators/mirror-node)). See [Mirror node](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/mirror-node/).

## Consensus node addresses

A client needs each consensus node's address and node account ID (`0.0.3`, `0.0.4`, …), because every transaction names the node it is sent to. This list is the **address book**.

- The network stores it in system files `0.0.101` (`files.addressBook`) and `0.0.102` (`files.nodeDetails`) ([FilesConfig.java#L15-L31](https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/FilesConfig.java#L15-L31)).
- The mirror node serves it for free. Over REST at `/api/v1/network/nodes`, and over gRPC as `NetworkService.getNodes` ([network_service.proto#L16-L29](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/protobuf/src/main/proto/com/hedera/mirror/api/proto/network_service.proto#L16-L29)).
- SDKs ship a built-in node list for mainnet, testnet and previewnet, then refresh it from the mirror node. For example, the JavaScript SDK v2.91.0 reads file `0.0.102` through `getNodes` every 24 hours by default ([Client.js#L202](https://github.com/hiero-ledger/hiero-sdk-js/blob/v2.91.0/src/client/Client.js#L202), [#L1191-L1205](https://github.com/hiero-ledger/hiero-sdk-js/blob/v2.91.0/src/client/Client.js#L1191-L1205)).

```bash
curl -s "https://testnet.mirrornode.hedera.com/api/v1/network/nodes?limit=1"
```

Each node has a `node_id`, a `node_account_id` and `service_endpoints`. On Hedera's networks port 50211 is plaintext gRPC and 50212 is TLS ([docs.hedera.com: Consensus node](https://docs.hedera.com/operators/consensus-node)). This endpoint returns at most 25 nodes per page, 10 by default ([NetworkNodeRequest.java#L32-L33](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest-java/src/main/java/org/hiero/mirror/restjava/dto/NetworkNodeRequest.java#L32-L33)). Follow `links.next` for the rest.

## Getting test HBAR

Mainnet has no faucet. You buy HBAR, or create an account in a wallet ([docs.hedera.com: Mainnet accounts](https://docs.hedera.com/networks/mainnet/access)).

For testnet and previewnet, the [Hedera Portal](https://portal.hedera.com) has three ways:

| Way                                                                            | What you get                                     | Limits                                                                                   |
| ------------------------------------------------------------------------------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| [Portal account](https://docs.hedera.com/networks/testnet/access)              | A new account funded with 1,000 HBAR             | Needs a Portal login                                                                     |
| [Web faucet](https://docs.hedera.com/learn/getting-started/testnet-faucet)     | 100 testnet HBAR to an account ID or EVM address | No login. One funding per destination per 24 hours                                       |
| [Faucet API](https://docs.hedera.com/learn/getting-started/faucet-api)         | 1–100 HBAR per call, testnet or previewnet       | Needs a Personal Access Token. 100 HBAR per Portal account per rolling 24 hours, and one funding per destination per 24 hours, shared with the web faucet |

An EVM address with no account yet gets a new account through auto account creation. That account is **hollow**: it has no key until it pays for a transaction signed with the matching ECDSA key. See [Accounts](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/accounts/).

The Faucet API answers 429 when your daily 100 HBAR is spent, and 422 when the destination doesn't exist or was funded in the last 24 hours ([Faucet API](https://docs.hedera.com/learn/getting-started/faucet-api)).

## Resets

A reset wipes a test network and starts it from a new genesis state.

What is lost:

- Every account, balance and transaction
- Every token, topic, file and contract, with their state
- The public mirror node's history. Hedera keeps the old data reachable for two weeks after a reset ([docs.hedera.com: Testnets](https://docs.hedera.com/networks/testnet))

What stays: your key pairs. After a reset, the same key needs a **new account ID**, so get one from the Portal again ([docs.hedera.com: Testnet accounts](https://docs.hedera.com/networks/testnet/access)).

**Testnet** resets are announced 2 to 4 weeks ahead on the [Hedera status page](https://status.hedera.com/) and community channels ([docs.hedera.com: Testnets](https://docs.hedera.com/networks/testnet)). The last one was on 1 February 2024. The planned resets in April, July and October 2024 were skipped. The live testnet mirror node agrees: its block 0 is dated 2024-02-01 18:35 UTC.

```bash
curl -s "https://testnet.mirrornode.hedera.com/api/v1/blocks?order=asc&limit=1"
```

**Previewnet** gets reset without a published schedule, and its release updates are not posted on the status page ([docs.hedera.com: Testnets](https://docs.hedera.com/networks/testnet)). On 2026-12-09 its block 0 was dated 2026-11-24, so it had been reset two weeks earlier.

Don't store anything on a test network that you can't recreate with a script.

## Rate limits

Consensus nodes throttle transactions per type and answer `BUSY` when a bucket is full. See [Statuses](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/statuses/) and [Fees](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/fees/).

The public mirror nodes have their own limits, set by Hedera's deployment and not by the mirror node code:

- Mainnet REST: 50 requests per second per IP address ([docs.hedera.com: REST API](https://docs.hedera.com/reference/rest-api)). The HCS gRPC page says 100 requests per second ([docs.hedera.com: HCS gRPC API](https://docs.hedera.com/reference/hcs-api)).
- Testnet and previewnet: no published numbers.
- No API key or login is needed.

Over the limit you get HTTP 429. Back off and retry; see [Mirror node: errors](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/mirror-node/#errors).

## Local networks (Solo)

[Solo](https://solo.hiero.org/docs/) deploys a full network into a local Kubernetes cluster (Kind): a consensus node, a mirror node, a block node, a JSON-RPC relay and an explorer ([docs.hedera.com: Localnet](https://docs.hedera.com/networks/localnet)). Install and start it with:

```bash
npm install -g @hiero-ledger/solo
solo one-shot single deploy
```

`hiero-local-node`, the older Docker Compose setup, is deprecated. Its README says it gets no fixes or support and will be archived ([README](https://github.com/hiero-ledger/hiero-local-node/blob/bfb7cc620af3a2540d994697350bab0d54eccb98/README.md#L12-L22)). Use Solo for new work.

Default ports after `solo one-shot single deploy` on Solo 0.63 and later ([constants.ts#L335-L347](https://github.com/hiero-ledger/solo/blob/v0.100.0/src/core/constants.ts#L335-L347), [Solo docs: Service endpoints](https://solo.hiero.org/docs/using-solo/endpoints/)):

| Service              | Default                                   |
| -------------------- | ----------------------------------------- |
| Consensus node gRPC  | `localhost:35211`, node account `0.0.3`   |
| Mirror node REST     | `http://localhost:38081`                  |
| JSON-RPC relay       | `http://localhost:37546`, chain ID 298    |
| Explorer             | `http://localhost:38080`                  |
| Mirror node gRPC     | `localhost:5600`, only after `kubectl port-forward` ([Solo docs](https://solo.hiero.org/docs/using-solo/accessing-solo-services/solo-with-mirror-node/)) |

These ports change between Solo releases: Solo 0.62 and earlier used 8080 and 8081, for example. Solo also moves to the next free port when one is taken. Ask your deployment instead of hard-coding:

```bash
solo deployment config ports --deployment <deployment-name>
```

SDK presets for a "local node" assume ports 50211 and 5600, which Solo 0.63+ doesn't expose by default. Configure the network map yourself ([docs.hedera.com: Local network](https://docs.hedera.com/native/fundamentals/local-network)).

On a Solo network, network properties such as `ledger.*`, `tokens.*` and `consensus.*` can be changed, so limits there may differ from mainnet.

## Which network to use

| Stage                         | Network    | Why                                                                                         |
| ----------------------------- | ---------- | ------------------------------------------------------------------------------------------- |
| Writing code, unit-level tests | Solo       | No faucet, no shared throttles, no resets you don't control, fresh state on each deploy      |
| CI                            | Solo       | Repeatable. [hiero-solo-action](https://github.com/hiero-ledger/hiero-solo-action) starts it in GitHub Actions |
| Before release                | testnet    | Same release as mainnet, real public nodes and mirror node lag                              |
| Trying an upcoming feature    | previewnet | Gets releases first. Expect breaking changes and resets                                     |
| Production                    | mainnet    | Real HBAR                                                                                   |

CI against testnet works, but runs share throttles with everyone, burn faucet HBAR, and break when a reset clears your accounts. If you do it, create accounts and tokens in the test itself instead of reusing fixed IDs.

## Common mistakes

| Mistake                                                           | What goes wrong                                                                                     | Fix                                                                                           |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Keeping a testnet or previewnet account ID after a reset          | The payer no longer exists: `PAYER_ACCOUNT_NOT_FOUND`, or `INVALID_ACCOUNT_ID` for other accounts    | Get a new account ID for the same key from the Portal. Check the network's block 0 date       |
| Hard-coding test entity IDs (tokens, topics, contracts) in tests   | They vanish on reset and the mirror node returns 404                                                | Create them in test setup                                                                    |
| Wrong chain ID in a wallet or EVM tool                             | The relay rejects the signed transaction with `UNSUPPORTED_CHAIN_ID`, or the wallet talks to the wrong network | 295 mainnet, 296 testnet, 297 previewnet, 298 Solo                                           |
| Pointing an SDK's "local node" preset at Solo 0.63+                | Connection refused or timeouts on 50211 and 5600                                                    | Build the network map from `solo deployment config ports`                                     |
| Hard-coding a node list from an old address book                   | Requests go to removed nodes and fail or time out; `INVALID_NODE_ACCOUNT` if the account ID is wrong | Let the SDK refresh from the mirror node, or read `/api/v1/network/nodes`                     |
| Using the public mirror node or Hashio for production traffic      | HTTP 429 under load, no SLA                                                                         | Run your own or use a commercial provider                                                    |
| Using plaintext port 5600 on `*.mirrornode.hedera.com`             | The gRPC subscription fails to connect                                                              | Use port 443 with TLS                                                                        |
| Running CI against previewnet                                      | Random failures from new releases and unannounced resets                                            | Use Solo for CI, testnet for pre-release checks                                              |
