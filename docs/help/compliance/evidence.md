# Evidence Collection

Evidence artifacts demonstrate that your security controls are implemented and operating effectively. This guide covers uploading, organizing, and managing compliance evidence.

## Overview

The Evidence Library provides:
- Centralized storage for all compliance artifacts
- Links to controls
- Automated retention policies
- Search and filtering

## Evidence Types

| Type | Description | Examples |
|------|-------------|----------|
| **Screenshot** | Visual proof of configuration | System settings, dashboards |
| **Document** | Written documentation | Policies, procedures, reports |
| **Export** | System-generated data | Configuration exports, logs |
| **Report** | Formal reports | Audit reports, assessments |
| **Certificate** | Certifications | SSL certificates, compliance certs |
| **Log** | System logs | Access logs, audit trails |

## Uploading Evidence

### Single File Upload
1. Navigate to **Data → Evidence**
2. Click **Upload Evidence**
3. Select or drag-and-drop your file
4. Confirm the title, choose a type and describe what the file demonstrates.
5. Click **Upload**

Upload one file at a time, up to 50 MiB. Use PDF, DOC/DOCX, XLS/XLSX, PNG, JPEG, CSV or plain text. The server checks the file's reported type; a file picker accepting a file does not guarantee the server will accept it.

## Organizing Evidence

### Categories
Evidence is organized by security domain:
- Access Control
- Asset Management
- Business Continuity
- Compliance
- Data Protection
- Human Resources
- Incident Response
- Network Security
- Physical Security
- Risk Management
- Vendor Management

Open the record to see any assigned tags and folder.

## Linking to Controls

Check **Linked Controls** on the evidence detail page to see existing links. A control link does not make a file eligible for an audit request. The [employee audit view](../audit/requests.md) does not offer evidence selection or submission.

### From Controls
1. Open a control
2. In the **Evidence** section, select **Link Evidence**.
3. Choose **Link** on an existing item or **Upload Evidence** to add a new file for that control.

## Evidence Lifecycle

### Collection
1. Identify what evidence is needed
2. Capture the artifact (screenshot, export, etc.)
3. Upload to the platform
4. Add descriptive metadata

### Review
1. Verify evidence is accurate and complete
2. Check that it supports the intended control
3. Approve or request re-collection

### Refresh
Check the collection date and any expiration date. Collect fresh evidence before the previous artifact expires.

### Retention
Ask the records owner which retention rules apply. An expired record is not proof that a file has been removed. [Evidence retention](../data/evidence-retention.md) explains the difference between evidence records and historical policy documents.

## Searching Evidence

Search by title, description or file name. Use **All Types** to narrow the list by evidence type.

## Preview and download

Select a record under **Data → Evidence**, then **Open full page** in the drawer. Check **Details** for the file type and size. **Preview** is a convenience view, not a substitute for the original.

For an XLSX workbook, use the sheet tabs to switch worksheets. The preview shows up to the first 100 rows per sheet, keeps blank cells aligned with their columns and may display dates in ISO format.

If a preview fails, the format is unsupported, or you need all rows and original formatting, use **Download**. If that also fails, ask an administrator to check your access and the stored file.

## Storage Backends

Evidence can be stored in:
- **Local Storage**: Default, files on server
- **RustFS/S3**: Object storage for scalability
- **Azure Blob**: Microsoft cloud storage

Contact your administrator to configure storage.

## Best Practices

### Evidence Quality
- ✅ Include timestamps in screenshots
- ✅ Use descriptive file names
- ✅ Add context in the description
- ✅ Collect from authoritative sources
- ❌ Don't upload personally sensitive data
- ❌ Avoid blurry or cropped screenshots

### Organization
- Create a consistent naming convention
- Use categories and tags consistently
- Link evidence to all relevant controls
- Set realistic expiration dates

### Security
- Evidence may contain sensitive information
- Access is controlled by permissions
- Consider redacting confidential data

## Automation

### Automated Collection
Use **Data → Integrations** to connect systems. Verify sync results and control links before relying on collected artifacts.

### Evidence Collectors
Configure evidence collectors for:
- Cloud platforms (AWS, Azure, GCP)
- Identity providers
- SIEM systems
- Endpoint management

See [Integrations](../integrations/connecting-integrations.md) for setup.

## Related Topics

- [Controls Management](controls.md)
- [Framework Management](managing-frameworks.md)
- [Integrations](../integrations/connecting-integrations.md)

