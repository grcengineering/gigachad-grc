import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, TrashIcon, PencilIcon } from '@heroicons/react/24/outline';
import { Button, Input, Textarea } from '@/components/ui';
import { Select, LoadError, VendorPicker } from '@/components/tprm/FormFields';
import { useTprmRecord } from '@/components/tprm/useTprmRecord';
import { dateInputValue, formatDateOnly } from '@/lib/date';

interface Assessment {
  id: string;
  vendorId: string;
  assessmentType: string;
  status: string;
  dueDate?: string;
  completedAt?: string;
  overallScore?: number | null;
  securityScore?: number;
  privacyScore?: number;
  complianceScore?: number;
  findings?: string;
  recommendations?: string;
  assessor?: string;
  vendor: {
    id: string;
    name: string;
  };
}

interface AssessmentFormProps {
  assessment: Assessment | null;
  onSave: (data: Partial<Assessment>) => void;
  onCancel: () => void;
  busy: boolean;
}

type AssessmentRecord = Omit<Assessment, 'findings'> & {
  findings?:
    | (Pick<Assessment, 'securityScore' | 'privacyScore' | 'complianceScore'> & {
        summary?: string;
      })
    | string
    | null;
};

function mapAssessment(data: AssessmentRecord): Assessment {
  const findings = data.findings && typeof data.findings === 'object' ? data.findings : {};
  return {
    ...data,
    findings: typeof data.findings === 'string' ? data.findings : findings.summary || '',
    securityScore: findings.securityScore,
    privacyScore: findings.privacyScore,
    complianceScore: findings.complianceScore,
  };
}

function toAssessmentPayload(data: Partial<Assessment>, previous?: AssessmentRecord) {
  const {
    securityScore,
    privacyScore,
    complianceScore,
    findings,
    assessor: _assessor,
    ...rest
  } = data;
  const before = previous && mapAssessment(previous);
  const changed =
    (findings || '') !== (before?.findings || '') ||
    securityScore !== before?.securityScore ||
    privacyScore !== before?.privacyScore ||
    complianceScore !== before?.complianceScore;
  const original = previous?.findings;
  return {
    ...rest,
    dueDate: data.dueDate || (previous?.dueDate ? null : undefined),
    completedAt:
      data.completedAt === dateInputValue(previous?.completedAt)
        ? undefined
        : data.completedAt || null,
    findings: changed
      ? {
          ...(original && typeof original === 'object' ? original : {}),
          summary: findings,
          securityScore,
          privacyScore,
          complianceScore,
        }
      : undefined,
  };
}

function AssessmentForm({ assessment, onSave, onCancel, busy }: AssessmentFormProps) {
  const [formData, setFormData] = useState<Partial<Assessment>>({
    vendorId: assessment?.vendorId || '',
    assessmentType: assessment?.assessmentType || 'initial_onboarding',
    status: assessment?.status || 'pending',
    dueDate: dateInputValue(assessment?.dueDate),
    completedAt: dateInputValue(assessment?.completedAt),
    overallScore: assessment?.overallScore,
    securityScore: assessment?.securityScore,
    privacyScore: assessment?.privacyScore,
    complianceScore: assessment?.complianceScore,
    findings: assessment?.findings || '',
    recommendations: assessment?.recommendations || '',
    assessor: assessment?.assessor || '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!busy) onSave(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-white border border-surface-200 rounded-lg p-6 space-y-6">
        {/* Basic Information */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Basic Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <VendorPicker
              value={formData.vendorId || ''}
              onChange={(vendorId) => setFormData({ ...formData, vendorId })}
            />
            <div>
              <label
                htmlFor="assessmentType"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Assessment Type *
              </label>
              <Select
                id="assessmentType"
                required
                value={formData.assessmentType || ''}
                onChange={(value) => setFormData({ ...formData, assessmentType: value })}
                options={[
                  { value: 'initial_onboarding', label: 'Initial onboarding' },
                  { value: 'annual_review', label: 'Annual review' },
                  { value: 'continuous_monitoring', label: 'Continuous monitoring' },
                  { value: 'incident_triggered', label: 'Incident triggered' },
                  { value: 'contract_renewal', label: 'Contract renewal' },
                ]}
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
                options={[
                  { value: 'pending', label: 'Pending' },
                  { value: 'in_progress', label: 'In Progress' },
                  { value: 'completed', label: 'Completed' },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Dates */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Schedule</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="dueDate" className="block text-sm font-medium text-surface-600 mb-1">
                Due Date
              </label>
              <Input
                id="dueDate"
                type="date"
                value={formData.dueDate || ''}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
              />
            </div>
            <div>
              <label
                htmlFor="completedAt"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Completed Date
              </label>
              <Input
                id="completedAt"
                type="date"
                value={formData.completedAt || ''}
                onChange={(e) => setFormData({ ...formData, completedAt: e.target.value })}
              />
            </div>
          </div>
        </div>

        {/* Scores */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Assessment Scores</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="overallScore"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Overall Score (0-100)
              </label>
              <Input
                id="overallScore"
                type="number"
                min="0"
                max="100"
                value={formData.overallScore ?? ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    overallScore: e.target.value === '' ? null : e.target.valueAsNumber,
                  })
                }
              />
            </div>
            <div>
              <label
                htmlFor="securityScore"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Security Score (0-100)
              </label>
              <Input
                id="securityScore"
                type="number"
                min="0"
                max="100"
                value={formData.securityScore ?? ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    securityScore: e.target.value === '' ? undefined : e.target.valueAsNumber,
                  })
                }
              />
            </div>
            <div>
              <label
                htmlFor="privacyScore"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Privacy Score (0-100)
              </label>
              <Input
                id="privacyScore"
                type="number"
                min="0"
                max="100"
                value={formData.privacyScore ?? ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    privacyScore: e.target.value === '' ? undefined : e.target.valueAsNumber,
                  })
                }
              />
            </div>
            <div>
              <label
                htmlFor="complianceScore"
                className="block text-sm font-medium text-surface-600 mb-1"
              >
                Compliance Score (0-100)
              </label>
              <Input
                id="complianceScore"
                type="number"
                min="0"
                max="100"
                value={formData.complianceScore ?? ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    complianceScore: e.target.value === '' ? undefined : e.target.valueAsNumber,
                  })
                }
              />
            </div>
          </div>
        </div>

        {/* Findings */}
        <div>
          <label htmlFor="findings" className="block text-sm font-medium text-surface-600 mb-1">
            Findings
          </label>
          <Textarea
            id="findings"
            value={formData.findings || ''}
            onChange={(e) => setFormData({ ...formData, findings: e.target.value })}
            rows={4}
            placeholder="Document any findings, issues, or concerns discovered during the assessment..."
          />
        </div>

        {/* Recommendations */}
        <div>
          <label
            htmlFor="recommendations"
            className="block text-sm font-medium text-surface-600 mb-1"
          >
            Recommendations
          </label>
          <Textarea
            id="recommendations"
            value={formData.recommendations || ''}
            onChange={(e) => setFormData({ ...formData, recommendations: e.target.value })}
            rows={4}
            placeholder="Provide recommendations for improvement or remediation..."
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3">
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save Assessment
        </Button>
      </div>
    </form>
  );
}

function AssessmentView({
  assessment,
  onEdit,
  onDelete,
}: {
  assessment: Assessment;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-surface-200 rounded-lg p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold text-surface-900 capitalize">
              {assessment.assessmentType.replace('_', ' ')}
            </h2>
            <p className="mt-1 text-surface-600">{assessment.vendor.name}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              aria-label="Edit assessment"
              onClick={onEdit}
              className="p-2 text-surface-600 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
            >
              <PencilIcon className="w-5 h-5" />
            </button>
            <button
              aria-label="Delete assessment"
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
              <dt className="text-sm font-medium text-surface-600 mb-1">Vendor</dt>
              <dd className="text-sm text-surface-900">{assessment.vendor.name}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-surface-600 mb-1">Type</dt>
              <dd className="text-sm text-surface-900 capitalize">
                {assessment.assessmentType.replace('_', ' ')}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-surface-600 mb-1">Status</dt>
              <dd>
                <span
                  className={`inline-flex px-2 py-1 text-xs font-medium rounded-full capitalize ${
                    assessment.status === 'completed'
                      ? 'bg-green-500/20 text-emerald-700'
                      : assessment.status === 'in_progress'
                        ? 'bg-blue-500/20 text-blue-600'
                        : assessment.status === 'pending'
                          ? 'bg-yellow-500/20 text-yellow-700'
                          : 'bg-surface-200 text-surface-600'
                  }`}
                >
                  {assessment.status.replace('_', ' ')}
                </span>
              </dd>
            </div>
            {assessment.assessor && (
              <div>
                <dt className="text-sm font-medium text-surface-600 mb-1">Assessor</dt>
                <dd className="text-sm text-surface-900">{assessment.assessor}</dd>
              </div>
            )}
          </div>
        </div>

        {/* Schedule */}
        <div>
          <h3 className="text-lg font-medium text-surface-900 mb-4">Schedule</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {assessment.dueDate && (
              <div>
                <dt className="text-sm font-medium text-surface-600 mb-1">Due Date</dt>
                <dd className="text-sm text-surface-900">{formatDateOnly(assessment.dueDate)}</dd>
              </div>
            )}
            {assessment.completedAt && (
              <div>
                <dt className="text-sm font-medium text-surface-600 mb-1">Completed</dt>
                <dd className="text-sm text-surface-900">
                  {formatDateOnly(assessment.completedAt)}
                </dd>
              </div>
            )}
          </div>
        </div>

        {/* Scores */}
        {(assessment.overallScore != null ||
          assessment.securityScore != null ||
          assessment.privacyScore != null ||
          assessment.complianceScore != null) && (
          <div>
            <h3 className="text-lg font-medium text-surface-900 mb-4">Assessment Scores</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {assessment.overallScore !== null && assessment.overallScore !== undefined && (
                <div>
                  <dt className="text-sm font-medium text-surface-600 mb-2">Overall Score</dt>
                  <dd className="flex items-center gap-3">
                    <span className="text-2xl font-bold text-surface-900">
                      {assessment.overallScore}
                    </span>
                    <div className="flex-1 h-3 bg-surface-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          assessment.overallScore >= 80
                            ? 'bg-green-500'
                            : assessment.overallScore >= 60
                              ? 'bg-yellow-500'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${assessment.overallScore}%` }}
                      />
                    </div>
                  </dd>
                </div>
              )}
              {assessment.securityScore !== null && assessment.securityScore !== undefined && (
                <div>
                  <dt className="text-sm font-medium text-surface-600 mb-2">Security Score</dt>
                  <dd className="flex items-center gap-3">
                    <span className="text-2xl font-bold text-surface-900">
                      {assessment.securityScore}
                    </span>
                    <div className="flex-1 h-3 bg-surface-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          assessment.securityScore >= 80
                            ? 'bg-green-500'
                            : assessment.securityScore >= 60
                              ? 'bg-yellow-500'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${assessment.securityScore}%` }}
                      />
                    </div>
                  </dd>
                </div>
              )}
              {assessment.privacyScore !== null && assessment.privacyScore !== undefined && (
                <div>
                  <dt className="text-sm font-medium text-surface-600 mb-2">Privacy Score</dt>
                  <dd className="flex items-center gap-3">
                    <span className="text-2xl font-bold text-surface-900">
                      {assessment.privacyScore}
                    </span>
                    <div className="flex-1 h-3 bg-surface-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          assessment.privacyScore >= 80
                            ? 'bg-green-500'
                            : assessment.privacyScore >= 60
                              ? 'bg-yellow-500'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${assessment.privacyScore}%` }}
                      />
                    </div>
                  </dd>
                </div>
              )}
              {assessment.complianceScore !== null && assessment.complianceScore !== undefined && (
                <div>
                  <dt className="text-sm font-medium text-surface-600 mb-2">Compliance Score</dt>
                  <dd className="flex items-center gap-3">
                    <span className="text-2xl font-bold text-surface-900">
                      {assessment.complianceScore}
                    </span>
                    <div className="flex-1 h-3 bg-surface-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          assessment.complianceScore >= 80
                            ? 'bg-green-500'
                            : assessment.complianceScore >= 60
                              ? 'bg-yellow-500'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${assessment.complianceScore}%` }}
                      />
                    </div>
                  </dd>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Findings */}
        {assessment.findings && (
          <div>
            <h3 className="text-lg font-medium text-surface-900 mb-4">Findings</h3>
            <div className="text-sm text-surface-700 whitespace-pre-wrap">
              {assessment.findings}
            </div>
          </div>
        )}

        {/* Recommendations */}
        {assessment.recommendations && (
          <div>
            <h3 className="text-lg font-medium text-surface-900 mb-4">Recommendations</h3>
            <div className="text-sm text-surface-700 whitespace-pre-wrap">
              {assessment.recommendations}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AssessmentDetail() {
  const navigate = useNavigate();
  const { id, record, editing, edit, save, cancel, remove, busy } =
    useTprmRecord<AssessmentRecord>('vendor-assessments');
  const assessment = record.data ? mapAssessment(record.data) : null;
  if (record.isError || (record.isSuccess && !assessment)) {
    return <LoadError name="assessment" back="/assessments" retry={record.refetch} />;
  }
  if (record.isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-surface-600">Loading assessment...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button
          aria-label="Back to assessments"
          onClick={() => navigate('/assessments')}
          className="p-2 text-surface-600 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-surface-900">
            {id === 'new' ? 'New Assessment' : 'Assessment Details'}
          </h1>
          {assessment && (
            <p className="mt-1 text-surface-600">
              {assessment.vendor.name} - {assessment.assessmentType.replace('_', ' ')}
            </p>
          )}
        </div>
      </div>

      {editing ? (
        <AssessmentForm
          key={id}
          assessment={assessment}
          busy={busy}
          onSave={(data) => save(toAssessmentPayload(data, record.data))}
          onCancel={cancel}
        />
      ) : assessment ? (
        <AssessmentView assessment={assessment} onEdit={edit} onDelete={remove} />
      ) : null}
    </div>
  );
}
