import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

// The app shows dates in the device's local day; the tests are written for a device in India (ADR-064).
process.env.TZ = "Asia/Kolkata";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    environment: "jsdom",
    globals: true,
    exclude: [...configDefaults.exclude, "e2e/**"],
    maxWorkers: 4,
    // Under full-run load on CI some screen tests need more than the 5 s default (ADR-064 addendum 1).
    testTimeout: 15_000,
    setupFiles: ["./vitest.setup.ts"],
  },
});
