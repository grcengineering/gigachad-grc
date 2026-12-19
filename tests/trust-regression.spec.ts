import { randomUUID } from 'node:crypto';
import { Workbook } from 'exceljs';
import { test, expect, type Page } from './functional';

test.use({ locale: 'en-US', timezoneId: 'America/New_York' });

test.beforeEach(({ baseURL }) => {
  test.skip(!baseURL || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(baseURL).hostname));
});

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).first();

async function openTrustPage(page: Page, path: '/knowledge-base' | '/questionnaires') {
  await page.goto(path);
  const login = button(page, 'Dev Login (Skip SSO)');
  const heading = page.getByRole('heading', {
    name: path === '/knowledge-base' ? 'Knowledge Base' : 'Security Questionnaires',
    exact: true,
  });
  await expect(heading.or(login)).toBeVisible();
  if (await login.isVisible()) {
    await login.click();
    await expect(page).toHaveURL(/\/dashboard(\?|$)/);
    const trust = button(page, 'Trust');
    if ((await trust.getAttribute('aria-expanded')) !== 'true') await trust.click();
    await page.locator(`nav a[href="${path}"]:visible`).click();
  }
  await expect(heading).toBeVisible();
}

test('private KB draft: reopen, edit only writable fields, search and reload', async ({ page }) => {
  const title = `Trust QA ${randomUUID()}`;
  const answer = `Updated ${randomUUID()}`;
  await openTrustPage(page, '/knowledge-base');
  await button(page, 'New Entry').click();
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Answer', { exact: true }).fill('Initial synthetic answer');
  await expect(page.getByLabel('Make publicly visible')).not.toBeChecked();
  await button(page, 'Save').click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await button(page, 'Back to knowledge base').click();
  await page.getByRole('heading', { name: title }).click();
  await expect(button(page, 'Edit')).toBeVisible();
  await page.reload();
  await button(page, 'Edit').click();
  await page.getByLabel('Answer', { exact: true }).fill(answer);
  await page.getByPlaceholder('Add a tag and press Enter').fill('synthetic');
  await button(page, 'Add').click();
  await button(page, 'Save').click();
  await expect(page.getByText(answer, { exact: true })).toBeVisible();
  await button(page, 'Back to knowledge base').click();
  await page.getByPlaceholder(/Search knowledge base/).fill(answer);
  await page.getByRole('heading', { name: title }).click();
  await expect(button(page, 'Edit')).toBeVisible();
  await page.reload();
  await expect(page.getByText(answer, { exact: true })).toBeVisible();
  await expect(page.getByText('synthetic', { exact: true })).toBeVisible();
  await expect(page.getByText('draft', { exact: true })).toBeVisible();
  await button(page, 'Delete').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/knowledge-base$/);
});

test('KB CSV import preserves punctuation, tags and private draft status', async ({ page }) => {
  const title = `QA CSV ${randomUUID()}`;
  await openTrustPage(page, '/knowledge-base');
  await button(page, 'Bulk Upload').click();
  await page.locator('#kb-csv-upload').setInputFiles({
    name: 'private.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      `category,title,answer,tags,status,isPublic\r\nprivacy,${title},"Sample ""alpha"", beta",first;second,draft,false`
    ),
  });
  await button(page, 'Upload').click();
  await page.getByRole('heading', { name: title }).click();
  await expect(button(page, 'Edit')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Sample "alpha", beta', { exact: true })).toBeVisible();
  await expect(page.getByText('draft', { exact: true })).toBeVisible();
  await expect(page.getByText('first', { exact: true })).toBeVisible();
  await expect(page.getByText('second', { exact: true })).toBeVisible();
  await button(page, 'Edit').click();
  await expect(page.getByLabel('Make publicly visible')).not.toBeChecked();
  await button(page, 'Cancel').click();
  await button(page, 'Delete').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/knowledge-base$/);
});

test('urgent questionnaire: validate, import, save, clear and refresh progress', async ({
  page,
}) => {
  const title = `QA request ${randomUUID()}`;
  const first = 'Does the "blue" sample exist, today?';
  const second = 'What is the synthetic label?';
  const upload = page.locator('#questionnaire-file-upload');
  const submit = button(page, 'Create Questionnaire');
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  const row = page.getByRole('row').filter({ hasText: title });
  const back = button(page, 'Back to questionnaires');
  const answers = page.getByPlaceholder('Enter your answer here...');
  const saved = page.getByText('Saved', { exact: true });
  await openTrustPage(page, '/questionnaires');
  await tab('Pending').click();
  await button(page, 'Log New Request').click();
  await page.getByLabel('Requester Name').fill('Synthetic QA');
  await page.getByLabel('Requester Email').fill('trust-qa@example.invalid');
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Due Date').fill('2027-04-15');
  await button(page, 'Medium').click();
  await page.getByRole('option', { name: 'Urgent' }).click();
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('at least one question');
  await upload.setInputFiles({
    name: 'empty.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Question\n'),
  });
  await expect(page.getByRole('alert')).toContainText('no questions');
  await upload.setInputFiles({
    name: 'quoted.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      `Question,Category\r\n"Does the ""blue"" sample exist, today?",QA\r\n${second},QA`
    ),
  });
  await expect(page.getByText(first, { exact: true })).toBeVisible();
  await button(page, 'Replace File').click();
  const workbook = new Workbook();
  workbook.addWorksheet('Sample').addRows([
    ['Number', 'Question'],
    [1, first],
    [2, second],
  ]);
  await upload.setInputFiles({
    name: 'sample.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
  });
  await expect(page.getByText('2 questions parsed')).toBeVisible();
  await expect(page.getByText(first, { exact: true })).toBeVisible();
  await submit.click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('4/15/2027', { exact: true })).toBeVisible();
  await expect(page.getByText('Urgent', { exact: true })).toBeVisible();
  await expect(answers).toHaveCount(2);
  await back.click();
  await expect(row).toContainText('4/15/2027');
  await tab('Pending').click();
  await expect(row).toContainText('0%');
  await row.click();
  await answers.first().pressSequentially('Synthetic reply');
  await expect(saved).toHaveCount(1);
  await back.click();
  await tab('In Progress').click();
  await expect(row).toContainText('50%');
  await row.click();
  await answers.last().fill('Sample');
  await expect(saved).toHaveCount(1);
  await back.click();
  await tab('Completed').click();
  await expect(row).toContainText('100%');
  await row.click();
  await expect(answers).toHaveCount(2);
  await page.reload();
  await expect(answers.first()).toHaveValue('Synthetic reply');
  await expect(answers.last()).toHaveValue('Sample');
  await answers.first().clear();
  await expect(saved).toHaveCount(1);
  await back.click();
  await expect(row).toContainText('50%');
  await row.click();
  await expect(answers).toHaveCount(2);
  await page.reload();
  await expect(answers.first()).toHaveValue('');
  await expect(answers.last()).toHaveValue('Sample');
  await button(page, 'Edit').click();
  await expect(page.getByLabel('Due Date')).toHaveValue('2027-04-15');
  await page.getByLabel('Due Date').fill('2027-05-21');
  await button(page, 'Save Changes').click();
  await expect(page.getByText('5/21/2027', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('5/21/2027', { exact: true })).toBeVisible();
  await button(page, 'Delete').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/questionnaires$/);
});
