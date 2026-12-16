import { defineConfig } from "@playwright/test";

const supplied = process.env.LOANWISE_E2E_URL;
if (!supplied || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(supplied).hostname)) {
  throw new Error("Set LOANWISE_E2E_URL to the local LoanWise instance connected to a disposable seeded database.");
}

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 300_000,
  workers: 1,
  use: {
    baseURL: supplied,
    actionTimeout: 30_000,
    launchOptions: process.env.LOANWISE_E2E_CHROME ? { executablePath: process.env.LOANWISE_E2E_CHROME } : undefined,
  },
});
