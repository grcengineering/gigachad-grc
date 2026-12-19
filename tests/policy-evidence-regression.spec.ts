import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { Locator } from '@playwright/test';
import { expect, test, type Page } from './functional';

test.use({ timezoneId: 'America/Los_Angeles', locale: 'en-US' });
test.beforeEach(({ baseURL }) => {
  test.skip(!baseURL || !['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname));
});

const textFile = (name: string, text: string) => ({
  name: `${name}.txt`,
  mimeType: 'text/plain',
  buffer: Buffer.from(text),
});

async function upload(
  page: Page,
  kind: 'policies' | 'evidence',
  file: ReturnType<typeof textFile>
) {
  const policy = kind === 'policies';
  const name = policy ? 'Upload Policy' : 'Upload Evidence';
  await page.goto(`/${kind}`);
  const open = page.getByRole('button', { name, exact: true }).first();
  const login = page.getByRole('button', { name: /Dev Login/ });
  await expect(open.or(login)).toBeVisible();
  if (await login.isVisible()) {
    await login.click();
    await expect(page).toHaveURL(/\/dashboard$/);
    const menu = page.getByRole('navigation', { name: 'Main' });
    const section = menu.getByRole('button', { name: 'Data', exact: true });
    if ((await section.getAttribute('aria-expanded')) === 'false') await section.click();
    await menu.getByRole('link', { name: policy ? 'Policies' : 'Evidence', exact: true }).click();
  }
  await open.click();
  const dialog = page.getByRole('dialog');
  const submit = dialog.getByRole('button', { name: policy ? name : 'Upload', exact: true });
  const title = dialog.getByLabel(/^Title/);
  await expect(submit).toBeDisabled();
  const choose = async (selected: typeof file) => {
    const picker = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: policy ? 'Choose File' : /drag and drop/i }).click();
    await (await picker).setFiles(selected);
  };
  await choose(textFile('discarded', 'First selection'));
  await expect(title).toHaveValue('discarded');
  await dialog.getByRole('button', { name: 'Clear file' }).click();
  await expect(submit).toBeDisabled();
  await choose(file);
  await expect(title).toHaveValue(file.name.replace(/\.[^.]+$/, ''));
  if (policy) await dialog.getByLabel('Version', { exact: true }).fill('1.9');
  const created = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === `/api/${kind}`
  );
  await submit.click();
  const result = await created;
  expect(result.status()).toBe(201);
  const record = await result.json();
  expect(record.id).toMatch(/^[0-9a-f-]+$/i);
  return record as { id: string; title: string; status: string };
}

async function checkDownload(page: Page, button: Locator, file: ReturnType<typeof textFile>) {
  // Downloads and newly mounted previews use the same five-per-second stream.
  await delay(1100);
  const pending = page.waitForEvent('download');
  await button.click();
  const fileDownload = await pending;
  try {
    expect(fileDownload.suggestedFilename()).toBe(file.name);
    const bytes: Buffer[] = [];
    for await (const chunk of await fileDownload.createReadStream()) bytes.push(chunk);
    expect(Buffer.concat(bytes)).toEqual(file.buffer);
  } finally {
    await fileDownload.delete();
  }
}

async function checkPhoneActions(page: Page) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.keyboard.press('Home');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(375);
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toBeInViewport({
    ratio: 1,
  });
}

test('policy draft survives editing, date clearing, a 1.9 → 1.10 revision and reload', async ({
  page,
  request,
}) => {
  const title = `QA-policy-${randomUUID()}`;
  const original = textFile(title, 'Draft — line 1\nLine 2\n');
  const revision = textFile(`revised-${title}`, 'Revised document\n');
  const record = await upload(page, 'policies', original);
  try {
    expect(record).toMatchObject({ title, status: 'draft' });
    const search = page.getByPlaceholder(/Search policies/);
    await search.fill(`${title}-absent`);
    await expect(page.getByText('No policies found')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await search.fill(title.toUpperCase());
    const row = page.getByRole('row').filter({ hasText: title });
    await expect(row).toContainText('v1.9');
    await row.focus();
    await expect(row).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.locator('main pre')).toHaveText(original.buffer.toString());
    const download = page.getByRole('button', { name: 'Download', exact: true });
    await checkDownload(page, download, original);
    const edit = page.getByRole('button', { name: 'Edit', exact: true });
    const dialog = page.getByRole('dialog');
    const due = dialog.getByLabel('Next Review Due');
    const effective = dialog.getByLabel('Effective Date');
    const save = dialog.getByRole('button', { name: 'Save Changes' });
    await edit.click();
    await due.fill('2030-06-21');
    await effective.fill('2030-01-15');
    await dialog.getByLabel('Description').fill('Review dates regression');
    await save.click();
    await expect(page.getByText('6/21/2030', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('1/15/2030', { exact: true })).toBeVisible();
    await expect(page.getByText('6/21/2030', { exact: true })).toBeVisible();
    await edit.click();
    await expect(due).toHaveValue('2030-06-21');
    await expect(effective).toHaveValue('2030-01-15');
    await due.fill('');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await edit.click();
    await expect(due).toHaveValue('2030-06-21');
    await due.fill('');
    await effective.fill('');
    await dialog.getByLabel('Description').fill('');
    await save.click();
    await expect(page.getByText('Not set', { exact: true })).toHaveCount(2);

    const newVersion = page.getByRole('button', { name: 'New Version', exact: true });
    await newVersion.click();
    await expect(dialog.getByLabel(/Version Number/)).toHaveValue('1.10');
    await dialog.getByLabel(/^File/).setInputFiles(revision);
    await page.keyboard.press('Escape');
    await newVersion.click();
    const submit = dialog.getByRole('button', { name: 'Upload Version' });
    await expect(submit).toBeDisabled();
    await dialog.getByLabel(/^File/).setInputFiles(revision);
    await dialog.getByLabel('Change Notes').fill('Minor revision');
    await submit.click();
    await expect(page.locator('main pre')).toHaveText(revision.buffer.toString());
    await page.getByRole('link', { name: 'Back to Policies' }).click();
    await search.fill(title.toUpperCase());
    await expect(row).toContainText('v1.10');
    await row.click();
    await expect(page.getByText('Minor revision')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Current', { exact: true }).locator('..')).toContainText('v1.10');
    await expect(page.getByText('Initial version')).toBeVisible();
    await expect(page.getByText('Not set', { exact: true })).toHaveCount(2);
    await expect(page.getByText('No description', { exact: true })).toBeVisible();
    await expect(page.locator('main pre')).toHaveText(revision.buffer.toString());
    await checkPhoneActions(page);
    await expect(newVersion).toBeInViewport({ ratio: 1 });
    await checkDownload(page, download, revision);
  } finally {
    expect(await request.delete(`/api/policies/${record.id}`)).toBeOK();
  }
});

test('evidence filters, drawer and detail preserve the uploaded text and download bytes', async ({
  page,
  request,
}) => {
  const title = `QA-evidence-${randomUUID()}`;
  const file = textFile(title, 'Synthetic evidence — 42\nSecond line.\n');
  const record = await upload(page, 'evidence', file);
  try {
    expect(record).toMatchObject({ title, status: 'pending_review' });
    const search = page.getByPlaceholder(/Search evidence/);
    await search.fill(title);
    const card = page.getByRole('button', { name: title, exact: true });
    await expect(card).toBeVisible();
    for (const label of [
      'Screenshots',
      'Exports',
      'Configurations',
      'Reports',
      'Logs',
      'Other',
      'Documents',
    ]) {
      // Space each new query under the shared demo user's request budget.
      await delay(750);
      await page.getByRole('button', { name: 'All Types' }).click();
      const result = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          url.pathname === '/api/evidence' &&
          url.searchParams.get('type') === label.replace(/s$/, '').toLowerCase()
        );
      });
      await page.getByRole('option', { name: label, exact: true }).click();
      expect((await result).status()).toBe(200);
      if (label === 'Documents') await expect(card).toBeVisible();
      else await expect(page.getByText('No evidence found')).toBeVisible();
      await page.getByRole('button', { name: 'Clear selection' }).click();
      await expect(card).toBeVisible();
    }
    const download = page.getByRole('button', { name: 'Download', exact: true });
    await checkDownload(page, download, file);
    await card.focus();
    await expect(card).toBeFocused();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog');
    await expect(drawer.locator('pre')).toHaveText(file.buffer.toString());
    await checkDownload(page, drawer.getByRole('button', { name: 'Download', exact: true }), file);
    await page.keyboard.press('Escape');
    await expect(card).toBeVisible();
    await card.press('Space');
    await drawer.getByRole('button', { name: 'Open full page' }).click();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await page.reload();
    await expect(page.locator('main pre')).toHaveText(file.buffer.toString());
    await checkPhoneActions(page);
    await checkDownload(page, download, file);
    await page.getByRole('link', { name: 'Back to Evidence' }).click();
    await search.fill(title);
    await expect(card).toBeVisible();
  } finally {
    expect(await request.delete(`/api/evidence/${record.id}`)).toBeOK();
  }
});

test('a small image retains its caption and keyboard close action in the lightbox', async ({
  page,
  request,
}) => {
  const title = `QA-image-${randomUUID()}`;
  const file = {
    name: `${title}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    ),
  };
  const record = await upload(page, 'evidence', file);
  try {
    await page.getByRole('button', { name: title, exact: true }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByRole('img', { name: file.name })).toBeVisible();
    await drawer.getByRole('button', { name: 'Open full page' }).click();
    await page.getByRole('button', { name: 'Expand image' }).click();
    const image = drawer.getByRole('img', { name: title });
    await expect(image).toBeVisible();
    await expect
      .poll(() => image.evaluate((node) => (node as HTMLImageElement).naturalWidth))
      .toBe(1);
    await expect(drawer.getByText(file.name, { exact: true })).toBeVisible();
    await expect(drawer.getByText(title, { exact: true })).toBeVisible();
    await checkDownload(page, drawer.getByRole('button', { name: 'Download' }), file);
    await page.keyboard.press('Escape');
    await expect(image).toBeHidden();
  } finally {
    expect(await request.delete(`/api/evidence/${record.id}`)).toBeOK();
  }
});
