import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Workflow, Search, Plus } from 'lucide-react';
import api from '@/lib/api';
import { IMPACT_LEVELS } from './bcdr';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  FilterBar,
  Input,
  PageHeader,
  Select,
  StatCard,
  type ActiveFilter,
  type BadgeVariant,
  type DataTableColumn,
} from '@/components/ui';

// Inline debounce hook (avoids creating files outside the 6 pages while still
// debouncing the search input as called for in the spec).
function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

interface BusinessProcess {
  id: string;
  process_id: string;
  name: string;
  description?: string;
  department?: string;
  criticality_tier: string;
  financial_impact?: string;
  rto_hours?: number;
  rpo_hours?: number;
  is_active?: boolean;
  owner_name?: string;
  next_review_due?: string | null;
  dependency_count?: number;
  asset_count?: number;
}

const TIER_VARIANT: Record<string, BadgeVariant> = {
  tier_1_critical: 'danger',
  tier_2_essential: 'warning',
  tier_3_important: 'info',
  tier_4_standard: 'neutral',
};

const TIER_LABELS: Record<string, string> = {
  tier_1_critical: 'Tier 1 — Critical',
  tier_2_essential: 'Tier 2 — Essential',
  tier_3_important: 'Tier 3 — Important',
  tier_4_standard: 'Tier 4 — Standard',
};

const TIER_OPTIONS = [
  { value: 'tier_1_critical', label: 'Tier 1 — Critical' },
  { value: 'tier_2_essential', label: 'Tier 2 — Essential' },
  { value: 'tier_3_important', label: 'Tier 3 — Important' },
  { value: 'tier_4_standard', label: 'Tier 4 — Standard' },
];

const IMPACT_OPTIONS = IMPACT_LEVELS.map((label) => ({ value: label.toLowerCase(), label }));

const PAGE_SIZE = 25;

function humanize(s: string | null | undefined): string {
  if (!s) return '';
  return s.replace(/_/g, ' ');
}

export default function BusinessProcesses() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [department, setDepartment] = useState('');
  const [impact, setImpact] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 300);
  const debouncedDepartment = useDebounce(department.trim(), 300);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, tierFilter, debouncedDepartment, impact]);

  const { data, isLoading, isError } = useQuery({
    queryKey: [
      'bcdr',
      'business-processes',
      debouncedSearch,
      tierFilter,
      debouncedDepartment,
      impact,
      page,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, limit: PAGE_SIZE };
      if (debouncedSearch) params.search = debouncedSearch;
      if (tierFilter) params.criticalityTier = tierFilter;
      if (debouncedDepartment) params.department = debouncedDepartment;
      if (impact) params.financialImpact = impact;
      const res = await api.get('/api/bcdr/processes', { params });
      return res.data;
    },
  });

  const processes: BusinessProcess[] = data?.data ?? [];
  const total: number = data?.total ?? processes.length;
  const totalPages: number = data?.totalPages ?? Math.max(1, Math.ceil(total / PAGE_SIZE));

  const tierCounts = processes.reduce<Record<string, number>>((acc, p) => {
    if (p.criticality_tier) acc[p.criticality_tier] = (acc[p.criticality_tier] ?? 0) + 1;
    return acc;
  }, {});

  const clearAll = () => {
    setSearch('');
    setTierFilter('');
    setDepartment('');
    setImpact('');
  };

  const activeFilters: ActiveFilter[] = [];
  if (debouncedSearch)
    activeFilters.push({
      key: 'search',
      label: `Search: ${debouncedSearch}`,
      onClear: () => setSearch(''),
    });
  if (tierFilter) {
    const l = TIER_OPTIONS.find((o) => o.value === tierFilter)?.label ?? tierFilter;
    activeFilters.push({ key: 'tier', label: `Tier: ${l}`, onClear: () => setTierFilter('') });
  }
  if (debouncedDepartment) {
    activeFilters.push({
      key: 'department',
      label: `Department: ${debouncedDepartment}`,
      onClear: () => setDepartment(''),
    });
  }
  if (impact) {
    activeFilters.push({
      key: 'impact',
      label: `Financial impact: ${impact}`,
      onClear: () => setImpact(''),
    });
  }

  const columns: DataTableColumn<BusinessProcess>[] = [
    {
      id: 'process_id',
      accessorKey: 'process_id',
      header: 'Process ID',
      mobileLabel: 'ID',
      cell: ({ row }) => (
        <span className="font-mono text-small text-brand-700">{row.original.process_id}</span>
      ),
    },
    {
      id: 'name',
      accessorKey: 'name',
      header: 'Name',
      mobileLabel: 'Name',
      cell: ({ row }) => (
        <div>
          <p className="text-surface-900">{row.original.name}</p>
          {row.original.description && (
            <p className="text-xs text-surface-500 truncate max-w-md">{row.original.description}</p>
          )}
        </div>
      ),
    },
    {
      id: 'tier',
      accessorKey: 'criticality_tier',
      header: 'Tier',
      mobileLabel: 'Tier',
      cell: ({ row }) => {
        const tier = row.original.criticality_tier;
        if (!tier) return <span className="text-surface-500">—</span>;
        return (
          <Badge variant={TIER_VARIANT[tier] ?? 'neutral'}>
            {TIER_LABELS[tier] ?? humanize(tier)}
          </Badge>
        );
      },
    },
    {
      id: 'impact',
      accessorKey: 'financial_impact',
      header: 'Financial impact',
      mobileLabel: 'Financial impact',
      cell: ({ row }) => <span className="capitalize">{row.original.financial_impact ?? '—'}</span>,
    },
    {
      id: 'owner',
      accessorKey: 'owner_name',
      header: 'Owner',
      mobileLabel: 'Owner',
      cell: ({ row }) =>
        row.original.owner_name ? (
          <span className="text-surface-700">{row.original.owner_name}</span>
        ) : (
          <span className="text-surface-500">—</span>
        ),
    },
    {
      id: 'rto',
      accessorKey: 'rto_hours',
      header: 'RTO',
      mobileLabel: 'RTO',
      cell: ({ row }) =>
        row.original.rto_hours !== undefined && row.original.rto_hours !== null ? (
          <span className="text-surface-700">{row.original.rto_hours}h</span>
        ) : (
          <span className="text-surface-500">—</span>
        ),
    },
    {
      id: 'rpo',
      accessorKey: 'rpo_hours',
      header: 'RPO',
      mobileLabel: 'RPO',
      cell: ({ row }) =>
        row.original.rpo_hours !== undefined && row.original.rpo_hours !== null ? (
          <span className="text-surface-700">{row.original.rpo_hours}h</span>
        ) : (
          <span className="text-surface-500">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Business Processes"
        description="Track critical business processes and their recovery objectives."
        actions={
          <Button
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => navigate('/bcdr/processes/new')}
          >
            Add Process
          </Button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {TIER_OPTIONS.map((tier) => (
          <StatCard
            key={tier.value}
            label={tier.label}
            value={tierCounts[tier.value] ?? 0}
            icon={<Workflow className="h-5 w-5" />}
            tone={
              tier.value === 'tier_1_critical'
                ? 'red'
                : tier.value === 'tier_2_essential'
                  ? 'amber'
                  : tier.value === 'tier_3_important'
                    ? 'blue'
                    : 'neutral'
            }
            onClick={() => setTierFilter(tierFilter === tier.value ? '' : tier.value)}
          />
        ))}
      </div>

      <FilterBar active={activeFilters} onClearAll={activeFilters.length ? clearAll : undefined}>
        <Input
          inputSize="sm"
          className="w-64"
          placeholder="Search processes…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
        />
        <Select
          size="sm"
          fullWidth={false}
          className="w-52"
          placeholder="All Tiers"
          value={tierFilter}
          onChange={(v) => setTierFilter(v)}
          options={TIER_OPTIONS}
          clearable
        />
        <Input
          inputSize="sm"
          className="w-44"
          placeholder="Department"
          aria-label="Filter by department"
          value={department}
          onChange={(event) => setDepartment(event.target.value)}
        />
        <Select
          size="sm"
          fullWidth={false}
          className="w-52"
          placeholder="All Financial Impacts"
          value={impact}
          onChange={setImpact}
          options={IMPACT_OPTIONS}
          clearable
        />
      </FilterBar>

      <DataTable
        data={processes}
        columns={columns}
        loading={isLoading}
        getRowId={(p) => p.id}
        onRowClick={(p) => navigate(`/bcdr/processes/${p.id}`)}
        emptyState={
          isError ? (
            <p role="alert" className="p-4">
              Unable to load business processes. Try again or clear your filters.
            </p>
          ) : (
            <EmptyState
              icon={<Workflow className="h-8 w-8" />}
              title="No business processes found"
              description={
                activeFilters.length
                  ? 'Try clearing your filters to see all processes.'
                  : 'Add a business process to start tracking continuity requirements.'
              }
              action={
                activeFilters.length ? (
                  <Button variant="outline" size="sm" onClick={clearAll}>
                    Clear filters
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={() => navigate('/bcdr/processes/new')}
                  >
                    Add Process
                  </Button>
                )
              }
            />
          )
        }
      />

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-surface-500">
          <span>
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="text-surface-500">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
