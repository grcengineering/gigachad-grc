import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { RiskIntakeStatus, RiskLevel } from './dto/risk.dto';

interface ReportFilters {
  periodStart?: string;
  periodEnd?: string;
  category?: string;
  status?: string;
  riskLevel?: string;
}

// The preview and PDF must use the same inclusive UTC calendar days, even
// when only one boundary is supplied. A date-only end includes the whole day.
export function riskPeriod({ periodStart, periodEnd }: ReportFilters) {
  const gte = periodStart ? new Date(periodStart) : undefined;
  const lte = periodEnd ? new Date(periodEnd) : undefined;
  if (lte && periodEnd?.length === 10) lte.setUTCHours(23, 59, 59, 999);
  if (
    (gte && !Number.isFinite(gte.getTime())) ||
    (lte && !Number.isFinite(lte.getTime())) ||
    (gte && lte && gte > lte)
  ) {
    throw new BadRequestException('Choose a valid date range with the start on or before the end.');
  }
  return { gte, lte };
}

export async function riskTrend(
  prisma: PrismaService,
  organizationId: string,
  filters: ReportFilters,
  days = 90
) {
  const changedAt = riskPeriod(filters);
  if (!changedAt.gte && !changedAt.lte) changedAt.gte = new Date(Date.now() - days * 86_400_000);
  const risk: Prisma.RiskWhereInput = { organizationId, deletedAt: null };
  if (filters.category) risk.category = filters.category;
  if (filters.status) {
    if (!Object.values(RiskIntakeStatus).includes(filters.status as RiskIntakeStatus)) {
      throw new BadRequestException('Invalid risk status');
    }
    risk.status = filters.status as RiskIntakeStatus;
  }
  if (filters.riskLevel) {
    if (!Object.values(RiskLevel).includes(filters.riskLevel as RiskLevel)) {
      throw new BadRequestException('Invalid risk level');
    }
    risk.inherentRisk = filters.riskLevel as RiskLevel;
  }
  const history = await prisma.riskHistory.findMany({
    where: {
      risk,
      changedAt,
      action: {
        in: ['risk_submitted', 'assessment_approved', 'mitigation_done', 'executive_approved'],
      },
    },
    orderBy: { changedAt: 'asc' },
    select: { action: true, changedAt: true },
  });
  const weekly = new Map<
    string,
    { created: number; assessed: number; mitigated: number; accepted: number }
  >();
  for (const event of history) {
    const start = new Date(event.changedAt);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());
    const week = start.toISOString().slice(0, 10);
    const row = weekly.get(week) ?? { created: 0, assessed: 0, mitigated: 0, accepted: 0 };
    if (event.action === 'risk_submitted') row.created++;
    if (event.action === 'assessment_approved') row.assessed++;
    if (event.action === 'mitigation_done') row.mitigated++;
    if (event.action === 'executive_approved') row.accepted++;
    weekly.set(week, row);
  }
  return Array.from(weekly, ([week, counts]) => ({ week, ...counts }));
}
