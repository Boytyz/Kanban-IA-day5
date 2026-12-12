import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// The tests run against the real backend serving the built frontend,
// on its own port and with a database that is recreated for every run.
const port = 8010;
const baseURL = `http://127.0.0.1:${port}`;
const resetDatabase = `node -e "require('fs').rmSync(process.env.DB_PATH, { force: true })"`;

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  workers: 1,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `${resetDatabase} && npm run build && uv run --directory ../backend uvicorn app.main:create_app --factory --port ${port}`,
    url: `${baseURL}/api/health`,
    env: {
      DB_PATH: path.join(os.tmpdir(), "pm-e2e.db"),
      STATIC_DIR: path.resolve(__dirname, "out"),
    },
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
