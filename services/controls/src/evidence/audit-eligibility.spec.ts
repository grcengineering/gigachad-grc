import {
  type AuditControlContext,
  type AuditEvidenceCandidate,
  isEligibleAuditEvidence,
  resolveAuditControl,
} from './audit-eligibility';

const now = new Date('2026-12-18T21:00:00Z');
const tomorrow = new Date('2026-12-19T21:00:00Z');
const yesterday = new Date('2026-12-17T21:00:00Z');
const invalid = new Date(NaN);
const organizationId = 'org-a';
const workspaceId = 'workspace-a';
const requestId = 'request-a';
const actorId = 'local-user-a';
const controlId = '0e40df9a-6187-48b7-9c27-89cf59b66513';
const otherId = 'aa7e0c92-1218-4624-be79-875681956933';
const control = { id: controlId, organizationId, controlId: 'AC-001', deletedAt: null };
const implementation = { id: 'impl-a', organizationId, workspaceId, controlId };
const context: AuditControlContext = {
  actor: { id: actorId, organizationId, status: 'active' },
  workspace: { id: workspaceId, organizationId, status: 'active' },
  requestId,
  audit: {
    id: 'audit-a',
    organizationId,
    workspaceId,
    auditType: 'internal',
    isExternal: false,
    auditPortalEnabled: false,
    deletedAt: null,
  },
  request: {
    id: requestId,
    auditId: 'audit-a',
    organizationId,
    assignedTo: actorId,
    category: 'evidence',
    controlId: 'AC-001',
    evidenceValidityDays: 2,
    deletedAt: null,
  },
  access: {
    controlsEnabled: true,
    canReadAssignedRequest: true,
    hasWorkspaceAccess: true,
    singleWorkspaceOrganization: false,
    hasOrgWideAccess: false,
    readableControlIds: new Set([controlId, otherId]),
  },
  controls: [control],
  implementations: [implementation],
};

const version = { requestId, evidenceId: 'ev-a', version: 3 };
const candidate = {
  evidence: {
    id: version.evidenceId,
    version: version.version,
    organizationId,
    workspaceId,
    status: 'approved',
    reviewedBy: 'reviewer',
    reviewedAt: now,
    deletedAt: null,
    isExpired: false,
    collectedAt: yesterday,
    validFrom: now,
    validUntil: tomorrow,
  },
  link: { evidenceId: version.evidenceId, controlId, implementationId: implementation.id },
  access: { ...version, actorId, canReadMetadata: true, canShareInternally: true },
  retention: {
    ...version,
    kind: 'immutable_version',
    retainedUntil: tomorrow,
    immutable: true,
    sha256: 'ab'.repeat(32),
    digestVerified: true,
  },
} satisfies AuditEvidenceCandidate;

describe('resolveAuditControl', () => {
  it.each(['AC-001', controlId, controlId.toUpperCase()])(
    'resolves %s to narrow IDs',
    (reference) => {
      expect(
        resolveAuditControl({
          ...context,
          request: { ...context.request, controlId: reference },
          controls: [control, { ...control, id: otherId, organizationId: 'org-b' }],
        })
      ).toEqual({ controlId, implementationId: implementation.id });
    }
  );

  it('requires explicit visibility and a local implementation for system controls', () => {
    const system = { ...context, controls: [{ ...control, organizationId: null }] };
    expect(resolveAuditControl(system)).toEqual({ controlId, implementationId: implementation.id });
    expect(resolveAuditControl({ ...system, implementations: [] })).toBeNull();
    expect(
      resolveAuditControl({
        ...system,
        access: { ...context.access, readableControlIds: new Set() },
      })
    ).toBeNull();
  });

  it('never breaks ties using implementation availability, input order or UUID precedence', () => {
    const system = { ...control, id: otherId, organizationId: null };
    for (const reference of [controlId, control.controlId]) {
      const request = { ...context.request, controlId: reference };
      const collision = { ...system, controlId: reference };
      for (const controls of [
        [collision, control],
        [control, collision],
      ]) {
        expect(resolveAuditControl({ ...context, request, controls })).toBeNull();
      }
    }
    expect(
      resolveAuditControl({
        ...context,
        request: { ...context.request, controlId: otherId },
        controls: [{ ...control, controlId: otherId }],
      })
    ).toBeNull();
  });

  const { actor, workspace, request, audit, access } = context;
  it.each<[string, Partial<AuditControlContext>]>([
    ['disabled module', { access: { ...access, controlsEnabled: false } }],
    ['no request permission', { access: { ...access, canReadAssignedRequest: false } }],
    ['revoked workspace membership', { access: { ...access, hasWorkspaceAccess: false } }],
    ['suspended user', { actor: { ...actor, status: 'suspended' } }],
    ['other tenant user', { actor: { ...actor, organizationId: 'org-b' } }],
    ['inactive workspace', { workspace: { ...workspace, status: 'inactive' } }],
    ['other tenant workspace', { workspace: { ...workspace, organizationId: 'org-b' } }],
    ['other tenant audit', { audit: { ...audit, organizationId: 'org-b' } }],
    ['other workspace audit', { audit: { ...audit, workspaceId: 'workspace-b' } }],
    ['deleted audit', { audit: { ...audit, deletedAt: now } }],
    ['portal enabled', { audit: { ...audit, auditPortalEnabled: true } }],
    ['external audit', { audit: { ...audit, isExternal: true } }],
    ['non-internal type', { audit: { ...audit, auditType: 'certification' } }],
    ['other request', { requestId: 'request-b' }],
    ['wrong parent', { request: { ...request, auditId: 'audit-b' } }],
    ['other tenant request', { request: { ...request, organizationId: 'org-b' } }],
    ['reassigned request', { request: { ...request, assignedTo: 'someone-else' } }],
    ['deleted request', { request: { ...request, deletedAt: now } }],
    ['other category', { request: { ...request, category: 'policy' } }],
    ['no control reference', { request: { ...request, controlId: null } }],
    ['stale control reference', { request: { ...request, controlId: 'AC-002' } }],
    ['deleted control', { controls: [{ ...control, deletedAt: now }] }],
    ['foreign control', { controls: [{ ...control, organizationId: 'org-b' }] }],
    [
      'other tenant implementation',
      { implementations: [{ ...implementation, organizationId: 'org-b' }] },
    ],
    ['wrong workspace', { implementations: [{ ...implementation, workspaceId: 'workspace-b' }] }],
    ['wrong control', { implementations: [{ ...implementation, controlId: otherId }] }],
    [
      'duplicate implementation',
      { implementations: [implementation, { ...implementation, id: 'impl-b' }] },
    ],
  ])('denies %s', (_reason, overrides) => {
    const input = { ...context, ...overrides };
    expect(resolveAuditControl(input)).toBeNull();
    expect(isEligibleAuditEvidence(input, candidate, now)).toBe(false);
  });
});

describe('isEligibleAuditEvidence', () => {
  const { access, evidence, link, retention } = candidate;

  it('accepts a verified immutable version or content-addressed snapshot at validFrom', () => {
    expect(isEligibleAuditEvidence(context, candidate, now)).toBe(true);
    expect(
      isEligibleAuditEvidence(
        context,
        {
          ...candidate,
          retention: { ...retention, kind: 'content_addressed_snapshot' },
        },
        now
      )
    ).toBe(true);
  });

  it('requires both explicit legacy exceptions at each nullable workspace boundary', () => {
    const legacy = { ...candidate, evidence: { ...evidence, workspaceId: null } };
    const scoped = {
      ...context,
      audit: { ...context.audit, workspaceId: null },
      implementations: [{ ...implementation, workspaceId: null }],
    };
    for (const singleWorkspaceOrganization of [true, false]) {
      for (const hasOrgWideAccess of [true, false]) {
        const grants = { ...context.access, singleWorkspaceOrganization, hasOrgWideAccess };
        const expected = singleWorkspaceOrganization && hasOrgWideAccess;
        expect(isEligibleAuditEvidence({ ...scoped, access: grants }, legacy, now)).toBe(expected);
        expect(isEligibleAuditEvidence({ ...context, access: grants }, legacy, now)).toBe(expected);
        expect(
          resolveAuditControl({ ...context, access: grants, audit: scoped.audit }) !== null
        ).toBe(expected);
        expect(
          resolveAuditControl({
            ...context,
            access: grants,
            implementations: scoped.implementations,
          }) !== null
        ).toBe(expected);
      }
    }
  });

  it.each<[string, Partial<AuditEvidenceCandidate>]>([
    ['absent permissions', { access: null }],
    ['metadata denied', { access: { ...access, canReadMetadata: false } }],
    ['internal sharing denied', { access: { ...access, canShareInternally: false } }],
    ['another actor', { access: { ...access, actorId: 'someone-else' } }],
    ['another request', { access: { ...access, requestId: 'request-b' } }],
    ['another artifact', { access: { ...access, evidenceId: 'ev-b' } }],
    ['stale access', { access: { ...access, version: 2 } }],
    ['absent link', { link: null }],
    ['wrong linked evidence', { link: { ...link, evidenceId: 'ev-b' } }],
    ['business code on link', { link: { ...link, controlId: 'AC-001' } }],
    ['wrong implementation', { link: { ...link, implementationId: 'impl-b' } }],
    ['absent retention', { retention: null }],
    ['another request proof', { retention: { ...retention, requestId: 'request-b' } }],
    ['another artifact proof', { retention: { ...retention, evidenceId: 'ev-b' } }],
    ['another version proof', { retention: { ...retention, version: 2 } }],
    ['mutable storage', { retention: { ...retention, immutable: false } }],
    ['expired retention', { retention: { ...retention, retainedUntil: now } }],
    ['unknown retention date', { retention: { ...retention, retainedUntil: invalid } }],
    ['unverified digest', { retention: { ...retention, digestVerified: false } }],
    ['invalid digest', { retention: { ...retention, sha256: 'z'.repeat(64) } }],
  ])('excludes evidence: %s', (_reason, overrides) => {
    expect(isEligibleAuditEvidence(context, { ...candidate, ...overrides }, now)).toBe(false);
  });

  it.each<[string, Partial<AuditEvidenceCandidate['evidence']>]>([
    ['foreign tenant', { organizationId: 'org-b' }],
    ['other workspace', { workspaceId: 'workspace-b' }],
    ['deleted', { deletedAt: now }],
    ['pending review', { status: 'pending_review' }],
    ['rejected', { status: 'rejected' }],
    ['missing reviewer', { reviewedBy: null }],
    ['missing review date', { reviewedAt: null }],
    ['premature review', { reviewedAt: new Date(yesterday.getTime() - 1) }],
    ['future review', { reviewedAt: tomorrow }],
    ['expired flag', { isExpired: true }],
    ['not yet valid', { validFrom: tomorrow }],
    ['expired despite flag', { validUntil: now }],
    ['invalid validity start', { validFrom: invalid }],
    ['invalid validity end', { validUntil: invalid }],
    ['future collection', { collectedAt: tomorrow }],
    ['invalid collection', { collectedAt: invalid }],
    ['new version since check', { version: 4 }],
  ])('rejects a row with %s', (_reason, overrides) => {
    expect(
      isEligibleAuditEvidence(
        context,
        { ...candidate, evidence: { ...evidence, ...overrides } },
        now
      )
    ).toBe(false);
  });

  it.each([0, -1, 1.5, NaN])('rejects invalid version %s even if attested', (version) => {
    expect(
      isEligibleAuditEvidence(
        context,
        {
          ...candidate,
          evidence: { ...evidence, version },
          access: { ...access, version },
          retention: { ...retention, version },
        },
        now
      )
    ).toBe(false);
  });

  it('rechecks the clock and request freshness independently of validUntil', () => {
    const openEnded = { ...candidate, evidence: { ...evidence, validUntil: null } };
    expect(isEligibleAuditEvidence(context, openEnded, invalid)).toBe(false);
    for (const evidenceValidityDays of [0, -1, 1.5, NaN, 1, 2, null]) {
      const request = { ...context.request, evidenceValidityDays };
      expect(isEligibleAuditEvidence({ ...context, request }, openEnded, now)).toBe(
        evidenceValidityDays === null || evidenceValidityDays === 2
      );
    }
  });
});
