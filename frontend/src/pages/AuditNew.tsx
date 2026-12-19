import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Save } from 'lucide-react';
import api from '@/lib/api';
import {
  auditTypes,
  auditStatuses,
  invalidateAudits,
  scheduleError,
  type AuditFields,
} from '@/lib/audits';
import { dateInputValue } from '@/lib/date';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  FieldHint,
  Input,
  Label,
  PageHeader,
  Select,
  Textarea,
} from '@/components/ui';

interface FieldErrors {
  name?: string;
  auditType?: string;
  externalFirmName?: string;
}

export default function AuditNew({
  audit,
  onClose,
}: {
  audit?: AuditFields;
  onClose?: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState(() => ({
    auditType: audit?.auditType ?? 'internal',
    status: audit?.status ?? 'planning',
    name: audit?.name ?? '',
    description: audit?.description ?? '',
    framework: audit?.framework ?? '',
    scope: audit?.scope ?? '',
    plannedStartDate: dateInputValue(audit?.plannedStartDate),
    plannedEndDate: dateInputValue(audit?.plannedEndDate),
    leadAuditor: audit?.leadAuditorId ?? '',
    externalFirmName: audit?.auditFirm ?? '',
    externalFirmContact: audit?.externalLeadName ?? '',
    externalLeadEmail: audit?.externalLeadEmail ?? '',
  }));
  const [errors, setErrors] = useState<FieldErrors>({});

  const externalType = form.auditType === 'external';
  const showExternalFields =
    externalType || (audit?.auditType === form.auditType && audit.isExternal);

  const dateError = scheduleError(form.plannedStartDate, form.plannedEndDate);

  const setField = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key as keyof FieldErrors]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const save = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = audit
        ? await api.patch(`/api/audits/${audit.id}`, payload)
        : await api.post('/api/audits', payload);
      return res.data as { id: string };
    },
    onSuccess: async (data) => {
      await invalidateAudits(queryClient);
      if (onClose) onClose();
      else navigate(`/audits/${data.id}`);
    },
  });

  const submitting = save.isPending;

  const validate = (): boolean => {
    const next: FieldErrors = {};
    if (!form.name.trim()) next.name = 'Audit name is required.';
    if (!form.auditType) next.auditType = 'Audit type is required.';
    if (externalType && !form.externalFirmName.trim()) {
      next.externalFirmName = 'External firm name is required for external audits.';
    }
    setErrors(next);
    return !dateError && Object.keys(next).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!validate()) return;

    const empty = audit ? null : undefined;
    const clearExternal = audit?.isExternal || audit?.auditType === 'external' ? null : undefined;
    save.mutate({
      auditType: audit?.auditType === form.auditType ? undefined : form.auditType,
      status: audit && form.status !== audit.status ? form.status : undefined,
      name: form.name.trim(),
      description: form.description.trim() || empty,
      framework: form.framework.trim() || empty,
      scope: form.scope.trim() || empty,
      plannedStartDate: form.plannedStartDate || empty,
      plannedEndDate: form.plannedEndDate || empty,
      leadAuditorId: form.leadAuditor.trim() || empty,
      isExternal: showExternalFields,
      auditFirm: showExternalFields ? form.externalFirmName.trim() || empty : clearExternal,
      externalLeadName: showExternalFields
        ? form.externalFirmContact.trim() || empty
        : clearExternal,
      externalLeadEmail: showExternalFields
        ? form.externalLeadEmail.trim() || empty
        : clearExternal,
    });
  };

  const submitError = save.error as {
    response?: { data?: { message?: string } };
    message?: string;
  } | null;
  const submitErrorMessage = submitError?.response?.data?.message ?? submitError?.message ?? null;

  return (
    <div className="space-y-5 animate-fade-in max-w-4xl">
      <Link
        to="/audits"
        className="inline-flex items-center gap-1.5 text-small text-surface-600 hover:text-surface-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Audits
      </Link>

      <PageHeader
        title={audit ? 'Edit Audit' : 'New Audit'}
        description={audit ? audit.name : 'Create a new compliance audit engagement.'}
      />

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Engagement Details</CardTitle>
          </CardHeader>
          <CardBody density="comfy" className="space-y-4">
            <div>
              <Select
                label="Audit Type"
                required
                value={form.auditType}
                onChange={(v) => setField('auditType', v)}
                options={auditTypes}
                invalid={!!errors.auditType}
              />
              {errors.auditType && <FieldHint error>{errors.auditType}</FieldHint>}
            </div>
            {audit && (
              <Select
                label="Status"
                value={form.status}
                options={auditStatuses}
                onChange={(value) => setField('status', value)}
              />
            )}
            <div>
              <Label htmlFor="name" required>
                Audit Name
              </Label>
              <Input
                id="name"
                type="text"
                placeholder="e.g., SOC 2 Type II 2026"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                invalid={!!errors.name}
              />
              {errors.name && <FieldHint error>{errors.name}</FieldHint>}
            </div>
            <div>
              <Label htmlFor="framework">Framework</Label>
              <Input
                id="framework"
                type="text"
                placeholder="e.g., SOC 2, ISO 27001, HIPAA"
                value={form.framework}
                onChange={(e) => setField('framework', e.target.value)}
              />
            </div>
            <Textarea
              label="Description"
              rows={3}
              value={form.description}
              onChange={(e) => setField('description', e.target.value)}
            />
            <div>
              <Label htmlFor="scope">Scope</Label>
              <Textarea
                id="scope"
                rows={4}
                placeholder="Describe the systems, processes, and locations in scope for this audit."
                value={form.scope}
                onChange={(e) => setField('scope', e.target.value)}
              />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Schedule</CardTitle>
          </CardHeader>
          <CardBody density="comfy" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="plannedStartDate">Planned Start Date</Label>
                <Input
                  id="plannedStartDate"
                  type="date"
                  value={form.plannedStartDate}
                  onChange={(e) => setField('plannedStartDate', e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="plannedEndDate">Planned End Date</Label>
                <Input
                  id="plannedEndDate"
                  type="date"
                  value={form.plannedEndDate}
                  onChange={(e) => setField('plannedEndDate', e.target.value)}
                  invalid={!!dateError}
                />
                {dateError && <FieldHint error>{dateError}</FieldHint>}
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ownership</CardTitle>
          </CardHeader>
          <CardBody density="comfy" className="space-y-4">
            <div>
              <Label htmlFor="leadAuditor">Lead Auditor</Label>
              <Input
                id="leadAuditor"
                type="text"
                placeholder="Name or user identifier"
                value={form.leadAuditor}
                onChange={(e) => setField('leadAuditor', e.target.value)}
              />
            </div>
            {showExternalFields && (
              <>
                <div>
                  <Label htmlFor="externalFirmName" required={externalType}>
                    External Firm Name
                  </Label>
                  <Input
                    id="externalFirmName"
                    type="text"
                    placeholder="e.g., Deloitte, EY, PwC"
                    value={form.externalFirmName}
                    onChange={(e) => setField('externalFirmName', e.target.value)}
                    invalid={!!errors.externalFirmName}
                  />
                  {errors.externalFirmName && (
                    <FieldHint error>{errors.externalFirmName}</FieldHint>
                  )}
                </div>
                <div>
                  <Label htmlFor="externalFirmContact">External Firm Contact</Label>
                  <Input
                    id="externalFirmContact"
                    type="text"
                    placeholder="Primary contact name"
                    value={form.externalFirmContact}
                    onChange={(e) => setField('externalFirmContact', e.target.value)}
                  />
                </div>
                <Input
                  label="External Firm Email"
                  type="email"
                  value={form.externalLeadEmail}
                  onChange={(e) => setField('externalLeadEmail', e.target.value)}
                />
              </>
            )}
          </CardBody>
        </Card>

        {submitErrorMessage && (
          <Card className="border-red-200">
            <CardBody density="cozy">
              <p className="text-small text-red-700">{submitErrorMessage}</p>
            </CardBody>
          </Card>
        )}

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose ?? (() => navigate('/audits'))}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            leftIcon={<Save className="h-4 w-4" />}
          >
            {audit ? 'Save Changes' : 'Create Audit'}
          </Button>
        </div>
      </form>
    </div>
  );
}
