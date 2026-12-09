<!-- Copied from docs/hiero/network/mirror-node.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Mirror node

A mirror node keeps the full history of a Hiero network and serves it over a REST API and a gRPC API. Reads are free and need no account. Use it for balances, transaction results, token and NFT data, topic messages and contract results.

Facts below were checked on 2026-12-09 against mirror node [v0.168.0](https://github.com/hiero-ledger/hiero-mirror-node/tree/v0.168.0), consensus node [v0.79.4](https://github.com/hiero-ledger/hiero-consensus-node/tree/v0.79.4) and the live public mirror nodes. Base URLs for each network are in [Networks](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/networks/#endpoints).

## Why consensus nodes don't serve history

A consensus node keeps the network's **current state**: accounts, tokens, topics, contracts. It doesn't keep a queryable history.

- It caches transaction receipts and records for 180 seconds (`cache.records.ttl`, [CacheConfig.java#L10](https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/CacheConfig.java#L10)). After that, only a mirror node has them.
- Most consensus node queries are throttled and cost a fee. Since release v0.77, the free `CryptoGetAccountBalance` query (`AccountBalanceQuery` in the SDKs) is gone from mainnet; read balances from a mirror node ([release notes](https://docs.hedera.com/networks/release-notes/services)).

Instead, consensus nodes write every result to a stream. They close a record file every 2 seconds of consensus time (`hedera.recordStream.logPeriod`, [BlockRecordStreamConfig.java#L38-L39](https://github.com/hiero-ledger/hiero-consensus-node/blob/v0.79.4/hedera-node/hedera-config/src/main/java/com/hedera/node/config/data/BlockRecordStreamConfig.java#L38-L39)) and upload it to cloud storage. The mirror node's importer downloads the files, checks the nodes' signatures, and loads them into PostgreSQL. It can also read blocks from a block node (`hiero.mirror.importer.block.sourceType`, [configuration.md#L76](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L76)). The REST, gRPC and web3 APIs all read that database ([docs.hedera.com: Architecture](https://docs.hedera.com/operators/mirror-node/architecture)).

## Lag

Data reaches the mirror node a few seconds after consensus ([docs.hedera.com: Architecture](https://docs.hedera.com/operators/mirror-node/architecture)). On 2026-12-09, the newest testnet block was about 3 seconds old when fetched.

So a read right after you get a receipt can return 404, or a balance from before your transfer. This is normal. Retry with backoff, or trust the receipt for the outcome.

## REST API

Every path starts with `/api/v1`. The full spec is [openapi.yml](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml), and each public mirror node serves a Swagger UI at `/api/v1/docs` ([docs.hedera.com: REST API](https://docs.hedera.com/reference/rest-api)). All endpoints are `GET`, plus two `POST`s that compute without writing anything: `/contracts/call`, and `/network/fees` for a fee estimate.

| Group        | Paths                                                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts     | `/accounts`, `/accounts/{id}`, and under it `/tokens`, `/nfts`, `/rewards`, `/allowances/crypto`, `/allowances/tokens`, `/allowances/nfts`, `/airdrops/pending`, `/airdrops/outstanding` |
| Balances     | `/balances`                                                                                                                                                            |
| Transactions | `/transactions`, `/transactions/{transactionId}`                                                                                                                       |
| Tokens       | `/tokens`, `/tokens/{tokenId}`, `/tokens/{tokenId}/balances`                                                                                                          |
| NFTs         | `/tokens/{tokenId}/nfts`, `/tokens/{tokenId}/nfts/{serialNumber}`, `.../{serialNumber}/transactions`, `/accounts/{id}/nfts`                                           |
| Topics       | `/topics/{topicId}`, `/topics/{topicId}/messages`, `/topics/{topicId}/messages/{sequenceNumber}`, `/topics/messages/{timestamp}`                                       |
| Contracts    | `/contracts`, `/contracts/{id}`, `/contracts/{id}/state`, `/contracts/{id}/results`, `/contracts/results`, `/contracts/results/{transactionIdOrHash}` (and `/actions`, `/opcodes`), `/contracts/results/logs`, `/contracts/call` |
| Network      | `/network/nodes`, `/network/exchangerate`, `/network/fees`, `/network/supply`, `/network/stake`                                                                        |
| Schedules    | `/schedules`, `/schedules/{scheduleId}`                                                                                                                               |
| Blocks       | `/blocks`, `/blocks/{hashOrNumber}`                                                                                                                                    |

Accounts can be given as `0.0.x`, an EVM address or an alias in `/accounts/{id}`. See [Accounts](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/accounts/), [Tokens](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/tokens/) and [Topics](topics.md) for what the fields mean.

## Query parameters

- **Operators.** Filters take `eq:`, `ne:`, `gt:`, `gte:`, `lt:` or `lte:` before the value. No operator means `eq`. Repeat a parameter for a range: `timestamp=gte:A&timestamp=lt:B` ([timestamp pattern](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L5634), [entity ID pattern](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L2916-L2918)). A parameter can be repeated at most 100 times (`hiero.mirror.rest.query.maxRepeatedQueryParameters`, [configuration.md#L616](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L616)).
- **Timestamps** are Unix `seconds.nanoseconds`, such as `1796829305.979121664`. Seconds alone also work ([Timestamp](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L4026-L4030)).
- **`order`** is `asc` or `desc`. The default depends on the endpoint: `/transactions`, `/balances` and `/accounts/{id}` default to `desc`, most others to `asc` ([orderQueryParam](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L5339-L5354)). Always set it.
- **`limit`** defaults to 25 and is capped at 100 (`hiero.mirror.rest.response.limit.default` and `.max`, [configuration.md#L645-L646](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L645-L646)). A larger value isn't an error: it is cut to 100 ([utils.js#L546-L555](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/utils.js#L546-L555)). `/network/nodes` is an exception: default 10, max 25 ([NetworkNodeRequest.java#L32-L33](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest-java/src/main/java/org/hiero/mirror/restjava/dto/NetworkNodeRequest.java#L32-L33)).

```bash
curl -s "https://testnet.mirrornode.hedera.com/api/v1/transactions?account.id=0.0.2&timestamp=gte:1796800000&timestamp=lt:1796829000&order=asc&limit=2"
```

## Pagination

A list response has a `links.next`. It is a path, such as `/api/v1/transactions?account.id=0.0.2&...&timestamp=gt:1796800000.551478585`, or `null` on the last page ([Links](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L3228-L3233)). Prepend the base URL and fetch it.

The next link carries your filters plus a bound after the last row, like `timestamp=gt:...`. So new data arriving between pages doesn't shift what you already read. There is no page number or offset, and no `previous` link.

## Formats

**Transaction IDs.** In HAPI a `TransactionID` is the payer account plus the valid-start timestamp. SDKs print it as `0.0.1234@1796829300.619581878`. The mirror node wants `0.0.1234-1796829300-619581878` in paths ([TransactionIdStr](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L4774-L4777)). The `@` form returns 400.

```bash
curl -s "https://mainnet.mirrornode.hedera.com/api/v1/transactions/0.0.10231006-1796829300-619581878"
```

The response holds a `transactions` **array**. One ID can match several rows: the user transaction (`nonce` 0), child transactions the network created (`nonce` > 0), and a scheduled transaction's execution (`scheduled: true`). Add `?nonce=0&scheduled=false` for just the transaction you submitted, or `?scheduled=true` for a schedule's execution ([nonce](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L5313-L5325)). See [Transactions](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/transactions/).

**Amounts.**

- HBAR amounts are in **tinybars**: 1 HBAR = 100,000,000 tinybars ([docs.hedera.com: Mainnet](https://docs.hedera.com/networks/mainnet)).
- Token amounts are in the token's **smallest unit**. Divide by 10^`decimals`. In `/tokens/{id}`, `decimals` and `total_supply` are strings.
- Some numbers exceed 2^53. Testnet account `0.0.2` held 3,384,368,380,580,766,057 tinybars on 2026-12-09, sent as a bare JSON number. A JavaScript `JSON.parse` silently rounds it. Parse big fields as strings or BigInt.

```bash
curl -s "https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.429274" | jq '{name, decimals, total_supply}'
```

**Encodings.**

- Base64: topic `message`, `memo_base64`, `transaction_hash`, `running_hash`.
- Hex with `0x`: contract `call_result`, `function_parameters`, log `data` and `topics` ([ContractResult](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L2579-L2612)), and EVM addresses.
- Topic messages take `?encoding=utf-8` to come back as text, if the bytes are text.

```bash
curl -s "https://mainnet.mirrornode.hedera.com/api/v1/topics/0.0.368908/messages?limit=1&order=desc" \
  | jq -r '.messages[0].message' | base64 --decode
```

## Balances: current or snapshot

| Endpoint                         | Gives                                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `/accounts/{id}`                 | Current HBAR balance, with the `timestamp` it is as of. With `?timestamp=`, the balance within 15 minutes of that time     |
| `/accounts/{id}/tokens`          | Current token balances of one account                                                                                        |
| `/tokens/{id}/balances`          | Holders of one token                                                                                                         |
| `/balances`                      | Latest balances with no `timestamp`. With `timestamp`, a snapshot. At most 50 token balances per account                    |

Sources: [`/accounts/{id}`](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L34-L41), [`/balances`](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L397-L405).

Historical balances come from snapshots the importer builds at least every 15 minutes (`hiero.mirror.importer.parser.record.historicalBalance.minFrequency`, [configuration.md#L232](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L232)). So a balance "at" a past time is only accurate to that window. The 50-token cap on `/balances` is `hiero.mirror.rest.response.limit.tokenBalance.multipleAccounts` ([configuration.md#L647](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L647)). The spec itself recommends the first three endpoints for current balances.

```bash
curl -s "https://testnet.mirrornode.hedera.com/api/v1/accounts/0.0.2?transactions=false" | jq '.balance'
```

## Topic subscriptions (gRPC)

To get topic messages as they arrive, subscribe over gRPC instead of polling REST. The service is `com.hedera.mirror.api.proto.ConsensusService/subscribeTopic` ([consensus_service.proto](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/protobuf/src/main/proto/com/hedera/mirror/api/proto/consensus_service.proto#L14-L49)):

- `topicID` is required.
- `consensusStartTime` defaults to **now**. Set it to a past time, or 0, to replay history first.
- `consensusEndTime` unset means the stream never ends. `limit` 0 means no limit.
- Each response has the raw `message` bytes (not base64), `consensusTimestamp`, `sequenceNumber`, `runningHash` and `chunkInfo` for messages split into chunks.

SDKs wrap this as `TopicMessageQuery`. The public endpoints are `<network>.mirrornode.hedera.com:443` with TLS ([docs.hedera.com: HCS gRPC API](https://docs.hedera.com/reference/hcs-api)). A self-hosted mirror node listens on port 5600 (`hiero.mirror.grpc.port`, [configuration.md#L451](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L451)). The same gRPC server serves `NetworkService/getNodes`, the address book; see [Networks](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/networks/#consensus-node-addresses).

## Contract calls (web3)

`POST /api/v1/contracts/call` runs EVM code against the mirror node's copy of state and changes nothing. Use it for `view` functions, for gas estimates (`"estimate": true`), and to simulate a call at a past block (`"block"`). Only `to` is required ([openapi.yml#L473-L530](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L473-L530)). The JSON-RPC relay sends `eth_call` and `eth_estimateGas` here.

```bash
# decimals() on testnet USDC, 0.0.429274 as a long-zero EVM address
curl -s -X POST "https://testnet.mirrornode.hedera.com/api/v1/contracts/call" \
  -H "Content-Type: application/json" \
  -d '{"to":"0x0000000000000000000000000000000000068cda","data":"0x313ce567"}'
```

It returns `{"result":"0x…06"}`. The endpoint has its own throttle: 500 requests per second per instance by default (`hiero.mirror.web3.throttle.requestsPerSecond`) and a gas-per-second budget (`hiero.mirror.web3.throttle.gasPerSecond`) ([configuration.md#L793-L800](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L793-L800)).

## Errors

Errors share one shape ([Error](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/rest/api/v1/openapi.yml#L2919-L2943)):

```json
{ "_status": { "messages": [{ "message": "Not found" }] } }
```

`contracts/call` errors can add `detail` and a hex `data` with the revert reason.

| Status | When                                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 400    | A bad parameter. The message names it, such as `Invalid parameter: account.id` or the transaction ID format hint                                             |
| 404    | No such entity, transaction or message, **or not imported yet**                                                                                               |
| 429    | Too many requests. The public nodes limit per IP (see [Networks](https://hiero-hackers.github.io/hiero-enterprise-js/hiero/network/networks/#rate-limits)). A mirror node also limits concurrent `account.balance` filters on `/accounts` and `/balances` (`hiero.mirror.rest.query.maxAccountBalanceConcurrency`, [configuration.md#L613](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/configuration.md?plain=1#L613)) |
| 5xx    | Server or import problems. Retry with backoff                                                                                                                 |

```bash
curl -s "https://mainnet.mirrornode.hedera.com/api/v1/transactions/0.0.10231006@1796829300.619581878"
# {"_status":{"messages":[{"message":"Invalid Transaction id. Please use \"shard.realm.num-sss-nnn\" format where sss are seconds and nnn are nanoseconds"}]}}
```

## Running your own

Clone the repo and run `docker compose up`, or deploy its Helm charts; it needs read access to the network's stream bucket ([installation.md](https://github.com/hiero-ledger/hiero-mirror-node/blob/v0.168.0/docs/installation.md#running-via-docker-compose), [docs.hedera.com: Run your own](https://docs.hedera.com/operators/mirror-node/run-your-own)). For local development, Solo starts one for you.

## Common mistakes

| Mistake                                                         | What goes wrong                                                                      | Fix                                                                                             |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Reading a new transaction or account right after the receipt     | HTTP 404, or a balance from before the transfer                                      | Retry 404s with backoff for a few seconds, or use the receipt                                   |
| Putting `0.0.x@seconds.nanos` in a URL                           | HTTP 400, `Invalid Transaction id`                                                   | Use `0.0.x-seconds-nanos`                                                                        |
| Reading `transactions[0]` from `/transactions/{id}` as "the" transaction | You may get a child or scheduled transaction                                  | Add `nonce=0&scheduled=false`, or check those fields                                            |
| Asking for `limit=1000`                                          | Silently get 100 rows and think that's everything                                     | Follow `links.next` until it is `null`                                                          |
| Leaving `order` to the default                                   | Oldest-first on some endpoints, newest-first on others                               | Always set `order`                                                                              |
| Parsing balances and timestamps as floating-point numbers        | Large tinybar amounts and nanosecond timestamps lose digits                          | Keep timestamps as strings, parse amounts as BigInt                                             |
| Showing raw amounts                                              | Off by 10^8 for HBAR, or 10^decimals for tokens                                      | Divide by the right power of ten                                                                 |
| Showing a topic `message` as text                                | Base64 gibberish                                                                     | Decode it, or ask for `encoding=utf-8`                                                          |
| Using `/balances` for an account's tokens                        | Only 50 tokens per account; past balances may be up to 15 minutes off                | Use `/accounts/{id}/tokens` or `/tokens/{id}/balances`                                          |
| Subscribing to a topic over gRPC without a start time             | Only messages from now on; earlier ones never arrive                                 | Set `consensusStartTime`                                                                        |
| Calling `AccountBalanceQuery` on a consensus node                | Fails since consensus node release v0.77                                             | Read `/api/v1/accounts/{id}`                                                                    |
| Sending heavy traffic to the public mirror node                  | HTTP 429                                                                             | Throttle and cache on your side, or use your own or a commercial mirror node                   |
