import { defineConfig, configDefaults } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["dotenv/config"],
    // Don't discover the copies of test files inside the Next build output.
    exclude: [...configDefaults.exclude, "**/.next/**"],
    // Integration tests share one Postgres connection; run serially.
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
    },
  },
});
