import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "./apps/pad-room/vite.config.ts",
      "./packages/drum-machine/vitest.config.ts",
    ],
  },
});
