import { Injectable, Logger, ConflictException, Inject } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { Fixture, newManifest } from './demo-manifest';
import {
  generators,
  offsetDays,
  quarterLabel,
  DEMO_CONTROLS,
  DEMO_POLICIES,
  DEMO_VENDORS,
  DEMO_RISKS,
  DEMO_RISK_SCENARIOS,
  DEMO_TRAINING_COURSES,
  DEMO_ASSET_TYPES,
  DEMO_INTEGRATIONS,
  DEMO_AUDITS,
  DEMO_TRUST_SETTINGS,
} from './seed-data.generators';
import { getCatalogFramework, flattenRequirements } from '../frameworks/catalog';
import {
  SEED_ORG_A_ID,
  SEED_ORG_A_NAME,
  SEED_ORG_A_SLUG,
  SEED_ORG_B_ID,
  SEED_ORG_B_NAME,
  SEED_ORG_B_SLUG,
  SEED_USER_A_ADMIN_EMAIL,
  SEED_USER_A_COMPLIANCE_ID,
  SEED_USER_A_COMPLIANCE_EMAIL,
  SEED_USER_A_AUDITOR_ID,
  SEED_USER_A_AUDITOR_EMAIL,
  SEED_USER_A_VIEWER_ID,
  SEED_USER_A_VIEWER_EMAIL,
  SEED_USER_B_ADMIN_ID,
  SEED_USER_B_ADMIN_EMAIL,
  SEED_ORG_B_CONTROL_CODES,
  SEED_ORG_B_RISK_CODES,
  SEED_ORG_B_VENDOR_CODES,
  STORAGE_PROVIDER,
  StorageProvider,
} from '@gigachad-grc/shared';
import PDFDocument from 'pdfkit';
import { Writable } from 'stream';

/**
 * Minimal shape used by ensureUserExists to seed RBAC fixtures.
 * `role` must match Prisma's UserRole enum.
 */
interface SeedUserSpec {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'admin' | 'compliance_manager' | 'auditor' | 'viewer';
}

export interface SeedResult {
  success: boolean;
  recordsCreated: {
    frameworks: number;
    frameworkRequirements: number;
    controls: number;
    controlImplementations: number;
    controlMappings: number;
    evidence: number;
    evidenceLinks: number;
    policies: number;
    vendors: number;
    vendorAssessments: number;
    risks: number;
    riskScenarios: number;
    employees: number;
    trainingRecords: number;
    backgroundChecks: number;
    assets: number;
    integrations: number;
    audits: number;
    auditFindings: number;
    auditLogs: number;
    bcdrProcesses: number;
    bcdrPlans: number;
    drTests: number;
    permissionGroups: number;
    trustConfigurations: number;
  };
  totalRecords: number;
}

async function organizationHasData(prisma: Prisma.TransactionClient, organizationId: string) {
  const [controls, vendors, employees, frameworks] = await Promise.all([
    prisma.control.count({ where: { organizationId } }),
    prisma.vendor.count({ where: { organizationId } }),
    prisma.correlatedEmployee.count({ where: { organizationId } }),
    prisma.framework.count({ where: { organizationId, deletedAt: null } }),
  ]);

  return controls > 0 || vendors > 0 || employees > 0 || frameworks > 0;
}

@Injectable()
export class SeedDataService {
  private readonly logger = new Logger(SeedDataService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider
  ) {}

  async hasExistingData(organizationId: string): Promise<boolean> {
    return organizationHasData(this.prisma, organizationId);
  }

  async isDemoDataLoaded(organizationId: string): Promise<boolean> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });
    return (org?.settings as Prisma.JsonObject)?.demoDataLoaded === true;
  }

  async loadDemoData(organizationId: string, userId: string): Promise<SeedResult> {
    this.logger.log(`Loading demo data for organization ${organizationId}`);
    const uploadPaths: string[] = [];
    let result: SeedResult;
    try {
      result = await this.prisma.$transaction(
        (tx) => new DemoImport(tx, this.storage, uploadPaths).run(organizationId, userId),
        // Hundreds of related records plus PDF generation and object storage I/O.
        { timeout: 120_000, maxWait: 10_000, isolationLevel: 'Serializable' }
      );
    } catch (error) {
      // Storage is outside PostgreSQL. Compensate even if commit itself failed.
      for (const path of uploadPaths) {
        try {
          await this.storage.delete(path);
        } catch (cleanupError) {
          this.logger.warn(`Failed to remove demo file ${path}: ${cleanupError}`);
        }
      }
      throw error;
    }
    this.logger.log(`Demo data loaded successfully. Total records: ${result.totalRecords}`);
    return result;
  }
}

// Each import has its own transaction client; never rebind the shared Nest service.
class DemoImport {
  private readonly logger = new Logger(SeedDataService.name);
  private readonly now = new Date();
  private readonly importId = randomUUID();
  private readonly manifest = newManifest(this.uploadPaths);

  constructor(
    private readonly prisma: Prisma.TransactionClient,
    private readonly storage: StorageProvider,
    private readonly uploadPaths: string[]
  ) {}

  private fixtureId(category: Fixture): string {
    const id = randomUUID();
    this.manifest.ids[category].push(id);
    return id;
  }

  private async uploadDemoFile(path: string, contents: Buffer, contentType: string): Promise<void> {
    // Record the unique key first: a provider can write the file and then reject.
    this.uploadPaths.push(path);
    await this.storage.upload(contents, path, { contentType });
  }

  private async renderDemoPdf(title: string, description: string): Promise<Buffer> {
    const document = new PDFDocument({ size: 'LETTER', margin: 54 });
    const chunks: Buffer[] = [];
    const output = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(Buffer.from(chunk));
        callback();
      },
    });
    document.pipe(output);
    document.fontSize(20).text(title);
    document.moveDown();
    document.fontSize(11).text(description);
    document.moveDown();
    document.fontSize(9).fillColor('#666666').text('Generated by GigaChad GRC demo data.');
    document.end();
    await new Promise<void>((resolve, reject) => {
      output.on('finish', resolve);
      output.on('error', reject);
    });
    return Buffer.concat(chunks);
  }

  /**
   * Ensure the organization exists, creating it if necessary.
   *
   * Idempotent: if `id` already exists the record is left untouched.
   * Used to bootstrap both the primary demo org and the secondary tenant
   * (Org B) used by tenant-isolation tests.
   */
  private async ensureOrganizationExists(
    organizationId: string,
    name: string = SEED_ORG_A_NAME,
    slug: string = SEED_ORG_A_SLUG,
    description: string = 'Default organization for GigaChad GRC demo'
  ): Promise<Prisma.JsonObject> {
    const existing = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { settings: true },
    });

    if (existing) return existing.settings as Prisma.JsonObject;

    const settings = { timezone: 'UTC', dateFormat: 'YYYY-MM-DD' };
    await this.prisma.organization.create({
      data: { id: organizationId, name, slug, description, status: 'active', settings },
    });
    return settings;
  }

  /**
   * Ensure a User record exists in the database.
   *
   * Two-call shape:
   *   1. `ensureUserExists(orgId, userId)` — legacy convenience used by the
   *      hot path before the four-role/two-org fixtures landed. Creates the
   *      mock dev admin if missing.
   *   2. `ensureUserExists(orgId, spec)` — explicit role/email so the seeder
   *      can stand up the compliance/auditor/viewer/admin matrix.
   *
   * Idempotent: existing rows by `id` are returned without modification.
   */
  private async ensureUserExists(
    organizationId: string,
    userOrId: string | SeedUserSpec
  ): Promise<void> {
    const spec: SeedUserSpec =
      typeof userOrId === 'string'
        ? {
            id: userOrId,
            email: SEED_USER_A_ADMIN_EMAIL,
            firstName: 'Demo',
            lastName: 'Admin',
            role: 'admin',
          }
        : userOrId;

    const existingUser = await this.prisma.user.findUnique({
      where: { id: spec.id },
    });

    if (!existingUser) {
      this.logger.log(`Creating user ${spec.id} (${spec.role}) in org ${organizationId}...`);
      await this.prisma.user.create({
        data: {
          id: spec.id,
          keycloakId: `demo-${spec.id}`,
          email: spec.email,
          firstName: spec.firstName,
          lastName: spec.lastName,
          displayName: `${spec.firstName} ${spec.lastName}`,
          organizationId,
          role: spec.role,
          status: 'active',
        },
      });
      this.logger.log(`User ${spec.id} created successfully`);
    }
  }

  /**
   * Seed the three additional Org A RBAC personas (compliance/auditor/viewer).
   * Admin is created earlier in `loadDemoData` via `ensureUserExists`.
   * Idempotent.
   */
  private async ensureOrgARbacUsers(organizationId: string): Promise<void> {
    const rbacUsers: SeedUserSpec[] = [
      {
        id: SEED_USER_A_COMPLIANCE_ID,
        email: SEED_USER_A_COMPLIANCE_EMAIL,
        firstName: 'Casey',
        lastName: 'Compliance',
        role: 'compliance_manager',
      },
      {
        id: SEED_USER_A_AUDITOR_ID,
        email: SEED_USER_A_AUDITOR_EMAIL,
        firstName: 'Avery',
        lastName: 'Auditor',
        role: 'auditor',
      },
      {
        id: SEED_USER_A_VIEWER_ID,
        email: SEED_USER_A_VIEWER_EMAIL,
        firstName: 'Vic',
        lastName: 'Viewer',
        role: 'viewer',
      },
    ];

    for (const user of rbacUsers) {
      await this.ensureUserExists(organizationId, user);
    }
  }

  /**
   * Seed Org B (tenant-isolation test target).
   *
   * Creates the organization, its admin user, and a small set of
   * cross-tenant probe resources (5 controls / 3 risks / 2 vendors).
   * Re-running is a no-op once the records exist.
   */
  private async ensureOrgBFixtures(): Promise<{
    controlsCreated: number;
    risksCreated: number;
    vendorsCreated: number;
  }> {
    // 1. Organization
    await this.ensureOrganizationExists(
      SEED_ORG_B_ID,
      SEED_ORG_B_NAME,
      SEED_ORG_B_SLUG,
      'Secondary tenant fixture for isolation tests'
    );

    // 2. Admin user
    await this.ensureUserExists(SEED_ORG_B_ID, {
      id: SEED_USER_B_ADMIN_ID,
      email: SEED_USER_B_ADMIN_EMAIL,
      firstName: 'Acme',
      lastName: 'Admin',
      role: 'admin',
    });

    // 3. Controls (5)
    let controlsCreated = 0;
    for (let i = 0; i < SEED_ORG_B_CONTROL_CODES.length; i++) {
      const code = SEED_ORG_B_CONTROL_CODES[i];
      const existing = await this.prisma.control.findUnique({
        where: {
          controlId_organizationId: {
            controlId: code,
            organizationId: SEED_ORG_B_ID,
          },
        },
      });
      if (existing) continue;

      const control = await this.prisma.control.create({
        data: {
          organizationId: SEED_ORG_B_ID,
          controlId: code,
          title: `Acme Corp Control ${i + 1}`,
          description: `Org B isolation fixture control ${code}.`,
          category: 'access_control',
        },
      });

      await this.prisma.controlImplementation.create({
        data: {
          controlId: control.id,
          organizationId: SEED_ORG_B_ID,
          status: 'implemented',
          ownerId: SEED_USER_B_ADMIN_ID,
          implementationNotes: `${code} fully implemented (isolation fixture).`,
          testingFrequency: 'quarterly',
          lastTestedAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
          nextTestDue: new Date(Date.now() + 76 * 24 * 60 * 60 * 1000),
          effectivenessScore: 90,
          createdBy: SEED_USER_B_ADMIN_ID,
          updatedBy: SEED_USER_B_ADMIN_ID,
        },
      });
      controlsCreated++;
    }

    // 4. Risks (3)
    let risksCreated = 0;
    for (let i = 0; i < SEED_ORG_B_RISK_CODES.length; i++) {
      const code = SEED_ORG_B_RISK_CODES[i];
      const existing = await this.prisma.risk.findUnique({
        where: {
          organizationId_riskId: {
            organizationId: SEED_ORG_B_ID,
            riskId: code,
          },
        },
      });
      if (existing) continue;

      await this.prisma.risk.create({
        data: {
          organizationId: SEED_ORG_B_ID,
          riskId: code,
          title: `Acme Corp Risk ${i + 1}`,
          description: `Org B isolation fixture risk ${code}.`,
          category: 'security',
          status: 'risk_analyzed',
          source: 'internal_security_reviews',
          initialSeverity: 'high',
          likelihood: 'possible',
          impact: 'major',
          inherentRisk: 'high',
          reporterId: SEED_USER_B_ADMIN_ID,
          riskOwnerId: SEED_USER_B_ADMIN_ID,
          createdBy: SEED_USER_B_ADMIN_ID,
        },
      });
      risksCreated++;
    }

    // 5. Vendors (2)
    let vendorsCreated = 0;
    for (let i = 0; i < SEED_ORG_B_VENDOR_CODES.length; i++) {
      const code = SEED_ORG_B_VENDOR_CODES[i];
      const existing = await this.prisma.vendor.findUnique({
        where: {
          organizationId_vendorId: {
            organizationId: SEED_ORG_B_ID,
            vendorId: code,
          },
        },
      });
      if (existing) continue;

      await this.prisma.vendor.create({
        data: {
          organizationId: SEED_ORG_B_ID,
          vendorId: code,
          name: `Acme Vendor ${i + 1}`,
          category: 'software_vendor',
          tier: 'tier_3',
          status: 'active',
          serviceDescription: `Org B isolation fixture vendor ${code}.`,
          createdBy: SEED_USER_B_ADMIN_ID,
        },
      });
      vendorsCreated++;
    }

    this.logger.log(
      `Org B fixtures: ${controlsCreated} controls, ${risksCreated} risks, ${vendorsCreated} vendors`
    );
    return { controlsCreated, risksCreated, vendorsCreated };
  }

  async run(organizationId: string, userId: string): Promise<SeedResult> {
    const settings = await this.ensureOrganizationExists(organizationId);
    if (settings?.demoDataLoaded === true) {
      throw new ConflictException('Demo data is already loaded. Reset first to reload.');
    }
    if (await organizationHasData(this.prisma, organizationId)) {
      throw new ConflictException('Organization already has data. Reset first to load demo data.');
    }

    // Ensure the user exists (create if not) - required for foreign key constraints
    await this.ensureUserExists(organizationId, userId);

    // Include the RBAC personas and isolation fixtures in the same transaction.
    if (organizationId === SEED_ORG_A_ID) {
      await this.ensureOrgARbacUsers(SEED_ORG_A_ID);
    }
    await this.ensureOrgBFixtures();

    const result: SeedResult = {
      success: false,
      recordsCreated: {
        frameworks: 0,
        frameworkRequirements: 0,
        controls: 0,
        controlImplementations: 0,
        controlMappings: 0,
        evidence: 0,
        evidenceLinks: 0,
        policies: 0,
        vendors: 0,
        vendorAssessments: 0,
        risks: 0,
        riskScenarios: 0,
        employees: 0,
        trainingRecords: 0,
        backgroundChecks: 0,
        assets: 0,
        integrations: 0,
        audits: 0,
        auditFindings: 0,
        auditLogs: 0,
        bcdrProcesses: 0,
        bcdrPlans: 0,
        drTests: 0,
        permissionGroups: 0,
        trustConfigurations: 0,
      },
      totalRecords: 0,
    };

    // Create frameworks with requirements
    const { frameworkIds, requirementIds } = await this.seedFrameworksWithRequirements(
      organizationId,
      userId
    );
    result.recordsCreated.frameworks = frameworkIds.length;
    result.recordsCreated.frameworkRequirements = requirementIds.length;

    // Create controls with implementations (varied statuses)
    const { controlIds, implementationIds } = await this.seedControlsWithImplementations(
      organizationId,
      userId
    );
    result.recordsCreated.controls = controlIds.length;
    result.recordsCreated.controlImplementations = implementationIds.length;

    // Map controls to framework requirements
    result.recordsCreated.controlMappings = await this.seedControlMappings(
      userId,
      controlIds,
      requirementIds
    );

    // Create evidence items
    const evidenceIds = await this.seedEvidence(organizationId, userId);
    result.recordsCreated.evidence = evidenceIds.length;

    // Link evidence to controls
    result.recordsCreated.evidenceLinks = await this.seedEvidenceControlLinks(
      organizationId,
      evidenceIds,
      controlIds,
      implementationIds,
      userId
    );

    // Create policies
    result.recordsCreated.policies = await this.seedPolicies(organizationId, userId);

    // Create vendors with assessments
    const { vendorIds, assessmentCount } = await this.seedVendorsWithAssessments(
      organizationId,
      userId
    );
    result.recordsCreated.vendors = vendorIds.length;
    result.recordsCreated.vendorAssessments = assessmentCount;

    // Create risks
    result.recordsCreated.risks = await this.seedRisks(organizationId, userId);

    // Create reusable threat scenarios
    result.recordsCreated.riskScenarios = await this.seedRiskScenarios(organizationId, userId);

    // Create employees
    const employeeIds = await this.seedEmployees(organizationId);
    result.recordsCreated.employees = employeeIds.length;

    // Create training records for employees
    result.recordsCreated.trainingRecords = await this.seedTrainingRecords(
      organizationId,
      employeeIds
    );

    // Create background checks for employees
    result.recordsCreated.backgroundChecks = await this.seedBackgroundChecks(
      organizationId,
      employeeIds
    );

    // Create assets
    result.recordsCreated.assets = await this.seedAssets(organizationId, userId, employeeIds);

    // Create integrations
    await this.seedIntegrations(organizationId, userId);
    // Includes the two source integrations used for training and background checks.
    result.recordsCreated.integrations = this.manifest.ids.integrations.length;

    // Create audits
    const audits = await this.seedAudits(organizationId, userId);
    result.recordsCreated.audits = audits.length;

    // Create audit findings for each audit
    result.recordsCreated.auditFindings = await this.seedAuditFindings(
      organizationId,
      userId,
      audits
    );

    // Create audit log entries for activity feed
    result.recordsCreated.auditLogs = await this.seedAuditLogEntries(organizationId, userId);

    // Create BC/DR data
    const bcdrResult = await this.seedBCDRData(organizationId, userId);
    result.recordsCreated.bcdrProcesses = bcdrResult.processes;
    result.recordsCreated.bcdrPlans = bcdrResult.plans;
    result.recordsCreated.drTests = bcdrResult.tests;

    // Create permission groups
    result.recordsCreated.permissionGroups = await this.seedPermissionGroups(organizationId);

    // Create trust configuration
    await this.seedTrustConfiguration(organizationId);
    result.recordsCreated.trustConfigurations = this.manifest.trust ? 1 : 0;

    // Mark demo data as loaded
    await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        settings: {
          ...settings,
          demoDataLoaded: true,
          demoDataImportId: this.importId,
          demoDataLoadedAt: new Date().toISOString(),
          demoDataLoadedBy: userId,
        },
      },
    });

    // Calculate total
    result.totalRecords = Object.values(result.recordsCreated).reduce((a, b) => a + b, 0);
    result.success = true;

    // Create audit log entry
    await this.createAuditLogEntry(
      organizationId,
      userId,
      'demo_data_loaded',
      JSON.parse(JSON.stringify(result))
    );

    return result;
  }

  private async seedFrameworksWithRequirements(
    organizationId: string,
    _userId: string
  ): Promise<{ frameworkIds: string[]; requirementIds: string[] }> {
    const frameworkIds: string[] = [];
    const requirementIds: string[] = [];

    // Use the Framework Catalog to seed frameworks with full requirements
    // This ensures consistency between demo data and catalog-activated frameworks
    const catalogFrameworkIds = ['soc2-type2', 'iso27001-2022', 'hipaa'];

    for (const catalogId of catalogFrameworkIds) {
      const catalogFramework = getCatalogFramework(catalogId);
      if (!catalogFramework) {
        throw new Error(`Catalog framework not found: ${catalogId}`);
      }

      // Create the framework with the catalog ID as the type
      // This allows the Framework Library to recognize it as "activated"
      const created = await this.prisma.framework.create({
        data: {
          id: this.fixtureId('frameworks'),
          type: catalogId, // Use catalog ID so it shows as activated in Framework Library
          name: catalogFramework.name,
          description: catalogFramework.description,
          version: catalogFramework.version,
          isActive: true,
          isCustom: false,
          organizationId,
        },
      });
      frameworkIds.push(created.id);

      // Flatten and create all requirements from the catalog
      const flatRequirements = flattenRequirements(catalogFramework.requirements);
      const referenceToId: Record<string, string> = {};

      for (let i = 0; i < flatRequirements.length; i++) {
        const req = flatRequirements[i];
        const parentId = req.parentReference ? referenceToId[req.parentReference] : null;

        const reqCreated = await this.prisma.frameworkRequirement.create({
          data: {
            id: this.fixtureId('requirements'),
            frameworkId: created.id,
            parentId,
            reference: req.reference,
            title: req.title,
            description: req.description,
            guidance: req.guidance,
            level: req.level,
            order: i,
            isCategory: req.isCategory,
          },
        });

        referenceToId[req.reference] = reqCreated.id;
        requirementIds.push(reqCreated.id);
      }

      this.logger.log(
        `Seeded framework '${catalogFramework.name}' with ${flatRequirements.length} requirements`
      );
    }

    return { frameworkIds, requirementIds };
  }

  private async seedControlsWithImplementations(
    organizationId: string,
    userId: string
  ): Promise<{ controlIds: string[]; implementationIds: string[] }> {
    const controlIds: string[] = [];
    const implementationIds: string[] = [];

    // Status distribution: 60% implemented, 25% in_progress, 10% not_started, 5% not_applicable
    const statusDistribution = [
      'implemented',
      'implemented',
      'implemented',
      'implemented',
      'implemented',
      'implemented',
      'in_progress',
      'in_progress',
      'in_progress',
      'not_started',
      'not_applicable',
    ];

    for (let i = 0; i < DEMO_CONTROLS.length; i++) {
      const control = DEMO_CONTROLS[i];
      const created = await this.prisma.control.create({
        data: {
          id: this.fixtureId('controls'),
          organizationId,
          controlId: control.code,
          title: control.title,
          description: control.description,
          category: control.category,
        },
      });
      controlIds.push(created.id);

      // Create implementation record with varied status
      const status = statusDistribution[i % statusDistribution.length] as
        'implemented' | 'in_progress' | 'not_started' | 'not_applicable';
      const implementation = await this.prisma.controlImplementation.create({
        data: {
          id: this.fixtureId('implementations'),
          controlId: created.id,
          organizationId,
          status,
          ownerId: userId,
          implementationNotes:
            status === 'implemented'
              ? `${control.title} has been fully implemented and tested.`
              : status === 'in_progress'
                ? `Implementation of ${control.title} is currently in progress.`
                : status === 'not_started'
                  ? `${control.title} implementation is planned for next quarter.`
                  : `This control is not applicable to our environment.`,
          testingFrequency: 'quarterly',
          lastTestedAt:
            status === 'implemented'
              ? new Date(Date.now() - Math.random() * 90 * 24 * 60 * 60 * 1000)
              : null,
          nextTestDue:
            status === 'implemented' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null,
          effectivenessScore:
            status === 'implemented'
              ? Math.floor(Math.random() * 20) + 80
              : status === 'in_progress'
                ? Math.floor(Math.random() * 30) + 40
                : null,
          createdBy: userId,
          updatedBy: userId,
        },
      });
      implementationIds.push(implementation.id);
    }

    return { controlIds, implementationIds };
  }

  private async seedControlMappings(
    userId: string,
    controlIds: string[],
    requirementIds: string[]
  ): Promise<number> {
    let count = 0;

    // Map controls to random framework requirements (each control maps to 1-3 requirements)
    for (const controlId of controlIds) {
      const numMappings = Math.floor(Math.random() * 3) + 1;
      const selectedRequirements = requirementIds
        .sort(() => 0.5 - Math.random())
        .slice(0, numMappings);

      for (const requirementId of selectedRequirements) {
        const requirement = await this.prisma.frameworkRequirement.findUniqueOrThrow({
          where: { id: requirementId },
          select: { frameworkId: true },
        });
        await this.prisma.controlMapping.create({
          data: {
            id: this.fixtureId('mappings'),
            frameworkId: requirement.frameworkId,
            controlId,
            requirementId,
            mappingType: 'primary',
            notes: 'Auto-mapped by demo data seeder',
            createdBy: userId,
          },
        });
        count++;
      }
    }

    return count;
  }

  private async seedEvidence(organizationId: string, userId: string): Promise<string[]> {
    const evidenceIds: string[] = [];

    // Evidence items with realistic data
    const evidenceItems = [
      {
        title: 'AWS Security Hub Report',
        type: 'report',
        source: 'aws',
        category: 'Cloud Security',
        description: 'Monthly AWS Security Hub findings and compliance status',
      },
      {
        title: 'Penetration Test Report',
        period: 'quarter',
        type: 'report',
        source: 'manual',
        category: 'Security Testing',
        description: 'External penetration test results from third-party assessor',
      },
      {
        title: 'Access Review Export',
        period: 'month',
        type: 'export',
        source: 'okta',
        category: 'Access Control',
        description: 'Quarterly access review completed for all systems',
      },
      {
        title: 'SOC 2 Readiness Assessment',
        type: 'document',
        source: 'manual',
        category: 'Compliance',
        description: 'Internal readiness assessment for SOC 2 certification',
      },
      {
        title: 'Vulnerability Scan Results',
        type: 'report',
        source: 'datadog',
        category: 'Security Operations',
        description: 'Weekly vulnerability scan from Datadog Security Monitoring',
      },
      {
        title: 'Employee Security Training Completion',
        type: 'export',
        source: 'knowbe4',
        category: 'Security Awareness',
        description: 'Training completion report for security awareness program',
      },
      {
        title: 'GitHub Branch Protection Settings',
        type: 'screenshot',
        source: 'github',
        category: 'Development',
        description: 'Screenshot of branch protection rules on main repositories',
      },
      {
        title: 'Firewall Configuration Export',
        type: 'export',
        source: 'manual',
        category: 'Network Security',
        description: 'Export of firewall rules and configuration',
      },
      {
        title: 'Incident Response Plan',
        type: 'document',
        source: 'manual',
        category: 'Incident Management',
        description: 'Current incident response procedures document',
      },
      {
        title: 'Data Classification Policy',
        type: 'document',
        source: 'manual',
        category: 'Data Protection',
        description: 'Data classification guidelines and handling procedures',
      },
      {
        title: 'MFA Enrollment Report',
        type: 'export',
        source: 'okta',
        category: 'Access Control',
        description: 'Multi-factor authentication enrollment status for all users',
      },
      {
        title: 'Backup Verification Log',
        type: 'report',
        source: 'aws',
        category: 'Business Continuity',
        description: 'Backup restoration test results and verification',
      },
      {
        title: 'Change Management Log',
        type: 'export',
        source: 'jira',
        category: 'Change Management',
        description: 'Change advisory board approvals and deployment history',
      },
      {
        title: 'SSL Certificate Inventory',
        type: 'export',
        source: 'manual',
        category: 'Network Security',
        description: 'Inventory of all SSL/TLS certificates and expiration dates',
      },
      {
        title: 'Asset Inventory Report',
        type: 'export',
        source: 'jamf',
        category: 'Asset Management',
        description: 'Complete inventory of managed devices and software',
      },
      {
        title: 'Encryption at Rest Configuration',
        type: 'screenshot',
        source: 'aws',
        category: 'Data Protection',
        description: 'AWS KMS configuration and encryption settings',
      },
      {
        title: 'Physical Security Assessment',
        type: 'document',
        source: 'manual',
        category: 'Physical Security',
        description: 'Annual physical security assessment of office locations',
      },
      {
        title: 'Vendor Security Questionnaire - AWS',
        type: 'document',
        source: 'manual',
        category: 'Third Party',
        description: 'Completed security questionnaire from AWS',
      },
      {
        title: 'Network Diagram',
        type: 'document',
        source: 'manual',
        category: 'Network Security',
        description: 'Current network architecture and segmentation diagram',
      },
      {
        title: 'Privileged Access Audit',
        type: 'export',
        source: 'okta',
        category: 'Access Control',
        description: 'Audit of privileged access accounts and permissions',
      },
    ];

    const statuses = ['approved', 'approved', 'approved', 'pending_review', 'pending_review'];

    for (let i = 0; i < evidenceItems.length; i++) {
      const item = evidenceItems[i];
      const collectedDate = offsetDays(this.now, -Math.random() * 180);
      if (item.period === 'quarter') item.title += ` ${quarterLabel(collectedDate)}`;
      if (item.period === 'month') {
        item.title += ` - ${collectedDate.toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        })}`;
      }
      const isScreenshot = item.type === 'screenshot';
      const extension = isScreenshot ? 'png' : 'pdf';
      const filename = `${item.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.${extension}`;
      const storagePath = `evidence/${organizationId}/${randomUUID()}.${extension}`;
      const contents = isScreenshot
        ? Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
            'base64'
          )
        : await this.renderDemoPdf(item.title, item.description);
      await this.uploadDemoFile(
        storagePath,
        contents,
        isScreenshot ? 'image/png' : 'application/pdf'
      );

      const evidence = await this.prisma.evidence.create({
        data: {
          id: this.fixtureId('evidence'),
          organization: { connect: { id: organizationId } },
          title: item.title,
          description: item.description,
          type: item.type,
          source: item.source,
          status: statuses[i % statuses.length] as any,
          category: item.category,
          filename,
          mimeType: isScreenshot ? 'image/png' : 'application/pdf',
          size: contents.length,
          storagePath,
          collectedAt: collectedDate,
          validFrom: collectedDate,
          validUntil: new Date(collectedDate.getTime() + 365 * 24 * 60 * 60 * 1000),
          tags: [item.category, item.source],
          createdByUser: { connect: { id: userId } },
          updatedByUser: { connect: { id: userId } },
        },
      });
      evidenceIds.push(evidence.id);
    }

    return evidenceIds;
  }

  private async seedEvidenceControlLinks(
    organizationId: string,
    evidenceIds: string[],
    controlIds: string[],
    implementationIds: string[],
    userId: string
  ): Promise<number> {
    let count = 0;

    // Link each evidence item to 1-3 random controls
    for (const evidenceId of evidenceIds) {
      const numLinks = Math.floor(Math.random() * 3) + 1;
      const selectedIndices = Array.from({ length: controlIds.length }, (_, i) => i)
        .sort(() => 0.5 - Math.random())
        .slice(0, numLinks);

      for (const idx of selectedIndices) {
        await this.prisma.evidenceControlLink.create({
          data: {
            id: this.fixtureId('evidenceLinks'),
            evidenceId,
            controlId: controlIds[idx],
            implementationId: implementationIds[idx],
            linkedBy: userId,
            notes: 'Linked by demo data seeder',
          },
        });
        count++;
      }
    }

    return count;
  }

  private async seedPolicies(organizationId: string, userId: string): Promise<number> {
    let count = 0;

    for (let index = 0; index < DEMO_POLICIES.length; index++) {
      const policy = DEMO_POLICIES[index];
      const filename = `${policy.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.pdf`;
      const storagePath = `policies/${organizationId}/${randomUUID()}.pdf`;
      const contents = await this.renderDemoPdf(policy.title, policy.description);
      await this.uploadDemoFile(storagePath, contents, 'application/pdf');
      await this.prisma.policy.create({
        data: {
          id: this.fixtureId('policies'),
          organizationId,
          title: policy.title,
          description: policy.description,
          category: policy.category,
          status: policy.status as any,
          version: '1.0',
          filename,
          mimeType: 'application/pdf',
          size: contents.length,
          storagePath,
          ownerId: userId,
          createdBy: userId,
          updatedBy: userId,
          effectiveDate: offsetDays(this.now, -365),
          lastReviewedAt: offsetDays(this.now, -180),
          nextReviewDue: offsetDays(this.now, 185),
        },
      });
      count++;
    }

    return count;
  }

  private async seedVendorsWithAssessments(
    organizationId: string,
    userId: string
  ): Promise<{ vendorIds: string[]; assessmentCount: number }> {
    const vendorIds: string[] = [];
    let assessmentCount = 0;
    let vendorCounter = 1;

    const assessmentTypes = [
      'initial_onboarding',
      'annual_review',
      'continuous_monitoring',
      'contract_renewal',
    ];
    const riskScores = ['very_low', 'low', 'medium', 'high', 'critical'];

    for (let i = 0; i < DEMO_VENDORS.length; i++) {
      const vendor = DEMO_VENDORS[i];
      const created = await this.prisma.vendor.create({
        data: {
          id: this.fixtureId('vendors'),
          organizationId,
          vendorId: `VND-${String(vendorCounter++).padStart(3, '0')}`,
          name: vendor.name,
          category:
            vendor.category === 'Cloud Infrastructure'
              ? 'cloud_provider'
              : vendor.category === 'CRM'
                ? 'software_vendor'
                : vendor.category === 'Collaboration'
                  ? 'software_vendor'
                  : vendor.category === 'Development'
                    ? 'software_vendor'
                    : vendor.category === 'Identity'
                      ? 'software_vendor'
                      : vendor.category === 'Monitoring'
                        ? 'software_vendor'
                        : vendor.category === 'Payments'
                          ? 'professional_services'
                          : vendor.category === 'Support'
                            ? 'software_vendor'
                            : vendor.category === 'Marketing'
                              ? 'software_vendor'
                              : vendor.category === 'Legal'
                                ? 'professional_services'
                                : vendor.category === 'HR'
                                  ? 'software_vendor'
                                  : vendor.category === 'Security'
                                    ? 'software_vendor'
                                    : vendor.category === 'Infrastructure'
                                      ? 'cloud_provider'
                                      : vendor.category === 'Communications'
                                        ? 'software_vendor'
                                        : vendor.category === 'Data Warehouse'
                                          ? 'cloud_provider'
                                          : vendor.category === 'Operations'
                                            ? 'software_vendor'
                                            : ('software_vendor' as any),
          criticality: vendor.criticality as any,
          status: vendor.status as any,
          website: vendor.website,
          hasDataAccess: vendor.dataAccess.length > 0,
          serviceDescription: `${vendor.category} services`,
          createdBy: userId,
        },
      });
      vendorIds.push(created.id);

      // Create 1-2 assessments per vendor
      const numAssessments = Math.floor(Math.random() * 2) + 1;
      for (let j = 0; j < numAssessments; j++) {
        const assessmentType = assessmentTypes[Math.floor(Math.random() * assessmentTypes.length)];
        const isCompleted = Math.random() > 0.3;
        const inherentRisk = riskScores[Math.floor(Math.random() * riskScores.length)];
        const residualRisk = riskScores[Math.max(0, riskScores.indexOf(inherentRisk) - 1)];

        await this.prisma.vendorAssessment.create({
          data: {
            id: this.fixtureId('assessments'),
            vendorId: created.id,
            organizationId,
            assessmentType,
            status: isCompleted ? 'completed' : Math.random() > 0.5 ? 'in_progress' : 'pending',
            dueDate: new Date(Date.now() + Math.random() * 90 * 24 * 60 * 60 * 1000),
            completedAt: isCompleted
              ? new Date(Date.now() - Math.random() * 60 * 24 * 60 * 60 * 1000)
              : null,
            inherentRiskScore: inherentRisk,
            residualRiskScore: isCompleted ? residualRisk : null,
            overallScore: isCompleted ? Math.floor(Math.random() * 40) + 60 : null,
            securityRisk: isCompleted ? riskScores[Math.floor(Math.random() * 4)] : null,
            complianceRisk: isCompleted ? riskScores[Math.floor(Math.random() * 4)] : null,
            operationalRisk: isCompleted ? riskScores[Math.floor(Math.random() * 4)] : null,
            financialRisk: isCompleted ? riskScores[Math.floor(Math.random() * 3)] : null,
            outcome: isCompleted ? 'approved' : null,
            outcomeNotes: isCompleted
              ? `Annual security assessment completed. ${vendor.name} demonstrates strong security posture.`
              : null,
            reviewerId: isCompleted ? userId : null,
            createdBy: userId,
          },
        });
        assessmentCount++;
      }
    }

    return { vendorIds, assessmentCount };
  }

  private async seedRisks(organizationId: string, userId: string): Promise<number> {
    let count = 0;

    // Map demo data impact values to valid RiskImpact enum values
    const mapImpact = (impact: string) => {
      switch (impact) {
        case 'critical':
          return 'severe';
        case 'major':
          return 'major';
        case 'moderate':
          return 'moderate';
        case 'minor':
          return 'minor';
        default:
          return 'moderate';
      }
    };

    for (let i = 0; i < DEMO_RISKS.length; i++) {
      const risk = DEMO_RISKS[i];
      const mappedImpact = mapImpact(risk.impact);
      await this.prisma.risk.create({
        data: {
          id: this.fixtureId('risks'),
          organizationId,
          riskId: `RISK-${String(i + 1).padStart(3, '0')}`,
          title: risk.title,
          description: risk.description,
          category: risk.category,
          status: risk.status as any,
          likelihood: risk.likelihood as any,
          impact: mappedImpact as any,
          source: 'internal_security_reviews',
          initialSeverity:
            mappedImpact === 'severe'
              ? 'very_high'
              : mappedImpact === 'major'
                ? 'high'
                : ('medium' as any),
          reporterId: userId,
          riskOwnerId: userId,
          createdBy: userId,
        },
      });
      count++;
    }

    return count;
  }

  private async seedRiskScenarios(organizationId: string, userId: string): Promise<number> {
    const result = await this.prisma.riskScenarioTemplate.createMany({
      data: DEMO_RISK_SCENARIOS.map((scenario) => ({
        id: this.fixtureId('scenarios'),
        organizationId,
        ...scenario,
        createdBy: userId,
      })),
    });

    return result.count;
  }

  private async seedEmployees(organizationId: string): Promise<string[]> {
    const employees = generators.generateEmployees(50, this.now);
    const ids: string[] = [];

    for (const employee of employees) {
      const created = await this.prisma.correlatedEmployee.create({
        data: {
          id: this.fixtureId('employees'),
          organizationId,
          email: employee.email,
          firstName: employee.firstName,
          lastName: employee.lastName,
          department: employee.department,
          jobTitle: employee.jobTitle,
          employmentStatus: employee.employmentStatus,
          employmentType: employee.employmentType,
          hireDate: employee.hireDate,
          location: employee.location,
          complianceScore: Math.floor(Math.random() * 40) + 60, // 60-100
          lastCorrelatedAt: new Date(),
        },
      });
      ids.push(created.id);
    }

    return ids;
  }

  private async seedTrainingRecords(
    organizationId: string,
    employeeIds: string[]
  ): Promise<number> {
    let count = 0;

    // Create a fake integration for training data
    const integration = await this.prisma.integration.create({
      data: {
        id: this.fixtureId('integrations'),
        organizationId,
        type: 'knowbe4',
        name: 'KnowBe4 (Demo)',
        status: 'active',
        config: {},
        syncFrequency: 'daily',
        createdBy: 'system',
        updatedBy: 'system',
      },
    });

    for (const employeeId of employeeIds) {
      // Each employee gets 3-6 training records
      const trainingCount = Math.floor(Math.random() * 4) + 3;
      const courses = [...DEMO_TRAINING_COURSES]
        .sort(() => 0.5 - Math.random())
        .slice(0, trainingCount);

      for (const course of courses) {
        const isCompleted = Math.random() > 0.2;
        const isOverdue = !isCompleted && Math.random() > 0.7;
        const dueDate =
          isCompleted || isOverdue
            ? this.randomDate(offsetDays(this.now, -90), offsetDays(this.now, -1))
            : this.randomDate(offsetDays(this.now, 1), offsetDays(this.now, 29));
        const assignedAt = offsetDays(dueDate, -30);

        await this.prisma.employeeTrainingRecord.create({
          data: {
            id: this.fixtureId('training'),
            correlatedEmployeeId: employeeId,
            integrationId: integration.id,
            courseName: course.name,
            courseType: course.type,
            status: isCompleted ? 'completed' : isOverdue ? 'overdue' : 'assigned',
            assignedAt,
            dueDate,
            completedAt: isCompleted ? this.randomDate(assignedAt, dueDate) : null,
            score: isCompleted ? Math.floor(Math.random() * 30) + 70 : null,
          },
        });
        count++;
      }
    }

    return count;
  }

  private async seedBackgroundChecks(
    organizationId: string,
    employeeIds: string[]
  ): Promise<number> {
    let count = 0;

    // Create a fake integration for background checks
    const integration = await this.prisma.integration.create({
      data: {
        id: this.fixtureId('integrations'),
        organizationId,
        type: 'checkr',
        name: 'Checkr (Demo)',
        status: 'active',
        config: {},
        syncFrequency: 'daily',
        createdBy: 'system',
        updatedBy: 'system',
      },
    });

    for (const employeeId of employeeIds) {
      // 90% of employees have background checks
      if (Math.random() > 0.1) {
        const status = Math.random() > 0.95 ? 'pending' : 'clear';
        const initiatedAt =
          status === 'clear'
            ? this.randomDate(offsetDays(this.now, -730), offsetDays(this.now, -14))
            : offsetDays(this.now, -3);
        const completedAt = status === 'clear' ? offsetDays(initiatedAt, 7) : null;

        await this.prisma.employeeBackgroundCheck.create({
          data: {
            id: this.fixtureId('checks'),
            correlatedEmployeeId: employeeId,
            integrationId: integration.id,
            externalId: `BGC-${Date.now()}-${count}`,
            status,
            checkType: 'criminal',
            initiatedAt,
            completedAt,
            expiresAt: completedAt
              ? new Date(completedAt.getTime() + 365 * 3 * 24 * 60 * 60 * 1000)
              : null, // 3 years
          },
        });
        count++;
      }
    }

    return count;
  }

  private async seedAssets(
    organizationId: string,
    userId: string,
    employeeIds: string[]
  ): Promise<number> {
    let count = 0;

    // Create laptops and assign to employees
    for (let i = 0; i < Math.min(employeeIds.length, 30); i++) {
      const laptop = DEMO_ASSET_TYPES.laptops[i % DEMO_ASSET_TYPES.laptops.length];
      await this.prisma.asset.create({
        data: {
          id: this.fixtureId('assets'),
          organizationId,
          name: laptop.name,
          type: 'workstation',
          category: 'laptop',
          status: 'active',
          criticality: 'medium',
          owner: employeeIds[i],
          metadata: {
            manufacturer: laptop.manufacturer,
            serialNumber: `SN-${Date.now()}-${i}`,
          },
          source: 'manual',
        },
      });
      count++;
    }

    // Create servers
    for (const server of DEMO_ASSET_TYPES.servers) {
      await this.prisma.asset.create({
        data: {
          id: this.fixtureId('assets'),
          organizationId,
          name: server.name,
          type: 'server',
          category: server.category,
          status: 'active',
          criticality: 'critical',
          source: 'manual',
        },
      });
      count++;
    }

    // Create cloud resources as applications
    for (const cloud of DEMO_ASSET_TYPES.cloud) {
      await this.prisma.asset.create({
        data: {
          id: this.fixtureId('assets'),
          organizationId,
          name: cloud.name,
          type: 'application',
          category: cloud.category,
          status: 'active',
          criticality: 'critical',
          source: 'manual',
        },
      });
      count++;
    }

    return count;
  }

  private async seedIntegrations(organizationId: string, userId: string): Promise<void> {
    for (const integration of DEMO_INTEGRATIONS) {
      await this.prisma.integration.create({
        data: {
          id: this.fixtureId('integrations'),
          organizationId,
          type: integration.type,
          name: integration.name,
          status: integration.status as any,
          config: {},
          syncFrequency: 'daily',
          createdBy: userId,
          updatedBy: userId,
        },
      });
    }
  }

  private async seedAudits(organizationId: string, userId: string) {
    const audits: { id: string; start: Date; end: Date }[] = [];
    let auditCounter = 1;

    // Map demo status values to valid AuditStatus enum values
    const mapStatus = (status: string) => {
      switch (status) {
        case 'completed':
          return 'completed';
        case 'in_progress':
          return 'fieldwork';
        case 'scheduled':
          return 'planning';
        case 'cancelled':
          return 'cancelled';
        default:
          return 'planning';
      }
    };

    for (const audit of DEMO_AUDITS) {
      const start = offsetDays(this.now, audit.startDay);
      const end = offsetDays(this.now, audit.endDay);
      const created = await this.prisma.audit.create({
        data: {
          id: this.fixtureId('audits'),
          organizationId,
          auditId: `AUD-${String(auditCounter++).padStart(3, '0')}`,
          name: `${audit.name} ${quarterLabel(start)}`,
          auditType:
            audit.type === 'soc2_type2'
              ? 'external'
              : audit.type === 'iso27001'
                ? 'certification'
                : audit.type === 'internal'
                  ? 'internal'
                  : audit.type === 'pentest'
                    ? 'external'
                    : 'internal',
          status: mapStatus(audit.status) as any,
          plannedStartDate: start,
          plannedEndDate: end,
          isExternal: audit.type !== 'internal',
          auditFirm: audit.auditor,
          framework:
            audit.type === 'soc2_type2' ? 'SOC2' : audit.type === 'iso27001' ? 'ISO27001' : null,
          createdBy: userId,
        },
      });
      audits.push({ id: created.id, start, end });
    }

    return audits;
  }

  private async seedAuditFindings(
    organizationId: string,
    userId: string,
    audits: { id: string; start: Date; end: Date }[]
  ): Promise<number> {
    let count = 0;

    const findingSeverities = ['critical', 'high', 'medium', 'low', 'observation'];
    const findingStatuses = [
      'open',
      'acknowledged',
      'remediation_planned',
      'remediation_in_progress',
      'resolved',
    ];
    const findingCategories = [
      'control_deficiency',
      'documentation_gap',
      'process_issue',
      'compliance_gap',
    ];

    const findingTemplates = [
      {
        title: 'Access controls not properly documented',
        description: 'Access control procedures lack formal documentation and approval workflows.',
      },
      {
        title: 'Encryption key rotation not implemented',
        description: 'Cryptographic keys are not rotated according to policy requirements.',
      },
      {
        title: 'Vulnerability scanning gaps',
        description: 'Critical systems are not included in the vulnerability scanning scope.',
      },
      {
        title: 'Incident response testing overdue',
        description: 'Annual incident response tabletop exercise has not been conducted.',
      },
      {
        title: 'Third-party risk assessment incomplete',
        description: 'Critical vendors have not undergone annual security assessments.',
      },
      {
        title: 'Audit log retention insufficient',
        description: 'Audit logs are being purged before the required retention period.',
      },
      {
        title: 'MFA not enforced for privileged accounts',
        description: 'Some administrator accounts can bypass multi-factor authentication.',
      },
      {
        title: 'Change management exceptions undocumented',
        description: 'Emergency changes lack proper documentation and approval.',
      },
    ];

    let findingCounter = 1;
    for (const audit of audits) {
      if (audit.start > this.now) continue;
      // Create 2-5 findings per audit
      const numFindings = Math.floor(Math.random() * 4) + 2;
      const selectedTemplates = findingTemplates
        .sort(() => 0.5 - Math.random())
        .slice(0, numFindings);

      for (const template of selectedTemplates) {
        const severity = findingSeverities[Math.floor(Math.random() * findingSeverities.length)];
        const status = findingStatuses[Math.floor(Math.random() * findingStatuses.length)];
        const category = findingCategories[Math.floor(Math.random() * findingCategories.length)];

        await this.prisma.auditFinding.create({
          data: {
            id: this.fixtureId('findings'),
            organizationId,
            auditId: audit.id,
            findingNumber: `FND-${String(findingCounter++).padStart(3, '0')}`,
            title: template.title,
            description: template.description,
            category,
            severity,
            status,
            identifiedAt: this.randomDate(audit.start, audit.end < this.now ? audit.end : this.now),
            targetDate:
              status !== 'resolved'
                ? this.randomDate(offsetDays(this.now, 1), offsetDays(this.now, 120))
                : null,
            recommendation: `Implement corrective action to address ${template.title.toLowerCase()}.`,
            identifiedBy: userId,
          },
        });
        count++;
      }
    }

    this.logger.log(`Seeded ${count} audit findings`);
    return count;
  }

  private async seedAuditLogEntries(organizationId: string, userId: string): Promise<number> {
    let count = 0;

    const _actions = [
      'created',
      'updated',
      'deleted',
      'approved',
      'rejected',
      'uploaded',
      'exported',
      'synced',
    ];
    const _entityTypes = [
      'control',
      'evidence',
      'policy',
      'risk',
      'vendor',
      'framework',
      'assessment',
      'audit',
    ];

    const logTemplates = [
      { entityType: 'control', action: 'created', description: 'Created new control' },
      {
        entityType: 'control',
        action: 'updated',
        description: 'Updated control implementation status',
      },
      { entityType: 'evidence', action: 'uploaded', description: 'Uploaded new evidence document' },
      { entityType: 'evidence', action: 'approved', description: 'Approved evidence for control' },
      { entityType: 'policy', action: 'updated', description: 'Updated policy document' },
      { entityType: 'policy', action: 'approved', description: 'Published policy after approval' },
      { entityType: 'risk', action: 'created', description: 'Registered new risk' },
      { entityType: 'risk', action: 'updated', description: 'Updated risk assessment' },
      { entityType: 'vendor', action: 'created', description: 'Added new vendor to registry' },
      { entityType: 'vendor', action: 'updated', description: 'Completed vendor risk assessment' },
      { entityType: 'framework', action: 'synced', description: 'Synced framework requirements' },
      { entityType: 'audit', action: 'created', description: 'Initiated new audit' },
      { entityType: 'assessment', action: 'updated', description: 'Completed control assessment' },
      { entityType: 'integration', action: 'synced', description: 'Synced data from integration' },
    ];

    // Create 50 audit log entries spanning the last 30 days
    for (let i = 0; i < 50; i++) {
      const template = logTemplates[i % logTemplates.length];
      const timestamp = this.randomDate(
        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        new Date()
      );

      await this.prisma.auditLog.create({
        data: {
          id: this.fixtureId('activity'),
          organizationId,
          userId,
          action: template.action,
          entityType: template.entityType,
          entityId: `demo-${template.entityType}-${i}`,
          entityName: `Demo ${template.entityType.charAt(0).toUpperCase() + template.entityType.slice(1)} ${i + 1}`,
          description: template.description,
          timestamp,
          ipAddress: '192.168.1.1',
          userAgent: 'GigaChad GRC Demo',
        },
      });
      count++;
    }

    this.logger.log(`Seeded ${count} audit log entries`);
    return count;
  }

  private async seedBCDRData(
    organizationId: string,
    userId: string
  ): Promise<{ processes: number; plans: number; tests: number }> {
    const result = { processes: 0, plans: 0, tests: 0 };

    // Seed Business Processes
    const processData = [
      {
        name: 'Customer Order Processing',
        criticalityTier: 'tier_1_critical',
        rtoHours: 4,
        rpoHours: 1,
        department: 'Operations',
      },
      {
        name: 'Payment Processing',
        criticalityTier: 'tier_1_critical',
        rtoHours: 2,
        rpoHours: 1,
        department: 'Finance',
      },
      {
        name: 'Customer Support Portal',
        criticalityTier: 'tier_2_essential',
        rtoHours: 8,
        rpoHours: 4,
        department: 'Support',
      },
      {
        name: 'HR Onboarding System',
        criticalityTier: 'tier_3_important',
        rtoHours: 24,
        rpoHours: 12,
        department: 'Human Resources',
      },
      {
        name: 'Marketing Website',
        criticalityTier: 'tier_3_important',
        rtoHours: 48,
        rpoHours: 24,
        department: 'Marketing',
      },
      {
        name: 'Internal Wiki',
        criticalityTier: 'tier_4_standard',
        rtoHours: 72,
        rpoHours: 48,
        department: 'IT',
      },
    ];

    let processCounter = 1;

    for (const proc of processData) {
      const id = randomUUID();
      const created = await this.prisma.$executeRaw`
        INSERT INTO bcdr.business_processes (
          id, organization_id, process_id, name, criticality_tier, rto_hours, rpo_hours, department, created_by
        ) VALUES (
          ${id}::uuid, ${organizationId}, ${'BP-' + String(processCounter++).padStart(3, '0')},
          ${proc.name}, ${proc.criticalityTier}::bcdr.criticality_tier,
          ${proc.rtoHours}::integer, ${proc.rpoHours}::integer, ${proc.department}, ${userId}
        )
        ON CONFLICT (organization_id, process_id) DO NOTHING
      `;
      if (created > 0) {
        this.manifest.ids.processes.push(id);
        result.processes++;
      }
    }

    // Seed BC/DR Plans
    const planData = [
      {
        title: 'Enterprise Business Continuity Plan',
        type: 'business_continuity',
        status: 'published',
      },
      { title: 'IT Disaster Recovery Plan', type: 'disaster_recovery', status: 'published' },
      { title: 'Crisis Communication Plan', type: 'crisis_communication', status: 'published' },
      { title: 'Data Center Failover Plan', type: 'disaster_recovery', status: 'draft' },
    ];

    let planCounter = 1;
    for (const plan of planData) {
      const id = randomUUID();
      const created = await this.prisma.$executeRaw`
        INSERT INTO bcdr.bcdr_plans (
          id, organization_id, plan_id, title, plan_type, status, created_by
        ) VALUES (
          ${id}::uuid, ${organizationId}, ${'BCDR-' + String(planCounter++).padStart(3, '0')},
          ${plan.title}, ${plan.type}::bcdr.plan_type, ${plan.status}::bcdr.plan_status, ${userId}
        )
        ON CONFLICT (organization_id, plan_id) DO NOTHING
      `;
      if (created > 0) {
        this.manifest.ids.plans.push(id);
        result.plans++;
      }
    }

    // Seed DR Tests
    const testData = [
      {
        name: 'Tabletop Exercise',
        day: -120,
        testType: 'tabletop',
        status: 'completed',
        result: 'passed',
      },
      {
        name: 'Failover Test',
        day: -30,
        testType: 'parallel',
        status: 'completed',
        result: 'passed_with_issues',
      },
      {
        name: 'Full DR Test',
        day: 90,
        testType: 'full_interruption',
        status: 'scheduled',
        result: null,
      },
    ];

    let testCounter = 1;
    for (const test of testData) {
      const id = randomUUID();
      const scheduledDate = offsetDays(this.now, test.day);
      const name = `${quarterLabel(scheduledDate)} ${test.name}`;
      const created = await this.prisma.$executeRaw`
        INSERT INTO bcdr.dr_tests (
          id, organization_id, test_id, name, test_type, status, result, scheduled_date, created_by
        ) VALUES (
          ${id}::uuid, ${organizationId}, ${'DRT-' + String(testCounter++).padStart(3, '0')},
          ${name}, ${test.testType}::bcdr.test_type, ${test.status}::bcdr.test_status,
          ${test.result}::bcdr.test_result, ${scheduledDate.toISOString().slice(0, 10)}::date, ${userId}
        )
        ON CONFLICT (organization_id, test_id) DO NOTHING
      `;
      if (created > 0) {
        this.manifest.ids.tests.push(id);
        result.tests++;
      }
    }

    this.logger.log(
      `Seeded BC/DR data: ${result.processes} processes, ${result.plans} plans, ${result.tests} tests`
    );

    return result;
  }

  private async seedPermissionGroups(organizationId: string): Promise<number> {
    let count = 0;

    const groups = [
      {
        name: 'Administrator',
        description: 'Full access to all resources and actions',
        permissions: [
          {
            resource: 'controls',
            actions: ['read', 'create', 'update', 'delete', 'assign', 'approve', 'export'],
            scope: { ownership: 'all' },
          },
          {
            resource: 'evidence',
            actions: ['read', 'create', 'update', 'delete', 'assign', 'approve', 'export'],
            scope: { ownership: 'all' },
          },
          {
            resource: 'policies',
            actions: ['read', 'create', 'update', 'delete', 'assign', 'approve', 'export'],
            scope: { ownership: 'all' },
          },
          {
            resource: 'frameworks',
            actions: ['read', 'create', 'update', 'delete', 'assign', 'approve', 'export'],
            scope: { ownership: 'all' },
          },
          {
            resource: 'users',
            actions: ['read', 'create', 'update', 'delete', 'assign', 'approve', 'export'],
            scope: { ownership: 'all' },
          },
          {
            resource: 'settings',
            actions: ['read', 'create', 'update', 'delete'],
            scope: { ownership: 'all' },
          },
          { resource: 'dashboard', actions: ['read'], scope: { ownership: 'all' } },
        ],
        isSystem: true,
      },
      {
        name: 'Compliance Manager',
        description: 'Manage controls, evidence, and policies',
        permissions: [
          {
            resource: 'controls',
            actions: ['read', 'create', 'update', 'assign'],
            scope: { ownership: 'all' },
          },
          {
            resource: 'evidence',
            actions: ['read', 'create', 'update', 'approve'],
            scope: { ownership: 'all' },
          },
          {
            resource: 'policies',
            actions: ['read', 'create', 'update', 'approve'],
            scope: { ownership: 'all' },
          },
          { resource: 'frameworks', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'dashboard', actions: ['read'], scope: { ownership: 'all' } },
        ],
        isSystem: true,
      },
      {
        name: 'Auditor',
        description: 'Read-only access with ability to approve/reject evidence',
        permissions: [
          { resource: 'controls', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'evidence', actions: ['read', 'approve'], scope: { ownership: 'all' } },
          { resource: 'policies', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'frameworks', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'audit_logs', actions: ['read', 'export'], scope: { ownership: 'all' } },
          { resource: 'dashboard', actions: ['read'], scope: { ownership: 'all' } },
        ],
        isSystem: true,
      },
      {
        name: 'Control Owner',
        description: 'Edit assigned controls and link evidence',
        permissions: [
          { resource: 'controls', actions: ['read', 'update'], scope: { ownership: 'assigned' } },
          {
            resource: 'evidence',
            actions: ['read', 'create', 'update'],
            scope: { ownership: 'owned' },
          },
          { resource: 'policies', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'dashboard', actions: ['read'], scope: { ownership: 'all' } },
        ],
        isSystem: true,
      },
      {
        name: 'Viewer',
        description: 'Read-only access to non-sensitive data',
        permissions: [
          { resource: 'controls', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'evidence', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'policies', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'frameworks', actions: ['read'], scope: { ownership: 'all' } },
          { resource: 'dashboard', actions: ['read'], scope: { ownership: 'all' } },
        ],
        isSystem: true,
      },
    ];

    for (const group of groups) {
      const existing = await this.prisma.permissionGroup.findFirst({
        where: { organizationId, name: group.name },
      });

      if (!existing) {
        await this.prisma.permissionGroup.create({
          data: {
            organizationId,
            name: group.name,
            description: group.description,
            permissions: group.permissions,
            isSystem: group.isSystem,
          },
        });
        count++;
      }
    }

    this.logger.log(`Seeded ${count} permission groups`);
    return count;
  }

  private async seedTrustConfiguration(organizationId: string): Promise<void> {
    // Both operations share the import's serializable snapshot. Never claim a
    // pre-existing config, even if its values are identical to the demo defaults.
    const existing = await this.prisma.trustConfiguration.findUnique({
      where: { organizationId },
      select: { id: true },
    });
    const config = await this.prisma.trustConfiguration.upsert({
      where: { organizationId },
      update: {}, // Retain any existing organization configuration.
      create: { organizationId, ...DEMO_TRUST_SETTINGS },
    });
    if (!existing) {
      this.manifest.trust = { id: config.id, updatedAt: config.updatedAt.toISOString() };
    }
  }

  private async createAuditLogEntry(
    organizationId: string,
    userId: string,
    action: string,
    details: Record<string, unknown>
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        id: this.importId,
        metadata: this.manifest,
        organization: { connect: { id: organizationId } },
        userId,
        action,
        entityType: 'organization',
        entityId: organizationId,
        description: `Demo data loaded: ${(details.totalRecords as number) || 0} records created`,
        changes: JSON.parse(JSON.stringify(details)),
        ipAddress: '127.0.0.1',
        userAgent: 'System',
      },
    });
  }

  private randomDate(start: Date, end: Date): Date {
    return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
  }
}
