import { Prisma } from '@prisma/client';
import { ValidationPipe } from '@nestjs/common';
import { BCDRDashboardService } from './bcdr-dashboard.service';
import { BCDRPlansService } from './bcdr-plans.service';
import { BusinessProcessesService } from './business-processes.service';
import { DRTestsService } from './dr-tests.service';
import {
  CreateExerciseTemplateDto,
  CriticalityTier,
  ImpactLevel,
  PlanStatus,
  PlanType,
  TestStatus,
  TestType,
  UpdateExerciseTemplateDto,
} from './dto/bcdr.dto';

describe('BC/DR template validation', () => {
  it.each([CreateExerciseTemplateDto, UpdateExerciseTemplateDto])(
    'preserves JSON object fields in %p through the controls validation pipe',
    async (metatype) => {
      const pipe = new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      });
      const payload = {
        templateId: 'qa-template',
        title: 'Synthetic walkthrough',
        category: 'infrastructure',
        scenarioType: 'tabletop',
        scenarioNarrative: 'Exercise handover',
        discussionQuestions: [{ question: 'Who coordinates?' }, { question: 'Who records?' }],
        injects: [{ description: 'Service restored' }],
        expectedDecisions: [{ decision: 'Review' }],
        participantRoles: [{ role: 'Coordinator' }],
      };
      const transformed = await pipe.transform(payload, { type: 'body', metatype });
      expect(JSON.parse(JSON.stringify(transformed))).toEqual(payload);
    }
  );
});

describe('BC/DR register query contracts', () => {
  it('keeps upcoming dates intact when preparing dashboard counts for JSON', async () => {
    const stats = { getStats: async () => ({ total: 1n }) };
    const tests = {
      ...stats,
      getUpcomingTests: async () => [{ scheduled_date: new Date('2027-01-11T00:00:00Z') }],
    };
    const service = new BCDRDashboardService(
      { $queryRaw: async () => [] } as never,
      stats as never,
      stats as never,
      tests as never,
      stats as never,
      stats as never
    );
    const summary = JSON.parse(JSON.stringify(await service.getSummary('test-org')));
    expect(summary.tests.total).toBe(1);
    expect(summary.upcomingTests[0].scheduled_date).toBe('2027-01-11T00:00:00.000Z');
  });

  it('uses typed filters for both the matching rows and their pagination counts', async () => {
    const queries: Prisma.Sql[] = [];
    const db = {
      $queryRaw(strings: TemplateStringsArray, ...args: unknown[]) {
        queries.push(Prisma.sql(strings, ...args));
        return Promise.resolve([]);
      },
    } as never;
    await new BusinessProcessesService(db, {} as never).findAll('test-org', {
      criticalityTier: CriticalityTier.TIER_2_ESSENTIAL,
      financialImpact: ImpactLevel.SEVERE,
      department: 'Dispatch',
    });
    await new BCDRPlansService(db, {} as never, {} as never).findAll('test-org', {
      planType: PlanType.BUSINESS_CONTINUITY,
      status: PlanStatus.DRAFT,
    });
    await new DRTestsService(db, {} as never, {} as never).findAll('test-org', {
      testType: TestType.WALKTHROUGH,
      status: TestStatus.PLANNED,
    });
    expect(queries).toHaveLength(6);
    const casts = [
      ['criticality_tier', 'impact_level'],
      ['plan_type', 'plan_status'],
      ['test_type', 'test_status'],
    ];
    casts.forEach((names, index) => {
      const [list, count] = queries.slice(index * 2, index * 2 + 2);
      for (const name of names) {
        expect(list.sql).toContain(`::bcdr.${name}`);
        expect(count.sql).toContain(`::bcdr.${name}`);
      }
      expect(count.values).toEqual(list.values.slice(0, -2));
    });
  });
});
