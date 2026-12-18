import type {
  Audit,
  AuditRequest,
  Control,
  ControlImplementation,
  Evidence,
  EvidenceControlLink,
  User,
  Workspace,
} from '@prisma/client';

/** Trusted, current server-side decisions and rows, never client-supplied claims. */
export interface AuditControlContext {
  actor: Pick<User, 'id' | 'organizationId' | 'status'>;
  workspace: Pick<Workspace, 'id' | 'organizationId' | 'status'>;
  requestId: string;
  audit: Pick<
    Audit,
    | 'id'
    | 'organizationId'
    | 'workspaceId'
    | 'auditType'
    | 'isExternal'
    | 'auditPortalEnabled'
    | 'deletedAt'
  >;
  request: Pick<
    AuditRequest,
    | 'id'
    | 'auditId'
    | 'organizationId'
    | 'assignedTo'
    | 'category'
    | 'controlId'
    | 'evidenceValidityDays'
    | 'deletedAt'
  >;
  access: {
    controlsEnabled: boolean;
    canReadAssignedRequest: boolean;
    hasWorkspaceAccess: boolean;
    singleWorkspaceOrganization: boolean;
    hasOrgWideAccess: boolean;
    readableControlIds: ReadonlySet<string>;
  };
  // Supply all possible matches, not findFirst or a paginated subset. Include
  // system controls only where the tenant permits them.
  controls: readonly Pick<Control, 'id' | 'organizationId' | 'controlId' | 'deletedAt'>[];
  implementations: readonly Pick<
    ControlImplementation,
    'id' | 'controlId' | 'organizationId' | 'workspaceId'
  >[];
}

export interface AuditEvidenceVersion {
  evidenceId: string;
  version: number;
}

export interface AuditEvidenceCandidate {
  evidence: Pick<
    Evidence,
    | 'id'
    | 'organizationId'
    | 'workspaceId'
    | 'status'
    | 'reviewedBy'
    | 'reviewedAt'
    | 'deletedAt'
    | 'isExpired'
    | 'collectedAt'
    | 'validFrom'
    | 'validUntil'
    | 'version'
  >;
  link: Pick<EvidenceControlLink, 'evidenceId' | 'controlId' | 'implementationId'> | null;
  // Includes library and record permissions plus any required delegated scopes.
  access:
    | (AuditEvidenceVersion & {
        actorId: string;
        requestId: string;
        canReadMetadata: boolean;
        canShareInternally: boolean;
      })
    | null;
  // Only a trusted verifier can attest retention under this request's policy.
  // Evidence.metadata, storagePath and the version counter are NOT proof.
  retention:
    | (AuditEvidenceVersion & {
        requestId: string;
        kind: 'immutable_version' | 'content_addressed_snapshot';
        retainedUntil: Date;
        immutable: boolean;
        sha256: string;
        digestVerified: boolean;
      })
    | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DAY_MS = 86_400_000;

function present(value: string | null): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function inWorkspace(context: AuditControlContext, workspaceId: string | null): boolean {
  return (
    workspaceId === context.workspace.id ||
    (workspaceId === null &&
      context.access.singleWorkspaceOrganization === true &&
      context.access.hasOrgWideAccess === true)
  );
}

/** Resolve both identities before considering evidence; never use a link to break a tie. */
export function resolveAuditControl(
  context: AuditControlContext
): { controlId: string; implementationId: string } | null {
  const { actor, workspace, request, audit, access } = context;
  const reference = request.controlId;
  if (
    access?.controlsEnabled !== true ||
    access.canReadAssignedRequest !== true ||
    access.hasWorkspaceAccess !== true ||
    !present(actor.id) ||
    !present(actor.organizationId) ||
    actor.status !== 'active' ||
    !present(workspace.id) ||
    workspace.status !== 'active' ||
    workspace.organizationId !== actor.organizationId ||
    !present(audit.id) ||
    audit.organizationId !== actor.organizationId ||
    !inWorkspace(context, audit.workspaceId) ||
    audit.deletedAt !== null ||
    audit.auditType !== 'internal' ||
    audit.isExternal !== false ||
    audit.auditPortalEnabled !== false ||
    !present(context.requestId) ||
    request.id !== context.requestId ||
    request.auditId !== audit.id ||
    request.organizationId !== actor.organizationId ||
    request.assignedTo !== actor.id ||
    request.deletedAt !== null ||
    request.category !== 'evidence' ||
    !present(reference)
  ) {
    return null;
  }

  // Reserve UUIDs for primary keys. A stale UUID cannot fall back to a code,
  // and a UUID/code collision across different rows is ambiguous.
  const uuid = UUID.test(reference) ? reference.toLowerCase() : null;
  const matches = context.controls.filter(
    (control) =>
      control.deletedAt === null &&
      (control.organizationId === actor.organizationId || control.organizationId === null) &&
      (uuid
        ? control.id.toLowerCase() === uuid || control.controlId.toLowerCase() === uuid
        : control.controlId === reference)
  );
  if (matches.length !== 1) return null;
  const controlId = matches[0].id;
  if (
    !UUID.test(controlId) ||
    (uuid && controlId.toLowerCase() !== uuid) ||
    access.readableControlIds?.has(controlId) !== true
  ) {
    return null;
  }

  const implementations = context.implementations.filter(
    (row) =>
      row.controlId === controlId &&
      row.organizationId === actor.organizationId &&
      inWorkspace(context, row.workspaceId)
  );
  if (implementations.length !== 1 || !present(implementations[0].id)) return null;
  return { controlId, implementationId: implementations[0].id };
}

function timestamp(date: Date | null): number {
  return date instanceof Date ? date.getTime() : NaN;
}

function isCurrent(
  evidence: AuditEvidenceCandidate['evidence'],
  validityDays: number | null,
  now: number
): boolean {
  const collected = timestamp(evidence.collectedAt);
  const reviewed = timestamp(evidence.reviewedAt);
  // Half-open UTC windows: expiry and the freshness cutoff are both exclusive.
  return (
    collected <= reviewed &&
    reviewed <= now &&
    timestamp(evidence.validFrom) <= now &&
    (evidence.validUntil === null || now < timestamp(evidence.validUntil)) &&
    (validityDays === null ||
      (Number.isSafeInteger(validityDays) &&
        validityDays > 0 &&
        now - collected < validityDays * DAY_MS))
  );
}

/** Pure read predicate. Rebuild inputs (including grants and proof) on every check. */
export function isEligibleAuditEvidence(
  context: AuditControlContext,
  candidate: AuditEvidenceCandidate,
  now: Date
): boolean {
  const control = resolveAuditControl(context);
  if (!control) return false;
  const { evidence, link, access, retention } = candidate;
  const at = timestamp(now);
  return (
    access?.canReadMetadata === true &&
    access.canShareInternally === true &&
    access.actorId === context.actor.id &&
    access.requestId === context.requestId &&
    access.evidenceId === evidence.id &&
    access.version === evidence.version &&
    present(evidence.id) &&
    evidence.organizationId === context.actor.organizationId &&
    inWorkspace(context, evidence.workspaceId) &&
    link?.evidenceId === evidence.id &&
    link.controlId === control.controlId &&
    link.implementationId === control.implementationId &&
    evidence.deletedAt === null &&
    evidence.status === 'approved' &&
    present(evidence.reviewedBy) &&
    evidence.isExpired === false &&
    isCurrent(evidence, context.request.evidenceValidityDays, at) &&
    Number.isSafeInteger(evidence.version) &&
    evidence.version > 0 &&
    retention?.requestId === context.requestId &&
    retention.evidenceId === evidence.id &&
    retention.version === evidence.version &&
    (retention.kind === 'immutable_version' || retention.kind === 'content_addressed_snapshot') &&
    retention.immutable === true &&
    timestamp(retention.retainedUntil) > at &&
    retention.digestVerified === true &&
    typeof retention.sha256 === 'string' &&
    /^[0-9a-f]{64}$/i.test(retention.sha256)
  );
}
