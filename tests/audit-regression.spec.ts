import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Locator } from '@playwright/test';
import { expect, test, type Page } from './functional';

test.use({ timezoneId: 'America/New_York', locale: 'en-US' });
test.describe.configure({ mode: 'default' });

test.beforeEach(({ baseURL }) => {
  const target = baseURL && new URL(baseURL);
  test.skip(
    !target || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname),
    'Synthetic audit writes are restricted to local test stacks'
  );
});

async function select(page: Page, trigger: Locator, choice: string | RegExp) {
  await trigger.click();
  await page.getByRole('option', { name: choice, exact: typeof choice === 'string' }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

async function openAudits(page: Page, path: '/audits' | '/audits/new') {
  await page.goto(path);
  const login = page.getByRole('button', { name: /Dev Login/ });
  await expect(page.getByRole('main').or(login)).toBeVisible();
  if (await login.isVisible()) {
    await login.click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await visit(page, '/audits');
    if (path === '/audits/new') await page.getByRole('link', { name: 'New Audit' }).first().click();
  }
}

async function visit(page: Page, path: string) {
  const section = path === '/calendar' ? 'Compliance' : 'Audit';
  const nav = page
    .locator('nav:visible')
    .filter({ has: page.getByRole('button', { name: section, exact: true }) });
  const link = nav.locator(`a[href="${path}"]`);
  if (!(await link.isVisible()))
    await nav.getByRole('button', { name: section, exact: true }).click();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
}

async function createAudit(page: Page, name: string, type: string, start: string, end: string) {
  await openAudits(page, '/audits/new');
  await select(page, page.getByLabel(/^Audit Type/), type);
  await page.getByLabel(/^Audit Name/).fill(name);
  await page.getByLabel('Framework').fill(name + ' framework');
  await page.getByLabel('Lead Auditor').fill('QA sample lead');
  await page.getByLabel('Planned Start Date').fill(start);
  await page.getByLabel('Planned End Date').fill(end);
  if (type === 'External') {
    await page.getByLabel(/^External Firm Name/).fill('QA sample firm');
    await page.getByLabel('External Firm Contact').fill('QA contact');
  }
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/audits') && r.request().method() === 'POST'
  );
  await page.getByRole('button', { name: 'Create Audit' }).click();
  expect((await saved).status()).toBe(201);
  await expect(page.locator('main h1')).toContainText(name);
}

for (const type of ['Internal', 'Internal Review', 'Surveillance', 'Certification']) {
  test(`${type} audit creation and type filtering`, async ({ page }) => {
    const name = `QA6-${randomUUID().slice(0, 10)}`;
    await createAudit(page, name, type, '2027-02-01', '2027-02-01');
    const main = page.getByRole('main');
    await expect(main.getByText('QA sample lead')).toBeVisible();
    await expect(main.getByText(type, { exact: true })).toBeVisible();
    await main.getByRole('link', { name: 'Back to Audits' }).click();
    await main.getByPlaceholder(/Search audits/).fill(name);
    await select(page, main.getByText('All Types'), 'External');
    await expect(main.getByText('No audits found')).toBeVisible();
    await select(page, main.getByRole('button', { name: 'External', exact: true }), type);
    await main.getByText(name, { exact: true }).click();
    await expect(main.locator('h1')).toContainText(name);
    await expect(main.getByText('2/1/2027 – 2/1/2027')).toBeVisible();
  });
}

test('audit edit persists, dates round-trip, export has saved values and phone tabs fit', async ({
  page,
}) => {
  const name = `QA6-${randomUUID().slice(0, 10)}`;
  await createAudit(page, name, 'External', '2027-01-03', '2027-01-20');
  const main = page.getByRole('main');
  await expect(main.getByText('QA sample firm')).toBeVisible();
  await expect(main.getByText('QA contact')).toBeVisible();
  await expect(main.getByText('QA sample lead')).toBeVisible();
  await expect(main.getByText('1/3/2027 – 1/20/2027')).toBeVisible();
  await main.getByRole('button', { name: 'Edit' }).click();
  const start = main.getByLabel('Planned Start Date');
  await expect(start).toHaveValue('2027-01-03');
  await start.fill('2027-01-21');
  await main.getByRole('button', { name: 'Save Changes' }).click();
  await expect(main.getByText(/End date must be/)).toBeVisible();
  await start.fill('2027-01-04');
  await expect(main.getByText(/End date must be/)).toHaveCount(0);
  await main.getByLabel(/^Audit Name/).fill(`${name} revised`);
  await main.getByLabel('Scope').fill('Synthetic revised scope');
  await main.getByLabel('Framework').clear();
  await select(page, main.getByLabel('Status'), 'Testing');
  const saved = page.waitForResponse(
    (r) => r.url().includes('/api/audits/') && r.request().method() === 'PATCH'
  );
  await main.getByRole('button', { name: 'Save Changes' }).click();
  expect((await saved).ok()).toBeTruthy();
  await expect(main.locator('h1')).toContainText(`${name} revised`);
  await page.reload();
  await expect(main.getByText('Synthetic revised scope')).toBeVisible();
  await expect(main.getByText('1/4/2027 – 1/20/2027')).toBeVisible();
  const download = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Export' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.json$/);
  const report = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(report).toMatchObject({
    name: `${name} revised`,
    scope: 'Synthetic revised scope',
    framework: null,
    status: 'testing',
    plannedStartDate: '2027-01-04',
    auditFirm: 'QA sample firm',
  });
  expect(report).not.toHaveProperty('portalAccessCode');
  await page.setViewportSize({ width: 360, height: 800 });
  await main.getByRole('tab', { name: /Procedures/ }).click();
  await expect(main.getByText('No procedures', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('request priority, linked status, finding, analytics and overlapping calendars reflect saved data', async ({
  page,
}) => {
  test.setTimeout(60000);
  const name = `QA6-${randomUUID().slice(0, 10)}`;
  const request = `${name} request`,
    finding = `${name} gap`;
  const main = page.getByRole('main');
  const now = new Date();
  const month = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' })
    .format(now)
    .slice(0, 7);
  const [year, number] = month.split('-').map(Number);
  const date = (day: number) =>
    new Date(Date.UTC(year, number - 1, day)).toISOString().slice(0, 10);
  await createAudit(page, name, 'Regulatory', date(0), date(34));
  await visit(page, '/audit-requests');
  await main.getByRole('button', { name: 'New Request' }).first().click();
  await select(page, main.getByText('Select an audit', { exact: true }), new RegExp(name));
  await select(page, main.getByText('Evidence', { exact: true }), 'Policy');
  await select(page, main.getByText('Medium', { exact: true }), 'High');
  await main.getByLabel('Title').fill(request);
  await main.getByLabel('Description').fill('Synthetic sample only');
  await main.getByLabel('Due Date').fill(date(15));
  await main.getByRole('button', { name: 'Create Request' }).click();
  await expect(main.locator('h1')).toContainText(request);
  await expect(main.getByText(`${number}/15/${year}`)).toBeVisible();
  const linked = main.getByRole('link', { name: new RegExp(name) });
  await linked.click();
  const tab = main.getByRole('tab', { name: /^Requests/ });
  await tab.click();
  const row = main.getByRole('link', { name: new RegExp(request) });
  await expect(row).toContainText(/open/i);
  await row.click();
  await select(page, main.getByRole('button', { name: 'Open', exact: true }), 'In Progress');
  await expect(main.getByRole('button', { name: 'In Progress' })).toBeEnabled();
  await linked.click();
  await tab.click();
  await expect(row).toContainText(/in progress/i);
  await visit(page, '/audit-requests');
  await main.getByPlaceholder(/Search requests/).fill(request);
  await expect(main.getByText(request, { exact: true })).toBeVisible();
  await select(page, main.getByText('All Priorities'), 'Low');
  await expect(main.getByText('No requests found')).toBeVisible();
  await select(page, main.getByRole('button', { name: 'Low', exact: true }), 'High');
  await expect(main.getByText(request, { exact: true })).toBeVisible();
  await visit(page, '/audit-findings');
  await main.getByRole('button', { name: 'New Finding' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox').fill(name);
  await page.getByRole('option', { name: new RegExp(name) }).click();
  await dialog.getByLabel('Title').fill(finding);
  await dialog.getByLabel('Description').fill('Synthetic finding');
  await dialog.getByLabel('Target date').fill(date(15));
  await dialog.getByRole('button', { name: 'Create Finding' }).click();
  await expect(main.getByRole('row').filter({ hasText: finding })).toContainText(
    `${number}/15/${year}`
  );
  await visit(page, '/audit-analytics');
  await expect(main.getByText(name + ' framework', { exact: true })).toBeVisible();
  await expect(main.getByText('regulatory', { exact: true })).toBeVisible();
  await visit(page, '/audit-calendar');
  await expect(main.getByRole('link').filter({ hasText: finding })).toBeVisible();
  await expect(main.getByRole('link').filter({ hasText: request })).toBeVisible();
  await expect(main.getByRole('link').getByText(name, { exact: true })).toBeVisible();
  await main.getByRole('button', { name: / 15, \d{4}: \d+ events/ }).click();
  await expect(main.getByRole('link').filter({ hasText: finding })).toBeVisible();
  await expect(main.getByRole('link').filter({ hasText: request })).toBeVisible();
  await main.getByRole('button', { name: 'Next month' }).click();
  await expect(main.getByRole('link').getByText(name, { exact: true })).toBeVisible();
  await expect(main.getByRole('link').filter({ hasText: request })).toHaveCount(0);
  await main.getByRole('button', { name: 'Today' }).click();
  await expect(main.getByRole('link').filter({ hasText: request })).toBeVisible();
  await visit(page, '/calendar');
  await expect(main.getByText(`Audit: ${name}`, { exact: true }).last()).toBeVisible();
  await main.getByRole('button', { name: / 15, \d{4}: \d+ events/ }).click();
  await expect(main.locator('p').filter({ hasText: `Audit: ${name}` })).toBeVisible();
});

test('internal review template clears its framework, validates dates and creates a listed audit', async ({
  page,
}) => {
  const name = `QA6-${randomUUID().slice(0, 10)}`;
  await openAudits(page, '/audits');
  const main = page.getByRole('main');
  await expect(main.getByText('No audits found').or(main.locator('h3')).first()).toBeVisible();
  await visit(page, '/audit-templates');
  await main.getByRole('button', { name: 'Create template' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Name/).fill(name);
  await select(page, dialog.getByLabel('Audit Type'), 'Internal Review');
  await select(page, dialog.getByLabel('Framework'), 'SOC 2');
  await dialog.getByRole('button', { name: 'Create Template' }).click();
  await expect(dialog).toBeHidden();
  await main.getByPlaceholder(/Search templates/).fill(name);
  const card = main
    .locator('div.rounded-lg')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });
  await card.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByRole('button', { name: 'Clear selection' }).click();
  await dialog.getByLabel('Description').fill('QA revised');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(card.getByText('QA revised')).toBeVisible();
  await card.getByRole('button', { name: 'Edit' }).click();
  await expect(dialog.getByLabel('Framework')).toHaveText('Select…');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await card.getByRole('button', { name: 'Use', exact: true }).click();
  await dialog.getByLabel('Planned Start').fill('2027-01-12');
  await dialog.getByLabel('Planned End').fill('2027-01-10');
  const create = dialog.getByRole('button', { name: 'Create Audit' });
  await expect(create).toBeDisabled();
  await dialog.getByLabel('Planned Start').fill('2027-01-10');
  await create.click();
  await expect(main.locator('h1')).toContainText(`${name} Audit`);
  await main.getByRole('link', { name: 'Back to Audits' }).click();
  await expect(main.getByText(`${name} Audit`, { exact: true })).toBeVisible();
  await select(page, main.getByText('All Types'), 'Internal Review');
  await expect(main.getByText(`${name} Audit`, { exact: true })).toBeVisible();
});
