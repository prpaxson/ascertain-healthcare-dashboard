import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: process.env.DEMO_URL ?? "http://127.0.0.1:5173",
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
});
