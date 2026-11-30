# TCK adapter for enterprise-core

A JSON-RPC server that lets the shared [Hiero SDK TCK](https://github.com/hiero-ledger/hiero-sdk-tck) drive `@hiero-hackers/enterprise-core`. Its handlers call core's services instead of the raw SDK, so the TCK checks core's options, validation and errors against the spec. Modelled on the hiero-sdk-js adapter (`tck/` in hiero-ledger/hiero-sdk-js); the key and custom-fee helpers in `utils/` are copied from it.

## What it covers

- Session methods: `setup`, `setOperator`, `reset`, `version`, plus `generateKey`.
- Topic: `createTopic`, `updateTopic`, `deleteTopic`, `submitTopicMessage`, `getTopicInfo`.
- Account: `createAccount`, `updateAccount`, `deleteAccount`, `transferCrypto`, `approveAllowance`, `deleteAllowance`, `getMirrorNodeAccountBalance`.
- Schedule: `createSchedule` (scheduling a two-leg HBAR transfer, `mintToken`, `burnToken` or `createTopic`), `signSchedule`, `deleteSchedule`, `getScheduleInfo`.
- Contract: `createContract`, `updateContract`, `deleteContract`, `executeContract`, `contractCallQuery`, `contractInfoQuery`, `contractByteCodeQuery`, `createEthereumTransaction`.
- File: `createFile`, `updateFile`, `appendFile`, `deleteFile`, `getFileContents`, `getFileInfo`.
- Network: `getTransactionReceipt`, `getAddressBook`.
- Token: `createToken`, `updateToken`, `deleteToken`, `updateTokenFeeSchedule`, `associateToken`, `dissociateToken`, `freezeToken`, `unfreezeToken`, `pauseToken`, `unpauseToken`, `grantTokenKyc`, `revokeTokenKyc`, `mintToken`, `burnToken`, `wipeToken`, `airdropToken`, `claimToken`, `cancelAirdrop`, `rejectToken`, `getTokenInfo`, `getTokenNftInfo`, `getMirrorNodeTokenBalance`.

Requests core can't express (for example an `approved` leg in `airdropToken`, or a schedule `expirationTime`) answer with the TCK's `NOT_IMPLEMENTED` result, so the TCK skips those tests; the adapter logs each one. Methods it doesn't register are skipped too.

## Run it

1. Start a local Solo network with the TCK's default ports (consensus `50211`, mirror REST `5551`, mirror gRPC `5600`, mirror REST Java `8084`).
2. Build core and start the adapter (port `8544`):
   ```sh
   pnpm install && pnpm --filter @hiero-hackers/enterprise-core run build
   MIRROR_NODE_REST_URL=http://127.0.0.1:5551 pnpm --filter @hiero-hackers/tck-adapter start
   ```
3. In a checkout of hiero-sdk-tck (v0.14.0), set `.env` (operator, node and mirror endpoints, `JSON_RPC_SERVER_URL=http://localhost:8544/`) and run a folder:
   ```sh
   npx mocha --require ts-node/register --require tsconfig-paths/register --require src/preflight.ts 'src/tests/topic-service/**/*.ts' --timeout 90000 --exit
   ```

## In CI

`.github/workflows/tck.yml` runs every TCK folder on every pull request that touches more than the mirror package or Markdown, on every push to `main` and on demand, one job per folder: each builds core, starts this adapter and a Solo network on the TCK's default ports, then runs the TCK's own action (`hiero-ledger/hiero-sdk-tck`, pinned to a release commit) on its folder. The job summary has the counts and the mochawesome report is uploaded as `tck-report-<folder>`.

The TCK action fails on any failure, so the job decides with `.github/scripts/check-tck-results.mjs`: it fails on a failure that isn't listed under its folder in [`known-differences.json`](known-differences.json), and on a listed test that no longer fails. The list holds the tests core answers differently on purpose, such as rejecting a zero-amount transfer, each with the reason. Add a test there only for a deliberate difference; fix core for anything else.

## Skipped tests

The adapter answers `notSupported(...)` when core can't express a request, and the TCK skips that test instead of failing it. Each skip is logged in the adapter's output ("In CI" prints it in the last step of the job). These are all the reasons on `main`, by file in [`methods/`](methods); `common.ts` applies to every method that takes `commonTransactionParams`.

`common.ts`

- A custom `transactionId`: the adapter doesn't map it onto core's `payer` and `transactionId` options yet ([#453](https://github.com/hiero-hackers/hiero-enterprise-js/issues/453)).
- A `null` signer key: a cleanup hook sends it when the setup that made the key was skipped, so there is nothing to sign with.

`account.ts`

- `transferCrypto` with approved (allowance) legs, or anything other than one two-leg HBAR or token transfer or one NFT transfer: core's transfer methods build one two-leg transfer and can't send several parties, mixed assets or approved legs ([#382](https://github.com/hiero-hackers/hiero-enterprise-js/issues/382)).
- `approveAllowance` mixing HBAR, token and NFT allowances: core's allowance methods each take one kind.

`token.ts`

- `associateToken` with no tokens or more than one: core associates one token per transaction ([#383](https://github.com/hiero-hackers/hiero-enterprise-js/issues/383)).
- `dissociateToken` with no tokens: core requires at least one token ID, and the TCK expects the network to accept an empty list.
- `createToken` for an NFT with decimals or an initial supply: core's NFT options fix both at 0.
- `getCost` on `getTokenInfo` and `getTokenNftInfo`: core's queries have no cost-only mode.

`airdrop.ts`

- `airdropToken` with approved legs, or beyond one sender and one receiver: same gap as multi-party and approved transfers ([#382](https://github.com/hiero-hackers/hiero-enterprise-js/issues/382)).
- `rejectToken` with several signers: core's reject flow takes a single owner key.

`schedule.ts`

- Scheduling anything but a balanced two-leg HBAR `transferCrypto`, `mintToken`, `burnToken` or `createTopic`: the adapter doesn't map the other transaction types.
- A schedule without a scheduled transaction, with an `expirationTime`, or with `waitForExpiry`: core's schedule options have no such fields.
- `getCost` on `getScheduleInfo`: core's queries have no cost-only mode.

`contract.ts`

- `permanentRemoval` on `deleteContract`: core's delete options don't have it.

`file.ts` and `topic.ts`

- `getCost` on `getFileInfo` and `getTopicInfo`: core's queries have no cost-only mode.

Pull requests [#466](https://github.com/hiero-hackers/hiero-enterprise-js/pull/466) (several tokens in `associateToken`) and [#467](https://github.com/hiero-hackers/hiero-enterprise-js/pull/467) (multi-party and approved `transferCrypto`, custom `transactionId`) remove the skips for those cases once merged; the others stay. Where no issue is linked, none tracks the gap.
