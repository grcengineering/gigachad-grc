type DateInput = Date | string | number;

const relativeTimeFormatter = new Intl.RelativeTimeFormat(undefined, {
  numeric: 'auto',
});

const relativeUnits = [
  { unit: 'year', ms: 1000 * 60 * 60 * 24 * 365 },
  { unit: 'month', ms: 1000 * 60 * 60 * 24 * 30 },
  { unit: 'week', ms: 1000 * 60 * 60 * 24 * 7 },
  { unit: 'day', ms: 1000 * 60 * 60 * 24 },
  { unit: 'hour', ms: 1000 * 60 * 60 },
  { unit: 'minute', ms: 1000 * 60 },
  { unit: 'second', ms: 1000 },
] as const;

function toDate(input: DateInput): Date {
  return input instanceof Date ? input : new Date(input);
}

// Calendar fields (due dates, review dates, etc.) are stored as dates or UTC
// timestamps. They denote the same day in every zone, unlike event timestamps.
export function dateInputValue(input: DateInput | null | undefined): string {
  if (input == null || input === '') return '';
  const date = toDate(input);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : '';
}

export function formatDateOnly(
  input: DateInput | null | undefined,
  options: Intl.DateTimeFormatOptions = {},
  locale?: string
): string {
  if (input == null || input === '') return '—';
  const date = toDate(input);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleDateString(locale, { ...options, timeZone: 'UTC' });
}

export function formatRelativeTimeFromNow(input: DateInput): string {
  const date = toDate(input);
  const diffMs = date.getTime() - Date.now();
  const absMs = Math.abs(diffMs);

  for (const { unit, ms } of relativeUnits) {
    if (absMs >= ms || unit === 'second') {
      const value = Math.round(diffMs / ms);
      return relativeTimeFormatter.format(value, unit);
    }
  }

  return 'now';
}

export function formatDateTime(input: DateInput, includeYear = true): string {
  const date = toDate(input);

  const formatter = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: '2-digit',
    ...(includeYear ? { year: 'numeric' as const } : {}),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return formatter.format(date);
}
