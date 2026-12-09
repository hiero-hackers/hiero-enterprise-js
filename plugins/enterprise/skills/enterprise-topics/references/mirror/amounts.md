<!-- Copied from docs/mirror/amounts.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Amounts and timestamps

## Amounts

Every amount that can grow without limit is a decimal `string`: balances, transfers, fees, allowances, airdrops, staking figures and custom fees. Mainnet balances exceed `Number.MAX_SAFE_INTEGER` (about 90 million ℏ in tinybars), and `JSON.parse` rounds such numbers silently. The client parses responses without that loss, so each string is exactly what the mirror node sent.

```ts
import {
  AccountRepository,
  createMirrorNodeClient,
  tinybarToHbar,
  tinybarToHbarExact,
} from "@hiero-hackers/enterprise-mirror";

const accounts = new AccountRepository(createMirrorNodeClient({ network: "mainnet" }));
const { tinybars } = await accounts.getBalance("0.0.2");

BigInt(tinybars) + 1n; // arithmetic: convert to BigInt first
tinybarToHbarExact(tinybars); // exact, as a string such as "318690858.91081369"
tinybarToHbar(tinybars); // a number for display, approximate above 2^53
```

| Amounts as… | Exact above 2^53  | `JSON.stringify`, logs | Arithmetic         |
| ----------- | ----------------- | ---------------------- | ------------------ |
| `number`    | ✗ rounds silently | ✓                      | ✓ but wrong        |
| `BigInt`    | ✓                 | ✗ throws               | ✓                  |
| `string`    | ✓                 | ✓                      | `BigInt(x)` first  |

Keep amounts as strings, do arithmetic in `BigInt`, and convert to a `number` only to display. Fields the protocol keeps small stay `number`: gas, counters, and NFT serial numbers.

## Units

Tokens count in their smallest unit, with the token's `decimals` (from `tokenRepository.findById`, or on each token balance).

| Function                              | Returns                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------- |
| `hbarToTinybar(2.5)`                  | `"250000000"`, exact                                                       |
| `parseUnits(2.5, 6)`                  | `"2500000"`, exact: 2.5 of a 6-decimal token                               |
| `tinybarToHbarExact("250000000")`     | `"2.5"`, exact                                                             |
| `formatUnitsExact("2500000", 6)`      | `"2.5"`, exact; the inverse of `parseUnits`                                |
| `tinybarToHbar`, `formatUnits`        | A `number`, for display; approximate above 2^53 smallest units             |

## Timestamps

Mirror node timestamps are consensus timestamps: `"seconds.nanoseconds"` strings, such as `"1700000000.000000000"`.

```ts
import {
  createMirrorNodeClient,
  fromConsensusTimestamp,
  timestampRange,
  toConsensusTimestamp,
  TransactionRepository,
} from "@hiero-hackers/enterprise-mirror";

const transactions = new TransactionRepository(
  createMirrorNodeClient({ network: "mainnet" }),
);

const since = toConsensusTimestamp(new Date("2026-01-01")); // "1767225600.000000000"
const today = await transactions.find({
  transactionType: "CRYPTOTRANSFER",
  timestamp: timestampRange({ from: Date.now() - 86_400_000, to: Date.now() }),
});

console.log(since, today.data.map((t) => fromConsensusTimestamp(t.consensusTimestamp)));
```

## Topic messages

A topic message's `message` is base64. Decode it to text in any runtime:

```ts
import {
  createMirrorNodeClient,
  TopicRepository,
} from "@hiero-hackers/enterprise-mirror";

const topics = new TopicRepository(createMirrorNodeClient({ network: "testnet" }));
const page = await topics.findByTopicId("0.0.9556071", { limit: 10 });

for (const { sequenceNumber, message } of page.data) {
  const bytes = Uint8Array.from(atob(message), (char) => char.charCodeAt(0));
  console.log(sequenceNumber, new TextDecoder().decode(bytes));
}
```

On Node.js, `Buffer.from(message, "base64").toString("utf8")` does the same. Token and NFT `metadata` is base64 too.
