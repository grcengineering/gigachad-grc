import assert from 'node:assert/strict';
import test from 'node:test';

// Deliberately separate from the ordinary unit suite. Use a disposable, schema-initialized
// local database; never pick up a developer's normal DATABASE_URL.
const url = process.env.GRC_AUDIT_TEST_DATABASE_URL;
test(
  'employee reads enforce assignment, workspace, tenant and module boundaries in PostgreSQL',
  {
    skip: !url,
  },
  async () => {
    const db = new URL(url);
    assert.equal(db.protocol, 'postgresql:');
    assert.equal(db.hostname, '127.0.0.1');
    assert.equal(db.pathname, '/grc_employee_test');
    const { PrismaClient } = await import('@prisma/client');
    const { SelfRequestsService } = await import('../dist/requests/self-requests.service.js');
    const prisma = new PrismaClient({ datasources: { db: { url } } });
    const rollback = new Error('rollback test records');
    try {
      await prisma.$transaction(
        async (tx) => {
          const service = new SelfRequestsService(tx);
          const createOrg = (slug) =>
            tx.organization.create({
              data: {
                name: slug,
                slug,
                multiWorkspaceEnabled: true,
                settings: { enabledModules: ['audit'] },
              },
            });
          const org = await createOrg('pilot-org');
          const otherOrg = await createOrg('second-org');
          const createActor = (organizationId, keycloakId) =>
            tx.user.create({
              data: {
                organizationId,
                keycloakId,
                firstName: 'Test',
                lastName: keycloakId,
                displayName: keycloakId,
                email: `${keycloakId}@example.test`,
              },
            });
          const employee = await createActor(org.id, 'one');
          const colleague = await createActor(org.id, 'two');
          const outsider = await createActor(otherOrg.id, 'three');
          const actor = {
            userId: employee.keycloakId,
            keycloakId: employee.keycloakId,
            organizationId: org.id,
          };
          const createAudit = async (owner, slug) => {
            const workspace = await tx.workspace.create({
              data: {
                organizationId: owner.organizationId,
                name: slug,
                slug,
                members: { create: { userId: owner.id } },
              },
            });
            return tx.audit.create({
              data: {
                name: slug,
                auditId: slug,
                auditType: 'internal',
                createdBy: owner.id,
                organizationId: owner.organizationId,
                workspaceId: workspace.id,
              },
            });
          };
          const audit = await createAudit(employee, 'alpha');
          const otherWorkspace = await createAudit(employee, 'beta');
          const otherAudit = await createAudit(outsider, 'gamma');
          const add = (parent, who, requestNumber, dueDate = null) =>
            tx.auditRequest.create({
              data: {
                auditId: parent.id,
                organizationId: parent.organizationId,
                assignedTo: who.id,
                createdBy: who.id,
                requestNumber,
                title: requestNumber,
                category: 'evidence',
                description: 'Example',
                reviewerNotes: 'private',
                dueDate,
              },
            });
          const mine = await add(audit, employee, 'A', new Date('2026-12-22T00:00:00Z'));
          const undated = await add(audit, employee, 'B');
          const hidden = [
            await add(audit, colleague, 'C'),
            await add(otherWorkspace, employee, 'D'),
            await add(otherAudit, outsider, 'E'),
          ];
          const page = await service.list(actor, audit.workspaceId, { limit: 1 });
          assert.deepEqual(
            page.items.map((item) => item.id),
            [mine.id]
          );
          assert.ok(page.nextCursor);
          const last = await service.list(actor, audit.workspaceId, {
            limit: 1,
            cursor: page.nextCursor,
          });
          assert.deepEqual(
            last.items.map((item) => item.id),
            [undated.id]
          );
          assert.equal(last.nextCursor, null);
          const detail = await service.detail(actor, audit.workspaceId, mine.id);
          assert.equal(detail.description, 'Example');
          assert.equal('reviewerNotes' in detail, false);
          for (const request of hidden) {
            await assert.rejects(service.detail(actor, audit.workspaceId, request.id), {
              status: 404,
            });
          }
          await assert.rejects(service.list(actor, otherAudit.workspaceId, { limit: 1 }), {
            status: 403,
          });
          await tx.organization.update({
            where: { id: org.id },
            data: { settings: { enabledModules: [] } },
          });
          await assert.rejects(service.detail(actor, audit.workspaceId, mine.id), { status: 403 });
          throw rollback;
        },
        { timeout: 15000 }
      );
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await prisma.$disconnect();
    }
  }
);
