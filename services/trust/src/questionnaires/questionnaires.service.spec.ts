import { Test, TestingModule } from '@nestjs/testing';
import { QuestionnairesService } from './questionnaires.service';
import { PrismaService } from '../common/prisma.service';
import { AuditService } from '../common/audit.service';
import { CacheService } from '@gigachad-grc/shared';
import { NotFoundException } from '@nestjs/common';
import { QuestionnaireStatus } from '@prisma/client';

describe('QuestionnairesService', () => {
  let service: QuestionnairesService;

  const mockPrismaService = {
    $transaction: jest.fn(),
    questionnaireRequest: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    questionnaireQuestion: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    knowledgeBase: {
      findMany: jest.fn(),
    },
  };

  const mockAuditService = {
    log: jest.fn(),
  };

  const mockCacheService = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuestionnairesService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: AuditService, useValue: mockAuditService },
        { provide: CacheService, useValue: mockCacheService },
      ],
    }).compile();

    service = module.get<QuestionnairesService>(QuestionnairesService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const mockCreateDto = {
      organizationId: 'org-123',
      title: 'Security Questionnaire',
      requesterName: 'John Doe',
      requesterEmail: 'john@example.com',
      company: 'Acme Corp',
    };

    const mockCreatedQuestionnaire = {
      id: 'quest-123',
      ...mockCreateDto,
      status: 'pending',
      priority: 'medium',
      questions: [],
    };

    it('should create a questionnaire', async () => {
      mockPrismaService.questionnaireRequest.create.mockResolvedValue(mockCreatedQuestionnaire);

      const result = await service.create(mockCreateDto, 'user-123');

      expect(mockPrismaService.questionnaireRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: 'Security Questionnaire',
            requesterName: 'John Doe',
          }),
        })
      );
      expect(mockAuditService.log).toHaveBeenCalled();
      expect(result).toEqual(mockCreatedQuestionnaire);
    });

    it('should set default status and priority', async () => {
      mockPrismaService.questionnaireRequest.create.mockResolvedValue(mockCreatedQuestionnaire);

      await service.create(mockCreateDto, 'user-123');

      expect(mockPrismaService.questionnaireRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'pending',
            priority: 'medium',
          }),
        })
      );
    });

    it('creates every imported question inside the request write and expires the queue', async () => {
      mockPrismaService.questionnaireRequest.create.mockResolvedValue(mockCreatedQuestionnaire);
      await service.create({ ...mockCreateDto, questions: ['First?', 'Second?'] }, 'user-123');
      expect(mockPrismaService.questionnaireRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            questions: {
              create: [
                { questionNumber: '1', questionText: 'First?' },
                { questionNumber: '2', questionText: 'Second?' },
              ],
            },
          }),
        })
      );
      expect(mockPrismaService.questionnaireQuestion.create).not.toHaveBeenCalled();
      expect(mockCacheService.del).toHaveBeenCalledWith('questionnaire-dashboard-queue:org-123');
    });

    it('does not report success if nested question creation fails', async () => {
      mockPrismaService.questionnaireRequest.create.mockRejectedValueOnce(
        new Error('Write failed')
      );
      await expect(
        service.create({ ...mockCreateDto, questions: ['First?'] }, 'user-123')
      ).rejects.toThrow('Write failed');
      expect(mockAuditService.log).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    const mockQuestionnaires = [
      {
        id: 'quest-1',
        title: 'Questionnaire 1',
        status: 'pending',
        priority: 'high',
        questions: [{ id: 'q-1', status: 'pending' }],
      },
      {
        id: 'quest-2',
        title: 'Questionnaire 2',
        status: 'in_progress',
        priority: 'medium',
        questions: [{ id: 'q-2', status: 'answered' }],
      },
    ];

    it('should return all questionnaires for an organization', async () => {
      mockPrismaService.questionnaireRequest.findMany.mockResolvedValue(mockQuestionnaires);

      const result = await service.findAll('org-123');

      expect(mockPrismaService.questionnaireRequest.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org-123', deletedAt: null },
        include: expect.any(Object),
        orderBy: expect.any(Array),
      });
      expect(result).toEqual(mockQuestionnaires);
    });

    it('should filter by status', async () => {
      mockPrismaService.questionnaireRequest.findMany.mockResolvedValue([mockQuestionnaires[0]]);

      await service.findAll('org-123', { status: 'pending' });

      expect(mockPrismaService.questionnaireRequest.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org-123', deletedAt: null, status: 'pending' },
        include: expect.any(Object),
        orderBy: expect.any(Array),
      });
    });

    it('should filter by assignedTo', async () => {
      mockPrismaService.questionnaireRequest.findMany.mockResolvedValue([]);

      await service.findAll('org-123', { assignedTo: 'user-123' });

      expect(mockPrismaService.questionnaireRequest.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org-123', deletedAt: null, assignedTo: 'user-123' },
        include: expect.any(Object),
        orderBy: expect.any(Array),
      });
    });

    it('maps the Completed tab to request statuses and rejects unknown filters', async () => {
      await service.findAll('org-123', { status: 'completed' });
      expect(mockPrismaService.questionnaireRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId: 'org-123',
            deletedAt: null,
            status: { in: ['answered', 'approved'] },
          },
        })
      );
      await expect(service.findAll('org-123', { status: 'not-a-status' })).rejects.toThrow(
        'Unknown questionnaire status'
      );
    });

    it('should filter by priority', async () => {
      mockPrismaService.questionnaireRequest.findMany.mockResolvedValue([mockQuestionnaires[0]]);

      await service.findAll('org-123', { priority: 'high' });

      expect(mockPrismaService.questionnaireRequest.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org-123', deletedAt: null, priority: 'high' },
        include: expect.any(Object),
        orderBy: expect.any(Array),
      });
    });
  });

  describe('findOne', () => {
    const mockQuestionnaire = {
      id: 'quest-123',
      title: 'Test Questionnaire',
      status: 'in_progress',
      questions: [],
    };

    it('should return a questionnaire by id', async () => {
      mockPrismaService.questionnaireRequest.findFirst.mockResolvedValue(mockQuestionnaire);

      const result = await service.findOne('quest-123', 'org-123');

      expect(mockPrismaService.questionnaireRequest.findFirst).toHaveBeenCalledWith({
        where: { id: 'quest-123', organizationId: 'org-123', deletedAt: null },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockQuestionnaire);
    });

    it('should throw NotFoundException if questionnaire not found', async () => {
      mockPrismaService.questionnaireRequest.findFirst.mockResolvedValue(null);

      await expect(service.findOne('nonexistent', 'org-123')).rejects.toThrow(NotFoundException);
    });
  });

  describe('answer progress', () => {
    it.each([
      ['partial', 'First reply', ['completed', 'pending'], 'pending', 'in_progress'],
      ['complete', 'Second reply', ['completed', 'completed'], 'in_progress', 'answered'],
      ['clear', '', ['pending', 'pending'], 'in_progress', 'pending'],
      ['approved', 'Reply', ['completed'], 'approved', 'approved'],
    ] as const)(
      'keeps the question and request consistent on %s',
      async (_, answerText, statuses, status, expected) => {
        mockPrismaService.$transaction.mockImplementationOnce((execute) =>
          execute(mockPrismaService)
        );
        mockPrismaService.questionnaireQuestion.findFirst.mockResolvedValueOnce({
          id: 'question',
          questionnaireId: 'request',
          questionnaire: { organizationId: 'org-123' },
        });
        mockPrismaService.questionnaireRequest.update.mockResolvedValueOnce({
          status,
          questions: statuses.map((value) => ({ status: value })),
        });
        await service.updateQuestion('question', { answerText }, 'user-123', 'org-123');
        expect(mockPrismaService.questionnaireQuestion.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              answerText,
              status: answerText ? 'completed' : 'pending',
            }),
          })
        );
        if (expected === 'approved') {
          expect(mockPrismaService.questionnaireRequest.update).toHaveBeenCalledTimes(1);
        } else {
          expect(mockPrismaService.questionnaireRequest.update).toHaveBeenLastCalledWith({
            where: { id: 'request' },
            data: {
              status: expected,
              completedAt: expected === 'answered' ? expect.any(Date) : null,
            },
          });
        }
        expect(mockCacheService.del).toHaveBeenCalledWith('questionnaire-dashboard-queue:org-123');
      }
    );
  });

  describe('update', () => {
    const mockUpdateDto = {
      title: 'Updated Questionnaire',
      status: QuestionnaireStatus.answered,
    };

    const mockUpdatedQuestionnaire = {
      id: 'quest-123',
      ...mockUpdateDto,
    };

    it('should update a questionnaire', async () => {
      mockPrismaService.questionnaireRequest.findFirst.mockResolvedValue({
        id: 'quest-123',
        organizationId: 'org-123',
        questions: [],
      });
      mockPrismaService.questionnaireRequest.update.mockResolvedValue(mockUpdatedQuestionnaire);

      const result = await service.update('quest-123', mockUpdateDto, 'user-123', 'org-123');

      expect(mockPrismaService.questionnaireRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'quest-123' },
          data: expect.objectContaining({
            title: 'Updated Questionnaire',
          }),
        })
      );
      expect(result.title).toBe('Updated Questionnaire');
    });

    it('should throw NotFoundException if questionnaire not found', async () => {
      mockPrismaService.questionnaireRequest.findFirst.mockResolvedValue(null);

      await expect(
        service.update('nonexistent', mockUpdateDto, 'user-123', 'org-123')
      ).rejects.toThrow(NotFoundException);
    });
  });
});
