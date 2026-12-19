import { isAxiosError } from 'axios';

export const priorities = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Urgent' },
];

export const priorityLabel = (value: string) =>
  priorities.find((item) => item.value === value)?.label ?? value;

export const questionnaireStatus = (value: string) =>
  value === 'answered' || value === 'approved' ? `Completed (${value})` : value.replace('_', ' ');

export function trustError(error: unknown, fallback: string) {
  if (!isAxiosError(error)) return fallback;
  const message = error.response?.data?.message;
  if (error.response?.status === 400 && message) {
    return `${fallback} ${Array.isArray(message) ? message.join('; ') : message}`;
  }
  return error.response ? `${fallback} (HTTP ${error.response.status})` : fallback;
}
