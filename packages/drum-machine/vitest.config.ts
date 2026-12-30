import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "drum-machine",
    environment: "jsdom",
    clearMocks: true,
  },
});
