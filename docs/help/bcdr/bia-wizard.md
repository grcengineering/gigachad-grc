# Business impact analysis

Use **BC/DR → Business Processes → Add Process** to record a business impact analysis (BIA). Ratings and recovery objectives are part of the process form. There is no separate wizard.

## Identify the process

Enter a unique **Process ID** and **Name**. Choose the **Criticality Tier** agreed with the process owner. The tier is a decision, not an automatically calculated score. Use **Department** and **Description** to document ownership and assumptions.

## Assess impact

For each dimension choose **Negligible**, **Minor**, **Moderate**, **Major**, **Severe** or **Catastrophic**. Use **Not assessed** for an unknown rating.

- **Financial**: What costs or lost revenue would an outage cause?
- **Operational**: Which services would stop or degrade?
- **Reputational**: Would customers or partners lose confidence?
- **Regulatory**: Which compliance obligations could be missed?

## Record recovery requirements

Enter whole hours for **RTO** (target time to restore the process), **RPO** (acceptable data loss measured in time), and **Maximum tolerable downtime** (the point at which the interruption becomes unacceptable). Enter `0` for a zero-hour requirement. Leave the field blank when unknown.

Select **Create Business Process**. Review recovery targets on **Overview** and ratings on **Impact Analysis**. To revise a rating choose **Edit impact ratings → Save Changes**. Use **Dependencies** to link other processes and **Vendor Dependencies** to review existing vendor commitments.

## Related Topics

- [Business Processes](business-processes.md)
- [BC/DR Plans](plans.md)
- [BC/DR Dashboard](dashboard.md)
