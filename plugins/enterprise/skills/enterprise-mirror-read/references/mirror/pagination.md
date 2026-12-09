<!-- Copied from docs/mirror/pagination.md by scripts/sync-skill-docs.mjs: edit that file, then run the script. -->

# Pagination

Every list method returns a `Page<T>`: its `data`, and a `next()` that fetches the following page, or `null` on the last one. Every list method takes `{ limit, order }`; the mirror node caps `limit`, usually at 100.

```ts
import {
  collectAll,
  createMirrorNodeClient,
  createMirrorRepositories,
  paginate,
} from "@hiero-hackers/enterprise-mirror";

const mirror = createMirrorNodeClient({ network: "mainnet" });
const { nftRepository, topicRepository, transactionRepository } =
  createMirrorRepositories(mirror);

// Everything, capped so a huge result can't exhaust memory
const nfts = await collectAll(await nftRepository.findByOwner("0.0.10856105"), {
  maxItems: 10_000,
});

// One page at a time, stopping when you have enough
let pages = 0;
for await (const messages of paginate(await topicRepository.findByTopicId("0.0.368908"))) {
  console.log(messages.map((message) => message.sequenceNumber));
  if (++pages === 3) {
    break;
  }
}

// Or by hand
let page = await transactionRepository.findByAccount("0.0.10856105", { limit: 100 });
for (let i = 1; i < 5 && page.next; i++) {
  page = await page.next();
}

console.log(nfts.length);
```

- `collectAll(page, { maxItems, maxPages })` gathers every item from that page on. Leave both caps out to fetch everything, only when the result is known to be small.
- `paginate(page)` yields each page's items as an array.
- Snapshot endpoints, such as `accountRepository.listBalances` and `tokenRepository.findHolders`, also give the moment their figures describe as `page.timestamp`.

## Previous pages

The mirror node links forward only, so a `Page` can't go back. `KeysetPaginator` can, for a table with "previous" and "next" buttons: it fetches the previous page by querying before the current first row in reverse order. Give it the item type, a `load` function and a `keyOf` that returns the field you page by:

```ts
import {
  createMirrorNodeClient,
  KeysetPaginator,
  type TransactionInfo,
  TransactionRepository,
} from "@hiero-hackers/enterprise-mirror";

const transactions = new TransactionRepository(
  createMirrorNodeClient({ network: "mainnet" }),
);

const pager = new KeysetPaginator<TransactionInfo>({
  order: "desc",
  limit: 25,
  keyOf: (transaction) => transaction.consensusTimestamp,
  load: (bound, order, limit) =>
    transactions
      .findByAccount("0.0.10856105", {
        order,
        limit,
        timestamp: bound ? { [bound.operator]: bound.key } : undefined,
      })
      .then((page) => page.data),
});

const newest = await pager.first();
const older = await pager.next(); // null when there is no next page
const back = await pager.previous();

console.log(newest.length, older?.length, back?.length, pager.hasPrevious);
```

`hasNext` and `hasPrevious` say which buttons to enable. `first`, `next` and `previous` share one window, so await each call before making the next.
