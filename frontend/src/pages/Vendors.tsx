import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Building2 } from 'lucide-react';
import { Select, tiers, useVendorList, type VendorRow } from '@/components/tprm/FormFields';
import {
  Button,
  Input,
  Badge,
  PageHeader,
  DataTable,
  EmptyState,
  type DataTableColumn,
  type BadgeVariant,
} from '@/components/ui';

const RISK_VARIANT: Record<string, BadgeVariant> = {
  very_low: 'success',
  critical: 'danger',
  high: 'danger',
  medium: 'warning',
  low: 'success',
};

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  active: 'success',
  inactive: 'neutral',
};

export default function Vendors() {
  const navigate = useNavigate();

  const { data: vendors = [], isLoading, isError, refetch } = useVendorList();
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('');
  const term = search.trim().toLowerCase();
  const visibleVendors = vendors.filter(
    (vendor) =>
      (!tier || vendor.tier === tier) &&
      (!term ||
        [vendor.name, vendor.vendorId, vendor.category, vendor.status].some((field) =>
          field.toLowerCase().replace(/_/g, ' ').includes(term)
        ))
  );

  const columns: DataTableColumn<VendorRow>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      header: 'Vendor',
      mobileLabel: 'Vendor',
      cell: ({ row }) => (
        <div>
          <div className="text-surface-900 font-medium">{row.original.name}</div>
          <div className="text-xs text-surface-500 font-mono">{row.original.vendorId}</div>
        </div>
      ),
    },
    {
      id: 'category',
      accessorKey: 'category',
      header: 'Category',
      mobileLabel: 'Category',
      cell: ({ row }) => (
        <span className="capitalize text-surface-700">
          {row.original.category.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      id: 'tier',
      accessorKey: 'tier',
      header: 'Tier',
      mobileLabel: 'Tier',
      cell: ({ row }) => (
        <Badge variant="neutral" className="capitalize">
          {row.original.tier.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      id: 'risk',
      accessorKey: 'inherentRiskScore',
      header: 'Risk Score',
      mobileLabel: 'Risk',
      cell: ({ row }) =>
        row.original.inherentRiskScore ? (
          <Badge
            variant={RISK_VARIANT[row.original.inherentRiskScore] ?? 'neutral'}
            dot
            className="capitalize"
          >
            {row.original.inherentRiskScore.replace(/_/g, ' ')}
          </Badge>
        ) : (
          <span className="text-small text-surface-500">Not assessed</span>
        ),
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: 'Status',
      mobileLabel: 'Status',
      cell: ({ row }) => (
        <Badge
          variant={STATUS_VARIANT[row.original.status] ?? 'warning'}
          dot
          className="capitalize"
        >
          {row.original.status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Vendors"
        description="Manage third-party vendor relationships and profiles."
        actions={
          <Button
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => navigate('/vendors/new')}
          >
            Add Vendor
          </Button>
        }
      />

      {isError ? (
        <div role="alert">
          <EmptyState
            title="Couldn't load vendors"
            description="The vendor list is unavailable."
            action={<Button onClick={() => refetch()}>Try again</Button>}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Search vendors"
              type="search"
              placeholder="Name, vendor ID, category or status"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div>
              <label htmlFor="tier-filter" className="mb-1.5 block text-sm font-medium">
                Tier
              </label>
              <Select
                id="tier-filter"
                value={tier}
                onChange={setTier}
                options={[{ value: '', label: 'All tiers' }, ...tiers]}
              />
            </div>
          </div>
          <DataTable
            data={visibleVendors}
            columns={columns}
            loading={isLoading}
            getRowId={(v) => v.id}
            onRowClick={(v) => navigate(`/vendors/${v.id}`)}
            emptyState={
              vendors.length ? (
                <EmptyState
                  title="No matching vendors"
                  description="Try another search or tier."
                  action={
                    <Button
                      onClick={() => {
                        setSearch('');
                        setTier('');
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Building2 className="h-8 w-8" />}
                  title="No vendors yet"
                  description="Get started by adding your first vendor relationship."
                  action={
                    <Button
                      size="sm"
                      leftIcon={<Plus className="h-4 w-4" />}
                      onClick={() => navigate('/vendors/new')}
                    >
                      Add Vendor
                    </Button>
                  }
                />
              )
            }
          />
        </>
      )}
    </div>
  );
}
