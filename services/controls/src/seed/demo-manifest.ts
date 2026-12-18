import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

// Store the ownership list on the load audit event, not in editable org settings.
// Users, permission groups and the independent Org B fixtures survive a reset.
const categories = [
  'frameworks',
  'requirements',
  'controls',
  'implementations',
  'mappings',
  'evidence',
  'evidenceLinks',
  'policies',
  'vendors',
  'assessments',
  'risks',
  'scenarios',
  'employees',
  'training',
  'checks',
  'assets',
  'integrations',
  'audits',
  'findings',
  'activity',
  'processes',
  'plans',
  'tests',
] as const;

export type Fixture = (typeof categories)[number];

export type DemoManifest = {
  version: 1;
  ids: Record<Fixture, string[]>;
  files: string[];
  trust: { id: string; updatedAt: string } | null;
};

export function newManifest(files: string[]): DemoManifest {
  const ids = Object.fromEntries(categories.map((key) => [key, []])) as DemoManifest['ids'];
  return { version: 1, ids, files, trust: null };
}

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export async function getManifest(
  tx: Prisma.TransactionClient,
  organizationId: string,
  settings: Prisma.JsonObject
): Promise<DemoManifest> {
  const id = settings?.demoDataImportId;
  if (settings?.demoDataLoaded !== true || typeof id !== 'string' || !uuid.test(id)) {
    throw new ConflictException('No tracked demo import to reset.');
  }
  const event = await tx.auditLog.findFirst({
    where: {
      id,
      organizationId,
      action: 'demo_data_loaded',
      entityType: 'organization',
      entityId: organizationId,
      userAgent: 'System',
    },
    select: { metadata: true },
  });
  const manifest = event?.metadata as DemoManifest;
  if (
    manifest?.version !== 1 ||
    !categories.every((key) => {
      const ids = manifest.ids?.[key];
      return (
        Array.isArray(ids) && ids.every((value) => typeof value === 'string' && uuid.test(value))
      );
    }) ||
    !Array.isArray(manifest.files) ||
    !manifest.files.every((path) => {
      if (typeof path !== 'string') return false;
      const [folder, org, name, ...rest] = path.split('/');
      return (
        (folder === 'evidence' || folder === 'policies') &&
        org === organizationId &&
        !rest.length &&
        uuid.test(name?.slice(0, -4)) &&
        /\.(pdf|png)$/.test(name)
      );
    }) ||
    (manifest.trust !== null &&
      (typeof manifest.trust?.id !== 'string' ||
        !uuid.test(manifest.trust.id) ||
        typeof manifest.trust.updatedAt !== 'string' ||
        !Number.isFinite(Date.parse(manifest.trust.updatedAt))))
  ) {
    throw new ConflictException('Missing or invalid demo import manifest; reset refused.');
  }
  return manifest;
}
