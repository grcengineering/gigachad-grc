import CalendarMonth, { type MonthEvent } from '@/components/CalendarMonth';
import api from '@/lib/api';

async function loadEvents(month: string): Promise<MonthEvent[]> {
  const [year, number] = month.split('-').map(Number);
  // Fetch the union of local (timed) and UTC (all-day) month boundaries.
  // CalendarMonth clips each event to its applicable range before displaying.
  const first = Math.min(Date.UTC(year, number - 1, 1), new Date(year, number - 1, 1).getTime());
  const next = Math.max(Date.UTC(year, number, 1), new Date(year, number, 1).getTime());
  const { data } = await api.get<MonthEvent[] | { events: MonthEvent[] }>('/api/calendar/events', {
    params: {
      startDate: new Date(first).toISOString(),
      endDate: new Date(next - 1).toISOString(),
      includeAutomated: true,
    },
  });
  return Array.isArray(data) ? data : data.events;
}

export default function ComplianceCalendarPage() {
  return (
    <CalendarMonth
      title="Compliance Calendar"
      description="Control tests, contract expirations, audits and policy reviews."
      queryKey="compliance"
      load={loadEvents}
      legend={{
        control_review: { label: 'Control Review', variant: 'info' },
        audit: { label: 'Audit', variant: 'brand' },
        contract_expiration: { label: 'Contract Expiration', variant: 'warning' },
        policy_review: { label: 'Policy Review', variant: 'success' },
        custom: { label: 'Custom', variant: 'neutral' },
      }}
    />
  );
}
