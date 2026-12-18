# GigaChad GRC Help Center

These guides describe repository features and workflows. Availability depends on the deployed revision, permissions, enabled modules, and external-provider configuration.

> A documented workflow or visible UI entry is not a guarantee of production readiness. AI, email, third-party connectors, FieldGuide, MCP packages, public custom domains, and other provider-backed capabilities require separate configuration and verification. When a guide conflicts with executable routes or the live Swagger schema, use the executable implementation and report the documentation gap.

## 📚 Documentation Index

### Getting Started
- [Platform Overview](getting-started/README.md) - Introduction to GigaChad GRC
- [First Steps Guide](getting-started/first-steps.md) - Your first 30 minutes on the platform
- [Navigation Guide](getting-started/navigation.md) - Understanding the interface
- [Demo Data Guide](getting-started/demo-data.md) - Load sample data to explore the platform

### Compliance Module
- [Controls Management](compliance/controls.md) - Managing security controls
- [Framework Management](compliance/managing-frameworks.md) - Working with compliance frameworks
- [Evidence Collection](compliance/evidence.md) - Uploading and organizing evidence
- [Policies & Procedures](compliance/policies.md) - Policy lifecycle management
- [Compliance Calendar](compliance/calendar.md) - Scheduling and deadlines

### Data Management
- [Assets](data/assets.md) - Asset inventory management
- [Evidence Collectors](data/evidence-collectors.md) - Automated evidence collection
- [Evidence Retention](data/evidence-retention.md) - Automated retention policies
- [Integrations](integrations/connecting-integrations.md) - Third-party integrations

### Risk Management
- [Risk Dashboard](risk-management/dashboard.md) - Risk overview and metrics
- [Creating Risks](risk-management/creating-risks.md) - Adding risks to the register
- [Risk Assessment](risk-management/assessment.md) - Evaluating and scoring risks
- [Risk Treatment](risk-management/treatment.md) - Mitigation and acceptance
- [Risk Heatmap](risk-management/heatmap.md) - Visual risk analysis
- [Risk Scenarios](risk-management/scenarios.md) - Scenario modeling

### Third-Party Risk Management
- [Vendor Management](vendors/managing-vendors.md) - Vendor inventory
- [Vendor Assessments](vendors/vendor-assessment.md) - Security assessments
- [Contracts](vendors/contracts.md) - Contract management
- [Questionnaires](vendors/questionnaires.md) - Security questionnaires

### Trust Center
- [Trust Center Overview](trust/overview.md) - Public trust center
- [Knowledge Base](trust/knowledge-base.md) - Documentation for customers
- [Questionnaires](trust/questionnaires.md) - Security questionnaire management
- [Answer Templates](trust/answer-templates.md) - Reusable response templates
- [AI-Powered Features](trust/ai-features.md) - Smart answer drafting and categorization
- [Trust Analytics](trust/trust-analytics.md) - Performance metrics and insights
- [Trust Configuration](trust/trust-configuration.md) - SLA, AI, and workflow settings
- [Custom Domain Setup](TRUST_CENTER_CUSTOM_DOMAIN.md) - Using your own domain

### Audit Module
- [Audit Overview](audit/overview.md) - Introduction to the Audit module
- [Audit Management](audit/audits.md) - Managing internal and external audits
- [Audit Requests](audit/requests.md) - Managing requests and viewing your own assignments in the read-only pilot
- [Findings & Remediation](audit/findings.md) - Managing audit findings
- [Audit Templates](audit/templates.md) - Reusable audit program templates
- [Workpaper Management](audit/workpapers.md) - Version-controlled audit documentation
- [Test Procedures](audit/test-procedures.md) - Control testing procedures
- [Remediation Plans (POA&M)](audit/remediation.md) - Finding remediation tracking
- [Audit Analytics](audit/analytics.md) - Metrics and trend analysis
- [Audit Calendar](audit/calendar.md) - Multi-year audit planning
- [AI-Powered Features](audit/ai-features.md) - AI-assisted audit capabilities
- [Auditor Portal](audit/auditor-portal.md) - External auditor access
- [FieldGuide Integration](audit/fieldguide.md) - FieldGuide synchronization

### Business Continuity & Disaster Recovery
- [BCDR Dashboard](bcdr/dashboard.md) - BC/DR overview
- [Business Processes](bcdr/business-processes.md) - Critical process documentation
- [Recovery Plans](bcdr/plans.md) - BC/DR plan management
- [DR Tests](bcdr/dr-tests.md) - Disaster recovery testing
- [Runbooks](bcdr/runbooks.md) - Operational procedures
- [Communication Plans](bcdr/communication.md) - Crisis communication

### People & Training
- [Employee Compliance](employee-compliance/overview.md) - Employee compliance tracking
- [Awareness Training](employee-compliance/training.md) - Security training programs
- [Phishing Simulations](employee-compliance/phishing.md) - Phishing campaign management
- [Quiz & Certificates](employee-compliance/quiz-certificates.md) - Training assessments

### AI & Automation
- [AI Configuration](ai-mcp/ai-configuration.md) - Provider requirements and explicit mock mode
- [MCP Servers](ai-mcp/mcp-servers.md) - Built-in tools, organization credentials and limits of the separate sandbox
- [AI Risk Assistant](ai-mcp/risk-assistant.md) - AI-powered risk analysis

### Reporting
- [Scheduled Reports](reporting/scheduled-reports.md) - Automated report generation
- [Report Builder](reporting/report-builder.md) - Custom report creation
- [Export Options](reporting/exports.md) - Data export capabilities

### Administration
- [User Management](admin/users.md) - Managing user accounts
- [Permission Groups](admin/permissions.md) - Role-based access control
- [Organization Settings](admin/organization.md) - Org-level configuration
- [Module Configuration](deployment/module-configuration.md) - Enable/disable modules
- [Workspaces](admin/workspaces.md) - Multi-workspace management
- [Audit Logs](admin/audit-logs.md) - Activity monitoring
- [API Keys](admin/api-keys.md) - API access management
- [Monitoring & Metrics](admin/monitoring.md) - Prometheus/Grafana monitoring

### Deployment & Operations
- [Cloud Deployment](deployment/cloud-deployment.md) - Available artifacts and unsupported targets
- [Module Configuration](deployment/module-configuration.md) - Module settings

---

## Quick Links

| Task | Guide |
|------|-------|
| Add my first control | [Controls Management](compliance/controls.md) |
| Find the audit evidence I owe | [My Audit Requests](audit/requests.md) (opt-in, read-only) |
| Understand what Slack and assistants can access | [MCP servers and the sandbox](ai-mcp/mcp-servers.md) |
| Upload compliance evidence | [Evidence Collection](compliance/evidence.md) |
| Create a risk | [Creating Risks](risk-management/creating-risks.md) |
| Assess a vendor | [Vendor Assessments](vendors/vendor-assessment.md) |
| Set up the trust center | [Trust Center Overview](trust/overview.md) |
| Answer questionnaires faster | [Questionnaires](trust/questionnaires.md) |
| Create answer templates | [Answer Templates](trust/answer-templates.md) |
| Use AI for questionnaires | [AI-Powered Features](trust/ai-features.md) |
| Create an audit from a template | [Audit Templates](audit/templates.md) |
| Use AI for audit findings | [Audit AI Features](audit/ai-features.md) |
| Plan audits for the year | [Audit Calendar](audit/calendar.md) |
| Track finding remediation | [Remediation Plans](audit/remediation.md) |
| Configure AI features | [AI Configuration](ai-mcp/ai-configuration.md) |
| Manage users | [User Management](admin/users.md) |

---

## Need More Help?

- **Developer Documentation**: See the [API Reference](../API.md) for technical integration
- **Architecture Overview**: See [Architecture Guide](../ARCHITECTURE.md) for system design
- **Troubleshooting**: See [Troubleshooting Guide](../TROUBLESHOOTING.md) for common issues
