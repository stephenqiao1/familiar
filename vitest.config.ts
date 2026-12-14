import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const testFiles = ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts", "tracks/*/src/**/*.test.ts"];
const packagesDir = fileURLToPath(new URL("./packages/", import.meta.url));
const tracksDir = fileURLToPath(new URL("./tracks/", import.meta.url));
const appsDir = fileURLToPath(new URL("./apps/", import.meta.url));

export default defineConfig({
  resolve: {
    // Tests run against each package's source, so no build is needed first.
    alias: [
      { find: /^@familiar\/track-(.*)$/, replacement: `${tracksDir}$1/src/index.ts` },
      { find: /^@familiar\/run-bot$/, replacement: `${appsDir}run-bot/src/index.ts` },
      { find: /^@familiar\/(.*)$/, replacement: `${packagesDir}$1/src/index.ts` },
    ],
  },
  test: {
    include: testFiles,
    passWithNoTests: true,
    typecheck: {
      enabled: true,
      include: testFiles,
      tsconfig: "./tsconfig.test.json",
    },
  },
});
