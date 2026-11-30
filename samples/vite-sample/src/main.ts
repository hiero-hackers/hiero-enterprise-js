import { PrivateKey } from "@hiero-ledger/sdk";
import { AccountService, HieroContext } from "@hiero-hackers/enterprise-core";
import {
    AccountRepository,
    createMirrorNodeClient,
    tinybarToHbarExact,
} from "@hiero-hackers/enterprise-mirror";

// Browsers have no process.env: Vite inlines the VITE_* variables at build
// time, and the config is passed explicitly.
const env = import.meta.env;
const network: string = env.VITE_HIERO_NETWORK || "testnet";
const mirrorNodeUrl: string | undefined =
    env.VITE_HIERO_MIRROR_NODE_URL || undefined;
// Custom networks only, e.g. {"localhost:8080":"0.0.3"}
const nodes: string | undefined = env.VITE_HIERO_NETWORK_NODES;
const networkNodes = nodes ? JSON.parse(nodes) : undefined;

// Reads need no account or key.
const accounts = new AccountRepository(
    createMirrorNodeClient({ network, mirrorNodeUrl }),
);

async function getBalance(accountId: string): Promise<string> {
    const account = await accounts.findByAccountId(accountId);

    return `${account.accountId} holds ${tinybarToHbarExact(account.balance)} ℏ`;
}

// Stand-in for a wallet: signs with a key pasted into the page at runtime,
// so no key is bundled. A real app gets the public key and a sign function
// from a wallet, KMS or backend, and never sees the private key.
function pastedKeyWallet(derKey: string) {
    const key = PrivateKey.fromStringDer(derKey);

    return {
        publicKey: key.publicKey,
        sign: (message: Uint8Array) => Promise.resolve(key.sign(message)),
    };
}

async function sendHbar(
    privateKey: string,
    to: string,
    amount: number,
): Promise<string> {
    const wallet = pastedKeyWallet(privateKey);
    const context = new HieroContext({
        network,
        networkNodes,
        mirrorNodeUrl,
        operatorId: env.VITE_HIERO_OPERATOR_ID,
        operatorPublicKey: wallet.publicKey,
        operatorSigner: wallet.sign,
    });

    try {
        const accountService = new AccountService(context);
        const { status, transactionId } = await accountService.transferHbar(
            to,
            amount,
            context.operatorAccountId,
        );

        return `${status}: ${transactionId}`;
    } finally {
        context.close();
    }
}

// Run a form's action and show its result or error.
function onSubmit(id: string, action: (form: FormData) => Promise<string>) {
    const form = document.getElementById(id) as HTMLFormElement;
    const output = document.getElementById("output")!;

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        output.textContent = "…";
        action(new FormData(form))
            .then((result) => (output.textContent = result))
            .catch((error: unknown) => (output.textContent = String(error)));
    });
}

onSubmit("balance", (form) => getBalance(String(form.get("accountId"))));
onSubmit("transfer", (form) =>
    sendHbar(
        String(form.get("privateKey")),
        String(form.get("to")),
        Number(form.get("amount")),
    ),
);
