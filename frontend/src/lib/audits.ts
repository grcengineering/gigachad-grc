import type { QueryClient } from '@tanstack/react-query';

export const auditTypes = [
  { value: 'internal', label: 'Internal' },
  { value: 'external', label: 'External' },
  { value: 'surveillance', label: 'Surveillance' },
  { value: 'certification', label: 'Certification' },
  { value: 'regulatory', label: 'Regulatory' },
  { value: 'internal_review', label: 'Internal Review' },
];

export const auditStatuses = [
  { value: 'planning', label: 'Planning' },
  { value: 'fieldwork', label: 'Fieldwork' },
  { value: 'testing', label: 'Testing' },
  { value: 'reporting', label: 'Reporting' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export interface AuditFields {
  id: string;
  auditType: string;
  isExternal: boolean;
  status: string;
  name: string;
  description?: string;
  framework?: string;
  scope?: string;
  plannedStartDate?: string;
  plannedEndDate?: string;
  leadAuditorId?: string;
  auditFirm?: string;
  externalLeadName?: string;
  externalLeadEmail?: string;
}

export function scheduleError(start: string, end: string) {
  return start && end && end < start ? 'End date must be on or after start date.' : undefined;
}

// Linked lists, details and both calendars can contain a copy of the same record.
export async function invalidateAudits(client: QueryClient) {
  await Promise.all(
    [
      ['audits'],
      ['audit-requests'],
      ['audit-request'],
      ['findings'],
      ['audit-workpapers'],
      ['compliance', 'calendar'],
      ['my-audit-requests'],
      ['auditor-portal'],
    ].map((queryKey) => client.invalidateQueries({ queryKey }))
  );
}
