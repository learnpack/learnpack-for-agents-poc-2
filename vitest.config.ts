import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Builds the registry from content/ once for every test file (cached between runs).
    globalSetup: ["test/global-setup.ts"],
    // imports/ holds content sources (other repositories' files), never tests of this one.
    exclude: [...configDefaults.exclude, "imports/**"],
    // The first test of a file reads and validates the whole registry (~2,500 files, a few seconds on Windows).
    testTimeout: 30_000,
    // Same reason for hooks: a file whose beforeAll loads every program reads the whole registry there, and with every
    // file running in parallel that can take longer than vitest's default 10 s.
    hookTimeout: 30_000,
  },
});
