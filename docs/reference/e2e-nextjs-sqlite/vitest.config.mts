import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: {
    // Run tests in a non-UTC zone so UTC-vs-local date bugs fail here and in CI (which runs in UTC).
    env: { TZ: "America/New_York" },
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules", ".next", ".claude", "e2e"],
  },
});
