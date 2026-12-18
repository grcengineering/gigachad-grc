import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { RunbooksService } from './runbooks.service';

describe('RunbooksService.reorderSteps', () => {
  const runbook = '00000000-0000-4000-8000-000000000001';
  const a = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const b = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const foreign = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const tx = { $queryRaw: jest.fn(), $executeRaw: jest.fn() };
  const prisma = { $transaction: jest.fn((work) => work(tx)) };
  const service = new RunbooksService(prisma as never, {} as never, {} as never);
  const reorder = (ids: string[]) => service.reorderSteps(runbook, 'org-a', ids);

  beforeEach(() => {
    prisma.$transaction.mockClear();
    tx.$queryRaw.mockReset();
    tx.$executeRaw.mockReset();
  });

  function mockSteps(numbers: number[]) {
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: runbook }])
      .mockResolvedValueOnce(numbers.map((step_number, i) => ({ id: [a, b][i], step_number })));
  }

  it.each([
    ['missing', undefined],
    ['not an array', a],
    ['empty', []],
    ['non-string', [1]],
    ['malformed', ['not-a-uuid']],
    ['duplicate', [a, a.toUpperCase()]],
    [
      'over limit',
      Array.from(
        { length: 1001 },
        (_, i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`
      ),
    ],
  ])('rejects %s input before opening a transaction', async (_, ids) => {
    await expect(reorder(ids as string[])).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('locks only an active runbook in the caller organization before reading steps', async () => {
    tx.$queryRaw.mockResolvedValueOnce([]);
    await expect(reorder([b, a])).rejects.toThrow(NotFoundException);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const [sql, id, org] = tx.$queryRaw.mock.calls[0];
    expect([id, org]).toEqual([runbook, 'org-a']);
    expect(sql.join('?')).toMatch(/organization_id = \?\s+AND deleted_at IS NULL\s+FOR UPDATE/);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });

  it.each([{ ids: [a] }, { ids: [a, foreign] }, { ids: [a, b, foreign] }])(
    'rejects incomplete or foreign step lists before writing: $ids',
    async ({ ids }) => {
      mockSteps([1, 2]);
      await expect(reorder(ids)).rejects.toThrow(BadRequestException);
      expect(tx.$executeRaw).not.toHaveBeenCalled();
    }
  );

  it.each([
    [1, 2],
    [1, 3],
    [3, 2147483647],
  ])('swaps steps numbered %i and %i without reusing any occupied slots', async (first, second) => {
    mockSteps([first, second]);
    tx.$executeRaw.mockResolvedValue(2);
    await expect(reorder([b.toUpperCase(), a])).resolves.toEqual({ success: true });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.calls[1][0].join('?')).toContain('FOR UPDATE');
    expect(tx.$executeRaw).toHaveBeenCalledTimes(2);
    const [[, stagedIds, temporary, stagedRunbook], [, finalIds, numbers, finalRunbook]] =
      tx.$executeRaw.mock.calls;
    expect([stagedRunbook, finalRunbook]).toEqual([runbook, runbook]);
    expect(stagedIds).toEqual([b, a]);
    expect(new Set(temporary).size).toBe(2);
    for (const number of temporary) {
      expect([first, second, 1, 2]).not.toContain(number);
    }
    expect(finalIds).toEqual([b, a]);
    expect(numbers).toEqual([1, 2]);
  });

  it('rejects the transaction when the final assignment misses a step', async () => {
    mockSteps([1, 2]);
    tx.$executeRaw.mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    await expect(reorder([b, a])).rejects.toThrow(ConflictException);
    await expect(prisma.$transaction.mock.results[0].value).rejects.toThrow(ConflictException);
  });
});
