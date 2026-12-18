import { randomUUID } from 'node:crypto';
import { Workbook } from 'exceljs';
import { expect, test } from './functional';

test.beforeEach(({ baseURL }) => {
  test.skip(!baseURL || !['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname));
});

test('a policy retains its approval and transition history through retirement', async ({
  request,
}) => {
  const created = await request.post('/api/policies', {
    multipart: {
      title: `Policy lifecycle ${randomUUID()}`,
      category: 'other',
      file: { name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('Policy') },
    },
  });
  expect(created).toBeOK();
  const policy = await created.json();
  const url = `/api/policies/${policy.id}`;
  try {
    expect(policy.status).toBe('draft');
    const stages = ['in_review', 'approved', 'published', 'retired'];
    for (const status of stages) {
      const response = await request.put(`${url}/status`, { data: { status, notes: status } });
      expect(response).toBeOK();
      expect((await response.json()).status).toBe(status);
    }
    const saved = await (await request.get(url)).json();
    expect(saved.approvedAt).toBeTruthy();
    expect(saved.approvedBy).toBeTruthy();
    expect(saved.statusHistory.slice(0, stages.length)).toMatchObject(
      stages.map((toStatus, i) => ({ fromStatus: stages[i - 1] ?? 'draft', toStatus })).reverse()
    );
  } finally {
    expect(await request.delete(url)).toBeOK();
  }
});

test('spreadsheet evidence can be uploaded, previewed across tabs and approved', async ({
  page,
  request,
}) => {
  const workbook = new Workbook();
  const summary = workbook.addWorksheet('Summary');
  summary.addRow(['Total', { formula: '10+20', result: 30 }, false]);
  summary.addRow([
    new Date('2026-01-02'),
    null,
    { richText: [{ text: 'Audit ' }, { text: 'log' }] },
  ]);
  workbook.addWorksheet('Notes').addRow(['Reviewed sample']);
  const created = await request.post('/api/evidence', {
    multipart: {
      title: `Spreadsheet ${randomUUID()}`,
      type: 'report',
      file: {
        name: 'review.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
      },
    },
  });
  expect(created).toBeOK();
  const evidence = await created.json();
  const url = `/api/evidence/${evidence.id}`;
  try {
    expect(evidence.status).toBe('pending_review');
    await page.goto(`/evidence/${evidence.id}`);
    const preview = page.getByRole('cell');
    await expect(preview).toHaveText([
      'Total',
      '30',
      'false',
      '2026-01-02T00:00:00.000Z',
      '',
      'Audit log',
    ]);
    await page.getByRole('button', { name: 'Notes', exact: true }).click();
    await expect(preview).toHaveText(['Reviewed sample']);
    expect(await request.post(`${url}/review`, { data: { status: 'approved' } })).toBeOK();
    expect((await (await request.get(url)).json()).status).toBe('approved');
  } finally {
    expect(await request.delete(url)).toBeOK();
  }
});
