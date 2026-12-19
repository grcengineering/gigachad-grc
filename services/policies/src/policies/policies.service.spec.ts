import { Test, TestingModule } from '@nestjs/testing';
import { PoliciesService } from './policies.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotFoundException } from '@nestjs/common';
import { LocalStorageProvider, STORAGE_PROVIDER } from '@gigachad-grc/shared';
import { PolicyStatus } from '@prisma/client';
import { PolicyStatus as PolicyStatusDto } from './dto/policy.dto';

describe('PoliciesService', () => {
  let service: PoliciesService;

  const mockPrismaService = {
    policy: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    policyVersion: {
      create: jest.fn(),
    },
    policyStatusHistory: {
      create: jest.fn(),
    },
    user: {
      findFirst: jest.fn(),
    },
    control: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    policyControlLink: {
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  const mockAuditService = {
    log: jest.fn(),
  };

  const mockStorageProvider = {
    upload: jest.fn(),
    exists: jest.fn(),
    download: jest.fn(),
    delete: jest.fn(),
    getUrl: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PoliciesService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: AuditService, useValue: mockAuditService },
        { provide: STORAGE_PROVIDER, useValue: mockStorageProvider },
      ],
    }).compile();

    service = module.get<PoliciesService>(PoliciesService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    const mockPolicies = [
      {
        id: 'policy-1',
        title: 'Information Security Policy',
        status: 'published',
        _count: { controlLinks: 5, versions: 2 },
      },
      {
        id: 'policy-2',
        title: 'Data Protection Policy',
        status: 'draft',
        _count: { controlLinks: 3, versions: 1 },
      },
    ];

    it('should return paginated policies', async () => {
      mockPrismaService.policy.findMany.mockResolvedValue(mockPolicies);
      mockPrismaService.policy.count.mockResolvedValue(2);

      const result = await service.findAll('org-123', { page: 1, limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
    });

    it('should filter by status', async () => {
      mockPrismaService.policy.findMany.mockResolvedValue([mockPolicies[1]]);
      mockPrismaService.policy.count.mockResolvedValue(1);

      await service.findAll('org-123', { status: [PolicyStatusDto.DRAFT] });

      expect(mockPrismaService.policy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: 'org-123',
            deletedAt: null,
          }),
        })
      );
    });

    it('should search across multiple fields', async () => {
      mockPrismaService.policy.findMany.mockResolvedValue([mockPolicies[0]]);
      mockPrismaService.policy.count.mockResolvedValue(1);

      await service.findAll('org-123', { search: 'security' });

      expect(mockPrismaService.policy.findMany).toHaveBeenCalled();
    });

    it('should handle empty results', async () => {
      mockPrismaService.policy.findMany.mockResolvedValue([]);
      mockPrismaService.policy.count.mockResolvedValue(0);

      const result = await service.findAll('org-123', {});

      expect(result.data).toHaveLength(0);
      expect(result.meta.total).toBe(0);
    });
  });

  describe('findOne', () => {
    const mockPolicy = {
      id: 'policy-123',
      title: 'Test Policy',
      status: 'published',
      owner: { id: 'user-1', displayName: 'John Doe', email: 'john@test.com' },
      controlLinks: [],
      versions: [],
      statusHistory: [],
    };

    it('should return a policy by id', async () => {
      mockPrismaService.policy.findFirst.mockResolvedValue(mockPolicy);

      const result = await service.findOne('policy-123', 'org-123');

      expect(mockPrismaService.policy.findFirst).toHaveBeenCalledWith({
        where: { id: 'policy-123', organizationId: 'org-123', deletedAt: null },
        include: expect.objectContaining({
          versions: { orderBy: { createdAt: 'desc' }, take: 10 },
        }),
      });
      expect(result).toEqual(mockPolicy);
    });

    it('should throw NotFoundException if policy not found', async () => {
      mockPrismaService.policy.findFirst.mockResolvedValue(null);

      await expect(service.findOne('nonexistent', 'org-123')).rejects.toThrow(NotFoundException);
    });

    it('returns a guarded application stream for local policy downloads', async () => {
      const storage = new LocalStorageProvider({ type: 'local' });
      const policies = new PoliciesService(
        mockPrismaService as never,
        mockAuditService as never,
        storage
      );
      mockPrismaService.policy.findFirst.mockResolvedValueOnce({
        ...mockPolicy,
        filename: 'draft.txt',
        storagePath: 'policies/org-123/policy-123/1.9/draft.txt',
      });
      await expect(policies.getDownloadUrl(mockPolicy.id, 'org-123')).resolves.toEqual({
        url: '/api/policies/policy-123/preview',
        filename: 'draft.txt',
      });
    });

    it('clears an explicitly empty review date while preserving an omitted effective date', async () => {
      mockPrismaService.policy.findFirst.mockResolvedValueOnce(mockPolicy);
      mockPrismaService.policy.update.mockResolvedValueOnce(mockPolicy);
      await service.update(mockPolicy.id, 'org-123', 'user-1', { nextReviewDate: null });
      expect(mockPrismaService.policy.update).toHaveBeenCalledWith({
        where: { id: mockPolicy.id },
        data: expect.objectContaining({ nextReviewDue: null, effectiveDate: undefined }),
      });
    });
  });

  describe('getStats', () => {
    it('should return policy statistics', async () => {
      mockPrismaService.policy.count
        .mockResolvedValueOnce(10) // total
        .mockResolvedValueOnce(2) // draft
        .mockResolvedValueOnce(1) // in_review
        .mockResolvedValueOnce(3) // approved
        .mockResolvedValueOnce(3) // published
        .mockResolvedValueOnce(1) // retired
        .mockResolvedValueOnce(2); // overdueReview

      const result = await service.getStats('org-123');

      expect(result).toEqual({
        total: 10,
        draft: 2,
        inReview: 1,
        approved: 3,
        published: 3,
        retired: 1,
        overdueReview: 2,
      });
    });

    it('should filter overdue reviews correctly', async () => {
      mockPrismaService.policy.count.mockResolvedValue(0);

      await service.getStats('org-123');

      // Verify the last count call checks for overdue reviews
      expect(mockPrismaService.policy.count).toHaveBeenCalledWith({
        where: expect.objectContaining({
          organizationId: 'org-123',
          nextReviewDue: { lt: expect.any(Date) },
          status: { notIn: [PolicyStatus.retired, PolicyStatus.draft] },
          deletedAt: null,
        }),
      });
    });
  });

  describe('delete', () => {
    const user = { organizationId: 'org-a', userId: 'user-a', keycloakId: 'dev-user-a' };
    const actor = { id: 'user-a', email: 'admin@example.test', displayName: 'Admin A' };
    const policy = {
      id: 'policy-a',
      title: 'Policy A',
      filename: 'policy.pdf',
      mimeType: 'application/pdf',
      storagePath: 'policies/org-a/policy-a/2.0/policy.pdf',
      versions: [
        { storagePath: 'policies/org-a/policy-a/2.0/policy.pdf' },
        { storagePath: 'policies/org-a/policy-a/1.0/policy.pdf' },
      ],
    };

    beforeEach(() => {
      mockPrismaService.policy.findFirst.mockResolvedValue(policy);
      mockPrismaService.user.findFirst.mockResolvedValue(actor);
    });

    it.each([
      [user, { id: user.userId }],
      [{ ...user, userId: 'subject-a', keycloakId: 'subject-a' }, { keycloakId: 'subject-a' }],
    ] as const)('soft deletes using the local actor resolved by %j', async (context, identity) => {
      await expect(service.delete(policy.id, context)).resolves.toEqual({ success: true });

      expect(mockPrismaService.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ...identity, organizationId: 'org-a', status: 'active' },
        })
      );
      expect(mockPrismaService.policy.update).toHaveBeenCalledWith({
        where: { id: policy.id, organizationId: 'org-a', deletedAt: null },
        data: { deletedAt: expect.any(Date), deletedBy: actor.id },
      });
      expect(mockStorageProvider.delete).not.toHaveBeenCalled();
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'deleted',
          userId: actor.id,
          organizationId: 'org-a',
          entityId: policy.id,
          changes: { before: policy },
        })
      );
    });

    it('keeps the current file previewable and every version intact if persistence fails', async () => {
      const failure = new Error('write failed');
      mockPrismaService.policy.update.mockRejectedValueOnce(failure);
      mockStorageProvider.exists.mockResolvedValueOnce(true);
      const stream = Buffer.from('policy');
      mockStorageProvider.download.mockResolvedValueOnce(stream);

      await expect(service.delete(policy.id, user)).rejects.toBe(failure);
      expect(mockStorageProvider.delete).not.toHaveBeenCalled();
      expect(mockAuditService.log).not.toHaveBeenCalled();
      await expect(service.streamFile(policy.id, user.organizationId)).resolves.toMatchObject({
        stream,
        filename: policy.filename,
      });
      expect(mockStorageProvider.download).toHaveBeenCalledWith(policy.storagePath);
    });

    it('rejects a missing actor ID before Prisma can omit the identity filter', async () => {
      await expect(service.delete(policy.id, { ...user, userId: '' })).rejects.toThrow(
        NotFoundException
      );
      expect(mockPrismaService.user.findFirst).not.toHaveBeenCalled();
      expect(mockPrismaService.policy.update).not.toHaveBeenCalled();
    });

    it('does not delete without an active actor in the organization', async () => {
      mockPrismaService.user.findFirst.mockResolvedValueOnce(null);
      await expect(service.delete(policy.id, user)).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.policy.update).not.toHaveBeenCalled();
      expect(mockStorageProvider.delete).not.toHaveBeenCalled();
      expect(mockAuditService.log).not.toHaveBeenCalled();
    });
  });

  describe('tenant integrity', () => {
    it('rejects linking an Org B control to an Org A policy', async () => {
      mockPrismaService.policy.findFirst.mockResolvedValue({
        id: 'policy-a',
        organizationId: 'org-a',
        title: 'Policy A',
        controlLinks: [],
        versions: [],
        statusHistory: [],
      });
      mockPrismaService.control.findMany.mockResolvedValue([]);

      await expect(
        service.linkToControls('policy-a', 'org-a', 'user-a', ['control-b'])
      ).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.policyControlLink.createMany).not.toHaveBeenCalled();
    });

    it('allows linking a visible global control to a tenant policy', async () => {
      mockPrismaService.policy.findFirst.mockResolvedValue({
        id: 'policy-a',
        organizationId: 'org-a',
        title: 'Policy A',
        controlLinks: [],
        versions: [],
        statusHistory: [],
      });
      mockPrismaService.control.findMany.mockResolvedValue([
        { id: 'global-control', controlId: 'AC-1', title: 'Access control' },
      ]);
      mockPrismaService.policyControlLink.createMany.mockResolvedValue({ count: 1 });

      await service.linkToControls('policy-a', 'org-a', 'user-a', ['global-control']);

      expect(mockPrismaService.control.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [{ organizationId: 'org-a' }, { organizationId: null }],
          }),
        })
      );
      expect(mockPrismaService.policyControlLink.createMany).toHaveBeenCalled();
    });
  });
});
