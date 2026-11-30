import { defineConfig } from "vite";

export default defineConfig({
    build: {
        // The bundle is about 2 MB: bundlers can't drop unused SDK classes
        // yet (hiero-ledger/hiero-sdk-js#4630).
        chunkSizeWarningLimit: 2500,
    },
});
