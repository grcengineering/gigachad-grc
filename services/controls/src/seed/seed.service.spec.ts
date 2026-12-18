import { ConflictException, ForbiddenException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DEMO_CONTROLS } from './seed-data.generators';
import { ResetDataService } from './reset.service';
import { SeedDataService } from './seed.service';

const organizationId = 'demo-org';
const userId = 'demo-admin';

function setup() {
  // Only the transaction client exposes model delegates. Stage the state that
  // gates retries and publish it only after the callback and commit succeed.
  const committed = { controls: 0, settings: { timezone: 'UTC', demoDataLoaded: false } };
  let staged: typeof committed;
  let id = 0;
  const create = async ({ data }: { data: Record<string, any> }) => ({
    id: data.id ?? String(++id),
  });
  const count = async () => 0;
  const findUnique = async () => ({ id: 'existing-fixture' });
  const tx = {
    organization: {
      findUnique: async () => ({ settings: staged.settings }),
      update: jest.fn(async ({ data }) => {
        staged.settings = data.settings;
      }),
    },
    user: { findUnique },
    framework: { count, create },
    frameworkRequirement: { create, findUniqueOrThrow: async () => ({ frameworkId: 'fw' }) },
    control: {
      count: async () => staged.controls,
      findUnique,
      create: jest.fn(async (args) => {
        staged.controls++;
        return create(args);
      }),
      deleteMany: jest.fn(async ({ where }) => {
        staged.controls -= where.id.in.length;
        return { count: where.id.in.length };
      }),
    },
    controlImplementation: { create },
    controlMapping: { create: jest.fn(create) },
    evidence: { create: jest.fn(create) },
    evidenceControlLink: { create: jest.fn(create) },
    policy: { create },
    vendor: { count, findUnique, create },
    vendorAssessment: { create },
    risk: { findUnique, create },
    riskScenarioTemplate: { createMany: async ({ data }) => ({ count: data.length }) },
    correlatedEmployee: { count, create },
    integration: { create },
    employeeTrainingRecord: { create: jest.fn(create) },
    employeeBackgroundCheck: { create },
    asset: { create },
    audit: { create: jest.fn(create) },
    auditFinding: { create: jest.fn(create) },
    auditLog: { create: jest.fn(create), findFirst: jest.fn() },
    permissionGroup: { findFirst: async () => null, create },
    trustConfiguration: {
      findUnique: jest.fn(findUnique),
      upsert: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ linked: false }]),
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  const commit = jest.fn();
  const $transaction = jest.fn(async (callback, _options) => {
    staged = structuredClone(committed);
    const result = await callback(tx);
    await commit();
    Object.assign(committed, staged);
    return result;
  });
  const storage = { upload: jest.fn(), delete: jest.fn() };
  const service = new SeedDataService({ $transaction } as never, storage as never);
  const load = () => service.loadDemoData(organizationId, userId);
  const resetService = new ResetDataService({ $transaction } as never, storage as never);
  const reset = (phrase = 'DELETE ALL DATA') =>
    resetService.resetOrganizationData(organizationId, userId, phrase);
  const paths = () => storage.upload.mock.calls.map(([, path]) => path);
  const deletes: Record<string, jest.Mock> = {};
  for (const [name, model] of Object.entries(tx)) {
    if (typeof model !== 'object' || 'deleteMany' in model) continue;
    deletes[name] = jest.fn(async ({ where }) => ({ count: where.id.in.length }));
    Object.assign(model, { deleteMany: deletes[name] });
  }
  tx.auditLog.findFirst.mockImplementation(async ({ where }) =>
    tx.auditLog.create.mock.calls.map(([args]) => args.data).find((row) => row.id === where.id)
  );
  return { committed, tx, commit, $transaction, storage, paths, load, reset, deletes };
}

describe('SeedDataService.loadDemoData', () => {
  it('rolls back a first-upload failure and allows a clean retry without a reset', async () => {
    const { committed, tx, $transaction, storage, paths, load } = setup();
    const failure = new Error('upload failed');
    storage.upload.mockRejectedValueOnce(failure);

    await expect(load()).rejects.toBe(failure);
    expect(tx.control.create).toHaveBeenCalledTimes(DEMO_CONTROLS.length);
    expect(committed.controls).toBe(0);
    expect(committed.settings.demoDataLoaded).toBe(false);
    const failedPath = paths()[0];
    expect(storage.delete).toHaveBeenCalledWith(failedPath);

    await expect(load()).resolves.toMatchObject({ success: true });
    expect($transaction.mock.calls[1][1].timeout).toBeGreaterThan(5_000);
    expect(committed.controls).toBe(DEMO_CONTROLS.length);
    expect(committed.settings).toMatchObject({
      timezone: 'UTC',
      demoDataLoaded: true,
      demoDataLoadedBy: userId,
    });
    expect(paths().slice(1)).not.toContain(failedPath);
    await expect(load()).rejects.toThrow(ConflictException);
    expect(storage.delete).toHaveBeenCalledTimes(1);
  });

  it('refuses existing records even with no demo flag and never touches storage', async () => {
    const { committed, tx, storage, load } = setup();
    committed.controls = DEMO_CONTROLS.length;
    await expect(load()).rejects.toThrow('Organization already has data');
    expect(tx.control.create).not.toHaveBeenCalled();
    expect(tx.organization.update).not.toHaveBeenCalled();
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it.each(['control mappings', 'evidence links', 'BC/DR', 'trust'])(
    'propagates %s errors instead of marking a partial import as loaded',
    async (section) => {
      const { tx, committed, storage, paths, load } = setup();
      const failure = new Error(section);
      const writes = {
        'control mappings': tx.controlMapping.create,
        'evidence links': tx.evidenceControlLink.create,
        'BC/DR': tx.$executeRaw,
        trust: tx.trustConfiguration.upsert,
      };
      writes[section].mockRejectedValueOnce(failure);
      await expect(load()).rejects.toBe(failure);
      expect(tx.organization.update).not.toHaveBeenCalled();
      expect(committed.controls).toBe(0);
      expect(storage.delete.mock.calls).toEqual(paths().map((path) => [path]));
    }
  );

  it('cleans up evidence and policy files on commit failure despite a failed delete', async () => {
    const { commit, committed, storage, paths, load } = setup();
    const failure = new Error('commit aborted');
    commit.mockRejectedValueOnce(failure);
    storage.delete.mockRejectedValueOnce(new Error('delete failed'));
    await expect(load()).rejects.toBe(failure);
    expect(committed.settings.demoDataLoaded).toBe(false);
    expect(paths()).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^evidence\/demo-org\//),
        expect.stringMatching(/^policies\/demo-org\//),
      ])
    );
    expect(storage.delete.mock.calls).toEqual(paths().map((path) => [path]));
  });

  it('binds BC/DR enum values, integer objectives and dates and preserves existing trust settings', async () => {
    const { tx, load } = setup();
    await expect(load()).resolves.toMatchObject({
      recordsCreated: { bcdrProcesses: 6, bcdrPlans: 4, drTests: 3 },
    });
    const valuesFor = (type: string) =>
      tx.$executeRaw.mock.calls.flatMap(([sql, ...values]) =>
        values.filter((_, i) => sql[i + 1].startsWith(`::${type}`))
      );
    expect(valuesFor('bcdr.criticality_tier')).toEqual([
      'tier_1_critical',
      'tier_1_critical',
      'tier_2_essential',
      'tier_3_important',
      'tier_3_important',
      'tier_4_standard',
    ]);
    expect(valuesFor('integer')).toHaveLength(12);
    expect(valuesFor('integer').every(Number.isInteger)).toBe(true);
    expect(valuesFor('bcdr.plan_type')).toEqual([
      'business_continuity',
      'disaster_recovery',
      'crisis_communication',
      'disaster_recovery',
    ]);
    expect(valuesFor('bcdr.plan_status')).toEqual(['published', 'published', 'published', 'draft']);
    expect(valuesFor('bcdr.test_type')).toEqual(['tabletop', 'parallel', 'full_interruption']);
    expect(valuesFor('bcdr.test_status')).toEqual(['completed', 'completed', 'scheduled']);
    expect(valuesFor('bcdr.test_result')).toEqual(['passed', 'passed_with_issues', null]);
    expect(valuesFor('date')).toHaveLength(3);
    expect(tx.trustConfiguration.upsert).toHaveBeenCalledWith({
      where: { organizationId },
      update: {},
      create: {
        organizationId,
        slaSettings: expect.any(Object),
        assignmentSettings: { enableAutoAssignment: true },
        kbSettings: expect.any(Object),
        trustCenterSettings: expect.objectContaining({ allowAnonymousAccess: false }),
        aiSettings: expect.objectContaining({ enabled: false }),
      },
    });
  });
});

describe('tracked demo import lifecycle', () => {
  it('derives labels from the actual UTC dates and only creates findings for started demo audits', async () => {
    const { tx, load } = setup();
    jest.useFakeTimers({
      now: new Date('2031-12-31T23:59:00Z'),
      doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
    });
    try {
      await load();
      const tests = tx.$executeRaw.mock.calls.filter(([sql]) => sql[0].includes('bcdr.dr_tests'));
      expect(tests.map((call) => [call[4], call[8]])).toEqual([
        ['Q3 2031 Tabletop Exercise', '2031-09-02'],
        ['Q4 2031 Failover Test', '2031-12-01'],
        ['Q1 2032 Full DR Test', '2032-03-30'],
      ]);
      const audits = tx.audit.create.mock.calls.map(([args]) => args.data);
      expect(audits.map((audit) => audit.name)).toEqual([
        'SOC 2 Type II Q2 2031',
        'ISO 27001 Certification Q4 2031',
        'Internal Security Review Q4 2031',
        'Penetration Test Q1 2032',
        'SOC 2 Type II Q2 2032',
      ]);
      const started = audits.filter((audit) => audit.plannedStartDate < new Date());
      for (const [{ data }] of tx.auditFinding.create.mock.calls) {
        const audit = started.find((item) => item.id === data.auditId);
        expect(data.identifiedAt >= audit.plannedStartDate).toBe(true);
        expect(data.identifiedAt <= audit.plannedEndDate).toBe(true);
      }
      const [, [{ data: report }], [{ data: review }]] = tx.evidence.create.mock.calls;
      expect(report.title).toBe(
        `Penetration Test Report Q${Math.floor(report.collectedAt.getUTCMonth() / 3) + 1} 2031`
      );
      expect(review.title).toBe(
        `Access Review Export - ${review.collectedAt.toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        })}`
      );
      for (const [{ data }] of tx.employeeTrainingRecord.create.mock.calls) {
        expect(data.assignedAt <= new Date()).toBe(true);
        expect(data.dueDate > new Date()).toBe(data.status === 'assigned');
      }
    } finally {
      jest.useRealTimers();
    }
  });

  it('resets only this import, retains pre-existing trust and skipped BC/DR rows, and permits reload', async () => {
    const { tx, committed, load, reset, deletes, storage, paths } = setup();
    tx.$executeRaw.mockResolvedValueOnce(0); // BP-001 was already in use.
    const loaded = await load();
    const files = paths();
    const inserts = tx.$executeRaw.mock.calls;
    const skipped = inserts[0][1];
    const settings = { timezone: 'Europe/Berlin', notifications: { email: false } };
    Object.assign(committed.settings, settings);
    tx.$executeRaw.mockClear().mockImplementation(async (_sql, _org, ids) => ids.length);
    const result = await reset();
    expect(result.success).toBe(true);
    expect(result.totalRecords).toBe(loaded.totalRecords - loaded.recordsCreated.permissionGroups);
    expect(tx.trustConfiguration.deleteMany).not.toHaveBeenCalled();
    expect(tx.$executeRaw.mock.calls.map(([, org, ids]) => [org, ids])).toEqual([
      [organizationId, inserts.slice(10).map((call) => call[1])],
      [organizationId, inserts.slice(6, 10).map((call) => call[1])],
      [organizationId, inserts.slice(1, 6).map((call) => call[1])],
    ]);
    expect(tx.$executeRaw.mock.calls.flat(2)).not.toContain(skipped);
    expect(tx.control.deleteMany.mock.calls[0][0].where).toMatchObject({
      organizationId,
      id: { in: tx.control.create.mock.calls.map(([args]) => args.data.id) },
    });
    expect(deletes.auditLog.mock.calls[0][0].where).toMatchObject({
      organizationId,
      userAgent: 'GigaChad GRC Demo',
    });
    expect(deletes.permissionGroup).not.toHaveBeenCalled();
    expect(deletes.user).not.toHaveBeenCalled();
    expect(storage.delete.mock.calls).toEqual(files.map((path) => [path]));
    expect(committed.settings).toMatchObject({
      ...settings,
      demoDataLoaded: false,
      lastResetBy: userId,
    });
    expect(committed.settings).not.toHaveProperty('demoDataImportId');
    tx.$executeRaw.mockResolvedValue(1);
    await expect(load()).resolves.toMatchObject({ success: true });
    expect(committed.settings).toMatchObject({ ...settings, demoDataLoaded: true });
  });

  it.each([0, 1])(
    'only removes an unchanged demo trust configuration (%i matching)',
    async (count) => {
      const { tx, load, reset } = setup();
      const config = { id: randomUUID(), updatedAt: new Date() };
      tx.trustConfiguration.findUnique.mockResolvedValueOnce(null);
      tx.trustConfiguration.upsert.mockResolvedValueOnce(config);
      tx.trustConfiguration.deleteMany.mockResolvedValueOnce({ count });
      const loaded = await load();
      expect(loaded.recordsCreated.trustConfigurations).toBe(1);
      tx.$executeRaw.mockImplementation(async (_sql, _org, ids) => ids.length);
      const result = await reset();
      expect(result.totalRecords).toBe(
        loaded.totalRecords - loaded.recordsCreated.permissionGroups - 1 + count
      );
      const { organizationId: _org, ...settings } =
        tx.trustConfiguration.upsert.mock.calls[0][0].create;
      expect(tx.trustConfiguration.deleteMany).toHaveBeenCalledWith({
        where: {
          organizationId,
          ...config,
          updatedBy: null,
          ...Object.fromEntries(Object.entries(settings).map(([key, equals]) => [key, { equals }])),
        },
      });
    }
  );

  it('requires exact confirmation and a verifiable tenant-owned load event', async () => {
    const { tx, committed, load, reset, $transaction, storage } = setup();
    await expect(reset('delete all data')).rejects.toThrow(ForbiddenException);
    expect($transaction).not.toHaveBeenCalled();
    await expect(reset()).rejects.toThrow(ConflictException);
    committed.settings.demoDataLoaded = true;
    await expect(reset()).rejects.toThrow(ConflictException);
    committed.settings.demoDataLoaded = false;
    await load();
    tx.auditLog.findFirst.mockResolvedValueOnce(null);
    await expect(reset()).rejects.toThrow(ConflictException);
    expect(tx.auditLog.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId,
          entityId: organizationId,
          action: 'demo_data_loaded',
        }),
      })
    );
    expect(tx.control.deleteMany).not.toHaveBeenCalled();
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('rolls back on new dependencies or failed commit without removing any files', async () => {
    const { tx, committed, load, reset, deletes, storage, commit } = setup();
    await load();
    tx.$queryRaw.mockResolvedValueOnce([{ linked: true }]);
    await expect(reset()).rejects.toThrow(ConflictException);
    deletes.policy.mockResolvedValueOnce({ count: 0 });
    await expect(reset()).rejects.toThrow(ConflictException);
    commit.mockRejectedValueOnce(new Error('commit aborted'));
    await expect(reset()).rejects.toThrow('commit aborted');
    expect(committed.controls).toBe(DEMO_CONTROLS.length);
    expect(committed.settings.demoDataLoaded).toBe(true);
    expect(storage.delete).not.toHaveBeenCalled();
  });
});
