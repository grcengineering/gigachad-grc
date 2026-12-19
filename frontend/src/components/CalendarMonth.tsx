import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { dateInputValue, formatDateOnly } from '@/lib/date';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  Skeleton,
  type BadgeVariant,
} from '@/components/ui';

export interface MonthEvent {
  id: string;
  title: string;
  eventType: string;
  startDate: string;
  endDate?: string | null;
  allDay?: boolean;
  description?: string;
  href?: string;
}

interface CalendarProps {
  title: string;
  description: string;
  queryKey: string;
  load: (month: string) => Promise<MonthEvent[]>;
  legend: Record<string, { label: string; variant: BadgeVariant }>;
}

const longDate = (day: string) =>
  formatDateOnly(day, { month: 'short', day: 'numeric', year: 'numeric' });

function localDay(date: Date) {
  return dateInputValue(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

// All-day dates belong to the recorded calendar day. Only events with times
// should move between days when the viewer changes time zone.
export function eventsThisMonth(events: MonthEvent[], month: string) {
  return events
    .flatMap((event) => {
      const day = (date: string) =>
        event.allDay === false ? localDay(new Date(date)) : dateInputValue(date);
      const start = day(event.startDate);
      const end = event.endDate ? day(event.endDate) : start;
      if (!start || start.slice(0, 7) > month || end.slice(0, 7) < month) return [];
      return [{ ...event, start, end }];
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

export default function CalendarMonth({
  title,
  description,
  queryKey,
  load,
  legend,
}: CalendarProps) {
  const today = localDay(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState('');
  const first = new Date(`${month}-01T00:00:00Z`);
  const monthLabel = formatDateOnly(first, { month: 'long', year: 'numeric' });
  const grid = Array.from({ length: 42 }, (_, i) =>
    dateInputValue(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), i + 1 - first.getUTCDay()))
  );
  const changeMonth = (delta: number) => {
    setDay('');
    setMonth(
      delta === 0
        ? today.slice(0, 7)
        : dateInputValue(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + delta, 1)).slice(
            0,
            7
          )
    );
  };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [queryKey, 'calendar', month],
    queryFn: () => load(month),
    staleTime: 60_000,
  });
  const events = useMemo(() => eventsThisMonth(data ?? [], month), [data, month]);
  const onDay = (key: string) => events.filter((event) => event.start <= key && event.end >= key);
  const visible = day ? onDay(day) : events;

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title={title}
        description={description}
        actions={
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => changeMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => changeMonth(0)}>
              Today
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => changeMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span aria-live="polite" className="text-h3 text-surface-900">
              {monthLabel}
            </span>
          </div>
        }
      />
      {isError ? (
        <EmptyState
          title="Could not load calendar"
          action={<Button onClick={() => refetch()}>Retry</Button>}
        />
      ) : isLoading ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          <Card>
            <CardBody density="cozy">
              <div className="grid grid-cols-7 gap-px mb-1">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((wd) => (
                  <div key={wd} className="text-xs text-surface-500 uppercase text-center">
                    {wd}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-px bg-surface-200 rounded-md overflow-hidden">
                {grid.map((key) => {
                  const inMonth = key.startsWith(month);
                  const items = inMonth ? onDay(key) : [];
                  return (
                    <button
                      type="button"
                      key={key}
                      disabled={!items.length}
                      aria-pressed={day === key}
                      aria-label={`${longDate(key)}: ${items.length} events`}
                      onClick={() => setDay(day === key ? '' : key)}
                      className={`min-w-0 min-h-14 sm:min-h-24 p-1 sm:p-1.5 flex flex-col gap-1 text-left ${day === key ? 'bg-brand-100' : 'bg-white'} enabled:hover:bg-brand-50 ${!inMonth ? 'text-surface-400' : 'text-surface-800'}`}
                    >
                      <span
                        className={`text-xs ${today === key ? 'bg-brand-600 text-white rounded px-1' : ''}`}
                      >
                        {Number(key.slice(-2))}
                      </span>
                      {items.length > 0 && (
                        <span className="sm:hidden text-xs font-semibold text-brand-700">
                          {items.length}
                        </span>
                      )}
                      {items.slice(0, 3).map((item) => (
                        <Badge
                          key={item.id}
                          variant={legend[item.eventType]?.variant ?? 'neutral'}
                          size="sm"
                          capitalize={false}
                          className="hidden sm:block max-w-full truncate"
                          title={item.title}
                        >
                          {item.title}
                        </Badge>
                      ))}
                      {items.length > 3 && (
                        <span className="hidden sm:block text-xs text-surface-500">
                          +{items.length - 3} more
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span>Legend</span>
                {Object.entries(legend).map(([key, item]) => (
                  <Badge key={key} size="sm" variant={item.variant}>
                    {item.label}
                  </Badge>
                ))}
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{day ? longDate(day) : 'This month'}</CardTitle>
              {day && (
                <Button size="sm" variant="ghost" onClick={() => setDay('')}>
                  Show month
                </Button>
              )}
              <Badge size="sm">{visible.length}</Badge>
            </CardHeader>
            <CardBody className="space-y-2">
              {!visible.length && <EmptyState title="No events this month" />}
              {visible.map((event) => {
                const type = legend[event.eventType];
                const row = (
                  <div className="flex flex-wrap items-center gap-3 rounded-md border border-surface-200 p-3">
                    <Badge size="sm" variant={type?.variant ?? 'neutral'}>
                      {type?.label ?? event.eventType}
                    </Badge>
                    <div className="min-w-0 flex-1 basis-40 break-words">
                      <p className="font-medium text-surface-900">{event.title}</p>
                      {event.description && (
                        <p className="text-xs text-surface-500">{event.description}</p>
                      )}
                    </div>
                    <span className="text-small text-surface-700 tabular-nums">
                      {longDate(event.start)}
                      {event.end !== event.start && ` – ${longDate(event.end)}`}
                    </span>
                  </div>
                );
                return event.href ? (
                  <Link key={event.id} to={event.href} className="block hover:bg-brand-50">
                    {row}
                  </Link>
                ) : (
                  <div key={event.id}>{row}</div>
                );
              })}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
