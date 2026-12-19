export const FREQUENCY_OPTIONS = [
  { value: 'continuous', label: 'Continuous' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'semi_annually', label: 'Semi-Annually' },
  { value: 'annually', label: 'Annually' },
  { value: 'as_needed', label: 'As Needed' },
];

export function controlsReturnPath(from: unknown) {
  return typeof from === 'string' && (from === '/controls' || from.startsWith('/controls?'))
    ? from
    : '/controls';
}
