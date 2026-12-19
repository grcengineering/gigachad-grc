import { Test, TestingModule } from '@nestjs/testing';
import { validate } from 'class-validator';
import { RiskService } from './risk.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RiskWorkflowService } from './risk-workflow.service';
import { RiskWorkflowTasksService } from './risk-workflow-tasks.service';
import {
  RiskFilterDto,
  CreateRiskDto,
  UpdateRiskDto,
  LinkControlDto,
  RiskCategory,
  RiskSource,
  InitialSeverity,
  RiskIntakeStatus,
  RiskTreatmentStatus,
  TreatmentDecision,
  ValidateRiskDto,
} from './dto/risk.dto';
import { CacheService } from '@gigachad-grc/shared';

describe('RiskService', () => {
  let service: RiskService;
  let workflow: RiskWorkflowService;

  const mockPrismaService = {
    $transaction: jest.fn(),
    risk: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
      groupBy: jest.fn(),
    },
    riskControl: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    riskAssessment: {
      findMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
    },
    riskTreatment: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    riskHistory: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    control: {
      findFirst: jest.fn(),
      count: jest.fn(),
    },
    asset: {
      count: jest.fn(),
    },
    user: {
      findFirst: jest.fn(),
      count: jest.fn(),
    },
    workspace: {
      findFirst: jest.fn(),
    },
  };

  const mockAuditService = {
    log: jest.fn(),
    logCreate: jest.fn(),
    logUpdate: jest.fn(),
    logDelete: jest.fn(),
  };

  const mockCacheService = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
  };

  const mockRiskWorkflowTasksService = {
    createTasks: jest.fn(),
    getTasksForRisk: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RiskService,
        RiskWorkflowService,
        { provide: NotificationsService, useValue: {} },
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: CacheService,
          useValue: mockCacheService,
        },
        {
          provide: RiskWorkflowTasksService,
          useValue: mockRiskWorkflowTasksService,
        },
      ],
    }).compile();

    service = module.get<RiskService>(RiskService);
    workflow = module.get<RiskWorkflowService>(RiskWorkflowService);

    // Reset mocks
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register and workflow regressions', () => {
    it('rejects whitespace in required intake fields, edits and rejection reasons', async () => {
      const create = Object.assign(new CreateRiskDto(), { title: '  ', description: '\n' });
      expect((await validate(create)).map((error) => error.property)).toEqual([
        'title',
        'description',
      ]);
      const edit = Object.assign(new UpdateRiskDto(), { description: '  ' });
      expect((await validate(edit)).map((error) => error.property)).toEqual(['description']);
      const reject = Object.assign(new ValidateRiskDto(), { approved: false, reason: ' ' });
      expect((await validate(reject)).map((error) => error.property)).toEqual(['reason']);
      expect(await validate(Object.assign(new ValidateRiskDto(), { approved: true }))).toHaveLength(
        0
      );
    });

    it('applies dashboard slices to both count and results without using them as intake statuses', async () => {
      mockPrismaService.risk.findMany.mockResolvedValue([]);
      mockPrismaService.risk.count.mockResolvedValue(0);
      await service.findAllLight('org-1', { isOpen: 'true', category: RiskCategory.TECHNICAL });
      const where = mockPrismaService.risk.findMany.mock.calls[0][0].where;
      expect(where).toMatchObject({
        organizationId: 'org-1',
        deletedAt: null,
        category: 'technical',
      });
      expect(where.status.in).toContain(RiskIntakeStatus.RISK_IDENTIFIED);
      expect(where.status.in).not.toContain(RiskIntakeStatus.NOT_A_RISK);
      expect(mockPrismaService.risk.count).toHaveBeenCalledWith({ where });
      await service.findAllLight('org-1', { treatment: 'mitigated_this_month' });
      const slice = mockPrismaService.risk.findMany.mock.calls[1][0].where;
      expect(slice.treatment).toEqual({
        status: RiskTreatmentStatus.RISK_MITIGATION_COMPLETE,
        mitigationActualDate: { gte: expect.any(Date), lte: expect.any(Date) },
      });
      expect(slice.treatment.mitigationActualDate.gte.getUTCDate()).toBe(1);
      expect(mockPrismaService.risk.count).toHaveBeenCalledWith({ where: slice });
    });

    it('uses inclusive historical UTC days and the selected risk filters for trends', async () => {
      mockPrismaService.riskHistory.findMany.mockResolvedValueOnce([
        { action: 'risk_submitted', changedAt: new Date('2020-02-29T23:59:59.999Z') },
      ]);
      const trends = await service.getTrend('org-1', 90, {
        periodStart: '2020-02-29',
        periodEnd: '2020-02-29',
        category: RiskCategory.TECHNICAL,
        status: RiskIntakeStatus.NOT_A_RISK,
      });
      expect(mockPrismaService.riskHistory.findMany.mock.calls[0][0].where).toMatchObject({
        risk: {
          organizationId: 'org-1',
          deletedAt: null,
          category: 'technical',
          status: 'not_a_risk',
        },
        changedAt: {
          gte: new Date('2020-02-29T00:00:00Z'),
          lte: new Date('2020-02-29T23:59:59.999Z'),
        },
      });
      expect(trends).toEqual([
        { week: '2020-02-23', created: 1, assessed: 0, mitigated: 0, accepted: 0 },
      ]);
      await expect(
        service.getTrend('org-1', 90, {
          periodStart: '2020-03-01',
          periodEnd: '2020-02-29',
        })
      ).rejects.toThrow('valid date range');
    });

    it('records the plan date without starting an assessment and reads it from the latest revision', async () => {
      const risk = {
        id: 'risk-1',
        riskId: 'RISK-1',
        title: 'Example',
        assets: [],
        history: [],
        controls: [],
        scenarios: [],
      };
      const updated = { ...risk, treatmentPlan: 'mitigate' };
      mockPrismaService.risk.findFirst.mockResolvedValueOnce(risk).mockResolvedValueOnce(updated);
      mockPrismaService.risk.update.mockResolvedValueOnce(updated);
      mockPrismaService.$transaction.mockImplementationOnce((ops) => Promise.all(ops));
      await service.updateTreatment(
        'risk-1',
        'org-1',
        {
          treatmentPlan: TreatmentDecision.MITIGATE,
          treatmentDueDate: '2027-03-12',
        },
        'user-1'
      );
      const revision = mockPrismaService.riskHistory.create.mock.calls[0][0].data;
      expect(revision.changes.treatmentDueDate).toBe('2027-03-12T00:00:00.000Z');
      mockPrismaService.riskHistory.findFirst.mockResolvedValueOnce(revision);
      const detail = await service.findOne('risk-1', 'org-1');
      expect(detail.treatmentDueDate).toEqual(new Date('2027-03-12T00:00:00.000Z'));
      expect(mockPrismaService.riskTreatment.create).not.toHaveBeenCalled();
      expect(mockCacheService.del).toHaveBeenCalledWith('risk:dashboard:org-1');
    });
  });

  describe('findAll', () => {
    const defaultFilters: RiskFilterDto = {};

    it('should return risks for an organization', async () => {
      const mockRisks = [
        {
          id: '1',
          title: 'Risk 1',
          inherentRiskLevel: 'high',
          organizationId: 'org-1',
          assessment: null,
          treatment: null,
          _count: { assets: 0, controls: 0, scenarios: 0 },
        },
        {
          id: '2',
          title: 'Risk 2',
          inherentRiskLevel: 'medium',
          organizationId: 'org-1',
          assessment: null,
          treatment: null,
          _count: { assets: 0, controls: 0, scenarios: 0 },
        },
      ];

      mockPrismaService.risk.findMany.mockResolvedValue(mockRisks);
      mockPrismaService.risk.count.mockResolvedValue(2);

      const result = await service.findAll('org-1', defaultFilters);

      expect(result).toBeDefined();
      expect(mockPrismaService.risk.findMany).toHaveBeenCalled();
    });

    it('should filter risks by status', async () => {
      const filters: RiskFilterDto = { status: RiskIntakeStatus.RISK_IDENTIFIED };
      mockPrismaService.risk.findMany.mockResolvedValue([]);
      mockPrismaService.risk.count.mockResolvedValue(0);

      await service.findAll('org-1', filters);

      expect(mockPrismaService.risk.findMany).toHaveBeenCalled();
    });

    it('should filter risks by category', async () => {
      const filters: RiskFilterDto = { category: RiskCategory.OPERATIONAL };
      mockPrismaService.risk.findMany.mockResolvedValue([]);
      mockPrismaService.risk.count.mockResolvedValue(0);

      await service.findAll('org-1', filters);

      expect(mockPrismaService.risk.findMany).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return a risk with full details', async () => {
      const mockRisk = {
        id: '1',
        title: 'Risk 1',
        inherentRiskLevel: 'high',
        organizationId: 'org-1',
        controls: [],
        treatment: null,
        assessment: null,
        assets: [],
        scenarios: [],
        history: [],
        reporter: null,
        owner: null,
        grcSme: null,
        riskAssessor: null,
        executiveApprover: null,
      };

      mockPrismaService.risk.findFirst.mockResolvedValue(mockRisk);

      const result = await service.findOne('1', 'org-1');

      expect(result).toBeDefined();
      expect(mockPrismaService.risk.findFirst).toHaveBeenCalled();
    });

    it('should throw NotFoundException when risk not found', async () => {
      mockPrismaService.risk.findFirst.mockResolvedValue(null);

      await expect(service.findOne('nonexistent', 'org-1')).rejects.toThrow();
    });
  });

  describe('create', () => {
    const createDto = {
      title: 'New Risk',
      description: 'Test risk description',
      source: RiskSource.EMPLOYEE_REPORTING,
      initialSeverity: InitialSeverity.MEDIUM,
    } satisfies CreateRiskDto;

    function mockAllocation(next: string, lock = Promise.resolve()) {
      const tx = {
        $queryRaw: jest.fn().mockReturnValueOnce(lock).mockResolvedValueOnce([{ next }]),
        risk: { create: jest.fn(async ({ data }) => ({ id: 'new-id', ...data })) },
      };
      mockPrismaService.$transaction.mockImplementationOnce((run) => run(tx));
      return tx;
    }

    it.each([
      ['1', 'RISK-0001'],
      ['10000', 'RISK-10000'],
      ['9007199254740993', 'RISK-9007199254740993'],
    ])('formats the next number %s without truncation or rounding', async (next, expected) => {
      const tx = mockAllocation(next);
      const result = await service.create('org-1', createDto, 'user-1');

      expect(result.riskId).toBe(expected);
      expect(tx.risk.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ organizationId: 'org-1', riskId: expected }),
        })
      );
    });

    it('queries the numeric maximum including soft-deleted RISK-0027 across all padding widths', async () => {
      const tx = mockAllocation('28');
      const result = await service.create('org-1', createDto, 'user-1');

      expect(result.riskId).toBe('RISK-0028');
      const [[lock, lockOrg], [read, readOrg]] = tx.$queryRaw.mock.calls;
      expect(lock.join('?')).toContain('FROM organizations WHERE id = ? FOR NO KEY UPDATE');
      expect(lockOrg).toBe('org-1');
      const sql = read.join('?');
      expect(sql).toContain('FROM risks');
      expect(sql).toContain('organization_id = ?');
      expect(readOrg).toBe('org-1');
      expect(sql).not.toContain('deleted_at');
      expect(sql).toContain("risk_id ~* '^RISK-[0-9]+$'");
      expect(sql).toContain('MAX(substring(risk_id FROM 6)::numeric)');
      expect(mockPrismaService.risk.count).not.toHaveBeenCalled();
    });

    it('waits for the organization lock before intake reads the next number after a concurrent create', async () => {
      let release: () => void;
      const waiting = new Promise<void>((resolve) => {
        release = resolve;
      });
      const intakeTx = mockAllocation('29', waiting);
      const createTx = mockAllocation('28');
      const intake = workflow.submitRiskIntake('org-1', createDto, 'user-2');
      const created = await service.create('org-1', createDto, 'user-1');

      expect(created.riskId).toBe('RISK-0028');
      expect(intakeTx.$queryRaw.mock.calls).toEqual([createTx.$queryRaw.mock.calls[0]]);
      expect(intakeTx.risk.create).not.toHaveBeenCalled();
      release();
      await expect(intake).resolves.toMatchObject({ riskId: 'RISK-029' });
      expect(intakeTx.$queryRaw.mock.calls[1]).toEqual(createTx.$queryRaw.mock.calls[1]);
      expect(mockPrismaService.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'ReadCommitted',
      });
    });

    it('does not record submission side effects if the insert fails', async () => {
      const tx = mockAllocation('28');
      tx.risk.create.mockRejectedValueOnce(new Error('insert failed'));
      await expect(service.create('org-1', createDto, 'user-1')).rejects.toThrow('insert failed');
      expect(mockPrismaService.riskHistory.create).not.toHaveBeenCalled();
      expect(mockAuditService.log).not.toHaveBeenCalled();
      expect(mockCacheService.del).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should update an existing risk', async () => {
      const existingRisk = {
        id: '1',
        title: 'Risk 1',
        organizationId: 'org-1',
      };

      const updateDto: UpdateRiskDto = { title: 'Updated Risk' };

      mockPrismaService.risk.findFirst.mockResolvedValue(existingRisk);
      mockPrismaService.risk.update.mockResolvedValue({
        ...existingRisk,
        ...updateDto,
        assessment: null,
        treatment: null,
        _count: { assets: 0, controls: 0, scenarios: 0 },
      });
      mockPrismaService.riskHistory.create.mockResolvedValue({});

      const result = await service.update('1', 'org-1', updateDto, 'user-1');

      expect(result).toBeDefined();
    });
  });

  describe('delete', () => {
    it('should soft delete a risk', async () => {
      const existingRisk = {
        id: '1',
        title: 'Risk 1',
        organizationId: 'org-1',
      };

      mockPrismaService.risk.findFirst.mockResolvedValue(existingRisk);
      mockPrismaService.risk.update.mockResolvedValue({
        ...existingRisk,
        deletedAt: new Date(),
      });
      mockPrismaService.riskHistory.create.mockResolvedValue({});

      await service.delete('1', 'org-1', 'user-1');

      expect(mockPrismaService.risk.update).toHaveBeenCalled();
    });
  });

  describe('linkControl', () => {
    it('should link a control to a risk', async () => {
      const existingRisk = { id: 'risk-1', organizationId: 'org-1' };
      const existingControl = { id: 'control-1' };
      const dto: LinkControlDto = { controlId: 'control-1' };

      mockPrismaService.risk.findFirst.mockResolvedValue(existingRisk);
      mockPrismaService.control.findFirst.mockResolvedValue(existingControl);
      mockPrismaService.riskControl.findUnique.mockResolvedValue(null);
      mockPrismaService.riskControl.create.mockResolvedValue({
        riskId: 'risk-1',
        controlId: 'control-1',
      });
      mockPrismaService.riskHistory.create.mockResolvedValue({});

      await service.linkControl('risk-1', 'org-1', dto, 'user-1');

      expect(mockPrismaService.riskControl.create).toHaveBeenCalled();
    });

    it('rejects a control owned by Org B', async () => {
      mockPrismaService.risk.findFirst.mockResolvedValue({
        id: 'risk-a',
        organizationId: 'org-a',
      });
      mockPrismaService.control.findFirst.mockResolvedValue(null);

      await expect(
        service.linkControl('risk-a', 'org-a', { controlId: 'control-b' }, 'user-a')
      ).rejects.toThrow();
      expect(mockPrismaService.riskControl.create).not.toHaveBeenCalled();
    });
  });

  describe('workspace integrity', () => {
    it('rejects creating a risk in a foreign or non-member workspace', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({
        role: 'compliance_manager',
      });
      mockPrismaService.workspace.findFirst.mockResolvedValue(null);

      await expect(
        service.create(
          'org-a',
          {
            title: 'Injected risk',
            description: 'Should not be created',
            source: RiskSource.EMPLOYEE_REPORTING,
            initialSeverity: InitialSeverity.MEDIUM,
            workspaceId: 'workspace-b',
          },
          'user-a'
        )
      ).rejects.toThrow();
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
      expect(mockPrismaService.risk.create).not.toHaveBeenCalled();
    });
  });
});
