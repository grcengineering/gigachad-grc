import { RetentionService } from './retention.service';
import type { StorageProvider } from '@gigachad-grc/shared';
import {
  RetentionAction,
  RetentionEntityType,
  RetentionPolicyStatus,
} from './dto/retention.dto';

describe('RetentionService', () => {
  const policy = {
    id: 'policy-1',
    organizationId: 'org-a',
    name: 'Old audit logs',
    entityType: RetentionEntityType.AUDIT_LOGS,
    periodValue: 30,
    periodUnit: 'days',
    action: RetentionAction.DELETE,
    status: RetentionPolicyStatus.ACTIVE,
    isEnabled: true,
    filterConditions: null,
    description: null,
    requireConfirmation: true,
    notifyBeforeAction: true,
    notifyDaysBefore: null,
    lastRunAt: null,
    nextRunAt: new Date(),
    lastRunResult: null,
    recordsAffected: null,
    createdBy: 'user-a',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const prisma: any = {
    retentionPolicy: {
      findFirst: jest.fn(async () => ({ ...policy })),
      update: jest.fn(async () => ({ ...policy })),
    },
    retentionRun: {
      create: jest.fn(async ({ data }) => ({ id: 'run-1', ...data })),
      update: jest.fn(async ({ data }) => ({ id: 'run-1', ...data })),
    },
    auditLog: {
      count: jest.fn(async () => 4),
      deleteMany: jest.fn(async () => ({ count: 3 })),
      create: jest.fn(async () => ({})),
    },
  };

  const storage = { delete: jest.fn() };
  const service = new RetentionService(prisma, storage as unknown as StorageProvider);

  beforeEach(() => jest.clearAllMocks());

  it('reports zero processed rows for a dry run', async () => {
    const result = await service.runPolicy('org-a', 'user-a', 'policy-1', { dryRun: true });

    expect(result).toMatchObject({ recordsFound: 4, recordsProcessed: 0, dryRun: true });
    expect(prisma.auditLog.deleteMany).not.toHaveBeenCalled();
  });

  it('uses the database affected-row count for destructive runs', async () => {
    const result = await service.runPolicy('org-a', 'user-a', 'policy-1', { dryRun: false });

    expect(result).toMatchObject({ recordsFound: 4, recordsProcessed: 3, dryRun: false });
    expect(prisma.retentionPolicy.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ recordsAffected: 3 }),
      }),
    );
  });

  describe('policy version retention', () => {
    const path = 'policies/org-a/doc/1.0/file.pdf';
    const current = 'policies/org-a/doc/2.0/file.pdf';
    const latest = new Date('2024-03-01');
    const version = (id: string, storagePath = path) => ({
      id,
      storagePath,
      version: id,
      createdAt: new Date('2024-01-01'),
      policy: { version: '2.0', storagePath: current, versions: [{ createdAt: latest }] },
    });
    const versionPolicy = { ...policy, entityType: RetentionEntityType.POLICY_VERSIONS };
    const run = (dryRun = false) =>
      service.runPolicy('org-a', 'user-a', 'policy-1', { dryRun });
    let rows: ReturnType<typeof version>[];
    const tx = {
      policy: { findFirst: jest.fn() },
      policyVersion: { deleteMany: jest.fn(), findFirst: jest.fn() },
    };

    beforeEach(() => {
      rows = [version('1.0')];
      prisma.retentionPolicy.findFirst.mockResolvedValue(versionPolicy);
      prisma.policyVersion = { findMany: jest.fn(async () => rows) };
      // Only commit staged removals when the whole transaction callback succeeds.
      prisma.$transaction = jest.fn(async (work) => {
        let staged = rows;
        tx.policyVersion.deleteMany.mockImplementation(({ where }) => {
          const ids = where.OR.map((candidate) => candidate.id);
          staged = rows.filter(row => !ids.includes(row.id));
          return { count: rows.length - staged.length };
        });
        const result = await work(tx);
        rows = staged;
        return result;
      });
    });

    afterEach(() => {
      jest.useRealTimers();
      prisma.retentionPolicy.findFirst.mockResolvedValue(policy);
    });

    it('requires a tenant before looking up the policy', async () => {
      await expect(service.runPolicy(undefined, 'user-a', 'policy-1', { dryRun: false }))
        .rejects.toThrow('Retention policy not found');
      expect(prisma.retentionPolicy.findFirst).not.toHaveBeenCalled();
    });

    it('does not interpret a month-based period as days', async () => {
      prisma.retentionPolicy.findFirst.mockResolvedValueOnce({ ...versionPolicy, periodUnit: 'months' });
      expect(await run()).toMatchObject({ recordsProcessed: 0, error: expect.any(String) });
      expect(prisma.policyVersion.findMany).not.toHaveBeenCalled();
    });

    it('scopes reads and deletes, protecting the current version, current path and latest timestamp', async () => {
      jest.useFakeTimers().setSystemTime(new Date(2026, 0, 31));
      rows.push(
        version('2.0', 'policies/org-a/doc/current.pdf'),
        version('alias', current),
        { ...version('3.0', 'policies/org-a/doc/new.pdf'), createdAt: latest },
      );
      expect(await run()).toMatchObject({ recordsFound: 1, recordsProcessed: 1 });
      const { where } = prisma.policyVersion.findMany.mock.calls[0][0];
      expect(where.policy).toEqual({ organizationId: 'org-a' });
      expect(where.createdAt).toEqual({ lt: new Date(2026, 0, 1) });
      expect(tx.policyVersion.deleteMany.mock.calls[0][0].where).toMatchObject({
        storagePath: path,
        createdAt: where.createdAt,
        policy: { organizationId: 'org-a', storagePath: { not: path } },
        OR: [{
          id: '1.0',
          policy: {
            version: { not: '1.0' },
            versions: { some: { createdAt: { gt: new Date('2024-01-01') } } },
          },
        }],
      });
      expect(rows.map(row => row.id)).toEqual(['2.0', 'alias', '3.0']);
      expect(storage.delete.mock.calls).toEqual([[path]]);
    });

    it.each([true, false])('never prunes for a dry run or archive (dryRun: %s)', async dryRun => {
      if (!dryRun) {
        prisma.retentionPolicy.findFirst.mockResolvedValueOnce({
          ...versionPolicy, action: RetentionAction.ARCHIVE,
        });
      }
      expect(await run(dryRun)).toMatchObject({ recordsFound: 1, recordsProcessed: 0 });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it.each(['policy', 'policyVersion'] as const)('preserves a file referenced by any other %s', async model => {
      tx[model].findFirst.mockResolvedValueOnce({ id: 'other' });
      expect(await run()).toMatchObject({ recordsFound: 1, recordsProcessed: 1 });
      expect(tx[model].findFirst).toHaveBeenCalledWith({
        where: { storagePath: path }, select: { id: true },
      });
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('does not purge stale candidates when the guarded delete affects no rows', async () => {
      tx.policyVersion.deleteMany.mockResolvedValueOnce({ count: 0 });
      expect(await run()).toMatchObject({ recordsFound: 1, recordsProcessed: 0 });
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('retries an idempotent blob delete after a database commit failure', async () => {
      prisma.$transaction.mockImplementationOnce(async (work) => {
        tx.policyVersion.deleteMany.mockResolvedValueOnce({ count: 1 });
        await work(tx);
        throw new Error('failed to commit');
      });
      expect(await run()).toMatchObject({ recordsProcessed: 0, error: expect.any(String) });
      expect(await run()).toMatchObject({ recordsFound: 1, recordsProcessed: 1 });
      expect(storage.delete.mock.calls).toEqual([[path], [path]]);
      expect(rows).toEqual([]);
    });

    it('rolls back a failed path, accounts for other commits and retries duplicate references once', async () => {
      const other = 'policies/org-a/doc/0.9/file.pdf';
      rows.push(version('copy'), version('0.9', other));
      storage.delete.mockRejectedValueOnce(new Error('sensitive provider error'));
      const result = await run();
      expect(result).toMatchObject({ recordsFound: 3, recordsProcessed: 1, error: expect.stringMatching(/retry/) });
      expect(result.error).not.toContain('sensitive');
      expect(rows.map(row => row.id)).toEqual(['1.0', 'copy']);
      expect(prisma.retentionRun.update.mock.calls[0][0].data).toMatchObject({
        status: 'failed', recordsFound: 3, recordsProcessed: 1,
      });
      expect(prisma.retentionPolicy.update.mock.calls[0][0].data).toMatchObject({
        lastRunResult: 'failed', recordsAffected: 1,
      });
      expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({
        action: 'FAIL', metadata: { recordsFound: 3, recordsProcessed: 1 },
      });
      expect(await run()).toMatchObject({ recordsFound: 2, recordsProcessed: 2 });
      expect(storage.delete.mock.calls).toEqual([[path], [other], [path]]);
      expect(rows).toEqual([]);
    });

    it.each(['policies/org-b/doc/file.pdf', 'evidence/org-a/file.pdf', 'policies/org-a/doc/../file.pdf'])(
      'leaves unsafe file metadata intact for %s', async unsafePath => {
        rows = [version('1.0', unsafePath)];
        expect(await run()).toMatchObject({ recordsProcessed: 0, error: expect.any(String) });
        expect(rows).toHaveLength(1);
        expect(storage.delete).not.toHaveBeenCalled();
      },
    );
  });
});
