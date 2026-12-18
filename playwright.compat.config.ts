import { defineConfig, devices } from '@playwright/test';
import config from './playwright.config';

// Opt in with `playwright test --config=playwright.compat.config.ts` after
// installing Firefox and WebKit. Keep the Chromium-only CI job independent.
export default defineConfig({
  ...config,
  workers: 2,
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    ...(['Desktop Firefox', 'Desktop Safari'] as const).map((device) => ({
      name: devices[device].defaultBrowserType,
      dependencies: ['setup'],
      testMatch: /(?:responsive|smoke|theme|framework-library|workflows)\.spec\.ts/,
      use: {
        ...devices[device],
        storageState: 'tests/.auth/user.json',
      },
    })),
  ],
});
