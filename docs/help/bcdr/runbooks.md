# Runbooks

Runbooks provide step-by-step operational procedures for recovery and incident response activities.

## Overview

Runbooks help you:
- Standardize recovery procedures
- Enable consistent execution
- Reduce dependency on key personnel
- Speed up response time
- Support training

## Runbook List

Open **BC/DR → Runbooks**. Search or filter by category and status. Select a row to review the procedure, steps, roles, dependencies and test history.

## Creating a Runbook

### Basic Information
1. Select **Create Runbook**. Enter a **Runbook ID**, **Title** and **Category**. The ID cannot be changed in the edit form.
2. Add the system name, description, recovery procedure and estimated duration in minutes.
3. Select **Create Runbook**. To revise it later, open the record and use **Edit → Save Changes**.

### Runbook Content

#### Prerequisites
What must be in place:
- Access requirements
- Tools needed
- Information to gather
- Approvals required

#### Steps
Detailed procedures:
1. Number each step
2. Be specific and clear
3. Include expected results
4. Note decision points
5. Include screenshots/diagrams

#### Verification
How to confirm success:
- Tests to perform
- Expected outcomes
- Success criteria

#### Rollback
If something goes wrong:
- When to rollback
- Rollback steps
- Escalation procedures

## Check step order

The **Steps** tab displays numbered steps. Editing **Recovery Procedure** changes the text, not the order of those separate steps.

If your team uses the reorder API, send every current step ID for that runbook exactly once, in the desired order (1–1,000 steps). The service checks organization ownership and applies the whole order together. If it rejects the list, reload the runbook and check for added, removed or duplicate steps before retrying.

## Testing Runbooks

### Dry Run
Walk through the steps with the responsible team before executing anything. Check prerequisites and verification criteria, and note any gaps.

### Live Test
Execute in test environment:
1. Schedule during maintenance
2. Execute runbook
3. Document results
4. Update based on findings

## Best Practices

### Writing Runbooks
- Clear, step-by-step instructions
- Assume reader has basic skills
- Include expected outputs
- Test before publishing

### Maintenance
- Review quarterly
- Update after system changes
- Version control changes
- Retire outdated runbooks

### Execution
- Follow steps exactly
- Document deviations
- Note improvement opportunities
- Report issues immediately

## Related Topics

- [BC/DR Plans](plans.md)
- [DR Tests](dr-tests.md)
- [Communication Plans](communication.md)

