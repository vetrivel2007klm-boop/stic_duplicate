import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./", import.meta.url).pathname,
      // Server modules import this guard; it only matters inside Next.js.
      "server-only": new URL("./lib/tokens/test-stubs/server-only.ts", import.meta.url).pathname,
    },
  },
  test: { environment: "node", include: ["lib/**/*.test.ts"] },
});
