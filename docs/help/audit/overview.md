# Audit Module Overview

The Audit Module provides comprehensive internal and external audit management capabilities for GigaChad GRC. It supports the full audit lifecycle from planning through remediation.

## Which request page should I use?

- **Employee:** use [My Audit Requests](requests.md) in an enabled test organization. For workspace assignments, follow the request link on the [workspace card](../admin/workspaces.md). Read the due date and instructions, then contact the audit owner about submitting evidence. This view is read-only.
- **Audit staff:** use **Audit → Audit Requests** for the team's request list, details and coordination. An assignment alone does not grant these management rights.
- **External auditor:** use the [auditor portal](auditor-portal.md). The employee view excludes portal-enabled audits. The separate MCP sandbox contains synthetic examples only.

## Key Features

### 1. Audit Management
- **Internal & External Audits**: Manage both internal audits and external certification audits (SOC 2, ISO 27001, HIPAA, PCI-DSS)
- **Audit Portal**: Secure portal for external auditors to access requested evidence
- **Real-time Status Tracking**: Monitor audit progress, findings, and remediation

### 2. Audit Templates
- **System Templates**: Pre-built templates for common frameworks (SOC 2, ISO 27001, HIPAA, PCI-DSS)
- **Custom Templates**: Create organization-specific templates with checklists and request templates
- **One-click Audit Creation**: Generate audits from templates with pre-populated requests

### 3. Workpaper Management
- **Formal Documentation**: Create and manage audit workpapers with version control
- **Review Workflow**: Multi-level review and approval process (Draft → Pending Review → Reviewed → Approved)
- **Version History**: Track all changes with full audit trail
- **Cross-References**: Link workpapers to controls, findings, and evidence

### 4. Test Procedures
- **Test Types**: Support for inquiry, observation, inspection, and reperformance testing
- **Sampling**: Configure sample size, selection method, and population details
- **Effectiveness Assessment**: Record conclusions (Effective, Partially Effective, Ineffective, N/A)
- **Review Process**: Two-stage testing and review workflow

### 5. Remediation Management (POA&M)
- **Plan of Action & Milestones**: Create structured remediation plans for findings
- **Milestone Tracking**: Break down plans into trackable milestones with due dates
- **Resource Assignment**: Assign team members and track effort
- **POA&M Export**: Export plans in JSON or CSV format for reporting

### 6. Analytics & Reporting
- **Dashboard**: Real-time metrics on audits, findings, and remediation
- **Trend Analysis**: Monthly, quarterly, and yearly trends
- **Finding Analytics**: Breakdown by severity, category, and status
- **Report Generation**: Executive summaries, management letters, and full reports

### 7. Audit Calendar & Planning
- **Multi-Year Planning**: Plan audits across multiple years
- **Risk-Based Scheduling**: Prioritize audits by risk rating
- **Capacity Analysis**: Track estimated hours and budget by quarter
- **Drag-and-Drop Planning**: Visual calendar interface

### 8. AI-Powered Features
- **Finding Categorization**: Auto-categorize findings by severity, domain, and framework
- **Evidence Gap Analysis**: Identify missing or stale evidence
- **Remediation Suggestions**: AI-generated remediation plans
- **Control Mapping**: Suggest relevant controls for audit requests
- **Summary Generation**: Auto-generate audit summaries

## Navigation

From the main navigation, access the Audit module sections:

- **Audits**: Main audit list and detail views
- **Audit Requests**: Evidence and document requests
- **Findings**: Audit findings and observations
- **Templates**: Reusable audit templates
- **Workpapers**: Formal audit documentation
- **Test Procedures**: Control testing
- **Analytics**: Metrics and reporting
- **Calendar**: Multi-year audit planning

## Getting Started

1. **Create an Audit**: Start a new audit from scratch or use a template
2. **Configure Scope**: Define the audit scope, framework, and timeline
3. **Create Requests**: Add evidence and document requests
4. **Execute Testing**: Perform control testing and document results
5. **Document Findings**: Record any findings or observations
6. **Create Workpapers**: Formalize documentation
7. **Generate Reports**: Create executive summaries and management letters
8. **Track Remediation**: Create POA&Ms for findings

## Related Documentation

- [Audit Templates](./templates.md)
- [Workpaper Management](./workpapers.md)
- [Test Procedures](./test-procedures.md)
- [Remediation & POA&M](./remediation.md)
- [Audit Analytics](./analytics.md)
- [Audit Calendar](./calendar.md)
- [AI Features](./ai-features.md)

