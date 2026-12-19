import { Test, TestingModule } from '@nestjs/testing';
import { VendorsService, parseFrequencyToMonths, formatFrequencyLabel } from './vendors.service';
import { PrismaService } from '../common/prisma.service';
import { AuditService } from '../common/audit.service';
import { TprmConfigService } from '../config/tprm-config.service';
import { CacheService } from '@gigachad-grc/shared';
import { BadRequestException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { CreateVendorDto } from './dto/create-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';

describe('VendorsService', () => {
  let service: VendorsService;

  const mockPrismaService = {
    vendor: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    vendorContact: {
      create: jest.fn(),
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    vendorAssessment: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    vendorRisk: {
      findMany: jest.fn(),
    },
  };

  const mockAuditService = {
    log: jest.fn(),
  };

  const mockConfigService = {
    getTierReviewFrequency: jest.fn().mockResolvedValue('annual'),
  };

  const mockCacheService = {
    get: jest.fn(),
    set: jest.fn(),
    delete: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VendorsService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: AuditService, useValue: mockAuditService },
        { provide: TprmConfigService, useValue: mockConfigService },
        { provide: CacheService, useValue: mockCacheService },
      ],
    }).compile();

    service = module.get<VendorsService>(VendorsService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('parseFrequencyToMonths', () => {
    it('should parse predefined frequencies', () => {
      expect(parseFrequencyToMonths('monthly')).toBe(1);
      expect(parseFrequencyToMonths('quarterly')).toBe(3);
      expect(parseFrequencyToMonths('semi_annual')).toBe(6);
      expect(parseFrequencyToMonths('annual')).toBe(12);
      expect(parseFrequencyToMonths('biennial')).toBe(24);
    });

    it('should parse custom frequencies', () => {
      expect(parseFrequencyToMonths('custom_18')).toBe(18);
      expect(parseFrequencyToMonths('custom_6')).toBe(6);
    });

    it('should default to annual for invalid values', () => {
      expect(parseFrequencyToMonths('invalid')).toBe(12);
      expect(parseFrequencyToMonths('custom_abc')).toBe(12);
    });
  });

  describe('formatFrequencyLabel', () => {
    it('should format predefined frequencies', () => {
      expect(formatFrequencyLabel('quarterly')).toBe('Quarterly');
      expect(formatFrequencyLabel('annual')).toBe('Annual');
    });

    it('should format custom frequencies', () => {
      expect(formatFrequencyLabel('custom_18')).toBe('18 Months');
    });
  });

  describe('findAll', () => {
    const mockVendors = [
      {
        id: 'vendor-1',
        vendorId: 'VND-001',
        name: 'Test Vendor 1',
        status: 'active',
        tier: 'tier_1',
        _count: { assessments: 2, contracts: 1 },
      },
      {
        id: 'vendor-2',
        vendorId: 'VND-002',
        name: 'Test Vendor 2',
        status: 'pending_onboarding',
        tier: 'tier_2',
        _count: { assessments: 0, contracts: 0 },
      },
    ];

    it('should return vendors with total count (happy path)', async () => {
      mockPrismaService.vendor.findMany.mockResolvedValue(mockVendors);
      mockPrismaService.vendor.count.mockResolvedValue(2);

      const result = await service.findAll({ organizationId: 'org-123' });

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('should enforce tenant isolation via organizationId filter', async () => {
      mockPrismaService.vendor.findMany.mockResolvedValue([]);
      mockPrismaService.vendor.count.mockResolvedValue(0);

      await service.findAll({ organizationId: 'org-123' });

      expect(mockPrismaService.vendor.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: 'org-123',
            deletedAt: null,
          }),
        })
      );
      expect(mockPrismaService.vendor.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: 'org-123',
          }),
        })
      );
    });

    it('should filter by tier', async () => {
      mockPrismaService.vendor.findMany.mockResolvedValue([mockVendors[0]]);
      mockPrismaService.vendor.count.mockResolvedValue(1);

      await service.findAll({ organizationId: 'org-123', tier: 'tier_1' });

      expect(mockPrismaService.vendor.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tier: 'tier_1',
          }),
        })
      );
    });

    it('should search by name', async () => {
      mockPrismaService.vendor.findMany.mockResolvedValue([mockVendors[0]]);
      mockPrismaService.vendor.count.mockResolvedValue(1);

      await service.findAll({ organizationId: 'org-123', search: 'Test' });

      expect(mockPrismaService.vendor.findMany).toHaveBeenCalled();
    });
  });

  describe('vendor onboarding and edits', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    const input = {
      name: 'Synthetic TPRM',
      category: 'cloud_provider',
      tier: 'tier_2',
      inherentRiskScore: 'high',
      dataAccess: 'customer',
      primaryContact: 'Test contact',
      contractStart: '2028-02-29',
      contractEnd: '2028-03-01',
    };

    it('accepts the onboarding form and stores its dates atomically with the vendor', async () => {
      const dto = await pipe.transform(input, { type: 'body', metatype: CreateVendorDto });
      mockPrismaService.vendor.findMany.mockResolvedValue([]);
      mockPrismaService.vendor.create.mockImplementation(async ({ data }) => ({
        ...data,
        id: 'vendor',
      }));
      await service.create(dto, 'actor', 'org');
      expect(mockPrismaService.vendor.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: input.name,
          category: input.category,
          tier: input.tier,
          inherentRiskScore: 'high',
          hasDataAccess: true,
          dataClassification: 'customer',
          primaryContact: input.primaryContact,
          contracts: {
            create: expect.objectContaining({
              status: 'draft',
              createdBy: 'actor',
              organizationId: 'org',
              startDate: new Date(input.contractStart),
              endDate: new Date(input.contractEnd),
            }),
          },
        }),
      });
    });

    it.each([
      { contractStart: '2027-01-01' },
      { contractEnd: '2027-01-02' },
      { contractStart: '2027-01-02', contractEnd: '2027-01-01' },
    ])('rejects partial or reversed dates before creating anything: %j', async (dates) => {
      await expect(service.create({ name: input.name, ...dates }, 'actor', 'org')).rejects.toThrow(
        BadRequestException
      );
      expect(mockPrismaService.vendor.create).not.toHaveBeenCalled();
    });

    it('validates calendar dates and does not allow onboarding dates on a vendor edit', async () => {
      await expect(
        pipe.transform(
          { ...input, contractStart: '2027-02-29' },
          { type: 'body', metatype: CreateVendorDto }
        )
      ).rejects.toThrow(BadRequestException);
      await expect(
        pipe.transform(input, { type: 'body', metatype: UpdateVendorDto })
      ).rejects.toThrow(BadRequestException);
    });

    it('patches contact and name without replacing risk or contract information', async () => {
      const dto = await pipe.transform(
        { name: 'Renamed vendor', primaryContact: 'New contact', website: null },
        { type: 'body', metatype: UpdateVendorDto }
      );
      mockPrismaService.vendor.findFirst.mockResolvedValue({ id: 'vendor', organizationId: 'org' });
      mockPrismaService.vendor.update.mockResolvedValue({
        id: 'vendor',
        organizationId: 'org',
        ...dto,
      });
      await service.update('vendor', dto, 'actor', 'org');
      expect(mockPrismaService.vendor.update).toHaveBeenCalledWith({
        where: { id: 'vendor' },
        data: { name: 'Renamed vendor', primaryContact: 'New contact', website: null },
      });
    });
  });

  describe('create tenant context', () => {
    it('uses the authenticated organization instead of body organizationId', async () => {
      mockPrismaService.vendor.findMany.mockResolvedValue([]);
      mockPrismaService.vendor.create.mockImplementation(async ({ data }) => ({
        id: 'vendor-a',
        ...data,
      }));

      await service.create(
        {
          organizationId: 'org-b',
          name: 'Injected Vendor',
        },
        'user-a',
        'org-a'
      );

      expect(mockPrismaService.vendor.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          organizationId: 'org-a',
          name: 'Injected Vendor',
        }),
      });
    });
  });

  describe('findOne', () => {
    const mockVendor = {
      id: 'vendor-123',
      vendorId: 'VND-001',
      name: 'Test Vendor',
      status: 'active',
      assessments: [],
      contracts: [],
      _count: { assessments: 0, contracts: 0 },
    };

    it('should return a vendor scoped to the organization', async () => {
      mockPrismaService.vendor.findFirst.mockResolvedValue(mockVendor);

      const result = await service.findOne('vendor-123', 'org-123');

      expect(mockPrismaService.vendor.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'vendor-123', organizationId: 'org-123', deletedAt: null },
        })
      );
      expect(result).toEqual(mockVendor);
    });

    it('should throw NotFoundException if vendor not found', async () => {
      mockPrismaService.vendor.findFirst.mockResolvedValue(null);

      await expect(service.findOne('nonexistent', 'org-123')).rejects.toThrow(NotFoundException);
    });
  });
});
