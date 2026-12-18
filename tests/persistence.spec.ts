import { randomUUID } from 'node:crypto';
import { expect, test, type APIResponse } from '@playwright/test';

// Exercise the real database constraints that mocked service tests cannot reproduce.
// Only touch records created in this test on the local demo stack.
test.beforeEach(async ({ baseURL }) => {
  test.skip(!baseURL || !['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname));
});

async function created(response: APIResponse) {
  expect(response.status()).toBe(201);
  const record = await response.json();
  expect(record.id).toBeTruthy();
  return record;
}

test('soft deletion does not block concurrent risk intake', async ({ request }) => {
  const create = async () => {
    const response = await request.post('/api/risks', {
      data: { title: `Risk ${randomUUID()}`, description: 'Local persistence regression' },
    });
    return created(response);
  };
  const first = await create();
  expect(await request.delete(`/api/risks/${first.id}`)).toBeOK();

  const next = await Promise.all([create(), create()]);
  const numbers = [first, ...next].map(({ riskId }) => Number(riskId.split('-')[1]));
  expect(new Set(numbers).size).toBe(3);
  for (const record of next) {
    expect(Number(record.riskId.split('-')[1])).toBeGreaterThan(numbers[0]);
    expect(await request.delete(`/api/risks/${record.id}`)).toBeOK();
  }
});

test('a versioned policy can be soft-deleted after preview', async ({ request }) => {
  const file = (text: string) => ({
    name: 'revision.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  });
  const policy = await created(
    await request.post('/api/policies', {
      multipart: { title: `Policy ${randomUUID()}`, category: 'other', file: file('First') },
    })
  );
  const url = `/api/policies/${policy.id}`;
  expect(
    await request.post(`${url}/versions`, {
      multipart: { file: file('Second'), versionNumber: '2.0' },
    })
  ).toBeOK();
  expect(await (await request.get(`${url}/preview`)).text()).toBe('Second');
  expect(await request.delete(url)).toBeOK();
  expect((await request.get(url)).status()).toBe(404);
});

test('runbook reordering persists the requested order and contiguous positions', async ({
  request,
}) => {
  const book = await created(
    await request.post('/api/bcdr/runbooks', {
      data: { runbookId: `QA-${randomUUID()}`, title: 'Order checks', category: 'system_recovery' },
    })
  );
  const url = `/api/bcdr/runbooks/${book.id}`;
  try {
    const stepIds: string[] = [];
    for (const stepNumber of [1, 2, 3]) {
      const step = await created(
        await request.post(`${url}/steps`, {
          data: { stepNumber, title: `Check ${stepNumber}`, instructions: 'Verify completion' },
        })
      );
      stepIds.push(step.id);
    }
    stepIds.reverse();
    expect(await request.put(`${url}/steps/reorder`, { data: { stepIds } })).toBeOK();
    const saved = await (await request.get(url)).json();
    expect(saved.steps).toEqual(
      stepIds.map((id, index) => expect.objectContaining({ id, step_number: index + 1 }))
    );
  } finally {
    expect(await request.delete(url)).toBeOK();
  }
});
