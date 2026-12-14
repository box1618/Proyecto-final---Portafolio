const { defineConfig } = require("@playwright/test");

const frontendUrl = process.env.E2E_FRONTEND_URL || "http://127.0.0.1:5500";

module.exports = defineConfig({
  testDir: "./frontend/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: frontendUrl,
    browserName: "chromium",
    headless: true
  },
  webServer: {
    command: "node backend/tests/e2e-server.js",
    url: frontendUrl,
    reuseExistingServer: false,
    timeout: 180000
  }
});
