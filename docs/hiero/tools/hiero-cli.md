# Hiero CLI

The [Hiero CLI](https://github.com/hiero-ledger/hiero-cli) (`hcli`) creates accounts, transfers HBAR, manages tokens, NFTs, topics, contracts and scheduled transactions from the command line, on mainnet, testnet, previewnet or a local network.

```bash
npm install -g @hiero-ledger/hiero-cli
hcli network use --global testnet
hcli network set-operator --operator <accountId>:<privateKey>
```

The `hiero` plugin ships the CLI project's own `hiero-cli` skill, copied unchanged from the release tag in [`vendor.json`](https://github.com/hiero-hackers/hiero-enterprise-js/blob/main/plugins/hiero/vendor.json), so an agent knows every `hcli` command and flag for the release you install. The CLI's [README](https://github.com/hiero-ledger/hiero-cli#readme) and each plugin's README are the full reference.

When to use it:

- One-off tasks: create a test account, fund it, create a token or topic, check a balance.
- Scripts and CI steps that set up state before tests run.

For anything an application does repeatedly, use an SDK instead. The concepts behind each command, such as [keys](../network/keys-and-signing.md), [associations](../network/tokens.md) and [fees](../network/fees.md), are the same either way.
