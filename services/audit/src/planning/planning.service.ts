import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditPlanEntry } from '@prisma/client';

export interface CreatePlanEntryDto {
  year: number;
  quarter?: number;
  auditName: string;
  auditType: string;
  framework?: string;
  scope?: string;
  objectives?: string;
  riskRating?: string;
  estimatedHours?: number;
  estimatedBudget?: number;
  assignedTeam?: string[];
  leadAuditor?: string;
  notes?: string;
}

export interface UpdatePlanEntryDto extends Partial<CreatePlanEntryDto> {
  status?: string;
  deferralReason?: string;
  linkedAuditId?: string;
}

@Injectable()
export class PlanningService {
  private readonly logger = new Logger(PlanningService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(organizationId: string, dto: CreatePlanEntryDto, userId: string) {
    return this.prisma.auditPlanEntry.create({
      data: {
        organizationId,
        year: dto.year,
        quarter: dto.quarter,
        auditName: dto.auditName,
        auditType: dto.auditType,
        framework: dto.framework,
        scope: dto.scope,
        objectives: dto.objectives,
        riskRating: dto.riskRating,
        estimatedHours: dto.estimatedHours,
        estimatedBudget: dto.estimatedBudget,
        assignedTeam: dto.assignedTeam || [],
        leadAuditor: dto.leadAuditor,
        notes: dto.notes,
        createdBy: userId,
      },
    });
  }

  async findAll(organizationId: string, year?: number, status?: string) {
    const where: Record<string, unknown> = { organizationId };
    if (year) where.year = year;
    if (status) where.status = status;

    return this.prisma.auditPlanEntry.findMany({
      where,
      include: {
        linkedAudit: { select: { id: true, name: true, status: true } },
      },
      orderBy: [{ year: 'asc' }, { quarter: 'asc' }, { riskRating: 'asc' }],
    });
  }

  async findOne(id: string, organizationId: string) {
    const entry = await this.prisma.auditPlanEntry.findFirst({
      where: { id, organizationId },
      include: {
        linkedAudit: true,
        createdByUser: { select: { id: true, displayName: true } },
      },
    });
    if (!entry) throw new NotFoundException(`Plan entry ${id} not found`);
    return entry;
  }

  async update(id: string, organizationId: string, dto: UpdatePlanEntryDto) {
    await this.findOne(id, organizationId);

    return this.prisma.auditPlanEntry.update({
      where: { id },
      data: {
        year: dto.year,
        quarter: dto.quarter,
        auditName: dto.auditName,
        auditType: dto.auditType,
        framework: dto.framework,
        scope: dto.scope,
        objectives: dto.objectives,
        riskRating: dto.riskRating,
        estimatedHours: dto.estimatedHours,
        estimatedBudget: dto.estimatedBudget,
        assignedTeam: dto.assignedTeam,
        leadAuditor: dto.leadAuditor,
        notes: dto.notes,
        status: dto.status,
        deferralReason: dto.deferralReason,
        linkedAuditId: dto.linkedAuditId,
      },
    });
  }

  async delete(id: string, organizationId: string) {
    await this.findOne(id, organizationId);
    return this.prisma.auditPlanEntry.delete({ where: { id } });
  }

  async getCalendarView(organizationId: string, startYear: number, endYear: number) {
    const entries = await this.prisma.auditPlanEntry.findMany({
      where: {
        organizationId,
        year: { gte: startYear, lte: endYear },
      },
      orderBy: [{ year: 'asc' }, { quarter: 'asc' }],
    });

    // Group by year and quarter
    const calendar: Record<number, Record<number, typeof entries>> = {};

    for (let year = startYear; year <= endYear; year++) {
      calendar[year] = { 1: [], 2: [], 3: [], 4: [] };
    }

    entries.forEach((entry) => {
      const quarter = entry.quarter || 1;
      if (calendar[entry.year]) {
        calendar[entry.year][quarter].push(entry);
      }
    });

    return calendar;
  }

  async getEvents(organizationId: string, month: string) {
    if (typeof month !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) {
      throw new BadRequestException('Month must be YYYY-MM.');
    }
    const [year, monthNumber] = month.split('-').map(Number);
    const from = new Date(Date.UTC(year, monthNumber - 1, 1));
    const until = new Date(Date.UTC(year, monthNumber, 1));
    const inMonth = { gte: from, lt: until };
    const activeAudit = { organizationId, deletedAt: null };
    const [audits, requests, findings, plans] = await Promise.all([
      this.prisma.audit.findMany({
        where: {
          ...activeAudit,
          OR: [
            { plannedStartDate: inMonth },
            { plannedEndDate: inMonth },
            { plannedStartDate: { lt: from }, plannedEndDate: { gte: until } },
          ],
        },
        select: { id: true, name: true, plannedStartDate: true, plannedEndDate: true },
      }),
      this.prisma.auditRequest.findMany({
        where: { organizationId, deletedAt: null, audit: activeAudit, dueDate: inMonth },
        select: { id: true, title: true, auditId: true, dueDate: true },
      }),
      this.prisma.auditFinding.findMany({
        where: { organizationId, audit: activeAudit, targetDate: inMonth },
        select: { id: true, title: true, auditId: true, targetDate: true },
      }),
      // A plan specifies a quarter, not an exact date. Show it once at the quarter boundary.
      (monthNumber - 1) % 3 === 0
        ? this.prisma.auditPlanEntry.findMany({
            where: {
              organizationId,
              year,
              OR: [
                { quarter: Math.ceil(monthNumber / 3) },
                ...(monthNumber === 1 ? [{ quarter: null }] : []),
              ],
            },
            select: { id: true, auditName: true, linkedAuditId: true, framework: true },
          })
        : [],
    ]);
    return [
      ...audits.map((audit) => ({
        id: `audit-${audit.id}`,
        title: audit.name,
        eventType: 'audit',
        auditId: audit.id,
        startDate: audit.plannedStartDate ?? audit.plannedEndDate,
        endDate: audit.plannedEndDate,
      })),
      ...requests.map((request) => ({
        id: `request-${request.id}`,
        title: request.title,
        eventType: 'request_due',
        requestId: request.id,
        auditId: request.auditId,
        startDate: request.dueDate,
      })),
      ...findings.map((finding) => ({
        id: `finding-${finding.id}`,
        title: finding.title,
        eventType: 'finding_due',
        auditId: finding.auditId,
        startDate: finding.targetDate,
      })),
      ...plans.map((plan) => ({
        id: `plan-${plan.id}`,
        title: plan.auditName,
        eventType: 'milestone',
        auditId: plan.linkedAuditId,
        startDate: from,
        description: plan.framework,
      })),
    ];
  }

  async getCapacityAnalysis(organizationId: string, year: number) {
    const entries = await this.prisma.auditPlanEntry.findMany({
      where: { organizationId, year },
    });

    const byQuarter = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let totalHours = 0;
    let totalBudget = 0;

    entries.forEach((entry) => {
      const quarter = entry.quarter || 1;
      byQuarter[quarter as 1 | 2 | 3 | 4] += entry.estimatedHours || 0;
      totalHours += entry.estimatedHours || 0;
      totalBudget += Number(entry.estimatedBudget) || 0;
    });

    return {
      year,
      totalEntries: entries.length,
      totalHours,
      totalBudget,
      hoursByQuarter: byQuarter,
      byRiskRating: this.groupBy(entries, 'riskRating'),
      byType: this.groupBy(entries, 'auditType'),
      byStatus: this.groupBy(entries, 'status'),
    };
  }

  private groupBy(items: AuditPlanEntry[], key: keyof AuditPlanEntry): Record<string, number> {
    const result: Record<string, number> = {};
    items.forEach((item) => {
      const value = String(item[key] || 'unspecified');
      result[value] = (result[value] || 0) + 1;
    });
    return result;
  }

  async convertToAudit(id: string, organizationId: string, userId: string) {
    const entry = await this.findOne(id, organizationId);

    // Generate audit ID
    const count = await this.prisma.audit.count({ where: { organizationId } });
    const auditId = `AUD-${String(count + 1).padStart(3, '0')}`;

    // Create the audit
    const audit = await this.prisma.audit.create({
      data: {
        organizationId,
        auditId,
        name: entry.auditName,
        auditType: entry.auditType,
        framework: entry.framework,
        scope: entry.scope,
        objectives: entry.objectives,
        createdBy: userId,
      },
    });

    // Link the plan entry to the audit
    await this.prisma.auditPlanEntry.update({
      where: { id },
      data: {
        linkedAuditId: audit.id,
        status: 'in_progress',
      },
    });

    return audit;
  }
}
