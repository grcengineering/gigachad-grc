import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { Button, Card, CardTitle, Input, Label, PageHeader, Tabs } from '@/components/ui';
import { Select, saveError } from '@/components/tprm/FormFields';

const endpoint = '/api/tprm-config';
const queryKey = ['tprm-config'];
const tierKeys = ['tier_1', 'tier_2', 'tier_3', 'tier_4'] as const;
const riskKeys = ['very_low', 'low', 'medium', 'high', 'critical'] as const;
const frequencies = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'semi_annual', label: 'Every six months' },
  { value: 'annual', label: 'Annually' },
  { value: 'biennial', label: 'Every two years' },
  { value: 'custom', label: 'Custom interval' },
];
const assessmentFlags = {
  requireDocumentUpload: 'Require document upload',
  autoCreateAssessmentOnNewVendor: 'Create an assessment for new vendors',
  enableAIAnalysis: 'Enable AI analysis',
  notifyOnOverdueReview: 'Notify on overdue reviews',
};
const contractFlags = {
  requireSecurityAddendum: 'Require security addendum',
  autoRenewNotification: 'Notify on auto-renewal',
};
const featureFlags = {
  enableSecurityScanning: 'Security scanning',
  enableRiskAssessmentWizard: 'Risk assessment wizard',
  enableSubdomainSpider: 'Subdomain discovery',
  enableVendorPortal: 'Vendor portal',
  enableContractManagement: 'Contract management',
  enableQuestionnaireAutomation: 'Questionnaire automation',
};

interface TPRMConfig {
  tierFrequencyMapping: Record<(typeof tierKeys)[number], string>;
  riskThresholds: Record<(typeof riskKeys)[number], number>;
  vendorCategories: { id: string; name: string; description?: string; color?: string }[];
  assessmentSettings: Partial<Record<keyof typeof assessmentFlags, boolean>> & {
    defaultAssessmentType?: string;
    overdueReminderDays?: number;
  };
  contractSettings: Partial<Record<keyof typeof contractFlags, boolean>> & {
    expirationWarningDays?: number[];
  };
  featureSettings: Partial<Record<keyof typeof featureFlags, boolean>>;
}

function readConfig(response: { data: TPRMConfig | { data: TPRMConfig } }): TPRMConfig {
  const config = 'data' in response.data ? response.data.data : response.data;
  if (
    !Array.isArray(config.vendorCategories) ||
    !config.tierFrequencyMapping ||
    !config.riskThresholds ||
    !config.assessmentSettings ||
    !config.contractSettings ||
    !config.featureSettings
  ) {
    throw new Error('Incomplete TPRM configuration');
  }
  return config;
}

export default function TPRMConfiguration() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Partial<TPRMConfig>>({});
  const [warningText, setWarningText] = useState<string>();
  const { data, isError, refetch } = useQuery({
    queryKey,
    queryFn: async () => readConfig(await api.get(endpoint)),
    refetchOnWindowFocus: false,
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<TPRMConfig>) =>
      readConfig(await api.put(endpoint, payload)),
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKey, saved);
      setDraft({});
      setWarningText(undefined);
    },
  });

  // The API replaces each supplied JSON section. Submit only edited sections,
  // retaining their siblings and leaving server-managed metadata out of PUT.
  const config = data && { ...data, ...draft };
  const changes = Object.fromEntries(
    Object.entries(draft).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(data?.[key as keyof TPRMConfig])
    )
  );
  const change = (patch: Partial<TPRMConfig>) => {
    saveMutation.reset();
    setDraft((previous) => ({ ...previous, ...patch }));
  };
  const error = validate(draft, warningText);

  return (
    <div className="space-y-6">
      <PageHeader
        title="TPRM Configuration"
        description="Manage vendor review schedules, risk thresholds and third-party risk settings."
        actions={
          <Button
            loading={saveMutation.isPending}
            disabled={!config || !Object.keys(changes).length || !!error || isError}
            onClick={() => saveMutation.mutate(changes)}
          >
            Save
          </Button>
        }
      />
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {saveMutation.isSuccess && <p role="status">TPRM configuration saved.</p>}
      {saveMutation.isError && (
        <p role="alert" className="text-red-700">
          {saveError(saveMutation.error, 'Could not save TPRM configuration. Try again.')}
        </p>
      )}
      {isError ? (
        <div role="alert">
          Couldn't load TPRM configuration. <Button onClick={() => refetch()}>Try again</Button>
        </div>
      ) : !config ? (
        <p role="status">Loading TPRM configuration…</p>
      ) : (
        <fieldset disabled={saveMutation.isPending} className="min-w-0">
          <Settings
            config={config}
            change={change}
            warningText={warningText}
            setWarningText={setWarningText}
          />
        </fieldset>
      )}
    </div>
  );
}

function validate(draft: Partial<TPRMConfig>, warningText?: string) {
  if (
    draft.tierFrequencyMapping &&
    tierKeys.some((key) => {
      const value = draft.tierFrequencyMapping?.[key];
      return !value || (value.startsWith('custom') && !/^custom_[1-9]\d*$/.test(value));
    })
  )
    return 'Enter a positive whole number of months for each custom review interval.';
  if (draft.riskThresholds) {
    const scores = riskKeys.map((key) => draft.riskThresholds![key]);
    if (
      scores.some(
        (score, i) =>
          !Number.isFinite(score) || score < 0 || score > 100 || (i > 0 && score <= scores[i - 1])
      )
    ) {
      return 'Risk thresholds must increase from very low to critical and stay within 0–100.';
    }
  }
  if (draft.vendorCategories?.some((category) => !category.name.trim()))
    return 'Category names cannot be blank.';
  const days = draft.assessmentSettings?.overdueReminderDays;
  if (days !== undefined && (!Number.isSafeInteger(days) || days < 0))
    return 'Overdue reminder days must be a non-negative whole number.';
  if (
    warningText !== undefined &&
    warningText
      .split(',')
      .some((part) => !/^\d+$/.test(part.trim()) || !Number.isSafeInteger(Number(part)))
  )
    return 'Enter contract warning days as comma-separated whole numbers.';
}

function Flags<K extends string>({
  labels,
  values,
  update,
}: {
  labels: Record<K, string>;
  values: Partial<Record<K, boolean>>;
  update: (key: K, value: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      {(Object.keys(labels) as K[]).map((key) => (
        <label key={key} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={values[key] ?? false}
            onChange={(event) => update(key, event.target.checked)}
          />
          {labels[key]}
        </label>
      ))}
    </div>
  );
}

function Settings({
  config,
  change,
  warningText,
  setWarningText,
}: {
  config: TPRMConfig;
  change: (patch: Partial<TPRMConfig>) => void;
  warningText?: string;
  setWarningText: (text: string) => void;
}) {
  const {
    tierFrequencyMapping,
    riskThresholds,
    vendorCategories,
    assessmentSettings,
    contractSettings,
    featureSettings,
  } = config;
  const reminderDays = assessmentSettings.overdueReminderDays;
  const tabs = [
    {
      label: 'Risk & reviews',
      content: (
        <Card density="comfy" className="space-y-4">
          <CardTitle>Review frequency</CardTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            {tierKeys.map((key, index) => {
              const frequency = tierFrequencyMapping[key];
              const custom = frequency?.startsWith('custom_');
              const setFrequency = (value: string) =>
                change({ tierFrequencyMapping: { ...tierFrequencyMapping, [key]: value } });
              return (
                <div key={key} className="space-y-2">
                  <Label htmlFor={key}>Tier {index + 1} review frequency</Label>
                  <Select
                    id={key}
                    value={custom ? 'custom' : frequency}
                    options={frequencies}
                    onChange={(value) => setFrequency(value === 'custom' ? 'custom_' : value)}
                  />
                  {custom && (
                    <Input
                      type="number"
                      min={1}
                      label={`Tier ${index + 1} interval in months`}
                      value={frequency.slice(7)}
                      onChange={(event) => setFrequency(`custom_${event.target.value}`)}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <CardTitle>Risk thresholds</CardTitle>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {riskKeys.map((key) => (
              <Input
                key={key}
                label={`${key[0].toUpperCase()}${key.slice(1).replace('_', ' ')} threshold`}
                type="number"
                min={0}
                max={100}
                value={Number.isFinite(riskThresholds[key]) ? riskThresholds[key] : ''}
                onChange={(event) =>
                  change({
                    riskThresholds: { ...riskThresholds, [key]: event.target.valueAsNumber },
                  })
                }
              />
            ))}
          </div>
        </Card>
      ),
    },
    {
      label: 'Vendor categories',
      content: (
        <Card density="comfy" className="space-y-4">
          <CardTitle>Category catalog</CardTitle>
          {vendorCategories.length === 0 && <p>No categories configured.</p>}
          {vendorCategories.map((category, index) => {
            const update = (patch: { name?: string; description?: string }) =>
              change({
                vendorCategories: vendorCategories.map((item, i) =>
                  i === index ? { ...item, ...patch } : item
                ),
              });
            return (
              <div key={category.id} className="grid gap-4 sm:grid-cols-2">
                <Input
                  label={`Category ${index + 1} name`}
                  value={category.name}
                  onChange={(event) => update({ name: event.target.value })}
                />
                <Input
                  label={`Category ${index + 1} description`}
                  value={category.description ?? ''}
                  onChange={(event) => update({ description: event.target.value })}
                />
              </div>
            );
          })}
        </Card>
      ),
    },
    {
      label: 'Assessments',
      content: (
        <Card density="comfy" className="space-y-4">
          <CardTitle>Assessment settings</CardTitle>
          <Flags<keyof typeof assessmentFlags>
            labels={assessmentFlags}
            values={assessmentSettings}
            update={(key, value) =>
              change({ assessmentSettings: { ...assessmentSettings, [key]: value } })
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Default assessment type"
              value={assessmentSettings.defaultAssessmentType ?? ''}
              onChange={(event) =>
                change({
                  assessmentSettings: {
                    ...assessmentSettings,
                    defaultAssessmentType: event.target.value,
                  },
                })
              }
            />
            <Input
              label="Overdue reminder days"
              type="number"
              min={0}
              value={Number.isFinite(reminderDays) ? reminderDays : ''}
              onChange={(event) =>
                change({
                  assessmentSettings: {
                    ...assessmentSettings,
                    overdueReminderDays: event.target.valueAsNumber,
                  },
                })
              }
            />
          </div>
        </Card>
      ),
    },
    {
      label: 'Contracts',
      content: (
        <Card density="comfy" className="space-y-4">
          <CardTitle>Contract settings</CardTitle>
          <Flags<keyof typeof contractFlags>
            labels={contractFlags}
            values={contractSettings}
            update={(key, value) =>
              change({ contractSettings: { ...contractSettings, [key]: value } })
            }
          />
          <Input
            label="Expiration warning days (comma-separated)"
            value={warningText ?? contractSettings.expirationWarningDays?.join(', ') ?? ''}
            onChange={(event) => {
              const text = event.target.value;
              setWarningText(text);
              change({
                contractSettings: {
                  ...contractSettings,
                  expirationWarningDays: text.split(',').map(Number),
                },
              });
            }}
          />
        </Card>
      ),
    },
    {
      label: 'Features',
      content: (
        <Card density="comfy" className="space-y-4">
          <CardTitle>Feature settings</CardTitle>
          <Flags
            labels={featureFlags}
            values={featureSettings}
            update={(key, value) =>
              change({ featureSettings: { ...featureSettings, [key]: value } })
            }
          />
        </Card>
      ),
    },
  ];
  return <Tabs className="overflow-x-auto whitespace-nowrap" tabs={tabs} />;
}
