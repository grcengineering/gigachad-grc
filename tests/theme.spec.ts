import { expect, test } from './functional';

test.describe('theme preferences', () => {
  test('applies and persists dark mode from Settings', async ({ page }) => {
    await page.goto('/settings');
    await page.evaluate(() => localStorage.setItem('theme', 'system'));
    await page.reload();
    await page.getByRole('button', { name: 'Appearance' }).click();

    const theme = page.getByRole('button', { name: 'Theme', exact: true });
    await expect(theme).toHaveText('System');
    await theme.click();
    await page.getByRole('option', { name: 'Dark' }).click();

    await expect(theme).toHaveText('Dark');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');

    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: 'Appearance' }).click();
    await expect(theme).toHaveText('Dark');
  });

  test('system mode follows the browser color scheme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => localStorage.setItem('theme', 'system'));
    await page.goto('/settings');

    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveClass(/light/);
  });
});
