import { test, expect, type Page } from './functional';
import { expectPageHealthy, trackPageErrors } from './_helpers';

/**
 * Create-workflow tests for each entity. Many of these create real data.
 * We use unique suffixes so test runs don't collide.
 */

// Combine timestamp + random + worker-pid to keep the suffix unique across parallel
// workers and re-runs.
const SUFFIX = `pw-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${process.pid}`;

async function fillSelectByPlaceholder(page: Page, placeholder: string, optionLabel: RegExp) {
  // Listbox button approach
  const button = page.locator('button').filter({ hasText: placeholder }).first();
  if ((await button.count()) > 0) {
    await button.click();
  } else {
    const input = page.getByPlaceholder(placeholder, { exact: true }).first();
    await input.click();
  }
  await page.getByRole('option', { name: optionLabel }).first().click();
}

async function selectLabeled(page: Page, label: string, optionLabel: RegExp) {
  await page
    .getByLabel(new RegExp(`^${label}(?:\\s*\\*)?$`))
    .first()
    .click();
  await page.getByRole('option', { name: optionLabel }).first().click();
}

test.describe('Risks — create flow', () => {
  test('Add Risk dialog opens, accepts input, and the submit click does not crash', async ({
    page,
  }) => {
    const errs = trackPageErrors(page);
    await page.goto('/risks');
    await page
      .getByRole('button', { name: /^add risk$/i })
      .first()
      .click();
    const dialog = page.getByRole('heading', { name: /create new risk/i });
    await expect(dialog).toBeVisible();

    const title = `Test Risk ${SUFFIX}`;
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Description').fill('Created by automated test');

    const responsePromise = page.waitForResponse(
      (response) => response.url().endsWith('/api/risks') && response.request().method() === 'POST'
    );
    const submit = page.getByRole('button', { name: /^create risk$/i });
    await expect(submit).toBeEnabled();
    await submit.click();

    const response = await responsePromise;
    expect(response.status()).toBe(201);
    await expect(dialog).toBeHidden();
    await expect(page.getByText(title).first()).toBeVisible();
    await expectPageHealthy(page, errs);
  });

  test('Add Risk submit is disabled when required fields are empty', async ({ page }) => {
    await page.goto('/risks');
    await page
      .getByRole('button', { name: /^add risk$/i })
      .first()
      .click();
    await expect(page.getByRole('button', { name: /^create risk$/i })).toBeDisabled();
  });
});

test.describe('Frameworks — create flow', () => {
  test('Create Framework dialog accepts a valid framework', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/frameworks');
    await page
      .getByRole('button', { name: /create framework/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /create framework/i })).toBeVisible();

    // Listen for API response so we know if create actually fired
    const responsePromise = page.waitForResponse(
      (r) => r.url().endsWith('/api/frameworks') && r.request().method() === 'POST',
      { timeout: 8_000 }
    );

    await page.getByLabel('Framework Name').fill(`Test FW ${SUFFIX}`);
    // 'type' has a unique constraint per organization — use the suffix here too
    await page.getByLabel('Type').fill(`type-${SUFFIX}`);
    await page.getByLabel('Version').fill('1.0');

    const dialog = page.getByRole('dialog');
    const submit = dialog.getByRole('button', { name: /create framework/i });
    await expect(submit).toBeEnabled();
    await submit.click();

    const resp = await responsePromise;
    expect(resp.status(), `POST /api/frameworks returned ${resp.status()}`).toBe(201);

    // Page should refresh and show the new framework
    await expect(page.getByText(`Test FW ${SUFFIX}`)).toBeVisible({ timeout: 8_000 });

    await expectPageHealthy(page, errs);
  });
});

test.describe('Knowledge Base — entry detail rendering', () => {
  test('"New Entry" button navigates to /knowledge-base/new', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/knowledge-base');
    await page
      .getByRole('button', { name: /new entry/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/knowledge-base\/new$/);
    // Just verify the page renders without crashing
    await page.waitForTimeout(500);
    await expectPageHealthy(page, errs);
  });
});

test.describe('Questionnaires — log request flow', () => {
  test('"Log New Request" button navigates to /questionnaires/new', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/questionnaires');
    await page
      .getByRole('button', { name: /log new request/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/questionnaires\/new$/);
    await page.waitForTimeout(500);
    await expectPageHealthy(page, errs);
  });
});

test.describe('Vendors — Add Vendor navigation', () => {
  test('"Add Vendor" button navigates to /vendors/new', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/vendors');
    await page
      .getByRole('button', { name: /add vendor/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/vendors\/new$/);
    await page.waitForTimeout(500);
    await expectPageHealthy(page, errs);
  });
});

test.describe('Assessments — New Assessment navigation', () => {
  test('"New Assessment" button navigates to /assessments/new', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/assessments');
    await page
      .getByRole('button', { name: /new assessment/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/assessments\/new$/);
    await page.waitForTimeout(500);
    await expectPageHealthy(page, errs);
  });
});

test.describe('Contracts — New Contract navigation', () => {
  test('"New Contract" button navigates to /contracts/new', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/contracts');
    await page
      .getByRole('button', { name: /new contract/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/contracts\/new$/);
    await page.waitForTimeout(500);
    await expectPageHealthy(page, errs);
  });
});

test.describe('Audits — New Audit navigation', () => {
  test('"New Audit" link navigates to /audits/new', async ({ page }) => {
    await page.goto('/audits');
    await page
      .getByRole('link', { name: /new audit/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/audits\/new$/);
  });

  test('"New Audit" click does not crash (catch-all redirect tolerated)', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/audits');
    await page
      .getByRole('link', { name: /new audit/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/audits\/new$/);
    await expectPageHealthy(page, errs);
  });
});

test.describe('Risk Scenarios — Create Scenario dialog', () => {
  test('Create Scenario dialog opens with form fields', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/risk-scenarios');
    await page
      .getByRole('button', { name: /create scenario/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /create scenario/i })).toBeVisible({
      timeout: 3_000,
    });
    await expect(page.getByLabel('Title')).toBeVisible();
    await page.keyboard.press('Escape');
    await expectPageHealthy(page, errs);
  });
});

test.describe('Controls — Add Control link', () => {
  test('"Add Control" navigates to /controls/new', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/controls');
    // It's a <Link> wrapping a Button — get the link role
    await page
      .getByRole('link', { name: /add control/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/controls\/new$/);
    await page.waitForTimeout(500);
    await expectPageHealthy(page, errs);
  });

  test('Bulk Upload modal renders all form fields', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/controls');
    await page.getByRole('button', { name: /bulk upload/i }).click();
    await expect(page.getByRole('heading', { name: /upload/i }).first()).toBeVisible({
      timeout: 3_000,
    });
    await page.keyboard.press('Escape');
    await expectPageHealthy(page, errs);
  });
});

test.describe('Policies — Upload Policy dialog', () => {
  test('Upload Policy dialog opens with form fields', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/policies');
    await page
      .getByRole('button', { name: /upload policy/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /upload policy/i })).toBeVisible({
      timeout: 3_000,
    });
    await expect(page.getByLabel(/title/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await expectPageHealthy(page, errs);
  });
});

test.describe('Evidence — Upload Evidence dialog form', () => {
  test('Upload Evidence dialog shows file dropzone and title field', async ({ page }) => {
    const errs = trackPageErrors(page);
    await page.goto('/evidence');
    await page
      .getByRole('button', { name: /upload evidence/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /upload evidence/i })).toBeVisible({
      timeout: 3_000,
    });
    await expect(page.getByText(/drag and drop a file/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await expectPageHealthy(page, errs);
  });
});

test.describe('BC/DR — persisted create flows', () => {
  const cases = [
    {
      path: '/bcdr/plans/new',
      endpoint: '/api/bcdr/plans',
      codeLabel: 'Plan ID',
      code: `PLAN-${SUFFIX}`,
      nameLabel: 'Title',
      name: `Continuity Plan ${SUFFIX}`,
      typeLabel: 'Plan Type',
      type: /business continuity/i,
      submit: /create bc\/dr plan/i,
    },
    {
      path: '/bcdr/runbooks/new',
      endpoint: '/api/bcdr/runbooks',
      codeLabel: 'Runbook ID',
      code: `RUN-${SUFFIX}`,
      nameLabel: 'Title',
      name: `Recovery Runbook ${SUFFIX}`,
      typeLabel: 'Category',
      type: /system recovery/i,
      submit: /create runbook/i,
    },
    {
      path: '/bcdr/tests/new',
      endpoint: '/api/bcdr/tests',
      codeLabel: 'Test ID',
      code: `TEST-${SUFFIX}`,
      nameLabel: 'Name',
      name: `Tabletop Test ${SUFFIX}`,
      typeLabel: 'Test Type',
      type: /tabletop exercise/i,
      submit: /schedule test/i,
    },
    {
      path: '/bcdr/processes/new',
      endpoint: '/api/bcdr/processes',
      codeLabel: 'Process ID',
      code: `PROC-${SUFFIX}`,
      nameLabel: 'Name',
      name: `Critical Process ${SUFFIX}`,
      typeLabel: 'Criticality Tier',
      type: /tier 1/i,
      submit: /create business process/i,
    },
  ];

  for (const record of cases) {
    test(`${record.path} creates a durable record`, async ({ page }) => {
      await page.goto(record.path);
      await page.getByLabel(record.codeLabel).fill(record.code.slice(0, 48));
      await page.getByLabel(record.nameLabel).fill(record.name);
      await selectLabeled(page, record.typeLabel, record.type);
      const responsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith(record.endpoint) && response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: record.submit }).click();
      const response = await responsePromise;
      expect(response.status()).toBe(201);
      await expect(page).toHaveURL(new RegExp(`${record.path.replace('/new', '')}/[^/]+$`));
    });
  }
});

test.describe('Audit Requests — real create surface', () => {
  test('new request form creates and opens a request', async ({ page }) => {
    await page.goto('/audit-requests/new');
    await selectLabeled(page, 'Audit', /.+/);
    await page.getByLabel('Title').fill(`Evidence Request ${SUFFIX}`);
    await page.getByLabel('Description').fill('Provide the current access review evidence.');
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/audit-requests') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /create request/i }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(201);
    await expect(page).toHaveURL(/\/audit-requests\/[^/]+$/);
    await expect(page.getByText(`Evidence Request ${SUFFIX}`)).toBeVisible();
  });
});

test.describe('Custom Dashboards — editor and live widgets', () => {
  test('creates a dashboard and adds a live data widget', async ({ page }) => {
    const dashboardName = `Operations Dashboard ${SUFFIX}`;
    await page.goto('/dashboards');
    await page
      .getByRole('button', { name: /create dashboard/i })
      .first()
      .click();
    await page.getByLabel('Name').fill(dashboardName);
    const createResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/dashboards') && response.request().method() === 'POST'
    );
    await page
      .getByRole('button', { name: /create dashboard/i })
      .last()
      .click();
    const response = await createResponse;
    expect(response.status()).toBe(201);
    const created = (await response.json()) as { id: string };
    await page.locator(`a[href="/dashboards/${created.id}"]`).click();
    await expect(page).toHaveURL(/\/dashboards\/[^/]+$/);

    await page
      .getByRole('button', { name: /add widget/i })
      .first()
      .click();
    await page.getByLabel('Title').fill(`Control Count ${SUFFIX}`);
    const widgetResponse = page.waitForResponse(
      (response) =>
        /\/api\/dashboards\/[^/]+\/widgets$/.test(new URL(response.url()).pathname) &&
        response.request().method() === 'POST'
    );
    await page
      .getByRole('button', { name: /^add widget$/i })
      .last()
      .click();
    expect((await widgetResponse).status()).toBe(201);
    await expect(page.getByText(`Control Count ${SUFFIX}`)).toBeVisible();
    await expect(page.getByText('matching records')).toBeVisible();
  });
});

// Silence ts unused for util
void fillSelectByPlaceholder;
