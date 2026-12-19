import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { validate } from 'class-validator';
import { PlanningService } from '../planning/planning.service';
import { PrismaService } from '../prisma/prisma.service';
import { RequestsService } from '../requests/requests.service';
import { TemplatesService } from '../templates/templates.service';
import { CreateAuditFromTemplateDto } from '../templates/dto/template.dto';
import { AuditsService } from './audits.service';
import { CreateAuditDto } from './dto/create-audit.dto';
import { UpdateAuditDto } from './dto/update-audit.dto';
import { validateSchedule } from './audit-fields';

describe('Audit workflows', () => {
  const validation = { whitelist: true, forbidNonWhitelisted: true };

  it.each([
    'internal',
    'external',
    'surveillance',
    'certification',
    'internal_review',
    'regulatory',
  ])('accepts the %s UI contract for creation and edits', async (auditType) => {
    const fields = {
      auditType,
      name: 'QA engagement',
      leadAuditorId: 'QA Lead',
      isExternal: auditType === 'external',
      ...(auditType === 'external' ? { auditFirm: 'QA Firm', externalLeadName: 'QA Contact' } : {}),
    };
    expect(await validate(Object.assign(new CreateAuditDto(), fields), validation)).toHaveLength(0);
    expect(await validate(Object.assign(new UpdateAuditDto(), fields), validation)).toHaveLength(0);
  });

  it('rejects empty names, invalid types and impossible dates', async () => {
    const dto = Object.assign(new CreateAuditDto(), {
      auditType: 'other',
      name: '   ',
      plannedStartDate: '2026-02-30',
    });
    expect((await validate(dto)).map((e) => e.property).sort()).toEqual([
      'auditType',
      'name',
      'plannedStartDate',
    ]);
    const template = Object.assign(new CreateAuditFromTemplateDto(), {
      templateId: 't',
      name: 'QA',
      plannedEndDate: '2026-02-29',
    });
    expect((await validate(template)).map((e) => e.property)).toEqual(['plannedEndDate']);
  });

  it('checks both direct and template schedules before writing, including partial edits', async () => {
    const range = { plannedStartDate: '2026-12-30', plannedEndDate: '2026-12-26' };
    const db = {
      audit: {
        findFirst: jest.fn().mockResolvedValue({ plannedEndDate: new Date(range.plannedEndDate) }),
      },
    } as unknown as PrismaService;
    const audits = new AuditsService(db);
    await expect(
      audits.create({ ...range, name: 'QA', auditType: 'internal', organizationId: 'org' }, 'actor')
    ).rejects.toThrow(BadRequestException);
    await expect(
      audits.update('a', 'org', { plannedStartDate: range.plannedStartDate })
    ).rejects.toThrow(BadRequestException);
    await expect(
      new TemplatesService(db).createAuditFromTemplate(
        'org',
        { ...range, name: 'QA', templateId: 't' },
        'actor'
      )
    ).rejects.toThrow(BadRequestException);
    expect(() => validateSchedule({ plannedEndDate: null }, range)).not.toThrow();
    expect(() => validateSchedule({ plannedStartDate: range.plannedEndDate }, range)).not.toThrow();
  });

  it('combines priority and status filters in the same request query', async () => {
    const findMany = jest.fn();
    await new RequestsService({ auditRequest: { findMany } } as unknown as PrismaService).findAll(
      'org',
      { priority: 'high', status: 'open' }
    );
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org', deletedAt: null, priority: 'high', status: 'open' },
      })
    );
  });

  it('requests spanning windows, dated items and quarterly plans in the chosen month', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const table = { findMany };
    const service = new PlanningService({
      audit: table,
      auditRequest: table,
      auditFinding: table,
      auditPlanEntry: table,
    } as unknown as PrismaService);
    await expect(service.getEvents('org', '2026-13')).rejects.toThrow(BadRequestException);
    expect(findMany).not.toHaveBeenCalled();
    await service.getEvents('org', '2027-01');
    const gte = new Date('2027-01-01'),
      lt = new Date('2027-02-01');
    const [audit, request, finding, plan] = findMany.mock.calls.map(([options]) => options.where);
    expect(audit.OR).toContainEqual({ plannedStartDate: { lt: gte }, plannedEndDate: { gte: lt } });
    expect(request).toMatchObject({ organizationId: 'org', deletedAt: null, dueDate: { gte, lt } });
    expect(finding).toMatchObject({ organizationId: 'org', targetDate: { gte, lt } });
    expect(plan).toMatchObject({ year: 2027, OR: [{ quarter: 1 }, { quarter: null }] });
  });
});
