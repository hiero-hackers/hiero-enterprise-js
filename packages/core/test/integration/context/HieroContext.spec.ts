import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { KeyList } from "@hiero-ledger/sdk";
import { FileInfoQuery, PrivateKey } from "@hiero-ledger/sdk";
import { resolveConfigFromEnv } from "../../../src/config/index.js";
import { HieroContext } from "../../../src/context/index.js";
import { FileService } from "../../../src/services/index.js";

describe("HieroContext [Integration]", () => {
    describe("operatorSigner", () => {
        let context: HieroContext;
        let operatorKey: PrivateKey;
        const signer = vi.fn((message: Uint8Array) =>
            Promise.resolve(operatorKey.sign(message)),
        );

        beforeAll(() => {
            const env = resolveConfigFromEnv();
            const parse = {
                der: (key: string) => PrivateKey.fromStringDer(key),
                ed25519: (key: string) => PrivateKey.fromStringED25519(key),
                ecdsa: (key: string) => PrivateKey.fromStringECDSA(key),
            }[env.operatorKeyType as "der" | "ed25519" | "ecdsa"];
            operatorKey = parse(env.operatorKey!);

            // The env operator, signing through a callback instead of a key.
            context = new HieroContext({
                ...env,
                operatorKey: undefined,
                operatorKeyType: undefined,
                operatorPublicKey: operatorKey.publicKey,
                operatorSigner: signer,
            });
        });

        afterAll(() => {
            context?.close();
        });

        it("pays for and signs a transaction through the signer", async () => {
            // The file's default key is the operator public key, so the
            // signer signs as both payer and file key.
            const { fileId } = await new FileService(context).createFile({
                contents: "signed through operatorSigner",
            });

            expect(signer).toHaveBeenCalled();

            const info = await new FileInfoQuery()
                .setFileId(fileId)
                .execute(context.client);
            const keys = info.keys as KeyList;
            expect(keys.toArray().map((key) => key.toString())).toEqual([
                operatorKey.publicKey.toString(),
            ]);
        });
    });
});
