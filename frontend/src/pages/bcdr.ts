import type { QueryClient } from '@tanstack/react-query';

export const IMPACT_LEVELS = ['Catastrophic', 'Severe', 'Major', 'Moderate', 'Minor', 'Negligible'];
export const IMPACT_FIELDS = [
  ['financialImpact', 'financial_impact', 'Financial'],
  ['operationalImpact', 'operational_impact', 'Operational'],
  ['reputationalImpact', 'reputational_impact', 'Reputational'],
  ['regulatoryImpact', 'regulatory_impact', 'Regulatory'],
] as const;

// Detail, edit, filtered lists, linked plans and the summary all cache different
// projections. Discard inactive snapshots before navigating to a saved record.
export function refreshBCDR(client: QueryClient, refetchActive = true) {
  client.removeQueries({ queryKey: ['bcdr'], type: 'inactive' });
  return client.invalidateQueries({
    queryKey: ['bcdr'],
    refetchType: refetchActive ? 'active' : 'none',
  });
}
