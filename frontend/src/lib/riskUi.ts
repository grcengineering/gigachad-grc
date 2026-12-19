import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';

export const RISK_CATEGORIES = [
  { value: 'technical', label: 'Technical' },
  { value: 'process_compliance', label: 'Process & Compliance' },
  { value: 'third_party', label: 'Third Party' },
  { value: 'operational', label: 'Operational' },
  { value: 'strategic', label: 'Strategic' },
  { value: 'compliance', label: 'Compliance' },
  { value: 'security', label: 'Security' },
  { value: 'financial', label: 'Financial' },
];

export function categoryLabel(category: string) {
  return RISK_CATEGORIES.find((option) => option.value === category)?.label ?? category;
}

export const RISK_LEVELS = [
  { value: 'very_low', label: 'Very Low' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'very_high', label: 'Very High' },
];

// These are dashboard slices, not intake states. Keep existing deep links
// working without passing values outside the API's intake status enum.
export function riskStatusParams(status: string) {
  if (status === 'open') return { isOpen: 'true' };
  if (['in_treatment', 'mitigated', 'mitigated_this_month'].includes(status)) {
    return { treatment: status };
  }
  return status ? { status } : {};
}

export function notifyRiskError(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (status === 403) {
    toast.error(
      'Not saved. You do not have permission for this risk action. Contact your administrator.'
    );
  } else if (status === 400) {
    toast.error('Not saved. Check the required fields and try again.');
  } else {
    toast.error('Could not save the risk change. Please try again.');
  }
}
