import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftIcon,
  TrashIcon,
  PencilIcon,
  DocumentArrowDownIcon,
} from '@heroicons/react/24/outline';
import { Button, Badge, Input, Textarea } from '@/components/ui';
import { Select, LoadError, VendorPicker } from '@/components/tprm/FormFields';
import { useTprmRecord } from '@/components/tprm/useTprmRecord';
import { dateInputValue, formatDateOnly } from '@/lib/date';
import toast from 'react-hot-toast';
import { contractsApi } from '@/lib/api';
import { saveBlob } from '@/lib/download';

interface Contract {
  id: string;
  vendorId: string;
  contractType: string;
  title: string;
  description?: string;
  contractValue?: number | null;
  currency?: string;
  startDate: string;
  endDate: string;
  renewalDate?: string | null;
  autoRenew: boolean;
  status: string;
  storagePath?: string;
  filename?: string;
  mimeType?: string;
  size?: number;
  requiresSoc2: boolean;
  requiresIso27001: boolean;
  dataProcessingAddendum: boolean;
  requiresRightToAudit: boolean;
  requiresPenTest: boolean;
  tags?: string[];
  metadata?: Record<string, any>;
  vendor: {
    id: string;
    name: string;
  };
}

interface ContractFormProps {
  contract: Contract | null;
  onSave: (data: Partial<Contract>) => void;
  busy: boolean;
  onCancel: () => void;
}

const CONTRACT_TYPE_OPTIONS = [
  { value: 'msa', label: 'MSA' },
  { value: 'nda', label: 'NDA' },
  { value: 'sow', label: 'SOW' },
  { value: 'dpa', label: 'DPA' },
  { value: 'sla', label: 'SLA' },
  { value: 'other', label: 'Other' },
];

const CONTRACT_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'expiring_soon', label: 'Expiring soon' },
  { value: 'renewed', label: 'Renewed' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'pending', label: 'Pending' },
  { value: 'terminated', label: 'Terminated' },
];

const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'USD' },
  { value: 'EUR', label: 'EUR' },
  { value: 'GBP', label: 'GBP' },
];

function statusBadgeVariant(status: string): 'success' | 'danger' | 'warning' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'expired') return 'danger';
  if (status === 'pending') return 'warning';
  return 'neutral';
}

function ContractForm({ contract, onSave, onCancel, busy }: ContractFormProps) {
  const [formData, setFormData] = useState<Partial<Contract>>({
    vendorId: contract?.vendorId || '',
    contractType: contract?.contractType || 'msa',
    title: contract?.title || '',
    description: contract?.description || '',
    contractValue: contract?.contractValue,
    currency: contract?.currency || 'USD',
    startDate: dateInputValue(contract?.startDate),
    endDate: dateInputValue(contract?.endDate),
    renewalDate: dateInputValue(contract?.renewalDate),
    autoRenew: contract?.autoRenew ?? false,
    status: contract?.status || 'active',
    requiresSoc2: contract?.requiresSoc2 ?? false,
    requiresIso27001: contract?.requiresIso27001 ?? false,
    dataProcessingAddendum: contract?.dataProcessingAddendum ?? false,
    requiresRightToAudit: contract?.requiresRightToAudit ?? false,
    requiresPenTest: contract?.requiresPenTest ?? false,
  });

  const reversed =
    !!formData.startDate && !!formData.endDate && formData.endDate < formData.startDate;
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || reversed) return;
    onSave({
      ...formData,
      title: formData.title?.trim(),
      renewalDate: formData.renewalDate || (contract?.renewalDate ? null : undefined),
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
              <label htmlFor="title" className="block text-sm font-medium text-surface-600 mb-1">
                Contract Title *
              </label>
              <Input
                id="title"
                pattern=".*\S.*"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
              />
            </div>
            <div>
              <label
                htmlFor="contractType"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Contract Type *
              </label>
              <Select
                id="contractType"
                required
                value={formData.contractType || ''}
                onChange={(value) => setFormData({ ...formData, contractType: value })}
                options={CONTRACT_TYPE_OPTIONS}
              />
            </div>
            <div>
              <label htmlFor="status" className="block text-sm font-medium text-surface-600 mb-1">
                Status *
              </label>
              <Select
                id="status"
                required
                value={formData.status || ''}
                onChange={(value) => setFormData({ ...formData, status: value })}
                options={CONTRACT_STATUS_OPTIONS}
              />
            </div>
            <VendorPicker
              value={formData.vendorId || ''}
              onChange={(vendorId) => setFormData({ ...formData, vendorId })}
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="description" className="block text-sm font-medium text-surface-600 mb-1">
            Description
          </label>
          <Textarea
            id="description"
            value={formData.description || ''}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={3}
          />
        </div>

        {/* Financial Information */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Financial Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="contractValue"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Contract Value
              </label>
              <Input
                id="contractValue"
                type="number"
                step="any"
                value={formData.contractValue ?? ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    contractValue: e.target.value === '' ? null : e.target.valueAsNumber,
                  })
                }
              />
            </div>
            <div>
              <label htmlFor="currency" className="block text-sm font-medium text-surface-600 mb-1">
                Currency
              </label>
              <Select
                id="currency"
                value={formData.currency || 'USD'}
                onChange={(value) => setFormData({ ...formData, currency: value })}
                options={CURRENCY_OPTIONS}
              />
            </div>
          </div>
        </div>

        {/* Dates */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Important Dates</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="startDate"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Start Date *
              </label>
              <Input
                id="startDate"
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                required
              />
            </div>
            <div>
              <label htmlFor="endDate" className="block text-sm font-medium text-surface-600 mb-1">
                End Date *
              </label>
              <Input
                id="endDate"
                min={formData.startDate}
                invalid={reversed}
                type="date"
                value={formData.endDate}
                onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                required
              />
              {reversed && (
                <p role="alert" className="text-red-700">
                  Contract end must be on or after contract start.
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="renewalDate"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Renewal Date
              </label>
              <Input
                id="renewalDate"
                type="date"
                value={formData.renewalDate || ''}
                onChange={(e) => setFormData({ ...formData, renewalDate: e.target.value })}
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.autoRenew}
                onChange={(e) => setFormData({ ...formData, autoRenew: e.target.checked })}
                className="w-4 h-4 bg-surface-100 border-surface-300 rounded text-brand-600 focus:ring-brand-500"
              />
              <span className="text-sm text-surface-700">Auto-renew contract</span>
            </label>
          </div>
        </div>

        {/* Compliance Requirements */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Compliance Requirements</h3>
          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.requiresSoc2}
                onChange={(e) => setFormData({ ...formData, requiresSoc2: e.target.checked })}
                className="w-4 h-4 bg-surface-100 border-surface-300 rounded text-brand-600 focus:ring-brand-500"
              />
              <span className="text-sm text-surface-700">SOC 2 Required</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.requiresIso27001}
                onChange={(e) => setFormData({ ...formData, requiresIso27001: e.target.checked })}
                className="w-4 h-4 bg-surface-100 border-surface-300 rounded text-brand-600 focus:ring-brand-500"
              />
              <span className="text-sm text-surface-700">ISO 27001 Required</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.dataProcessingAddendum}
                onChange={(e) =>
                  setFormData({ ...formData, dataProcessingAddendum: e.target.checked })
                }
                className="w-4 h-4 bg-surface-100 border-surface-300 rounded text-brand-600 focus:ring-brand-500"
              />
              <span className="text-sm text-surface-700">Data processing addendum</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.requiresRightToAudit}
                onChange={(e) =>
                  setFormData({ ...formData, requiresRightToAudit: e.target.checked })
                }
                className="w-4 h-4 bg-surface-100 border-surface-300 rounded text-brand-600 focus:ring-brand-500"
              />
              <span className="text-sm text-surface-700">Right to audit</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.requiresPenTest}
                onChange={(e) => setFormData({ ...formData, requiresPenTest: e.target.checked })}
              />
              <span className="text-sm text-surface-700">Penetration test required</span>
            </label>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3">
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save Contract
        </Button>
      </div>
    </form>
  );
}

function ContractView({
  contract,
  onEdit,
  onDelete,
  onDownload,
}: {
  contract: Contract;
  onEdit: () => void;
  onDelete: () => void;
  onDownload: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-surface-200 rounded-lg p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold text-surface-900">{contract.title}</h2>
            <p className="mt-1 text-surface-600">{contract.vendor.name}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              aria-label="Edit contract"
              onClick={onEdit}
              className="p-2 text-surface-600 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
            >
              <PencilIcon className="w-5 h-5" />
            </button>
            <button
              aria-label="Delete contract"
              onClick={onDelete}
              className="p-2 text-red-600 hover:text-red-700 hover:bg-surface-100 rounded-lg transition-colors"
            >
              <TrashIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Basic Information */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Basic Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <dt className="text-sm font-medium text-surface-600 mb-1">Contract Type</dt>
              <dd className="text-sm text-surface-900 uppercase">{contract.contractType}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-surface-600 mb-1">Status</dt>
              <dd>
                <Badge variant={statusBadgeVariant(contract.status)}>{contract.status}</Badge>
              </dd>
            </div>
            {contract.description && (
              <div className="md:col-span-2">
                <dt className="text-sm font-medium text-surface-600 mb-1">Description</dt>
                <dd className="text-sm text-surface-900">{contract.description}</dd>
              </div>
            )}
          </div>
        </div>

        {/* Financial Information */}
        {contract.contractValue != null && (
          <div>
            <h3 className="text-lg font-medium text-surface-900 mb-4">Financial Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <dt className="text-sm font-medium text-surface-600 mb-1">Contract Value</dt>
                <dd className="text-sm text-surface-900">
                  {contract.currency} {contract.contractValue.toLocaleString()}
                </dd>
              </div>
            </div>
          </div>
        )}

        {/* Important Dates */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Important Dates</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <dt className="text-sm font-medium text-surface-600 mb-1">Start Date</dt>
              <dd className="text-sm text-surface-900">{formatDateOnly(contract.startDate)}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-surface-600 mb-1">End Date</dt>
              <dd className="text-sm text-surface-900">{formatDateOnly(contract.endDate)}</dd>
            </div>
            {contract.renewalDate && (
              <div>
                <dt className="text-sm font-medium text-surface-600 mb-1">Renewal Date</dt>
                <dd className="text-sm text-surface-900">{formatDateOnly(contract.renewalDate)}</dd>
              </div>
            )}
          </div>
          <div className="mt-4">
            <span className="text-sm text-surface-600">
              Auto-renew:{' '}
              <span className="text-surface-900">{contract.autoRenew ? 'Yes' : 'No'}</span>
            </span>
          </div>
        </div>

        {/* Compliance Requirements */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Compliance Requirements</h3>
          <div className="flex flex-wrap gap-2">
            {contract.requiresSoc2 && (
              <Badge variant="brand" capitalize={false}>
                SOC 2
              </Badge>
            )}
            {contract.requiresIso27001 && (
              <Badge variant="brand" capitalize={false}>
                ISO 27001
              </Badge>
            )}
            {contract.dataProcessingAddendum && (
              <Badge variant="brand" capitalize={false}>
                Data processing addendum
              </Badge>
            )}
            {contract.requiresRightToAudit && (
              <Badge variant="brand" capitalize={false}>
                Right to audit
              </Badge>
            )}
            {contract.requiresPenTest && <Badge variant="brand">Penetration test required</Badge>}
            {!contract.requiresSoc2 &&
              !contract.requiresIso27001 &&
              !contract.requiresPenTest &&
              !contract.dataProcessingAddendum &&
              !contract.requiresRightToAudit && (
                <span className="text-sm text-surface-500">
                  No compliance requirements specified
                </span>
              )}
          </div>
        </div>

        {/* Document */}
        {contract.storagePath && (
          <div>
            <h3 className="text-lg font-medium text-surface-900 mb-4">Contract Document</h3>
            <div className="flex items-center gap-3">
              <DocumentArrowDownIcon className="w-5 h-5 text-surface-600" />
              <div className="flex-1">
                <p className="text-sm font-medium text-surface-900">{contract.filename}</p>
                <p className="text-xs text-surface-500">
                  {contract.size
                    ? `${(contract.size / 1024 / 1024).toFixed(2)} MB`
                    : 'Unknown size'}
                </p>
              </div>
              <Button variant="link" size="sm" onClick={onDownload}>
                Download
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ContractDetail() {
  const navigate = useNavigate();
  const { id, record, editing, edit, cancel, save, remove, busy } =
    useTprmRecord<Contract>('contracts');
  const contract = record.data ?? null;

  const handleDownload = async () => {
    if (!id || !contract) return;
    try {
      const response = await contractsApi.downloadDocument(id);
      saveBlob(response.data, contract.filename || `${contract.title}.document`);
    } catch {
      toast.error('Failed to download contract document');
    }
  };

  if (record.isError || (record.isSuccess && !contract)) {
    return <LoadError name="contract" back="/contracts" retry={record.refetch} />;
  }
  if (record.isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-surface-600">Loading contract...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button
          aria-label="Back to contracts"
          onClick={() => navigate('/contracts')}
          className="p-2 text-surface-600 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-surface-900">
            {id === 'new' ? 'New Contract' : 'Contract Details'}
          </h1>
          {contract && (
            <p className="mt-1 text-surface-600">
              {contract.vendor.name} - {contract.contractType.toUpperCase()}
            </p>
          )}
        </div>
      </div>

      {editing ? (
        <ContractForm key={id} contract={contract} busy={busy} onSave={save} onCancel={cancel} />
      ) : contract ? (
        <ContractView
          contract={contract}
          onEdit={edit}
          onDelete={remove}
          onDownload={handleDownload}
        />
      ) : null}
    </div>
  );
}
