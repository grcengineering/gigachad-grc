import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { expect, test } from './functional';

test.use({ timezoneId: 'America/Los_Angeles', locale: 'en-US' });
test.beforeEach(({ baseURL }) => {
  const target = baseURL && new URL(baseURL);
  test.skip(
    !target || !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname),
    'Synthetic task and control writes require a loopback environment.'
  );
});

test('control tasks use the implementation, discard drafts and persist valid calendar edits', async ({
  page,
  baseURL,
}) => {
  const code = `QA10-${randomUUID().slice(0, 8)}`;
  const controlTitle = `Task review ${code}`;
  const original = `Draft ${code}`;
  const renamed = `Reviewed ${code}`;
  const origin = new URL(baseURL!).origin;
  // Apply the shared fixture's page-load budget to explicit reloads too.
  const reloadInterval = Math.max(1100, (60_000 / 80) * test.info().config.workers);
  const main = page.getByRole('main');
  await page.goto('/controls/new');
  const login = page.getByRole('button', { name: 'Dev Login (Skip SSO)' });
  await expect(main.or(login).first()).toBeVisible();
  if (await login.isVisible()) {
    expect(new URL(page.url()).origin).toBe(origin);
    await login.click();
    await expect(page).toHaveURL(`${origin}/dashboard`);
    await main.getByRole('link', { name: /Controls Implemented/ }).press('Enter');
    await main.getByRole('button', { name: 'Add Control', exact: true }).click();
  }
  await expect(page).toHaveURL(`${origin}/controls/new`);
  await main.getByLabel(/Control ID/).fill(code);
  await main.getByLabel(/^Title/).fill(controlTitle);
  await main.getByLabel(/^Description/).fill('Synthetic task lifecycle check.');
  const category = main.getByRole('button', { name: /^Category/ });
  await category.click();
  await page.getByRole('option', { name: 'Compliance', exact: true }).click();
  await expect(category).toHaveAttribute('aria-expanded', 'false');
  await expect(category).toHaveText('Compliance');

  const detail = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.origin === origin &&
      /^\/api\/controls\/[a-f0-9-]{36}$/i.test(url.pathname) &&
      response.request().method() === 'GET'
    );
  });
  await main.getByRole('button', { name: 'Create Control', exact: true }).click();
  await expect(main.getByRole('heading', { name: controlTitle, exact: true })).toBeVisible();
  const control = await (await detail).json();
  expect(control.controlId).toBe(code);
  expect(control.implementation.id).toBeTruthy();
  expect(control.implementation.id).not.toBe(control.id);
  await expect(page).toHaveURL(`${origin}/controls/${control.id}`);

  const tasks = main.getByRole('region', { name: 'Tasks', exact: true });
  const button = (name: string) => tasks.getByRole('button', { name, exact: true });
  const title = tasks.getByLabel('Task title', { exact: true });
  const description = tasks.getByLabel('Task description', { exact: true });
  const date = tasks.getByLabel('Due date', { exact: true });
  await expect(tasks.getByText(/No tasks yet/)).toBeVisible();
  await button('Add Task').click();
  await title.fill('Discard this draft');
  await date.fill('2031-04-15');
  await button('Cancel').click();
  await button('Add Task').press('Enter');
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('');
  await expect(date).toHaveValue('');
  await title.fill('   ');
  await expect(button('Create Task')).toBeDisabled();
  await title.fill(`  ${original}  `);
  await description.fill('First review');
  await date.fill('2032-02-29');
  await button('Priority').click();
  await page.getByRole('option', { name: 'High', exact: true }).click();
  await expect(button('Priority')).toHaveText('High');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(button('Assignee')).toHaveText('Unassigned');

  const created = page.waitForResponse(
    (response) => response.url() === `${origin}/api/tasks` && response.request().method() === 'POST'
  );
  await button('Create Task').click();
  const response = await created;
  expect(response.ok()).toBe(true);
  const task = await response.json();
  expect(task).toMatchObject({
    entityType: 'control',
    entityId: control.implementation.id,
    title: original,
    assigneeId: null,
    priority: 'high',
    dueDate: '2032-02-29T00:00:00.000Z',
  });
  await expect(button(original)).toBeVisible();
  await expect(tasks.getByText('2/29/2032', { exact: true })).toBeVisible();
  await button(original).press('Enter');
  await expect(title).toBeFocused();
  await expect(date).toHaveValue('2032-02-29');
  await title.fill('Abandoned edit');
  await date.fill('2032-03-01');
  await description.fill('Canceled notes');
  await button('Cancel').click();
  await button(original).click();
  await expect(title).toHaveValue(original);
  await expect(date).toHaveValue('2032-02-29');
  await expect(description).toHaveValue('First review');
  await title.clear();
  await expect(button('Save')).toBeDisabled();
  await title.fill('    ');
  await expect(button('Save')).toBeDisabled();
  await expect(tasks.getByRole('alert')).toHaveText('Task title is required.');
  await title.fill(`  ${renamed}  `);
  await description.fill('Saved review');
  await date.fill('2032-03-10');
  await button('Status').click();
  await page.getByRole('option', { name: 'In Progress', exact: true }).click();
  await expect(button('Status')).toHaveAttribute('aria-expanded', 'false');
  await button('Save').click();
  await expect(button(renamed)).toBeVisible();
  await delay(reloadInterval);
  await page.reload();
  await expect(tasks.getByText('3/10/2032', { exact: true })).toBeVisible();
  await expect(tasks.getByText('Saved review')).toBeVisible();
  await button(renamed).click();
  await expect(button('Status')).toHaveText('In Progress');
  await expect(button('Priority')).toHaveText('High');
  await expect(date).toHaveValue('2032-03-10');
  await date.clear();
  await button('Save').click();
  await expect(button(renamed)).toBeVisible();
  await expect(tasks.getByText('3/10/2032', { exact: true })).toHaveCount(0);
  await delay(reloadInterval);
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  await button(renamed).click();
  await expect(date).toHaveValue('');
  await expect(tasks.getByText('Due date', { exact: true })).toBeVisible();
  await expect(date).toBeVisible();
  expect(await tasks.evaluate((panel) => panel.scrollWidth <= panel.clientWidth)).toBe(true);
  await button('Cancel').click();

  await page.setViewportSize({ width: 1280, height: 800 });
  await main.getByRole('link', { name: 'Back to Controls' }).click();
  await main.getByPlaceholder(/^Search controls/).fill(code);
  const row = main.getByRole('row').filter({ hasText: code });
  await expect(row).toHaveCount(1);
  const header = main.getByRole('columnheader', { name: 'Title', exact: true });
  await header.getByRole('button').press('Enter');
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  await row.press('Enter');
  const drawer = page.getByRole('dialog', { name: new RegExp(controlTitle) });
  const openPage = drawer.getByRole('button', { name: 'Open full page' });
  await expect(drawer.getByText(controlTitle, { exact: true })).toBeVisible();
  await expect(openPage).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await main.getByRole('button', { name: new RegExp(controlTitle) }).press('Space');
  await expect(drawer.getByText(controlTitle, { exact: true })).toBeVisible();
  await expect(openPage).toBeVisible();
});
