import { describe, expect, it } from 'vitest';
import { eventsThisMonth } from './CalendarMonth';
import { scheduleError } from '@/lib/audits';

describe('Audit calendar dates', () => {
  const base = { eventType: 'audit', title: 'QA' };
  it('includes a whole-month overlap once, preserves ties, and excludes neighboring dates', () => {
    const events = eventsThisMonth(
      [
        { ...base, id: 'past', startDate: '2026-12-31' },
        { ...base, id: 'future', startDate: '2027-02-01' },
        { ...base, id: 'spanning', startDate: '2026-12-22', endDate: '2027-02-05' },
        { ...base, id: 'start', startDate: '2027-01-01T00:00:00Z' },
        { ...base, id: 'another', startDate: '2027-01-01T00:00:00Z' },
        { ...base, id: 'end', startDate: '2027-01-31' },
      ],
      '2027-01'
    );
    expect(events.map((e) => e.id)).toEqual(['spanning', 'start', 'another', 'end']);
    expect(events[1].start).toBe('2027-01-01');
    expect(events[0].end).toBe('2027-02-05');
  });

  it('leaves timed events on their local day', () => {
    const localStart = new Date(2027, 0, 1, 0, 15).toISOString();
    expect(
      eventsThisMonth(
        [{ ...base, id: 'timed', startDate: localStart, allDay: false }],
        '2027-01'
      )[0].start
    ).toBe('2027-01-01');
  });

  it('validates the same window across creation, edits and template use', () => {
    expect(scheduleError('2026-12-30', '2026-12-26')).toMatch(/end date/i);
    expect(scheduleError('2026-12-26', '2026-12-26')).toBeUndefined();
    expect(scheduleError('2026-12-26', '')).toBeUndefined();
  });
});
