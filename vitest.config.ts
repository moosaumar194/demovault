import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  resolve: {
    // Mirrors the `@/*` alias in tsconfig.json.
    alias: { "@": resolve(__dirname, ".") },
  },
  test: {
    // Node, not jsdom: everything under test here is server-side billing logic.
    environment: "node",
    include: ["lib/**/*.test.ts"],
  },
});
