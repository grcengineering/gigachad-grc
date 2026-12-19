import CalendarMonth, { type MonthEvent } from '@/components/CalendarMonth';
import api from '@/lib/api';

interface AuditEvent extends MonthEvent {
  auditId?: string;
  requestId?: string;
}

async function loadEvents(month: string) {
  const { data } = await api.get<AuditEvent[]>('/api/audit/planning/events', { params: { month } });
  return data.map((event) => ({
    ...event,
    href: event.requestId
      ? `/audit-requests/${event.requestId}`
      : event.auditId
        ? `/audits/${event.auditId}`
        : undefined,
  }));
}

export default function AuditCalendar() {
  return (
    <CalendarMonth
      title="Audit Calendar"
      description="Audit windows, quarterly plans, requests and remediation deadlines."
      queryKey="audits"
      load={loadEvents}
      legend={{
        audit: { label: 'Audit', variant: 'brand' },
        request_due: { label: 'Request due', variant: 'warning' },
        finding_due: { label: 'Finding target', variant: 'danger' },
        milestone: { label: 'Milestone', variant: 'info' },
      }}
    />
  );
}
