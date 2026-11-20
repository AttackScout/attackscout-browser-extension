import { defineConfig } from "vitest/config";

// Tests hors ligne : faux `chrome`, faux `fetch`, DOM happy-dom. Couverture
// exigée à 100 % sur le code livré (src) et sur les scripts de construction.
export default defineConfig({
  test: {
    environment: "happy-dom",
    include: ["test/**/*.test.js"],
    restoreMocks: true,
    testTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.js", "scripts/lib/**/*.mjs"],
      reporter: ["text", "json-summary"],
      thresholds: { lines: 100, statements: 100, functions: 100, branches: 100 },
    },
  },
});
