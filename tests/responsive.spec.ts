import { expect, test } from './functional';

test('the first keyboard stop skips the sidebar and toolbar', async ({ page, browserName }) => {
  await page.goto('/dashboard');
  await expect(page.getByRole('main')).toBeVisible();
  // macOS WebKit requires Option+Tab to include links in keyboard navigation.
  const includeLinks = browserName === 'webkit' && process.platform === 'darwin';
  await page.keyboard.press(includeLinks ? 'Alt+Tab' : 'Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test.describe('Narrow-screen navigation', () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test('keyboard can open, dismiss, and navigate the mobile menu', async ({ page }) => {
    await page.goto('/dashboard');
    const trigger = page.getByRole('button', { name: 'Open navigation' });
    const menu = page.getByRole('dialog', { name: 'Navigation' });
    await expect(trigger).toBeVisible();
    await trigger.press('Enter');
    await expect(menu.getByRole('button', { name: 'Close navigation' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    const section = menu.getByRole('button', { name: 'Data', exact: true });
    await section.click();
    await expect(section).toHaveAttribute('aria-expanded', 'true');
    await menu.getByRole('link', { name: 'Policies' }).click();
    await expect(page).toHaveURL(/\/policies$/);
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Policy Center' })).toBeVisible();
  });

  test('notification panel fits the viewport and returns focus on Escape', async ({ page }) => {
    await page.goto('/dashboard');
    const bell = page.getByRole('button', { name: 'Notifications' });
    await bell.click();
    const panel = page.locator('#notification-panel');
    await expect(panel).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(bell).toBeFocused();
  });
});

test('dashboard and policy list share a single statistics read', async ({ page }) => {
  let reads = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/policies/stats') reads++;
  });
  const loaded = page.waitForResponse((r) => r.url().endsWith('/api/policies/stats') && r.ok());
  await page.goto('/dashboard');
  await loaded;
  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.getByRole('button', { name: 'Data', exact: true }).click();
  await nav.getByRole('link', { name: 'Policies' }).click();
  await expect(page.getByRole('heading', { name: 'Policy Center' })).toBeVisible();
  expect(reads).toBe(1);
});
