import { ConflictException, ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { STORAGE_PROVIDER, StorageProvider } from '@gigachad-grc/shared';
import { PrismaService } from '../prisma/prisma.service';
import { DemoManifest, Fixture, getManifest } from './demo-manifest';
import { DEMO_TRUST_SETTINGS } from './seed-data.generators';

export interface ResetResult {
  success: boolean;
  recordsDeleted: {
    controls: number;
    controlImplementations: number;
    evidence: number;
    policies: number;
    risks: number;
    riskScenarios: number;
    vendors: number;
    vendorAssessments: number;
    employees: number;
    employeeCompliance: number;
    assets: number;
    integrations: number;
    audits: number;
    frameworks: number;
    other: number;
  };
  totalRecords: number;
  preservedRecords: string[];
}

const CONFIRMATION_PHRASE = 'DELETE ALL DATA';

@Injectable()
export class ResetDataService {
  private readonly logger = new Logger(ResetDataService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider
  ) {}

  async resetOrganizationData(
    organizationId: string,
    userId: string,
    confirmationPhrase: string
  ): Promise<ResetResult> {
    if (confirmationPhrase !== CONFIRMATION_PHRASE) {
      throw new ForbiddenException(
        `Invalid confirmation. Please type exactly: "${CONFIRMATION_PHRASE}"`
      );
    }

    const { result, files } = await this.prisma.$transaction(
      async (tx) => {
        const org = await tx.organization.findUnique({
          where: { id: organizationId },
          select: { settings: true },
        });
        const settings = org?.settings as Prisma.JsonObject;
        const manifest = await getManifest(tx, organizationId, settings);
        const audit = {
          organizationId,
          userId,
          entityType: 'organization',
          entityId: organizationId,
          ipAddress: '127.0.0.1',
          userAgent: 'System',
        };
        await tx.auditLog.create({
          data: {
            ...audit,
            action: 'data_reset_initiated',
            description: 'Demo data reset initiated',
            changes: { confirmationProvided: true, importId: settings.demoDataImportId },
          },
        });

        const recordsDeleted = await this.deleteFixtures(tx, organizationId, manifest);
        const result: ResetResult = {
          success: true,
          recordsDeleted,
          totalRecords: Object.values(recordsDeleted).reduce((a, b) => a + b, 0),
          preservedRecords: [
            'Organization record',
            'Users',
            'Permission groups',
            'Notification configuration',
            'API keys',
            'Non-demo records and settings',
          ],
        };
        const { demoDataImportId: _importId, ...preserved } = settings;
        await tx.organization.update({
          where: { id: organizationId },
          data: {
            settings: {
              ...preserved,
              demoDataLoaded: false,
              demoDataLoadedAt: null,
              demoDataLoadedBy: null,
              lastResetAt: new Date().toISOString(),
              lastResetBy: userId,
            },
          },
        });
        await tx.auditLog.create({
          data: {
            ...audit,
            action: 'data_reset_completed',
            description: 'Demo data reset completed',
            changes: { ...result },
          },
        });
        return { result, files: manifest.files };
      },
      { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 120_000 }
    );

    // A rollback must leave all referenced objects intact. Only delete original
    // import keys, never an editable storagePath from a current document.
    for (const path of files) {
      try {
        await this.storage.delete(path);
      } catch (error) {
        this.logger.warn(`Failed to remove demo file ${path}: ${error}`);
      }
    }
    return result;
  }

  private async deleteFixtures(
    tx: Prisma.TransactionClient,
    organizationId: string,
    { ids, trust }: DemoManifest
  ): Promise<ResetResult['recordsDeleted']> {
    const owned = (key: Fixture) => ({ organizationId, id: { in: ids[key] } });
    // Delete imported children first. Do not let an FK cascade erase unrelated
    // data attached since import. A mismatch rolls back the entire reset.
    const remove = async (key: Fixture, query: Promise<{ count: number }>) => {
      const { count } = await query;
      if (count !== ids[key].length) {
        throw new ConflictException(`Demo ${key} are missing or in use; reset refused.`);
      }
      return count;
    };
    const none = { none: {} };
    let other = await this.deleteBcdr(tx, organizationId, ids);
    if (trust) {
      // Preserve edited or replaced configurations, even if we created the original.
      other += (
        await tx.trustConfiguration.deleteMany({
          where: {
            organizationId,
            id: trust.id,
            updatedAt: new Date(trust.updatedAt),
            updatedBy: null,
            slaSettings: { equals: DEMO_TRUST_SETTINGS.slaSettings },
            assignmentSettings: { equals: DEMO_TRUST_SETTINGS.assignmentSettings },
            kbSettings: { equals: DEMO_TRUST_SETTINGS.kbSettings },
            trustCenterSettings: { equals: DEMO_TRUST_SETTINGS.trustCenterSettings },
            aiSettings: { equals: DEMO_TRUST_SETTINGS.aiSettings },
          },
        })
      ).count;
    }
    other += await remove(
      'activity',
      tx.auditLog.deleteMany({
        where: { ...owned('activity'), userAgent: 'GigaChad GRC Demo' },
      })
    );
    other += await remove(
      'findings',
      tx.auditFinding.deleteMany({
        where: { ...owned('findings'), auditId: { in: ids.audits }, remediationPlanRef: null },
      })
    );
    const audits = await remove(
      'audits',
      tx.audit.deleteMany({
        where: {
          ...owned('audits'),
          teamMembers: none,
          requests: none,
          findings: none,
          evidence: none,
          testResults: none,
          meetings: none,
          activities: none,
          workpapers: none,
          testProcedures: none,
          planEntries: none,
          portalUsers: none,
        },
      })
    );

    const employeeSource = {
      correlatedEmployeeId: { in: ids.employees },
      integrationId: { in: ids.integrations },
    };
    const training = await remove(
      'training',
      tx.employeeTrainingRecord.deleteMany({
        where: { ...employeeSource, id: { in: ids.training } },
      })
    );
    const checks = await remove(
      'checks',
      tx.employeeBackgroundCheck.deleteMany({
        where: { ...employeeSource, id: { in: ids.checks } },
      })
    );
    const employees = await remove(
      'employees',
      tx.correlatedEmployee.deleteMany({
        where: {
          ...owned('employees'),
          backgroundChecks: none,
          trainingRecords: none,
          assetAssignments: none,
          attestations: none,
          accessRecords: none,
          securityScores: none,
        },
      })
    );
    const integrations = await remove(
      'integrations',
      tx.integration.deleteMany({
        where: {
          ...owned('integrations'),
          syncJobs: none,
          complianceChecks: none,
          customConfig: null,
          evidenceCollectors: none,
          sourceForEmployees: none,
          backgroundChecks: none,
          trainingRecords: none,
          assetAssignments: none,
          accessRecords: none,
          securityScores: none,
        },
      })
    );

    const vendorAssessments = await remove(
      'assessments',
      tx.vendorAssessment.deleteMany({
        where: {
          ...owned('assessments'),
          vendorId: { in: ids.vendors },
          evidenceLinks: none,
          assessmentConditions: none,
        },
      })
    );
    const vendors = await remove(
      'vendors',
      tx.vendor.deleteMany({
        where: {
          ...owned('vendors'),
          assessments: none,
          contracts: none,
          contacts: none,
          documents: none,
          riskFindings: none,
          accessReviews: none,
          vendorTags: none,
          vendorCertifications: none,
        },
      })
    );
    const riskScenarios = await remove(
      'scenarios',
      tx.riskScenarioTemplate.deleteMany({
        where: owned('scenarios'),
      })
    );
    const risks = await remove(
      'risks',
      tx.risk.deleteMany({
        where: {
          ...owned('risks'),
          assets: none,
          controls: none,
          scenarios: none,
          history: none,
          workflowTasks: none,
          assessment: null,
          treatment: null,
          riskTags: none,
        },
      })
    );
    const assets = await remove(
      'assets',
      tx.asset.deleteMany({
        where: {
          ...owned('assets'),
          riskAssets: none,
          vendorAccessSystems: none,
          employeeAssetAssignments: none,
        },
      })
    );
    const policies = await remove(
      'policies',
      tx.policy.deleteMany({
        where: {
          ...owned('policies'),
          versions: none,
          approvals: none,
          reviews: none,
          controlLinks: none,
          statusHistory: none,
          knowledgeBaseLinks: none,
          policyTags: none,
          employeeAttestations: none,
        },
      })
    );
    other += await remove(
      'evidenceLinks',
      tx.evidenceControlLink.deleteMany({
        where: {
          id: { in: ids.evidenceLinks },
          evidenceId: { in: ids.evidence },
          implementationId: { in: ids.implementations },
          controlId: { in: ids.controls },
        },
      })
    );
    const evidence = await remove(
      'evidence',
      tx.evidence.deleteMany({
        where: {
          ...owned('evidence'),
          controlLinks: none,
          testLinks: none,
          requirementStatusLinks: none,
          vendorAssessmentLinks: none,
          knowledgeBaseLinks: none,
          auditTestLinks: none,
          evidenceTags: none,
        },
      })
    );
    other += await remove(
      'mappings',
      tx.controlMapping.deleteMany({
        where: {
          id: { in: ids.mappings },
          frameworkId: { in: ids.frameworks },
          requirementId: { in: ids.requirements },
          controlId: { in: ids.controls },
          history: none,
        },
      })
    );
    const controlImplementations = await remove(
      'implementations',
      tx.controlImplementation.deleteMany({
        where: { ...owned('implementations'), controlId: { in: ids.controls } },
      })
    );
    const controls = await remove(
      'controls',
      tx.control.deleteMany({
        where: {
          ...owned('controls'),
          policyLinks: none,
          requirementStatusLinks: none,
          remediationTaskLinks: none,
          knowledgeBaseLinks: none,
          controlTags: none,
        },
      })
    );
    other += await remove(
      'requirements',
      tx.frameworkRequirement.deleteMany({
        where: {
          id: { in: ids.requirements },
          frameworkId: { in: ids.frameworks },
          mappings: none,
          children: { none: { id: { notIn: ids.requirements } } },
        },
      })
    );
    const frameworks = await remove(
      'frameworks',
      tx.framework.deleteMany({
        where: { ...owned('frameworks'), requirements: none, mappings: none },
      })
    );
    return {
      controls,
      controlImplementations,
      evidence,
      policies,
      risks,
      riskScenarios,
      vendors,
      vendorAssessments,
      employees,
      employeeCompliance: training + checks,
      assets,
      integrations,
      audits,
      frameworks,
      other,
    };
  }

  // BC/DR uses UUID keys and cross-schema FKs outside the Prisma models.
  private async deleteBcdr(
    tx: Prisma.TransactionClient,
    organizationId: string,
    ids: DemoManifest['ids']
  ): Promise<number> {
    const links = await tx.$queryRaw<{ linked: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM bcdr.dr_test_findings WHERE test_id = ANY(${ids.tests}::uuid[])
          OR affected_process_id = ANY(${ids.processes}::uuid[])
        UNION ALL SELECT 1 FROM bcdr.plan_versions WHERE plan_id = ANY(${ids.plans}::uuid[])
        UNION ALL SELECT 1 FROM bcdr.plan_controls WHERE plan_id = ANY(${ids.plans}::uuid[])
          OR control_id = ANY(${ids.controls}::text[])
        UNION ALL SELECT 1 FROM bcdr.communication_plans WHERE bcdr_plan_id = ANY(${ids.plans}::uuid[])
        UNION ALL SELECT 1 FROM bcdr.dr_tests WHERE plan_id = ANY(${ids.plans}::uuid[])
          OR process_ids && ${ids.processes}::uuid[]
        UNION ALL SELECT 1 FROM bcdr.process_dependencies WHERE dependent_process_id = ANY(${ids.processes}::uuid[])
          OR dependency_process_id = ANY(${ids.processes}::uuid[])
        UNION ALL SELECT 1 FROM bcdr.recovery_strategies WHERE process_id = ANY(${ids.processes}::uuid[])
        UNION ALL SELECT 1 FROM bcdr.runbooks WHERE process_id = ANY(${ids.processes}::uuid[])
        UNION ALL SELECT 1 FROM bcdr.process_assets WHERE process_id = ANY(${ids.processes}::uuid[])
          OR asset_id = ANY(${ids.assets}::text[])
        UNION ALL SELECT 1 FROM bcdr.bia_risks WHERE process_id = ANY(${ids.processes}::uuid[])
          OR risk_id = ANY(${ids.risks}::text[])
      ) AS linked
    `;
    if (links[0].linked)
      throw new ConflictException('Demo BC/DR records are in use; reset refused.');
    const tests = await tx.$executeRaw`
      DELETE FROM bcdr.dr_tests WHERE organization_id = ${organizationId} AND id = ANY(${ids.tests}::uuid[])
    `;
    const plans = await tx.$executeRaw`
      DELETE FROM bcdr.bcdr_plans WHERE organization_id = ${organizationId} AND id = ANY(${ids.plans}::uuid[])
    `;
    const processes = await tx.$executeRaw`
      DELETE FROM bcdr.business_processes WHERE organization_id = ${organizationId} AND id = ANY(${ids.processes}::uuid[])
    `;
    return tests + plans + processes;
  }

  async getDataSummary(organizationId: string): Promise<Record<string, number>> {
    const where = { organizationId };
    const [
      controls,
      evidence,
      policies,
      risks,
      riskScenarios,
      vendors,
      employees,
      assets,
      integrations,
      audits,
    ] = await Promise.all([
      this.prisma.control.count({ where }),
      this.prisma.evidence.count({ where }),
      this.prisma.policy.count({ where }),
      this.prisma.risk.count({ where }),
      this.prisma.riskScenarioTemplate.count({ where }),
      this.prisma.vendor.count({ where }),
      this.prisma.correlatedEmployee.count({ where }),
      this.prisma.asset.count({ where }),
      this.prisma.integration.count({ where }),
      this.prisma.audit.count({ where }),
    ]);
    const summary = {
      controls,
      evidence,
      policies,
      risks,
      riskScenarios,
      vendors,
      employees,
      assets,
      integrations,
      audits,
    };
    return { ...summary, total: Object.values(summary).reduce((a, b) => a + b, 0) };
  }
}
