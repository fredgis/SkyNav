import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    setupFiles: ["./test/setup.ts"],
    testTimeout: 10000,
    include: ["src/**/*.test.ts"],
  },
});
