import type { Locator } from '@playwright/test';
import { expect, test, type Page } from './functional';

test.beforeEach(({ baseURL }) => {
  if (!baseURL || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(baseURL).hostname)) {
    throw new Error('Shell regressions require a local synthetic environment');
  }
});

// Locator.press() forces focus, which can hide unreachable controls. Use actual
// Tab stops (Option+Tab includes links in macOS WebKit) and check focus first.
function tab(page: Page, reverse = false) {
  const option =
    page.context().browser()?.browserType().name() === 'webkit' && process.platform === 'darwin';
  return page.keyboard.press(`${option ? 'Alt+' : ''}${reverse ? 'Shift+' : ''}Tab`);
}

async function tabTo(page: Page, target: Locator, maxSteps: number) {
  await expect(target).toBeVisible();
  for (let i = 0; i < maxSteps; i++) {
    await tab(page);
    if (await target.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(target).toBeFocused();
}

async function skipSidebar(page: Page) {
  await tabTo(page, page.getByRole('link', { name: 'Skip to main content' }), 1);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
}

async function visit(page: Page, path: string) {
  await page.goto(path);
  // An isolated local dev origin may have no session from the setup project.
  const login = page.getByRole('button', { name: 'Dev Login (Skip SSO)' });
  const main = page.getByRole('main');
  await expect(main.or(login)).toBeVisible();
  if (await login.isVisible()) {
    await tabTo(page, login, 4);
    await page.keyboard.press('Enter');
    await expect(main).toBeVisible();
    await page.goto(path);
  }
  await expect(main).toBeVisible();
}

test('dashboard metrics are keyboard links with the correct destinations', async ({ page }) => {
  await visit(page, '/dashboard');
  const main = page.getByRole('main');
  const metrics = [
    [/Compliance Score/i, '/frameworks'],
    [/Controls Implemented/i, '/controls'],
    [/Policies Published/i, '/policies'],
    [/Evidence Items/i, '/evidence'],
  ] as const;
  await expect(main.getByRole('link', { name: metrics[0][0] })).toBeVisible();
  await skipSidebar(page);
  for (const [name, href] of metrics) {
    await tab(page);
    const link = main.getByRole('link', { name });
    await expect(link).toBeFocused();
    await expect(link).toHaveAttribute('href', href);
  }
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/evidence$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard#main-content$/);
});

test('the active modal keeps focus and its draft until dismissed', async ({ page }) => {
  await visit(page, '/dashboards');
  const trigger = page.getByRole('button', { name: 'Create dashboard' }).first();
  await skipSidebar(page);
  await tabTo(page, trigger, 1);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Create dashboard' });
  const close = dialog.getByRole('button', { name: 'Close', exact: true });
  await expect(close).toBeFocused();
  const name = dialog.getByLabel('Name');
  await tabTo(page, name, 1);
  await page.keyboard.type('QA unsaved draft');
  await page.keyboard.press('ControlOrMeta+k');
  await expect(name).toBeFocused();
  await expect(page.locator('[cmdk-input]')).toHaveCount(0);
  await tab(page, true);
  await expect(close).toBeFocused();
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(name).toHaveValue('QA unsaved draft');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await expect(palette.getByRole('combobox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(palette).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('command palette finds shell destinations and remembers recent navigation', async ({
  page,
}) => {
  await visit(page, '/dashboard');
  const trigger = page.getByRole('button', { name: 'Open command palette' });
  const dialog = page.getByRole('dialog', { name: 'Command palette' });
  for (const [label, path] of [
    ['Help Center', '/help'],
    ['Employees', '/people'],
    ['My Training', '/people/training'],
    ['Custom Dashboards', '/dashboards'],
  ]) {
    await expect(trigger).toBeVisible();
    await page.keyboard.press('ControlOrMeta+k');
    const input = dialog.getByRole('combobox');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
    await page.keyboard.type(label);
    await expect(dialog.getByRole('option', { selected: true })).toContainText(label);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(dialog).toHaveCount(0);
  }
  await page.reload();
  await trigger.click();
  await expect(dialog.getByRole('option').first()).toHaveText('Custom Dashboards');
});

test('People Back, Forward and reload keep the search input and chip aligned', async ({ page }) => {
  await visit(page, '/people');
  const term = 'QARegressionNoSuchEmployee';
  const input = page.getByRole('textbox', { name: 'Search employees by name or email' });
  const chip = page.getByRole('button', { name: `Search: ${term}` });
  await skipSidebar(page);
  await tabTo(page, input, 1);
  const response = page.waitForResponse((res) => {
    const url = new URL(res.url());
    return url.pathname === '/api/employee-compliance' && url.searchParams.get('search') === term;
  });
  await page.keyboard.type(term);
  expect((await response).ok()).toBe(true);
  await expect(page.getByText('No employees found', { exact: true })).toBeVisible();
  await tabTo(page, page.getByRole('button', { name: 'Clear all' }), 6);
  await page.keyboard.press('Enter');
  await expect(input).toHaveValue('');
  await page.goBack();
  await expect(page).toHaveURL((url) => url.searchParams.get('search') === term);
  await expect(input).toHaveValue(term);
  await expect(chip).toBeVisible();
  await page.goForward();
  await expect(input).toHaveValue('');
  await expect(chip).toHaveCount(0);
  await page.goBack();
  await page.reload();
  await expect(input).toHaveValue(term);
  await expect(chip).toBeVisible();
});

test('Help starts at the article title, reflows and restores the search', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await visit(page, '/help');
  const guide = page.getByRole('link', { name: 'Awareness Training', exact: true });
  await guide.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await guide.click();
  await expect(page.getByRole('heading', { name: 'Training Programs' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 820, height: 1024 });
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumbs.locator('a[href="/help/employee-compliance"]')).toHaveCount(0);
  await crumbs.getByRole('link', { name: 'Help Center' }).click();
  const input = page.getByRole('textbox', { name: 'Search help' });
  await tabTo(page, input, 12);
  await page.keyboard.type('Awareness Training');
  await expect(input).toHaveValue('Awareness Training');
  await expect(page).toHaveURL((url) => url.searchParams.get('search') === 'Awareness Training');
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(1);
  await tabTo(page, guide, 1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/help\/employee-compliance\/training$/);
  await page.goBack();
  await expect(input).toHaveValue('Awareness Training');
  await guide.click();
  await page.getByRole('link', { name: 'Back to Help Center' }).click();
  await expect(input).toHaveValue('Awareness Training');
});

test('tablet navigation has one current page and no dead Tools crumb', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await visit(page, '/tools/awareness');
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumbs.getByText('Tools')).toBeVisible();
  await expect(crumbs.locator('a[href="/tools"]')).toHaveCount(0);
  await skipSidebar(page);
  await tabTo(page, page.getByRole('main').getByRole('link', { name: 'My training' }), 1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/people\/training$/);
  await expect(page.getByText('Your progress', { exact: true })).toBeVisible();
  await tabTo(page, page.getByRole('button', { name: 'Open navigation' }), 8);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Close navigation' })).toBeFocused();
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Employees' })).toBeVisible();
  await expect(nav.locator('[aria-current="page"]')).toHaveText(['My Training']);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused();
});

test('profile labels describe the disabled fields and account is a single link', async ({
  page,
}) => {
  await visit(page, '/settings');
  const main = page.getByRole('main');
  for (const name of ['Full Name', 'Email', 'Role', 'Organization']) {
    await expect(main.getByRole('textbox', { name, exact: true })).toBeDisabled();
  }
  await expect(main.locator('a button')).toHaveCount(0);
  await skipSidebar(page);
  await tabTo(page, main.getByRole('link', { name: 'Manage Account' }), 8);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/account$/);
  await page.goBack();
  await expect(main.getByRole('heading', { name: 'Profile Settings' })).toBeVisible();
});

test('narrow keyboard drawer contains focus, follows links and closes at desktop width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await visit(page, '/dashboard');
  const open = page.getByRole('button', { name: 'Open navigation' });
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  const close = drawer.getByRole('button', { name: 'Close navigation' });
  await tabTo(page, open, 2);
  await page.keyboard.press('Space');
  await expect(close).toBeFocused();
  await tab(page, true);
  await expect(drawer.getByRole('button', { name: 'Sign out' })).toBeFocused();
  await tabTo(page, close, 1);
  const people = drawer.getByRole('button', { name: 'People', exact: true });
  await tabTo(page, people, 14);
  await page.keyboard.press('Space');
  await expect(people).toHaveAttribute('aria-expanded', 'true');
  await tabTo(page, drawer.getByRole('link', { name: 'Employees' }), 1);
  await tabTo(page, drawer.getByRole('link', { name: 'My Training' }), 1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/people\/training$/);
  await expect(page.getByText('Your progress', { exact: true })).toBeVisible();
  await expect(drawer).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(close).toBeFocused();
  await page.setViewportSize({ width: 1100, height: 740 });
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await page.setViewportSize({ width: 640, height: 400 });
  await expect(open).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await expect(palette.getByRole('combobox')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(palette.getByRole('option', { selected: true })).toContainText('Controls');
  await page.keyboard.press('Escape');
  await expect(palette).toHaveCount(0);
});
