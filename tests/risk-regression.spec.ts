import { setTimeout as delay } from 'node:timers/promises';
import { expect, test, type Page } from './functional';

function requireLoopback(url: string | undefined) {
  if (!url || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) {
    throw new Error('Risk regression fixtures are restricted to a local test stack.');
  }
}

test.beforeEach(({ baseURL }) => requireLoopback(baseURL));

async function openRiskPage(page: Page, path: string) {
  await page.goto(path);
  requireLoopback(page.url());
  const devLogin = page.getByRole('button', { name: 'Dev Login (Skip SSO)' });
  await expect(page.getByRole('main').or(devLogin).first()).toBeVisible();
  if (await devLogin.isVisible()) {
    await devLogin.click();
    await expect(page.getByRole('main')).toBeVisible();
    await page.goto(path);
  }
  await expect(page.getByRole('main')).toBeVisible();
}

function syntheticTitle() {
  return `QA-risk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function createFromDashboard(page: Page, title: string) {
  await openRiskPage(page, '/risk-dashboard');
  await page.getByRole('link', { name: 'Report New Risk' }).click();
  requireLoopback(page.url());
  const dialog = page.getByRole('dialog', { name: 'Create new risk' });
  const create = dialog.getByRole('button', { name: 'Create Risk' });
  await dialog.getByLabel('Title').fill(title);
  await dialog.getByLabel('Description').fill('   ');
  await expect(create).toBeDisabled();
  await dialog.getByLabel('Description').fill(`Synthetic review for ${title}`);
  await dialog.getByPlaceholder(/Add tag/).fill('synthetic-review');
  await dialog.getByPlaceholder(/Add tag/).press('Enter');
  await create.click();
  await expect(dialog.getByRole('heading')).toBeHidden();
  await expect(page).toHaveURL(/\/risks$/);
  await page.getByPlaceholder(/Search risks/).fill(title);
  const row = page.getByRole('row').filter({ hasText: title });
  await expect(row).toContainText('Identified');
  await expect(row).toHaveAttribute('tabindex', '0');
  await row.press('Enter');
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText(`Synthetic review for ${title}`)).toBeVisible();
  await expect(drawer.getByText('synthetic-review')).toBeVisible();
  await drawer.getByRole('button', { name: 'Open full page' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

test('edit and reject: the original register search stays current without a reload', async ({
  page,
}) => {
  const title = syntheticTitle();
  await createFromDashboard(page, title);
  await page.getByRole('button', { name: 'Edit risk' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Risk' });
  await edit.getByRole('button', { name: 'Security', exact: true }).click();
  await page.getByRole('option', { name: 'Technical' }).click();
  await edit.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByRole('main').getByText('Technical', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Not a Risk/ }).click();
  const reject = page.getByRole('dialog', { name: 'Reject Risk' });
  const reason = reject.getByRole('textbox');
  await reason.fill('   ');
  await expect(reject.getByRole('button', { name: 'Reject', exact: true })).toBeDisabled();
  await reason.fill('Synthetic test outside scope');
  await reject.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(page.getByRole('button', { name: /Workflow Status.*Not a Risk/i })).toBeVisible();
  await page.goBack();
  await expect(page.getByPlaceholder(/Search risks/)).toHaveValue(title);
  const row = page.getByRole('row').filter({ hasText: title });
  await expect(row).toContainText('Technical');
  await expect(row).toContainText('Not a Risk');
  await page.getByRole('button', { name: 'All Categories' }).click();
  await page.getByRole('option', { name: 'Technical' }).click();
  await expect(page.getByText('Category: Technical')).toBeVisible();
  await page.reload();
  await expect(row).toContainText('Not a Risk');

  await page.locator('nav a[href="/risk-reports"]:visible').click();
  await page.getByRole('button', { name: 'Full Risk Register' }).click();
  await page.getByRole('button', { name: 'All Categories' }).click();
  await page.getByRole('option', { name: 'Technical' }).click();
  await page.getByRole('button', { name: 'All Statuses' }).click();
  await page.getByRole('option', { name: 'Not a Risk' }).click();
  await expect(row).toContainText('Technical');
  // Keep the five report requests (including both date changes) out of a single burst.
  await delay(750);
  const today = new Date().toISOString().slice(0, 10);
  await page.getByLabel('Start Date').fill(today);
  await page.getByLabel('End Date').fill(today);
  await expect(row).toContainText('Technical');
  await page.getByRole('button', { name: 'Risk Trend Analysis' }).click();
  const week = new Date(`${today}T00:00:00Z`);
  week.setUTCDate(week.getUTCDate() - week.getUTCDay());
  const weekKey = week.toISOString().slice(0, 10);
  await expect(page.locator(`[title^="${weekKey}: "]`)).toHaveAttribute(
    'title',
    /: [1-9]\d* workflow events$/
  );
});

test('standalone treatment, review and scenario persist on a narrow screen', async ({ page }) => {
  const title = syntheticTitle();
  await createFromDashboard(page, title);
  await page.setViewportSize({ width: 390, height: 844 });
  const plan = page.getByRole('button', { name: 'Treatment Plan', exact: true });
  const history = page.getByRole('button', { name: /^History/ });
  for (const button of [plan, history]) {
    await expect
      .poll(() => button.evaluate((el) => el.getBoundingClientRect().right))
      .toBeLessThanOrEqual(390);
  }
  await plan.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Avoid/ }).click();
  await dialog.getByLabel('Due Date').fill('2030-03-12');
  await dialog.getByPlaceholder(/Describe the treatment/).fill('Synthetic routing change');
  await dialog.getByRole('button', { name: 'Save Treatment' }).click();
  await expect(page.getByText('Synthetic routing change')).toBeVisible();
  await page.getByRole('button', { name: 'Mark Reviewed' }).click();
  await expect(page.getByRole('heading', { name: 'Last Reviewed' })).toBeVisible();
  await page.getByRole('button', { name: /^Scenarios/ }).click();
  await page.getByRole('button', { name: 'Add Scenario' }).click();
  await dialog.getByLabel('Title').fill(`${title} weather`);
  await dialog.getByLabel('Description').fill('Synthetic disruption');
  await dialog.getByRole('button', { name: 'possible' }).click();
  await page.getByRole('option', { name: 'likely', exact: true }).click();
  await dialog.getByRole('button', { name: 'Create Scenario' }).click();
  await expect(page.getByRole('heading', { name: `${title} weather` })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Next Review Due' })).toBeVisible();
  await plan.click();
  await expect(dialog.getByLabel('Due Date')).toHaveValue('2030-03-12');
  await expect(dialog.getByRole('button', { name: /^Avoid/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: /^Scenarios/ }).click();
  await expect(page.getByText('likely', { exact: true })).toBeVisible();
});

// A separate context for each entry point gives both Open links a fresh response
// instead of WebKit revalidating an identical cached request.
test('dashboard drilldowns request valid API filters, even when empty', async ({ page }) => {
  await checkDrilldowns(page, '/risk-dashboard', [
    ['Open Risks', 'isOpen', 'true'],
    ['In Treatment', 'treatment', 'in_treatment'],
    ['Mitigated This Month', 'treatment', 'mitigated_this_month'],
  ]);
});

test('register drilldowns request valid API filters, even when empty', async ({ page }) => {
  await checkDrilldowns(page, '/risks', [
    ['Open', 'isOpen', 'true'],
    ['Mitigated', 'treatment', 'mitigated'],
    ['Very High', 'riskLevel', 'very_high'],
  ]);
});

async function checkDrilldowns(page: Page, route: string, checks: [string, string, string][]) {
  await openRiskPage(page, route);
  for (const [index, [label, key, value]] of checks.entries()) {
    if (index > 0) await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      route === '/risks' ? 'Risk Register' : 'Risk Dashboard'
    );
    // Dashboard and register share the risk-list endpoint and its 5/s budget.
    await delay(750);
    const result = page.waitForResponse((res) => {
      const url = new URL(res.url());
      return url.pathname === '/api/risks' && url.searchParams.get(key) === value;
    });
    if (key === 'riskLevel') {
      await page.getByRole('button', { name: 'All Risk Levels' }).click();
      await page.getByRole('option', { name: label, exact: true }).click();
    } else {
      await page.getByRole('main').getByText(label, { exact: true }).first().click();
    }
    const response = await result;
    expect(response.status()).toBe(200);
    expect(new URL(response.url()).searchParams.has('status')).toBe(false);
    const { risks } = await response.json();
    if (risks.length === 0) {
      await expect(page.getByText('No risks found', { exact: true })).toBeVisible();
    } else {
      await expect(page.locator('main tbody tr')).toHaveCount(risks.length);
    }
    const filterLabel = label === 'Open Risks' ? 'Open' : label;
    await expect(
      page.getByText(`${key === 'riskLevel' ? 'Level' : 'Status'}: ${filterLabel}`, { exact: true })
    ).toBeVisible();
    if (key === 'isOpen') {
      await expect(page.getByRole('row').nth(1)).toBeVisible();
      await expect(page.getByRole('cell', { name: 'Not a Risk', exact: true })).toHaveCount(0);
    }
  }
}

test('keyboard report selection uses exact historical dates and blocks inverted ranges', async ({
  page,
}) => {
  await openRiskPage(page, '/risk-reports');
  const register = page.getByRole('button', { name: 'Full Risk Register' });
  await expect(register).toHaveAttribute('tabindex', '0');
  await register.press('Enter');
  await page.getByRole('button', { name: 'All Categories' }).click();
  await page.getByRole('option', { name: 'Technical' }).click();
  await page.getByLabel('Start Date').fill('2000-01-01');
  await page.getByLabel('End Date').fill('2000-01-31');
  const response = page.waitForResponse(
    (res) => new URL(res.url()).pathname === '/api/risks/trend'
  );
  await page.getByRole('button', { name: 'Risk Trend Analysis' }).press('Space');
  const trend = await response;
  expect(trend.status()).toBe(200);
  const params = new URL(trend.url()).searchParams;
  expect(params.get('periodStart')).toBe('2000-01-01');
  expect(params.get('periodEnd')).toBe('2000-01-31');
  expect(params.get('category')).toBe('technical');
  await expect(page.getByText('No trend activity')).toBeVisible();
  await page.getByLabel('Start Date').fill('2000-02-01');
  await expect(page.getByText(/End date must be/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export Report' })).toBeDisabled();
});

test('dashboard queue, heatmap and reporting links preserve working destinations', async ({
  page,
}) => {
  await openRiskPage(page, '/risk-dashboard');
  const tasks = page.waitForResponse(
    (res) => new URL(res.url()).pathname === '/api/risk-tasks/my-tasks'
  );
  await page.getByRole('link', { name: 'View My Queue' }).click();
  expect((await tasks).status()).toBe(200);
  for (const tab of [
    'My Assessments',
    'Treatment Decisions',
    'Executive Approvals',
    'GRC Reviews',
  ]) {
    await page.getByRole('button', { name: new RegExp(tab) }).press('Enter');
    await expect(page.getByRole('heading', { name: tab, exact: true })).toBeVisible();
  }
  await page.goBack();
  await page.getByRole('link', { name: 'View Heatmap' }).click();
  const cells = page.getByRole('gridcell');
  await expect(cells).toHaveCount(25);
  await cells.first().press('ArrowRight');
  await expect(cells.nth(1)).toBeFocused();
  await page.getByRole('link', { name: 'Back to register' }).click();
  await expect(page.getByRole('heading', { name: 'Risk Register' })).toBeVisible();
  await page.goBack();
  await page.goBack();
  await page.getByRole('link', { name: 'Generate Report' }).click();
  await page.getByRole('button', { name: 'Full Risk Register' }).click();
  const exported = page.waitForResponse(
    (res) => new URL(res.url()).pathname === '/api/reports/generate'
  );
  await page.getByRole('button', { name: 'Export Report' }).click();
  const pdf = await exported;
  expect(pdf.ok()).toBe(true);
  expect(pdf.headers()['content-type']).toContain('application/pdf');
  await expect(page.getByText('Report exported')).toBeVisible();
});
