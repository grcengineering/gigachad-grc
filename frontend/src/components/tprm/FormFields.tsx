import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui';
import { vendorsApi } from '@/lib/api';

export const categories = [
  { value: 'software_vendor', label: 'Software Vendor' },
  { value: 'cloud_provider', label: 'Cloud Provider' },
  { value: 'professional_services', label: 'Professional Services' },
  { value: 'hardware_vendor', label: 'Hardware Vendor' },
  { value: 'consultant', label: 'Consultant' },
];

export const tiers = [
  { value: 'tier_1', label: 'Tier 1 (Critical)' },
  { value: 'tier_2', label: 'Tier 2 (High)' },
  { value: 'tier_3', label: 'Tier 3 (Medium)' },
  { value: 'tier_4', label: 'Tier 4 (Low)' },
];

export const riskOptions = [
  { value: 'very_low', label: 'Very Low' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export const accessOptions = [
  { value: 'none', label: 'None' },
  { value: 'internal', label: 'Internal' },
  { value: 'customer', label: 'Customer' },
  { value: 'sensitive', label: 'Sensitive' },
];

export interface VendorRow {
  id: string;
  vendorId: string;
  name: string;
  category: string;
  tier: string;
  status: string;
  inherentRiskScore?: string;
}

export function useVendorList() {
  return useQuery<VendorRow[]>({
    queryKey: ['vendors'],
    queryFn: async () => {
      const { data } = await vendorsApi.list();
      const rows = Array.isArray(data) ? data : data?.data;
      if (!Array.isArray(rows)) throw new Error('Unexpected vendor list format');
      return rows;
    },
  });
}

interface SelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
}

export function Select({ id, value, onChange, options, required, disabled, invalid }: SelectProps) {
  return (
    // Native form validation must block submission when a required vendor is not selected.
    // eslint-disable-next-line no-restricted-syntax
    <select
      id={id}
      value={value}
      required={required}
      disabled={disabled}
      aria-invalid={invalid}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-full rounded-md border border-surface-300 bg-white px-3 text-sm text-surface-900 focus:ring-2 focus:ring-brand-500 dark:bg-surface-900 dark:text-surface-100"
    >
      {value && !options.some((option) => option.value === value) && (
        <option value={value}>{value.replace(/_/g, ' ')}</option>
      )}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function VendorPicker({ value, onChange }: Pick<SelectProps, 'value' | 'onChange'>) {
  const { data = [], isLoading, isError, refetch } = useVendorList();
  return (
    <div className="min-w-0">
      <label htmlFor="vendorId" className="block text-sm font-medium text-surface-600 mb-1">
        Vendor *
      </label>
      <Select
        id="vendorId"
        required
        value={value}
        onChange={onChange}
        options={[
          { value: '', label: isLoading ? 'Loading vendors…' : 'Select a vendor' },
          ...data.map((vendor) => ({
            value: vendor.id,
            label: `${vendor.name} (${vendor.vendorId})`,
          })),
        ]}
      />
      {isError ? (
        <p role="alert">
          Couldn't load vendors.{' '}
          <Button type="button" variant="link" onClick={() => refetch()}>
            Try again
          </Button>
        </p>
      ) : (
        !isLoading &&
        data.length === 0 && (
          <p>
            No vendors yet.{' '}
            <Link className="underline" to="/vendors/new">
              Add Vendor
            </Link>
          </p>
        )
      )}
    </div>
  );
}

export function LoadError({
  name,
  retry,
  back,
}: {
  name: string;
  retry: () => void;
  back: string;
}) {
  return (
    <div role="alert" className="space-y-3">
      <h1 className="text-xl font-semibold">Couldn't load {name}</h1>
      <Button onClick={retry}>Try again</Button>
      <Link className="ml-3 underline" to={back}>
        Back to list
      </Link>
    </div>
  );
}

export function saveError(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data
    ?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' && message ? message : fallback;
}
