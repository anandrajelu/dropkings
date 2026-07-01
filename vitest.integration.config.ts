import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: "server-only", replacement: `${root}test/stubs/empty.ts` },
      { find: "next/cache", replacement: `${root}test/stubs/next-cache.ts` },
      {
        find: "@/lib/auth/session",
        replacement: `${root}test/stubs/auth.ts`,
      },
      { find: /^@\//, replacement: root },
    ],
  },
  test: {
    include: ["lib/**/*.itest.ts"],
    environment: "node",
    globals: true,
    fileParallelism: false,
    hookTimeout: 30000,
    testTimeout: 30000,
  },
});
