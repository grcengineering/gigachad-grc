import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

export function createRiskWithNextId(
  prisma: PrismaService,
  {
    data,
    include,
    minDigits,
  }: {
    data: Omit<Prisma.RiskUncheckedCreateInput, 'riskId'>;
    include?: Prisma.RiskInclude;
    minDigits: 3 | 4;
  }
) {
  const { organizationId } = data;
  return prisma.$transaction(
    async (tx) => {
      // Lock even when there are no risks yet. A separate read at READ COMMITTED
      // sees the previous creator's insert after waiting for the organization lock.
      await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId} FOR NO KEY UPDATE`;

      // Deleted rows still own their IDs. Compare numeric suffixes across both
      // padding conventions and ignore custom IDs outside the RISK-<digits> series.
      const [row] = await tx.$queryRaw<{ next: string }[]>`
        SELECT (COALESCE(MAX(substring(risk_id FROM 6)::numeric), 0) + 1)::text AS next
        FROM risks
        WHERE organization_id = ${organizationId} AND risk_id ~* '^RISK-[0-9]+$'
      `;
      const riskId = `RISK-${row.next.padStart(minDigits, '0')}`;
      return tx.risk.create({ data: { ...data, riskId }, include });
    },
    { isolationLevel: 'ReadCommitted' }
  );
}
