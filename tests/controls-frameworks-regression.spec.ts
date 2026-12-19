import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from './functional';

test.use({ timezoneId: 'America/New_York' });

test.beforeEach(({ baseURL }) => {
  const host = baseURL && new URL(baseURL).hostname;
  test.skip(
    !host || !['localhost', '127.0.0.1', '[::1]'].includes(host),
    'Local synthetic QA only'
  );
});

async function navigate(page: Page, route: string) {
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
  const nav = page.getByRole('navigation', { name: 'Main' });
  const section = nav.getByRole('button', { name: 'Compliance', exact: true });
  if ((await section.getAttribute('aria-expanded')) === 'false') await section.click();
  await nav.locator(`a[href="${route}"]`).click();
  await expect(page).toHaveURL(route);
}

async function open(page: Page, route: string) {
  await page.goto(route);
  const login = page.getByRole('button', { name: 'Dev Login (Skip SSO)' });
  await expect(page.locator('main').or(login)).toBeVisible();
  if (await login.isVisible()) {
    await login.click();
    await page.waitForURL('**/dashboard');
    await expect(page.locator('main')).toBeVisible();
    await navigate(page, route);
  }
}

async function createFramework(page: Page, name: string) {
  await open(page, '/frameworks');
  await page.getByRole('button', { name: 'Create Framework', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#fw-name').fill(name);
  await dialog.locator('#fw-type').fill(name);
  await dialog.locator('#fw-version').fill('1');
  await dialog.getByRole('button', { name: 'Create Framework' }).click();
  await page.getByRole('heading', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
  await expect(page.getByText('Readiness Score', { exact: true })).toBeVisible();
}

async function addRequirement(page: Page, reference: string) {
  await page.getByRole('button', { name: 'Add Requirement', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder(/^e.g., CC/).fill(reference);
  await dialog.getByPlaceholder('Brief title for the requirement').fill(`Review ${reference}`);
  await dialog.getByPlaceholder('What does this requirement entail?').fill('Check QA records.');
  await dialog.getByRole('button', { name: 'Create Requirement' }).click();
  await expect(page.locator('[data-req-id]').filter({ hasText: reference })).toBeVisible();
}

async function identifyControl(page: Page, code: string) {
  await page.locator('#controlId').fill(code);
  await page.locator('#title').fill(`Review ${code}`);
  await page.locator('#description').fill('Synthetic review.');
}

test('control create, atomic edit, reopen, filters and return navigation', async ({ page }) => {
  const code = `QA1-${randomUUID().slice(0, 8)}`;
  await open(page, '/controls');
  const search = page.getByPlaceholder(/^Search controls/);
  await search.fill(code);
  await expect(page.getByText('No controls found')).toBeVisible();
  const add = page.getByRole('button', { name: 'Add Control', exact: true });
  await add.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(search).toHaveValue(code);
  await add.click();
  await identifyControl(page, code);
  await page.getByRole('button', { name: 'Create Control' }).click();
  await expect(page.getByRole('heading', { name: `Review ${code}` })).toBeVisible();
  const main = page.locator('main');
  await main.getByRole('button', { name: 'Not Started', exact: true }).first().click();
  await page.getByRole('option', { name: 'In Progress' }).click();
  await expect(
    main.getByRole('button', { name: 'In Progress', exact: true }).first()
  ).toBeVisible();
  await main.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Description').fill(`Updated ${code}`);
  await dialog.locator('#edit-control-frequency').click();
  await page.getByRole('option', { name: 'Monthly', exact: true }).click();
  await dialog.getByLabel(/Effectiveness Score/).fill('0');
  await dialog.getByLabel('Implementation Notes').fill(`Notes ${code}`);
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(main.getByText(`Updated ${code}`, { exact: true })).toBeVisible();
  await expect(main.getByText(`Notes ${code}`, { exact: true })).toBeVisible();
  await expect(main.getByText(/^monthly$/i).first()).toBeVisible();
  await expect(main.getByText('0%', { exact: true })).toBeVisible();
  const back = main.getByRole('link', { name: 'Back to Controls' });
  await back.click();
  await expect(search).toHaveValue(code);
  const row = main.getByRole('row').filter({ hasText: code });
  await expect(row).toContainText('In Progress');
  await main.getByRole('button', { name: 'All Statuses' }).click();
  await page.getByRole('option', { name: 'Not Started', exact: true }).click();
  await expect(main.getByText('No controls found')).toBeVisible();
  await expect(row).toHaveCount(0);
  await main.getByRole('button', { name: 'Not Started', exact: true }).click();
  await page.getByRole('option', { name: 'In Progress' }).click();
  await expect(page).toHaveURL(/status=in_progress/);
  await expect(row).toHaveCount(1);
  const category = main.getByPlaceholder('All Categories');
  await category.press('ArrowDown');
  await page
    .getByRole('option')
    .filter({ hasNotText: /^access control \(/i })
    .first()
    .click();
  await expect(main.getByText('No controls found')).toBeVisible();
  await expect(row).toHaveCount(0);
  await main.getByRole('button', { name: /^Category:/i }).click();
  await expect(row).toHaveCount(1);
  await category.fill('access control');
  await page
    .getByRole('option', { name: /^access control \(/i })
    .first()
    .click();
  await expect(page).toHaveURL(/category=access_control/);
  await expect(row).toHaveCount(1);
  const filtered = page.url();
  await row.click();
  await page.getByRole('button', { name: 'Open full page' }).click();
  await back.click();
  await expect(page).toHaveURL(filtered);
  await expect(row).toContainText('In Progress');
});

test('framework assignment drafts stay isolated; clearing a due date persists', async ({
  page,
}) => {
  await createFramework(page, `QA1 ${randomUUID().slice(0, 8)}`);
  await addRequirement(page, 'QA1.1');
  await addRequirement(page, 'QA1.2');
  const first = page.locator('[data-req-id]').filter({ hasText: 'QA1.1' });
  const second = page.locator('[data-req-id]').filter({ hasText: 'QA1.2' });
  const edit = page.getByRole('button', { name: 'Edit', exact: true });
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const notes = page.getByLabel('Notes', { exact: true });
  const date = page.getByLabel('Due Date', { exact: true });
  await first.click();
  await edit.click();
  await notes.fill('First only');
  await date.fill('2027-01-14');
  await save.click();
  await expect(page.getByText('Due: 1/14/2027')).toBeVisible();
  await edit.click();
  await notes.fill('Uncommitted draft');
  await second.click();
  await expect(page.getByRole('heading', { name: 'Review QA1.2' })).toBeVisible();
  await edit.click();
  await expect(notes).toHaveValue('');
  await expect(date).toHaveValue('');
  await first.click();
  await edit.click();
  await expect(notes).toHaveValue('First only');
  await date.fill('');
  await notes.fill('');
  await save.click();
  await expect(edit).toBeVisible();
  await expect(page.getByText(/^Due:/)).toHaveCount(0);
  await page.reload();
  await first.click();
  await edit.click();
  await expect(date).toHaveValue('');
  await expect(notes).toHaveValue('');
});

test('only controls explicitly mapped to a framework appear in its filter', async ({ page }) => {
  const code = `QA1-${randomUUID().slice(0, 8)}`;
  const framework = `QA1 ${randomUUID().slice(0, 8)}`;
  await createFramework(page, framework);
  await addRequirement(page, 'QA1.3');
  await navigate(page, '/controls');
  await page.getByRole('button', { name: 'Add Control', exact: true }).click();
  await identifyControl(page, code);
  await page.locator('#status').click();
  await page.getByRole('option', { name: 'Implemented', exact: true }).click();
  await page.locator('#testingFrequency').click();
  await page.getByRole('option', { name: 'Daily', exact: true }).click();
  await page
    .locator('button[aria-pressed]')
    .filter({ hasText: new RegExp(framework, 'i') })
    .click();
  await page
    .getByLabel(`Requirement for ${framework}`)
    .selectOption({ label: 'QA1.3 — Review QA1.3' });
  await page.getByRole('button', { name: 'Create Control' }).click();
  const main = page.locator('main');
  await expect(main.getByText('QA1.3 - Review QA1.3')).toBeVisible();
  await expect(main.getByText(/^daily$/i).first()).toBeVisible();
  await main.getByRole('link', { name: 'Back to Controls' }).click();
  await expect(main.locator('tbody tr').first()).toBeVisible();
  const combo = main.getByPlaceholder('All Frameworks');
  if (await combo.isVisible()) await combo.fill(framework);
  else await main.getByRole('button', { name: 'All Frameworks' }).click();
  await page.getByRole('option', { name: framework, exact: true }).click();
  await expect(page).toHaveURL(/[?&]framework=/);
  await expect(main.locator('tbody tr')).toHaveCount(1);
  const row = main.getByRole('row').filter({ hasText: code });
  await expect(row).toContainText('Implemented');
  await expect(row).toContainText(framework);
  await row.click();
  await page.getByRole('dialog').getByRole('link').filter({ hasText: framework }).click();
  await expect(main.getByRole('heading', { name: 'Review QA1.3' })).toBeVisible();
  await expect(main.getByRole('link').filter({ hasText: code })).toBeVisible();
});

test('phone layouts fit, and catalog preview shows real counts', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  async function fits() {
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(320);
  }
  await open(page, '/framework-library');
  const preview = page.getByRole('button', { name: 'Preview', exact: true }).first();
  await expect(preview).toBeVisible();
  await fits();
  await preview.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/^[1-9]\d* requirements$/)).toBeVisible();
  await expect(dialog.getByText(/^\d+ categories$/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await navigate(page, '/frameworks');
  const card = page.locator('main a[href^="/frameworks/"]').first();
  await expect(card).toBeVisible();
  await fits();
  await card.click();
  await expect(page.getByRole('heading', { name: 'Requirements', exact: true })).toBeVisible();
  await fits();
  await navigate(page, '/reports/mapping-gaps');
  await page.getByRole('tab', { name: /Evidence → Approval/ }).click();
  await fits();
});
