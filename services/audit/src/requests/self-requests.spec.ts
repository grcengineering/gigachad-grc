import {
  BadRequestException,
  ForbiddenException,
  INestApplication,
  NotFoundException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtAuthGuard, UserContext } from '@gigachad-grc/shared';
import * as validatorPackage from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { parseSelfRequestFilters } from './dto/self-requests.dto';
import { RequestsModule } from './requests.module';
import { SelfRequestsService } from './self-requests.service';

const user: UserContext = {
  userId: 'subject-a',
  keycloakId: 'subject-a',
  organizationId: 'org-a',
  role: 'admin',
  email: 'user@example.test',
  permissions: [],
};
const activeOrganization = {
  status: 'active',
  settings: { path: ['enabledModules'], array_contains: ['audit'] },
};
const prisma = {
  user: { findFirst: jest.fn() },
  auditRequest: { findMany: jest.fn(), findFirst: jest.fn() },
};
const row = {
  id: 'request-1',
  requestNumber: 'REQ-001',
  title: 'Access review',
  status: 'open',
  dueDate: new Date('2026-12-20T00:00:00Z'),
  description: 'Provide the report',
  requirementRef: 'AC-1',
  controlId: 'ambiguous',
  reviewerNotes: 'private',
  assignedTo: 'local-a',
  audit: { portalAccessCode: 'private' },
  comments: [{ content: 'private' }],
};
const summary = {
  id: row.id,
  requestNumber: row.requestNumber,
  title: row.title,
  status: row.status,
  dueDate: row.dueDate.toISOString(),
};

beforeEach(() => {
  jest.resetAllMocks();
  prisma.user.findFirst.mockResolvedValue({ id: 'local-a' });
  prisma.auditRequest.findMany.mockResolvedValue([row]);
  prisma.auditRequest.findFirst.mockResolvedValue(row);
});

describe('employee request routes', () => {
  let app: INestApplication;
  let url: string;
  const originalFlag = process.env.GRC_EMPLOYEE_READS_ENABLED;
  const originalOrgs = process.env.GRC_EMPLOYEE_READS_ORGS;
  const verifiedWebRequest = {
    user,
    tokenType: 'Bearer',
    tokenClientId: 'grc-frontend',
    tokenAudience: ['grc-services'],
    tokenExp: Math.floor(Date.now() / 1000) + 3600,
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [RequestsModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        validatorPackage,
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      })
    );
    await app.listen(0, '127.0.0.1');
    url = `${await app.getUrl()}/api/audit-requests/self`;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalFlag === undefined) delete process.env.GRC_EMPLOYEE_READS_ENABLED;
    else process.env.GRC_EMPLOYEE_READS_ENABLED = originalFlag;
    if (originalOrgs === undefined) delete process.env.GRC_EMPLOYEE_READS_ORGS;
    else process.env.GRC_EMPLOYEE_READS_ORGS = originalOrgs;
  });

  afterAll(async () => {
    await app.close();
  });

  it('reserves /self before /:id even with the feature disabled', async () => {
    delete process.env.GRC_EMPLOYEE_READS_ENABLED;
    expect((await fetch(url)).status).toBe(404);
    process.env.GRC_EMPLOYEE_READS_ENABLED = 'TRUE';
    expect((await fetch(`${url}/${row.id}`)).status).toBe(404);
    expect(prisma.auditRequest.findFirst).not.toHaveBeenCalled();
  });

  it('requires an actual JWT even under NODE_ENV=test', async () => {
    process.env.GRC_EMPLOYEE_READS_ENABLED = 'true';
    const headers = { 'x-dev-user-id': 'local-a', 'x-user-id': 'local-a', 'x-api-key': 'test' };
    expect((await fetch(url, { headers })).status).toBe(401);
    expect((await fetch(`${url}/${row.id}`, { headers })).status).toBe(401);
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('requires a pilot tenant and a web access token for the API resource', async () => {
    process.env.GRC_EMPLOYEE_READS_ENABLED = 'true';
    const claims = { ...verifiedWebRequest };
    jest.spyOn(JwtAuthGuard.prototype, 'canActivate').mockImplementation(async (context) => {
      Object.assign(context.switchToHttp().getRequest(), claims);
      return true;
    });
    process.env.GRC_EMPLOYEE_READS_ORGS = 'org-b';
    expect((await fetch(url)).status).toBe(403);
    process.env.GRC_EMPLOYEE_READS_ORGS = 'org-a';
    for (const denied of [
      { tokenType: 'ID' },
      { tokenClientId: 'grc-mcp' },
      { tokenAudience: ['https://gateway.example/mcp'] },
      { tokenExp: 0 },
    ]) {
      Object.assign(claims, verifiedWebRequest, denied);
      expect((await fetch(url)).status).toBe(403);
    }
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('rejects identity overrides and detail filters before querying', async () => {
    process.env.GRC_EMPLOYEE_READS_ENABLED = 'true';
    process.env.GRC_EMPLOYEE_READS_ORGS = 'org-a';
    jest.spyOn(JwtAuthGuard.prototype, 'canActivate').mockImplementation(async (context) => {
      Object.assign(context.switchToHttp().getRequest(), verifiedWebRequest);
      return true;
    });
    expect((await fetch(`${url}?assignedTo=someone`)).status).toBe(400);
    expect((await fetch(`${url}/${row.id}?status=open`)).status).toBe(400);
    expect((await fetch(url, { headers: { 'x-workspace-id': 'ws-a, ws-b' } })).status).toBe(400);
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
    const result = await fetch(`${url}?limit=1`, {
      headers: { 'x-workspace-id': 'ws-a', 'x-user-id': 'other' },
    });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ items: [summary], nextCursor: null });
    expect(prisma.auditRequest.findMany.mock.calls[0][0].where.audit.workspaceId).toBe('ws-a');
  });
});

describe('self-only reads', () => {
  const service = new SelfRequestsService(prisma as unknown as PrismaService);

  it('uses the local assignee and identical, live workspace and tenant checks on both reads', async () => {
    const list = await service.list(user, 'ws-a', { limit: 25 });
    const detail = await service.detail(user, 'ws-a', row.id);
    const workspace = { id: 'ws-a', organizationId: 'org-a', status: 'active' };
    const actor = { keycloakId: 'subject-a', organizationId: 'org-a', status: 'active' };
    expect(prisma.user.findFirst).toHaveBeenCalledTimes(2);
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        ...actor,
        organization: activeOrganization,
        workspaceMembers: { some: { workspace } },
      },
      select: { id: true },
    });
    const where = {
      organizationId: 'org-a',
      assignedTo: 'local-a',
      assignedToUser: actor,
      deletedAt: null,
      category: 'evidence',
      audit: {
        organizationId: 'org-a',
        organization: activeOrganization,
        deletedAt: null,
        auditType: 'internal',
        isExternal: false,
        auditPortalEnabled: false,
        workspaceId: 'ws-a',
        workspace: { ...workspace, members: { some: { userId: 'local-a' } } },
      },
    };
    const select = { id: true, requestNumber: true, title: true, status: true, dueDate: true };
    expect(prisma.auditRequest.findMany).toHaveBeenCalledWith({
      where,
      select,
      take: 26,
      orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
    });
    expect(prisma.auditRequest.findFirst).toHaveBeenCalledWith({
      where: { ...where, id: row.id },
      select: { ...select, description: true, requirementRef: true },
    });
    expect(list).toEqual({ items: [summary], nextCursor: null });
    expect(detail).toEqual({
      ...summary,
      description: row.description,
      requirementRef: row.requirementRef,
      control: null,
      controlResolution: 'unresolved',
      availableActions: [],
    });
  });

  it('does not fall back to a local user ID when the JWT subject is absent', async () => {
    await expect(
      service.detail({ ...user, keycloakId: undefined }, 'ws-a', row.id)
    ).rejects.toThrow(UnauthorizedException);
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('denies an inactive actor or revoked membership without a request lookup', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.list(user, 'ws-b', { limit: 1 })).rejects.toThrow(ForbiddenException);
    await expect(service.detail(user, 'ws-b', row.id)).rejects.toThrow(ForbiddenException);
    expect(prisma.auditRequest.findFirst).not.toHaveBeenCalled();
    expect(prisma.auditRequest.findMany).not.toHaveBeenCalled();
  });

  it('does not distinguish a missing request from an out-of-scope ID', async () => {
    prisma.auditRequest.findFirst.mockResolvedValue(null);
    await expect(service.detail(user, 'ws-a', 'other')).rejects.toThrow(NotFoundException);
  });

  it('restricts missing workspace selection to legacy org-wide rows in single-workspace mode', async () => {
    await service.list(user, undefined, { limit: 1 });
    const organization = {
      ...activeOrganization,
      multiWorkspaceEnabled: false,
      workspaces: { none: { status: 'active' } },
    };
    expect(prisma.user.findFirst.mock.calls[0][0].where.organization).toEqual(organization);
    expect(prisma.auditRequest.findMany.mock.calls[0][0].where.audit).toMatchObject({
      workspaceId: null,
      organization,
    });
  });

  it('filters and seeks past tied due dates, then past nulls without dereferencing a cursor ID', async () => {
    const dueBefore = '2026-12-31T00:00:00Z';
    const filters = { status: 'open' as const, limit: 1, dueBefore };
    prisma.auditRequest.findMany.mockResolvedValueOnce([row, { ...row, id: 'request-2' }]);
    const page = await service.list(user, 'ws-a', filters);
    expect(page.items).toEqual([summary]);
    await service.list(user, 'ws-a', { ...filters, cursor: page.nextCursor });
    expect(prisma.auditRequest.findMany.mock.calls[1][0]).toMatchObject({
      take: 2,
      where: {
        status: 'open',
        dueDate: { lt: new Date(dueBefore) },
        OR: [
          { dueDate: { gt: row.dueDate } },
          { dueDate: row.dueDate, id: { gt: row.id } },
          { dueDate: null },
        ],
      },
    });
    const undated = { ...row, dueDate: null };
    prisma.auditRequest.findMany.mockResolvedValueOnce([undated, { ...undated, id: 'request-2' }]);
    const { nextCursor } = await service.list(user, 'ws-a', { limit: 1 });
    await service.list(user, 'ws-a', { limit: 1, cursor: nextCursor });
    expect(prisma.auditRequest.findMany.mock.calls[3][0].where.OR).toEqual([
      { dueDate: null, id: { gt: row.id } },
    ]);
  });

  it('rejects tampered cursors and reuse across actors, tenants, workspaces and filters', async () => {
    prisma.auditRequest.findMany.mockResolvedValueOnce([row, { ...row, id: 'request-2' }]);
    const { nextCursor } = await service.list(user, 'ws-a', { limit: 1 });
    const filters = { limit: 1, cursor: nextCursor };
    for (const read of [
      () => service.list(user, 'ws-a', { ...filters, cursor: `X${nextCursor}` }),
      () => service.list(user, 'ws-a', { ...filters, status: 'approved' }),
      () => service.list(user, 'ws-b', filters),
      () => service.list({ ...user, organizationId: 'org-b' }, 'ws-a', filters),
      () => service.list({ ...user, userId: 'other', keycloakId: 'other' }, 'ws-a', filters),
    ]) {
      await expect(read()).rejects.toThrow(BadRequestException);
    }
    expect(prisma.auditRequest.findMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    { organizationId: 'other' },
    { workspaceId: 'ws-b' },
    { actor: 'other' },
    { role: 'admin' },
    { status: 'unknown' },
    { status: ['open', 'approved'] },
    { dueBefore: '2026-02-30T00:00:00Z' },
    { dueBefore: '2026-12-31T01:00:00+01:00' },
    { limit: '0' },
    { limit: '26' },
    { limit: '1e1' },
    { cursor: 'request-1' },
  ])('rejects invalid filters: %j', (query) => {
    expect(() => parseSelfRequestFilters(query)).toThrow(BadRequestException);
  });
});
