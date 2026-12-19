# Business Processes

Document and analyze your critical business processes for business continuity planning.

## Overview

Business process management helps you:
- Identify critical operations
- Perform business impact analysis (BIA)
- Define recovery objectives
- Map dependencies
- Prioritize recovery efforts

## Process List

Navigate to **BC/DR → Business Processes** to view all processes.

Search by process name or ID. Filter by criticality tier, exact department or financial impact. Use **Clear all** to reset the filters.

## Creating a Process

1. Select **Add Process** and enter a unique **Process ID** and **Name**.
2. Choose a **Criticality Tier**. Optionally enter the department and a description.
3. Record recovery objectives and impact ratings, then choose **Create Business Process**.
4. To revise the record, select **Edit → Save Changes**. The ID cannot be changed.

## Business Impact Analysis

### Impact Categories
Assess impact across dimensions:

| Category | Description |
|----------|-------------|
| Financial | Revenue loss, costs |
| Operational | Service delivery |
| Regulatory | Compliance violations |
| Reputational | Brand/customer trust |

### Conducting BIA
Open the **Impact Analysis** tab, then **Edit impact ratings**. Record one rating per dimension and select **Save Changes**. See the [BIA guide](bia-wizard.md) for the rating scale. The criticality tier is set manually.

## Recovery Objectives

### RTO (Recovery Time Objective)
Maximum acceptable downtime:
- How long can the process be down?
- Based on impact analysis
- Drives recovery planning

### RPO (Recovery Point Objective)
Maximum acceptable data loss:
- How much data can you lose?
- Measured in time (hours of transactions)
- Drives backup frequency

### Setting Objectives
Open **Edit** to set RTO, RPO and maximum tolerable downtime in whole hours. Zero is a valid target; a blank field means unknown. Check the saved values under **Overview → Recovery Objectives**.

## Dependencies

### Upstream Dependencies
What this process needs:
- Other business processes
- IT systems and applications
- Third-party services
- Key personnel

### Downstream Dependencies
What depends on this process:
- Other business processes
- Customer services
- Partner integrations

### Mapping Dependencies
1. Open the process that needs another process to operate.
2. In **Dependencies**, select an active upstream process and choose **Add dependency**.
3. Follow the link to the upstream process. Its **Dependencies** tab shows the original process under **Processes that depend on this one**.
4. To unlink them, use **Remove → Remove link** on the original process. This leaves both records intact.

This editor records process-to-process links. Review existing vendor links separately on [Vendor Dependencies](vendor-dependencies.md).

## Resources

Document required resources:

### Personnel
- Key staff roles
- Minimum staffing levels
- Skill requirements
- Succession/backup

### Technology
- Applications
- Infrastructure
- Data/databases
- Communication tools

### Facilities
- Primary location
- Alternate site
- Equipment needs

### Third Parties
- Critical vendors
- Service providers
- Contractors

## Best Practices

### Process Identification
- Interview department heads
- Review organization chart
- Map end-to-end workflows
- Don't forget support functions

### BIA Conduct
- Involve process owners
- Use consistent methodology
- Document assumptions
- Review annually

### Objective Setting
- Be realistic about capabilities
- Consider cost vs. benefit
- Align with business expectations
- Validate with stakeholders

## Related Topics

- [Recovery Plans](plans.md)
- [DR Tests](dr-tests.md)
- [BC/DR Dashboard](dashboard.md)

