import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from './functional';

// Pace the multi-record flows sharing the local demo user's request budget.
test.use({ timezoneId: 'America/New_York', locale: 'en-US', launchOptions: { slowMo: 240 } });

test.beforeEach(({ baseURL }) => {
  if (!baseURL || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(baseURL).hostname)) {
    throw new Error('BC/DR write regressions require a loopback test server.');
  }
});

const button = (page: Page, name: string) =>
  page.getByRole('main').getByRole('button', { name, exact: true }).first();

async function openRegister(page: Page, path: string) {
  await page.goto(path);
  const login = page.getByRole('button', { name: 'Dev Login (Skip SSO)' });
  await page.getByRole('main').or(login).first().waitFor();
  if (await login.isVisible()) {
    await login.click();
    await page.getByRole('main').waitFor();
    if (new URL(page.url()).pathname !== path) await page.goto(path);
  }
}

async function choose(page: Page, label: string, choice: string) {
  const field = page.getByRole('main').getByLabel(label).first();
  await field.click();
  await page.getByRole('option', { name: choice, exact: true }).click();
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

async function filter(
  page: Page,
  placeholder: string,
  choice: string,
  expected: string,
  param: string,
  value: string
) {
  await button(page, placeholder).click();
  const path = `/api${new URL(page.url()).pathname}`;
  const loaded = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === path &&
      response.request().method() === 'GET' &&
      url.searchParams.get(param) === value
    );
  });
  await page.getByRole('option', { name: choice, exact: true }).click();
  expect((await loaded).status()).toBe(200);
  await expect(page.getByText(expected, { exact: true }).filter({ visible: true })).toBeVisible();
}

async function deleteOwned(page: Page, name: string) {
  await button(page, `Delete ${name}`).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(name);
  const removal = page.waitForResponse(
    (response) =>
      response.request().method() === 'DELETE' &&
      new URL(response.url()).pathname.startsWith('/api/bcdr/')
  );
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  expect((await removal).ok()).toBe(true);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main').getByPlaceholder(/^Search /)).toBeVisible();
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);
}

async function noHorizontalScroll(page: Page) {
  await expect(page.getByRole('tablist')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
}

test('mobile exercise template: select, validate, create, change category, clear and delete', async ({
  page,
}) => {
  const id = `QA-${randomUUID().slice(0, 8)}`;
  const name = `00 ${id} exercise`;
  await page.setViewportSize({ width: 390, height: 844 });
  await openRegister(page, '/bcdr/exercise-templates');
  await button(page, 'Create Template').click();
  await page.getByLabel('Template ID').fill(id);
  await page.getByLabel('Title').fill(name);
  await page.getByLabel('Description').fill('Synthetic continuity exercise');
  await choose(page, 'Category', 'Infrastructure');
  await choose(page, 'Scenario Type', 'Tabletop');
  await page.getByLabel('Scenario Narrative').fill('Practice a synthetic handover');
  await page.getByLabel('Discussion Questions').fill('Who coordinates?\nWho records outcomes?');
  const duration = page.getByLabel('Estimated Duration');
  await duration.fill('14');
  await button(page, 'Create Exercise Template').click();
  await expect(duration).toBeFocused();
  await duration.fill('45');
  const creating = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/bcdr/exercise-templates'
  );
  await button(page, 'Create Exercise Template').click();
  const created = await creating;
  expect(created.status()).toBe(201);
  expect((await created.json()).discussion_questions).toEqual([
    { question: 'Who coordinates?' },
    { question: 'Who records outcomes?' },
  ]);
  const card = page
    .getByRole('heading', { name, exact: true })
    .locator('xpath=ancestor::div[button][1]');
  await expect(card).toContainText('45m');
  await card.getByRole('button', { name: 'Edit Template' }).click();
  await expect(page.getByLabel('Template ID')).toBeDisabled();
  await expect(page.getByLabel('Discussion Questions')).toHaveValue(
    'Who coordinates?\nWho records outcomes?'
  );
  await choose(page, 'Category', 'Vendor Outage');
  await choose(page, 'Scenario Type', 'Simulation');
  await duration.fill('');
  await page.getByLabel('Description').fill('');
  const editing = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname.startsWith('/api/bcdr/exercise-templates/')
  );
  await button(page, 'Save Changes').click();
  const updated = await editing;
  expect(updated.status()).toBe(200);
  expect(await updated.json()).toMatchObject({
    description: null,
    category: 'vendor_outage',
    scenario_type: 'simulation',
    estimated_duration_minutes: null,
  });
  await expect(card).toContainText('Vendor Outage');
  await page.reload();
  await card.getByRole('button', { name: 'Edit Template' }).click();
  await expect(page.getByLabel('Category')).toContainText('Vendor Outage');
  await expect(page.getByLabel('Scenario Type')).toContainText('Simulation');
  await expect(page.getByLabel('Discussion Questions')).toHaveValue(
    'Who coordinates?\nWho records outcomes?'
  );
  await expect(page.getByLabel('Description')).toHaveValue('');
  await expect(duration).toHaveValue('');
  await button(page, 'Cancel').click();
  await deleteOwned(page, name);
});

test('runbook procedure is readable and edits refresh both detail and register', async ({
  page,
}) => {
  const id = `QA-${randomUUID().slice(0, 8)}`;
  const name = `00 ${id} recovery`;
  await openRegister(page, '/bcdr/runbooks');
  await button(page, 'Create Runbook').click();
  await page.getByLabel('Runbook ID').fill(id);
  await page.getByLabel('Title').fill(name);
  await choose(page, 'Category', 'Network');
  await page.getByLabel('Description').fill('Synthetic procedure');
  await page.getByLabel('Recovery Procedure').fill('Step one\nStep two');
  await button(page, 'Create Runbook').click();
  await expect(page.getByRole('tabpanel')).toContainText('Step one');
  await page.getByRole('tab', { name: 'Steps' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Step two');
  await button(page, 'Edit').click();
  await page.getByLabel('Title').fill(`${name} revised`);
  await page.getByLabel('Description').fill('');
  await page.getByLabel('Recovery Procedure').fill('Updated instructions');
  await button(page, 'Save Changes').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`${name} revised`);
  await expect(page.getByRole('tabpanel')).toContainText('Updated instructions');
  await page.getByRole('link', { name: 'Back to Runbooks' }).click();
  await page.getByPlaceholder('Search runbooks…').fill(id);
  const row = page.getByText(`${name} revised`, { exact: true }).filter({ visible: true });
  await row.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`${name} revised`);
  await page.reload();
  await expect(page.getByRole('tabpanel')).toContainText('No description recorded');
  await expect(page.getByRole('tabpanel')).toContainText('Updated instructions');
  await deleteOwned(page, `${name} revised`);
});

test('BIA preserves zero, ratings, process filters and links in both directions', async ({
  page,
}) => {
  const id = `QA-${randomUUID().slice(0, 8)}`;
  const upstream = `${id} upstream`;
  const downstream = `${id} downstream`;
  for (const [index, name] of [upstream, downstream].entries()) {
    if (index === 0) {
      await openRegister(page, '/bcdr/processes/new');
    } else {
      await page.getByRole('link', { name: 'Back to Business Processes' }).click();
      await button(page, 'Add Process').click();
    }
    await page.getByLabel('Process ID').fill(`${id}-${index}`);
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Department').fill(id);
    await choose(page, 'Criticality Tier', 'Tier 2 — Essential');
    await page.getByLabel('RTO (hours)').fill('4');
    await page.getByLabel('RPO (hours)').fill('0');
    await page.getByLabel('Financial impact').selectOption('major');
    await button(page, 'Create Business Process').click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
    await expect(page.getByRole('tabpanel')).toContainText('0h');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await noHorizontalScroll(page);
  await page.getByRole('tab', { name: 'Impact Analysis' }).click();
  await expect(page.getByRole('tabpanel')).toContainText(/major/i);
  await button(page, 'Edit impact ratings').click();
  await expect(page.getByLabel('RPO (hours)')).toHaveValue('0');
  await page.getByLabel('Financial impact').selectOption('severe');
  await button(page, 'Save Changes').click();
  await page.getByRole('tab', { name: 'Vendor Dependencies' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('No vendor dependencies');
  const deps = page.getByRole('tab', { name: /^Dependencies/ });
  await deps.click();
  await page.getByLabel('Upstream process').selectOption({ label: `${id}-0 — ${upstream}` });
  await button(page, 'Add dependency').click();
  const link = page.getByRole('link', { name: upstream, exact: true });
  await expect(link).toBeVisible();
  await page.reload();
  await deps.click();
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(upstream);
  await deps.click();
  await page.getByRole('link', { name: downstream, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(downstream);
  await deps.click();
  await button(page, 'Remove').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove link' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('No dependencies');
  await page.getByRole('link', { name: 'Back to Business Processes' }).click();
  await page.getByLabel('Filter by department').fill(id);
  await expect(page.getByText(`Department: ${id}`)).toBeVisible();
  await filter(
    page,
    'All Tiers',
    'Tier 2 — Essential',
    downstream,
    'criticalityTier',
    'tier_2_essential'
  );
  await filter(page, 'All Financial Impacts', 'Severe', downstream, 'financialImpact', 'severe');
  await expect(page.getByText(upstream, { exact: true })).toHaveCount(0);
  await page.getByText(downstream, { exact: true }).filter({ visible: true }).click();
  await deleteOwned(page, downstream);
  await page.getByPlaceholder('Search processes…').fill(id);
  await page.getByText(upstream, { exact: true }).filter({ visible: true }).click();
  await deleteOwned(page, upstream);
});

test('draft plan cancellation and linked scheduled test retain context, date and objectives', async ({
  page,
}) => {
  const id = `QA-${randomUUID().slice(0, 8)}`;
  const plan = `${id} plan`;
  const exercise = `${id} test`;
  await openRegister(page, '/bcdr/plans/new');
  await page.getByLabel('Plan ID').fill(id);
  await page.getByLabel('Title').fill(plan);
  await choose(page, 'Plan Type', 'Business Continuity');
  await button(page, 'Create BC/DR Plan').click();
  await button(page, 'Edit').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Discard me');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await button(page, 'Edit').click();
  await expect(dialog.getByLabel('Title')).toHaveValue(plan);
  await dialog.getByLabel('Objectives').fill('Restore service');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Restore service');
  await page.getByRole('link', { name: 'Back to plans' }).click();
  await filter(page, 'All Statuses', 'Draft', plan, 'status', 'draft');
  await page.getByPlaceholder('All Types').fill('Business');
  await page.getByRole('option', { name: 'Business Continuity', exact: true }).click();
  await expect(page).toHaveURL(/planType=business_continuity/);
  await expect(page.getByText(plan, { exact: true }).filter({ visible: true })).toBeVisible();
  await button(page, 'Clear all').click();
  await expect(page).toHaveURL(/\/bcdr\/plans$/);
  await page.getByText(plan, { exact: true }).filter({ visible: true }).click();
  const results = page.getByRole('tab', { name: 'Test Results' });
  await results.click();
  await page.getByRole('link', { name: /Schedule test/ }).click();
  await expect(page.getByRole('main')).toContainText(`Plan: ${plan}`);
  await button(page, 'Cancel').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(plan);
  await results.click();
  await page.getByRole('link', { name: /Schedule test/ }).click();
  await page.getByLabel('Test ID').fill(id);
  await page.getByLabel('Name').fill(exercise);
  await choose(page, 'Test Type', 'Walkthrough');
  await page.getByLabel('Scheduled Date').fill('2030-01-11');
  await page.getByLabel('Test Objectives').fill('Check recovery');
  await page.getByLabel('Success Criteria').fill('Restored in time');
  await button(page, 'Schedule Test').click();
  await expect(page.getByRole('tabpanel')).toContainText('Check recovery');
  await expect(page.getByRole('tabpanel')).toContainText('Restored in time');
  await expect(page.getByText('1/11/2030', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: plan, exact: true }).click();
  await results.click();
  await expect(page.getByRole('tabpanel')).toContainText('1/11/2030');
  await page.getByRole('link', { name: new RegExp(exercise) }).click();
  await button(page, 'Edit').click();
  await expect(page.getByLabel('Scheduled Date')).toHaveValue('2030-01-11');
  await page.getByLabel('Test Objectives').fill('Revised objective');
  await button(page, 'Save Changes').click();
  await expect(page.getByRole('tabpanel')).toContainText('Revised objective');
  await page.getByRole('link', { name: 'Back to DR Tests' }).click();
  await page.getByPlaceholder('Search tests…').fill(id);
  await expect(page.getByText(`Search: ${id}`)).toBeVisible();
  await filter(page, 'All Types', 'Walkthrough', exercise, 'testType', 'walkthrough');
  await filter(page, 'All Statuses', 'Planned', exercise, 'status', 'planned');
  await expect(
    page.getByText('1/11/2030', { exact: true }).filter({ visible: true })
  ).toBeVisible();
  await page.getByText(exercise, { exact: true }).filter({ visible: true }).click();
  await deleteOwned(page, exercise);
  await page.goto('/bcdr/plans');
  await page.getByText(plan, { exact: true }).filter({ visible: true }).click();
  await deleteOwned(page, plan);
});
