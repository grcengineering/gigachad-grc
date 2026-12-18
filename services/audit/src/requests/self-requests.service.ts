import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { UserContext } from '@gigachad-grc/shared';
import type { Prisma } from '@prisma/client';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { requireIdentifier, SelfRequestFilters } from './dto/self-requests.dto';

const summarySelect = {
  id: true,
  requestNumber: true,
  title: true,
  status: true,
  dueDate: true,
} as const;

type SummaryRow = Prisma.AuditRequestGetPayload<{ select: typeof summarySelect }>;

function summary(row: SummaryRow) {
  return {
    id: row.id,
    requestNumber: row.requestNumber,
    title: row.title,
    status: row.status,
    dueDate: row.dueDate?.toISOString() ?? null,
  };
}

@Injectable()
export class SelfRequestsService {
  // Without a shared signing key a restart or another replica invalidates the cursor.
  private readonly cursorKey = process.env.GRC_EMPLOYEE_READS_CURSOR_SECRET || randomBytes(32);

  constructor(private readonly prisma: PrismaService) {}

  private async scope(user: UserContext, selected?: string) {
    // JwtAuthGuard sets both IDs to the issuer subject, not the local primary key.
    if (
      typeof user?.keycloakId !== 'string' ||
      !user.keycloakId.trim() ||
      user.keycloakId.startsWith('api-key:') ||
      user.userId !== user.keycloakId ||
      !user.organizationId
    ) {
      throw new UnauthorizedException();
    }
    const { keycloakId, organizationId } = user;
    const workspaceId = selected === undefined ? null : requireIdentifier(selected);
    // A missing selector is only valid for legacy org-wide assignments in a
    // single-workspace tenant with no active workspaces. Never union contexts.
    const organization: Prisma.OrganizationWhereInput = {
      status: 'active',
      settings: { path: ['enabledModules'], array_contains: ['audit'] },
      ...(workspaceId === null && {
        multiWorkspaceEnabled: false,
        workspaces: { none: { status: 'active' } },
      }),
    };
    const workspace: Prisma.WorkspaceWhereInput = {
      id: workspaceId,
      organizationId,
      status: 'active',
    };
    const actor = await this.prisma.user.findFirst({
      where: {
        keycloakId,
        organizationId,
        status: 'active',
        organization,
        ...(workspaceId !== null && { workspaceMembers: { some: { workspace } } }),
      },
      select: { id: true },
    });
    if (!actor) throw new ForbiddenException();

    // Recheck the live actor and membership in the actual resource query as well.
    const where: Prisma.AuditRequestWhereInput = {
      organizationId,
      assignedTo: actor.id,
      assignedToUser: { keycloakId, organizationId, status: 'active' },
      deletedAt: null,
      category: 'evidence',
      audit: {
        organizationId,
        organization,
        deletedAt: null,
        auditType: 'internal',
        isExternal: false,
        auditPortalEnabled: false,
        workspaceId,
        ...(workspaceId !== null && {
          workspace: { ...workspace, members: { some: { userId: actor.id } } },
        }),
      },
    };
    return { where, binding: [organizationId, workspaceId, keycloakId, actor.id] };
  }

  async list(user: UserContext, workspaceId: string | undefined, filters: SelfRequestFilters) {
    const { where, binding } = await this.scope(user, workspaceId);
    const { status, dueBefore, limit, cursor } = filters;
    if (status) where.status = status;
    if (dueBefore) where.dueDate = { lt: new Date(dueBefore) };

    const sign = (position: string) =>
      createHmac('sha256', this.cursorKey)
        .update(
          JSON.stringify(['audit-requests/self', ...binding, status, dueBefore, limit, position])
        )
        .digest('base64url');

    if (cursor) {
      const [position, signature] = cursor.split('.');
      const expected = sign(position);
      if (
        signature?.length !== expected.length ||
        !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
      ) {
        throw new BadRequestException('Invalid cursor');
      }
      const [date, id]: [string | null, string] = JSON.parse(
        Buffer.from(position, 'base64url').toString()
      );
      // Keyset pagination remains scoped even if the previous row was reassigned or deleted.
      where.OR =
        date === null
          ? [{ dueDate: null, id: { gt: id } }]
          : [
              { dueDate: { gt: new Date(date) } },
              { dueDate: new Date(date), id: { gt: id } },
              { dueDate: null },
            ];
    }

    const rows = await this.prisma.auditRequest.findMany({
      where,
      select: summarySelect,
      orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map(summary);
    let nextCursor: string | null = null;
    if (rows.length > limit) {
      const last = items[items.length - 1];
      const position = Buffer.from(JSON.stringify([last.dueDate, last.id])).toString('base64url');
      nextCursor = `${position}.${sign(position)}`;
    }
    return { items, nextCursor };
  }

  async detail(user: UserContext, workspaceId: string | undefined, id: string) {
    const { where } = await this.scope(user, workspaceId);
    const row = await this.prisma.auditRequest.findFirst({
      where: { ...where, id },
      select: { ...summarySelect, description: true, requirementRef: true },
    });
    if (!row) throw new NotFoundException();
    return {
      ...summary(row),
      description: row.description,
      requirementRef: row.requirementRef,
      // Legacy controlId is ambiguous. Only Controls can supply an authorized summary.
      control: null,
      controlResolution: 'unresolved' as const,
      availableActions: [],
    };
  }
}
