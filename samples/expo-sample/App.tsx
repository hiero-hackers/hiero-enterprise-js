import { useState } from "react";
import { Button, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { PrivateKey } from "@hiero-ledger/sdk";
import { AccountService, HieroContext } from "@hiero-hackers/enterprise-core";
import {
    AccountRepository,
    createMirrorNodeClient,
    tinybarToHbarExact,
} from "@hiero-hackers/enterprise-mirror";

// Expo inlines the EXPO_PUBLIC_* variables at build time, and the config is
// passed explicitly: core reads no environment outside Node.js.
const network = process.env.EXPO_PUBLIC_HIERO_NETWORK || "testnet";
const operatorId = process.env.EXPO_PUBLIC_HIERO_OPERATOR_ID ?? "";
const mirrorNodeUrl =
    process.env.EXPO_PUBLIC_HIERO_MIRROR_NODE_URL || undefined;
// Custom networks only, e.g. {"localhost:8080":"0.0.3"}
const nodes = process.env.EXPO_PUBLIC_HIERO_NETWORK_NODES;
const networkNodes = nodes ? JSON.parse(nodes) : undefined;

// Reads need no account or key.
const accounts = new AccountRepository(
    createMirrorNodeClient({ network, mirrorNodeUrl }),
);

async function getBalance(accountId: string): Promise<string> {
    const account = await accounts.findByAccountId(accountId);

    return `${account.accountId} holds ${tinybarToHbarExact(account.balance)} ℏ`;
}

// Stand-in for a wallet: signs with a key pasted into the app at runtime,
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
        operatorId,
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

export default function App() {
    const [accountId, setAccountId] = useState("");
    const [privateKey, setPrivateKey] = useState("");
    const [to, setTo] = useState("");
    const [amount, setAmount] = useState("1");
    const [output, setOutput] = useState("");

    // Run an action and show its result or error.
    function run(action: () => Promise<string>) {
        setOutput("…");
        action()
            .then(setOutput)
            .catch((error: unknown) => setOutput(String(error)));
    }

    return (
        <ScrollView contentContainerStyle={styles.container}>
            <Text style={styles.heading}>Balance, from the mirror node</Text>
            <TextInput
                style={styles.input}
                placeholder="Account ID, e.g. 0.0.98"
                autoCapitalize="none"
                value={accountId}
                onChangeText={setAccountId}
            />
            <Button
                title="Get balance"
                onPress={() => run(() => getBalance(accountId))}
            />

            <Text style={styles.heading}>Send HBAR, signed by a wallet</Text>
            <TextInput
                style={styles.input}
                placeholder="Operator private key (DER), stands in for a wallet"
                autoCapitalize="none"
                secureTextEntry
                value={privateKey}
                onChangeText={setPrivateKey}
            />
            <TextInput
                style={styles.input}
                placeholder="Recipient, e.g. 0.0.98"
                autoCapitalize="none"
                value={to}
                onChangeText={setTo}
            />
            <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
            />
            <Button
                title="Send ℏ"
                onPress={() =>
                    run(() => sendHbar(privateKey, to, Number(amount)))
                }
            />

            <Text selectable>{output}</Text>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { gap: 8, padding: 24, paddingTop: 64 },
    heading: { fontSize: 18, fontWeight: "600", marginTop: 16 },
    input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 4, padding: 8 },
});
