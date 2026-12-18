import { setTimeout as delay } from 'node:timers/promises';
import { expect, test as base } from '@playwright/test';

export { expect, type ConsoleMessage, type Page } from '@playwright/test';

// Each fresh browser context repeats the same demo user's shell requests.
// Share the 100/minute budget across workers, reserving capacity for reloads
// and in-test navigation. Never intercept requests or retry a failing assertion.
let nextPageAt = 0;
export const test = base.extend({
  page: async ({ page }, use, info) => {
    const remaining = nextPageAt - performance.now();
    if (remaining > 0) await delay(remaining);
    nextPageAt = performance.now() + (60_000 / 80) * info.config.workers;
    const throttled: string[] = [];
    page.on('response', (response) => {
      if (response.status() === 429) throttled.push(new URL(response.url()).pathname);
    });
    await use(page);
    expect(throttled, 'Unexpected HTTP 429 responses').toEqual([]);
  },
});
