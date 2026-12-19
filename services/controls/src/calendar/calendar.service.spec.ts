import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CalendarService } from './calendar.service';
import { CalendarEventFilterDto } from './dto/calendar-event.dto';

describe('Compliance calendar', () => {
  const startDate = '2026-12-01T00:00:00Z';
  const endDate = '2026-12-31T23:59:59Z';

  it('keeps workspace selection and includes intervals that already started', async () => {
    const filters = plainToInstance(
      CalendarEventFilterDto,
      { startDate, endDate, includeAutomated: 'false' },
      { enableImplicitConversion: true }
    );
    expect(filters.includeAutomated).toBe(false);
    const findMany = jest.fn().mockResolvedValue([]);
    const db = { calendarEvent: { findMany } } as unknown as PrismaService;
    await new CalendarService(db, {} as AuditService).findAll('org', filters, 'workspace');
    const from = new Date(startDate);
    expect(findMany.mock.calls[0][0].where).toEqual({
      organizationId: 'org',
      OR: [{ workspaceId: 'workspace' }, { workspaceId: null }],
      startDate: { lte: new Date(endDate) },
      AND: [{ OR: [{ endDate: { gte: from } }, { endDate: null, startDate: { gte: from } }] }],
    });
  });

  it('exports an inclusive all-day end as the following exclusive day', async () => {
    const calendarEvent = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'range',
          title: 'Synthetic review',
          startDate: new Date('2026-12-29'),
          endDate: new Date('2026-12-31'),
          allDay: true,
          eventType: 'custom',
          priority: 'medium',
        },
      ]),
    };
    const calendar = new CalendarService(
      { calendarEvent } as unknown as PrismaService,
      {} as AuditService
    );
    const ics = await calendar.exportIcal('org', { startDate, endDate, includeAutomated: false });
    expect(ics).toContain('DTSTART;VALUE=DATE:20261229\r\nDTEND;VALUE=DATE:20270101');
  });
});
