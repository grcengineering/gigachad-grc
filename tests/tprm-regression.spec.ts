import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from './functional';

test.use({ timezoneId: 'America/Los_Angeles', locale: 'en-US' });
test.describe.configure({ mode: 'default' });
test.beforeEach(async ({ baseURL, page }) => {
  const target = baseURL && new URL(baseURL);
  test.skip(
    !target || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname),
    'Synthetic TPRM mutations require a loopback test environment.'
  );
  await page.goto('/vendors');
  // A local dev server can have a different origin than the shared setup fixture.
  const login = page.getByRole('button', { name: /Dev Login/ });
  const vendors = page.getByRole('heading', { name: 'Vendors', exact: true });
  await expect(vendors.or(login)).toBeVisible();
  if (await login.isVisible()) {
    await login.click();
    await expect(page.locator('main')).toBeVisible();
    await openSection(page, 'Vendors');
  }
  await expect(vendors).toBeVisible();
});

const synthetic = () => `QA-TPRM-${randomUUID().slice(0, 12)}`;
const visibleText = (page: Page, text: string) =>
  page.locator('main').getByText(text, { exact: true }).filter({ visible: true });

// Use the sidebar instead of repeatedly reloading the entire shell for each list.
async function openSection(page: Page, name: 'Vendors' | 'Assessments' | 'Contracts') {
  const menu = page.getByRole('button', { name: 'Open navigation', exact: true });
  if (await menu.isVisible()) await menu.click();
  const nav = page.getByRole('navigation', { name: 'Main', exact: true });
  const group = nav.getByRole('button', { name: 'Third Party Risk', exact: true });
  if ((await group.getAttribute('aria-expanded')) === 'false') await group.click();
  await nav.getByRole('link', { name, exact: true }).click();
}

async function returnToVendor(page: Page, name: string, url: string) {
  await openSection(page, 'Vendors');
  await page.getByLabel('Search vendors').fill(name);
  await visibleText(page, name).click();
  await expect(page).toHaveURL(url);
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

async function remove(page: Page, button: string, list: string) {
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: button, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${list}$`));
}

async function createVendor(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add Vendor' }).first().click();
  await page.getByLabel('Vendor Name').fill(name);
  await page.getByRole('button', { name: 'Create Vendor' }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

test('vendor default create, rename, list filters and deletion survive navigation', async ({
  page,
}) => {
  const name = synthetic();
  await createVendor(page, name);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByLabel('Category')).toHaveValue('software_vendor');
  const renamed = `${name} renamed`;
  await page.getByLabel('Vendor Name').fill(renamed);
  await page.getByLabel('Tier').selectOption('tier_2');
  await page.getByLabel('Inherent Risk').selectOption('critical');
  await page.getByLabel('Data Access').selectOption('sensitive');
  await page.getByLabel('Contact Name').fill('QA contact');
  await page.getByRole('button', { name: 'Save Vendor' }).click();
  await expect(page.getByRole('heading', { name: renamed })).toBeVisible();
  await page.getByRole('button', { name: 'Back to vendors' }).click();
  await page.getByLabel('Search vendors').fill(renamed.toUpperCase());
  await expect(visibleText(page, renamed)).toBeVisible();
  await page.getByLabel('Tier', { exact: true }).selectOption('tier_1');
  await expect(visibleText(page, 'No matching vendors')).toBeVisible();
  await page.getByLabel('Tier', { exact: true }).selectOption('tier_2');
  await visibleText(page, renamed).click();
  await expect(visibleText(page, 'QA contact')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: renamed })).toBeVisible();
  await expect(visibleText(page, 'QA contact')).toBeVisible();
  await expect(page.locator('main dd').filter({ hasText: 'critical' })).toHaveCount(1);
  await expect(page.locator('main dd').filter({ hasText: 'sensitive' })).toHaveCount(1);
  await remove(page, 'Delete', 'vendors');
  await page.getByLabel('Search vendors').fill(renamed);
  await expect(page.getByText(/No matching vendors|No vendors yet/)).toBeVisible();
});

test('vendor date recovery, contact, tier, risk and draft dates persist as entered', async ({
  page,
}) => {
  const name = synthetic();
  await page.getByRole('button', { name: 'Add Vendor' }).first().click();
  const create = page.getByRole('button', { name: 'Create Vendor' });
  await page.getByLabel('Vendor Name').fill('   ');
  await create.click();
  await expect(page.getByText('Vendor name is required.')).toBeVisible();
  await page.getByLabel('Vendor Name').fill(name);
  await page.getByLabel('Category').selectOption('cloud_provider');
  await page.getByLabel('Criticality Tier').selectOption('tier_1');
  await page.getByLabel('Inherent Risk').selectOption('high');
  await page.getByLabel('Data Access').selectOption('customer');
  await page.getByLabel('Primary Contact Name').fill('QA synthetic contact');
  await page.getByLabel('Contract Start').fill('2028-03-02');
  await page.getByLabel('Contract End').fill('2028-03-01');
  await create.click();
  const dateError = page.getByText(/Contract end must be on or after/);
  await expect(dateError).toBeVisible();
  await page.getByLabel('Contract Start').fill('2028-02-29');
  await expect(dateError).toBeHidden();
  await create.click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  const vendorUrl = page.url();
  await page.reload();
  await expect(visibleText(page, 'QA synthetic contact')).toBeVisible();
  for (const value of ['cloud provider', 'tier 1', 'high', 'customer']) {
    await expect(page.locator('main dd').filter({ hasText: value })).toHaveCount(1);
  }
  await page.getByRole('link', { name: `${name} — Initial contract` }).click();
  await expect(visibleText(page, '2/29/2028')).toBeVisible();
  await expect(visibleText(page, '3/1/2028')).toBeVisible();
  await expect(page.getByRole('heading', { name: `${name} — Initial contract` })).toBeVisible();
  await remove(page, 'Delete contract', 'contracts');
  await returnToVendor(page, name, vendorUrl);
  await remove(page, 'Delete', 'vendors');
});

test('zero contract value, compliance flags and all four assessment scores round-trip', async ({
  page,
}) => {
  test.setTimeout(75_000);
  const name = synthetic();
  await createVendor(page, name);
  const vendorUrl = page.url();
  const vendorId = new URL(vendorUrl).pathname.split('/').pop()!;
  const title = `${name} agreement`;
  await openSection(page, 'Contracts');
  await page.getByRole('button', { name: 'New Contract' }).first().click();
  await page.getByLabel('Contract Title').fill(title);
  await page.getByLabel('Vendor').selectOption(vendorId);
  await page.getByLabel('Contract Type').selectOption('nda');
  await page.getByLabel('Contract Value').fill('0');
  await page.getByLabel('Currency').selectOption('EUR');
  await page.getByLabel('Start Date').fill('2028-01-02');
  await page.getByLabel('End Date').fill('2028-01-01');
  await expect(page.getByText(/Contract end must be on or after/)).toBeVisible();
  await page.getByLabel('End Date').fill('2028-01-31');
  await page.getByLabel('Right to audit').check();
  await page.getByLabel('Data processing addendum').check();
  await page.getByRole('button', { name: 'Save Contract' }).click();
  await expect(visibleText(page, 'EUR 0')).toBeVisible();
  await page.getByRole('button', { name: 'Back to contracts' }).click();
  await expect(page.getByRole('heading', { name: 'Vendor Contracts', exact: true })).toBeVisible();
  await visibleText(page, title).click();
  await page.getByRole('button', { name: 'Edit contract' }).click();
  await expect(page.getByLabel('Contract Value')).toHaveValue('0');
  await expect(page.getByLabel('Right to audit')).toBeChecked();
  await expect(page.getByLabel('Data processing addendum')).toBeChecked();
  await page.getByLabel('Description').fill('QA edit');
  await page.getByRole('button', { name: 'Save Contract' }).click();
  await expect(visibleText(page, 'QA edit')).toBeVisible();
  await page.reload();
  await expect(visibleText(page, 'EUR 0')).toBeVisible();
  await expect(visibleText(page, 'Right to audit')).toBeVisible();
  await expect(visibleText(page, 'Data processing addendum')).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await remove(page, 'Delete contract', 'contracts');
  await expect(visibleText(page, title)).toHaveCount(0);

  await openSection(page, 'Assessments');
  await page.getByRole('button', { name: 'New Assessment' }).first().click();
  await page.getByLabel('Vendor').selectOption(vendorId);
  await page.getByLabel('Assessment Type').selectOption('annual_review');
  await page.getByLabel('Status').selectOption('in_progress');
  await page.getByLabel('Due Date').fill('2028-02-29');
  for (const label of ['Overall', 'Security', 'Privacy', 'Compliance']) {
    await page.getByLabel(`${label} Score`).fill('0');
  }
  await page.getByRole('button', { name: 'Save Assessment' }).click();
  await expect(visibleText(page, '0')).toHaveCount(4);
  await page.getByRole('button', { name: 'Back to assessments' }).click();
  await expect(
    page.getByRole('heading', { name: 'Vendor Assessments', exact: true })
  ).toBeVisible();
  await visibleText(page, name).click();
  await page.getByRole('button', { name: 'Edit assessment' }).click();
  await expect(page.getByLabel('Due Date')).toHaveValue('2028-02-29');
  await page.getByLabel('Findings').fill('QA finding');
  await page.getByRole('button', { name: 'Save Assessment' }).click();
  await expect(visibleText(page, 'QA finding')).toBeVisible();
  await page.reload();
  await expect(visibleText(page, '0')).toHaveCount(4);
  await expect(visibleText(page, '2/29/2028')).toBeVisible();
  await expect(visibleText(page, 'QA finding')).toBeVisible();
  await expect(page.locator('main').getByText(name, { exact: true }).first()).toBeVisible();
  await remove(page, 'Delete assessment', 'assessments');
  await expect(visibleText(page, name)).toHaveCount(0);
  await returnToVendor(page, name, vendorUrl);
  await remove(page, 'Delete', 'vendors');
});
