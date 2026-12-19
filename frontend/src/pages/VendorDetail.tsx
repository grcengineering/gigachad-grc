import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Button, Input, Textarea } from '@/components/ui';
import {
  LoadError,
  Select,
  categories,
  tiers,
  riskOptions,
  accessOptions,
} from '@/components/tprm/FormFields';
import { useTprmRecord } from '@/components/tprm/useTprmRecord';
import { formatDateOnly } from '@/lib/date';

interface Vendor {
  id: string;
  organizationId: string;
  vendorId: string;
  name: string;
  legalName?: string;
  category: string;
  tier: string;
  status: string;
  description?: string;
  website?: string | null;
  primaryContact?: string;
  primaryContactEmail?: string;
  primaryContactPhone?: string;
  inherentRiskScore?: string | null;
  residualRiskScore?: string;
  dataClassification?: string;
  hasDataAccess: boolean;
  accessLevel?: string;
  businessOwner?: string;
  serviceDescription?: string;
  criticality: string;
  annualSpend?: number;
  certifications: string[];
  complianceStatus: string;
  lastReviewedAt?: string;
  nextReviewDue?: string;
  reviewFrequency: string;
  country?: string;
  region?: string;
  dataLocation?: string;
  tags: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
  contracts?: { id: string; title: string; startDate: string; endDate: string }[];
}

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'pending_onboarding', label: 'Pending Onboarding' },
  { value: 'offboarding', label: 'Offboarding' },
  { value: 'terminated', label: 'Terminated' },
];

export default function VendorDetail() {
  const navigate = useNavigate();
  const { record, editing, edit, cancel, busy, save, remove } = useTprmRecord<Vendor>('vendors');
  const vendor = record.data;
  if (record.isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-surface-600">Loading vendor...</div>
      </div>
    );
  }

  if (record.isError || !vendor) {
    return <LoadError name="vendor" retry={record.refetch} back="/vendors" />;
  }
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <button
            aria-label="Back to vendors"
            onClick={() => navigate('/vendors')}
            className="p-2 text-surface-600 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
          >
            <ArrowLeftIcon className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-surface-900">{vendor.name}</h1>
            {vendor?.vendorId && <p className="mt-1 text-surface-600">{vendor.vendorId}</p>}
          </div>
        </div>

        {!editing && (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={edit}
              leftIcon={<PencilIcon className="w-5 h-5" />}
            >
              Edit
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={remove}
              leftIcon={<TrashIcon className="w-5 h-5" />}
              className="text-red-600 hover:text-red-700 hover:bg-red-500/10"
            >
              Delete
            </Button>
          </div>
        )}
      </div>

      {/* Form */}
      {editing ? (
        <VendorForm key={vendor.id} vendor={vendor} busy={busy} onSave={save} onCancel={cancel} />
      ) : (
        <VendorView vendor={vendor} />
      )}
    </div>
  );
}

function VendorForm({
  vendor,
  busy,
  onSave,
  onCancel,
}: {
  vendor: Vendor;
  busy: boolean;
  onSave: (data: Partial<Vendor> & { dataAccess?: string }) => void;
  onCancel: () => void;
}) {
  const previousAccess = vendor.hasDataAccess ? vendor.dataClassification || 'unspecified' : 'none';
  const [formData, setFormData] = useState({
    inherentRiskScore: vendor.inherentRiskScore ?? '',
    dataAccess: previousAccess,
    name: vendor?.name || '',
    legalName: vendor?.legalName || '',
    category: vendor?.category || 'software_vendor',
    tier: vendor?.tier || 'tier_3',
    status: vendor?.status || 'active',
    description: vendor?.description || '',
    website: vendor?.website || '',
    primaryContact: vendor?.primaryContact || '',
    primaryContactEmail: vendor?.primaryContactEmail || '',
    primaryContactPhone: vendor?.primaryContactPhone || '',
    notes: vendor?.notes || '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    onSave({
      ...formData,
      name: formData.name.trim(),
      website: formData.website.trim() || null,
      inherentRiskScore: formData.inherentRiskScore || null,
      // Older records may carry classifications outside the onboarding choices.
      dataAccess: formData.dataAccess === previousAccess ? undefined : formData.dataAccess,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-white border border-surface-200 rounded-lg p-6 space-y-6">
        {/* Basic Information */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Basic Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-surface-700 mb-1">
                Vendor Name *
              </label>
              <Input
                id="name"
                pattern=".*\S.*"
                maxLength={255}
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>

            <div>
              <label
                htmlFor="legalName"
                className="block text-sm font-medium text-surface-700 mb-1"
              >
                Legal Name
              </label>
              <Input
                id="legalName"
                value={formData.legalName}
                onChange={(e) => setFormData({ ...formData, legalName: e.target.value })}
              />
            </div>

            <div>
              <label htmlFor="category" className="block text-sm font-medium text-surface-700 mb-1">
                Category *
              </label>
              <Select
                id="category"
                required
                value={formData.category}
                onChange={(value) => setFormData({ ...formData, category: value })}
                options={categories}
              />
            </div>

            <div>
              <label htmlFor="tier" className="block text-sm font-medium text-surface-700 mb-1">
                Tier *
              </label>
              <Select
                id="tier"
                required
                value={formData.tier}
                onChange={(value) => setFormData({ ...formData, tier: value })}
                options={tiers}
              />
            </div>

            <div>
              <label
                htmlFor="inherentRiskScore"
                className="block text-sm font-medium text-surface-700 mb-1"
              >
                Inherent Risk
              </label>
              <Select
                id="inherentRiskScore"
                value={formData.inherentRiskScore}
                onChange={(inherentRiskScore) => setFormData({ ...formData, inherentRiskScore })}
                options={[{ value: '', label: 'Not assessed' }, ...riskOptions]}
              />
            </div>
            <div>
              <label
                htmlFor="dataAccess"
                className="block text-sm font-medium text-surface-700 mb-1"
              >
                Data Access
              </label>
              <Select
                id="dataAccess"
                value={formData.dataAccess}
                onChange={(dataAccess) => setFormData({ ...formData, dataAccess })}
                options={accessOptions}
              />
            </div>

            <div>
              <label htmlFor="status" className="block text-sm font-medium text-surface-700 mb-1">
                Status *
              </label>
              <Select
                id="status"
                required
                value={formData.status}
                onChange={(value) => setFormData({ ...formData, status: value })}
                options={STATUS_OPTIONS}
              />
            </div>

            <div>
              <label htmlFor="website" className="block text-sm font-medium text-surface-700 mb-1">
                Website
              </label>
              <Input
                id="website"
                type="url"
                value={formData.website}
                onChange={(e) => setFormData({ ...formData, website: e.target.value })}
              />
            </div>
          </div>
        </div>

        {/* Contact Information */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Primary Contact</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="primaryContact"
                className="block text-sm font-medium text-surface-700 mb-1"
              >
                Contact Name
              </label>
              <Input
                id="primaryContact"
                value={formData.primaryContact}
                onChange={(e) => setFormData({ ...formData, primaryContact: e.target.value })}
              />
            </div>

            <div>
              <label
                htmlFor="primaryContactEmail"
                className="block text-sm font-medium text-surface-700 mb-1"
              >
                Email
              </label>
              <Input
                id="primaryContactEmail"
                type="email"
                value={formData.primaryContactEmail}
                onChange={(e) => setFormData({ ...formData, primaryContactEmail: e.target.value })}
              />
            </div>

            <div>
              <label
                htmlFor="primaryContactPhone"
                className="block text-sm font-medium text-surface-700 mb-1"
              >
                Phone
              </label>
              <Input
                id="primaryContactPhone"
                type="tel"
                value={formData.primaryContactPhone}
                onChange={(e) => setFormData({ ...formData, primaryContactPhone: e.target.value })}
              />
            </div>
          </div>
        </div>

        {/* Description and Notes */}
        <div className="space-y-4">
          <div>
            <label
              htmlFor="description"
              className="block text-sm font-medium text-surface-700 mb-1"
            >
              Description
            </label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
            />
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-surface-700 mb-1">
              Notes
            </label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={3}
            />
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3">
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save Vendor
        </Button>
      </div>
    </form>
  );
}

function VendorView({ vendor }: { vendor: Vendor }) {
  return (
    <div className="space-y-6">
      {/* Basic Information */}
      <div className="bg-white border border-surface-200 rounded-lg p-6">
        <h3 className="text-lg font-medium text-surface-900 mb-4">Basic Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <InfoField label="Vendor Name" value={vendor.name} />
          <InfoField label="Legal Name" value={vendor.legalName} />
          <InfoField label="Category" value={vendor.category.replace('_', ' ')} capitalize />
          <InfoField label="Tier" value={vendor.tier.replace('_', ' ')} capitalize />
          <InfoField label="Status" value={vendor.status.replace(/_/g, ' ')} capitalize />
          <InfoField
            label="Inherent Risk"
            value={vendor.inherentRiskScore?.replace(/_/g, ' ')}
            capitalize
          />
          <InfoField
            label="Data Access"
            value={vendor.hasDataAccess ? vendor.dataClassification || 'Yes' : 'None'}
            capitalize
          />
          <InfoField label="Website" value={vendor.website} link />
        </div>
      </div>

      {!!vendor.contracts?.length && (
        <div className="bg-white border border-surface-200 rounded-lg p-6">
          <h3 className="text-lg font-medium text-surface-900 mb-4">Recent contracts</h3>
          {vendor.contracts.map((contract) => (
            <p key={contract.id}>
              <Link to={`/contracts/${contract.id}`} className="underline">
                {contract.title}
              </Link>{' '}
              {formatDateOnly(contract.startDate)} – {formatDateOnly(contract.endDate)}
            </p>
          ))}
        </div>
      )}
      {/* Contact Information */}
      {(vendor.primaryContact || vendor.primaryContactEmail || vendor.primaryContactPhone) && (
        <div className="bg-white border border-surface-200 rounded-lg p-6">
          <h3 className="text-lg font-medium text-surface-900 mb-4">Primary Contact</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <InfoField label="Name" value={vendor.primaryContact} />
            <InfoField label="Email" value={vendor.primaryContactEmail} />
            <InfoField label="Phone" value={vendor.primaryContactPhone} />
          </div>
        </div>
      )}

      {/* Description */}
      {vendor.description && (
        <div className="bg-white border border-surface-200 rounded-lg p-6">
          <h3 className="text-lg font-medium text-surface-900 mb-4">Description</h3>
          <p className="text-surface-700">{vendor.description}</p>
        </div>
      )}

      {/* Notes */}
      {vendor.notes && (
        <div className="bg-white border border-surface-200 rounded-lg p-6">
          <h3 className="text-lg font-medium text-surface-900 mb-4">Notes</h3>
          <p className="text-surface-700 whitespace-pre-wrap">{vendor.notes}</p>
        </div>
      )}
    </div>
  );
}

function InfoField({
  label,
  value,
  capitalize,
  link,
}: {
  label: string;
  value?: string | number | null;
  capitalize?: boolean;
  link?: boolean;
}) {
  if (!value) return null;

  return (
    <div>
      <dt className="text-sm font-medium text-surface-600 mb-1">{label}</dt>
      <dd className={`text-sm text-surface-900 ${capitalize ? 'capitalize' : ''}`}>
        {link ? (
          <a
            href={value.toString()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-700 hover:text-brand-800"
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}
