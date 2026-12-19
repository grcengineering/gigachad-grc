import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import api, { vendorsApi } from '@/lib/api';
import Vendors from './Vendors';
import VendorNew from './VendorNew';
import VendorDetail from './VendorDetail';
import ContractDetail from './ContractDetail';
import AssessmentDetail from './AssessmentDetail';
import TPRMConfiguration from './TPRMConfiguration';

function show(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/vendors" element={<Vendors />} />
          <Route path="/vendors/new" element={<VendorNew />} />
          <Route path="/vendors/:id" element={<VendorDetail />} />
          <Route path="/contracts/:id" element={<ContractDetail />} />
          <Route path="/assessments/:id" element={<AssessmentDetail />} />
          <Route path="/settings/tprm" element={<TPRMConfiguration />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

afterEach(() => vi.restoreAllMocks());

describe('TPRM configuration API contract', () => {
  const snapshot = {
    id: 'qa-config',
    organizationId: 'qa-org',
    updatedAt: '2026-12-18T00:00:00Z',
    tierFrequencyMapping: {
      tier_1: 'monthly',
      tier_2: 'semi_annual',
      tier_3: 'custom_18',
      tier_4: 'biennial',
    },
    riskThresholds: { very_low: 10, low: 30, medium: 55, high: 75, critical: 100 },
    vendorCategories: [
      { id: 'qa-cat', name: 'QA catalog', color: '#337788', description: 'Keep this' },
    ],
    assessmentSettings: {
      defaultAssessmentType: 'standard',
      enableAIAnalysis: false,
      overdueReminderDays: 14,
    },
    contractSettings: { expirationWarningDays: [60, 14], autoRenewNotification: false },
    featureSettings: { enableVendorPortal: false, enableContractManagement: true },
  };

  it('round-trips only changed sections with their original sibling values and no response metadata', async () => {
    let stored = structuredClone(snapshot);
    const get = vi
      .spyOn(api, 'get')
      .mockImplementation(async () => ({ data: structuredClone(stored) }));
    const put = vi.spyOn(api, 'put').mockImplementation(async (_path, payload) => {
      stored = { ...stored, ...structuredClone(payload as Partial<typeof snapshot>) };
      return { data: structuredClone(stored) };
    });
    const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
    const field = (name: string, value: string) =>
      fireEvent.change(screen.getByLabelText(name), { target: { value } });
    const first = show('/settings/tprm');
    expect(await screen.findByLabelText('Tier 3 interval in months')).toHaveValue(18);
    expect(get).toHaveBeenCalledWith('/api/tprm-config');
    expect(screen.queryByText(/Autotagging Rules|Assessment Templates/)).not.toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    field('Tier 1 review frequency', 'quarterly');
    field('Very low threshold', '0');
    tab('Vendor categories');
    field('Category 1 name', 'Updated catalog');
    tab('Assessments');
    field('Overdue reminder days', '0');
    tab('Contracts');
    field('Expiration warning days (comma-separated)', '45, 15, 3');
    fireEvent.click(save);
    expect(await screen.findByText('TPRM configuration saved.')).toBeVisible();
    expect(put).toHaveBeenCalledWith('/api/tprm-config', {
      tierFrequencyMapping: { ...snapshot.tierFrequencyMapping, tier_1: 'quarterly' },
      riskThresholds: { ...snapshot.riskThresholds, very_low: 0 },
      vendorCategories: [{ ...snapshot.vendorCategories[0], name: 'Updated catalog' }],
      assessmentSettings: { ...snapshot.assessmentSettings, overdueReminderDays: 0 },
      contractSettings: { ...snapshot.contractSettings, expirationWarningDays: [45, 15, 3] },
    });
    expect(save).toBeDisabled();
    first.unmount();
    show('/settings/tprm');
    expect(await screen.findByLabelText('Tier 1 review frequency')).toHaveValue('quarterly');
    expect(screen.getByLabelText('Very low threshold')).toHaveValue(0);
    tab('Contracts');
    expect(screen.getByLabelText(/Expiration warning days/)).toHaveValue('45, 15, 3');
    tab('Features');
    fireEvent.click(screen.getByLabelText('Vendor portal'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('TPRM configuration saved.')).toBeVisible();
    expect(put).toHaveBeenLastCalledWith('/api/tprm-config', {
      featureSettings: { enableContractManagement: true, enableVendorPortal: true },
    });
    expect(put).toHaveBeenCalledTimes(2);
  });

  it('blocks invalid edits even after switching tabs and preserves the draft on failed save', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: snapshot } });
    const put = vi.spyOn(api, 'put').mockRejectedValue(new Error('Offline'));
    show('/settings/tprm');
    const score = await screen.findByLabelText('Low threshold');
    const save = screen.getByRole('button', { name: 'Save' });
    fireEvent.change(score, { target: { value: '80' } });
    expect(save).toBeDisabled();
    fireEvent.change(score, { target: { value: '28' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Contracts' }));
    fireEvent.change(screen.getByLabelText(/Expiration warning days/), {
      target: { value: '30, ' },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Assessments' }));
    expect(save).toBeDisabled();
    expect(put).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Contracts' }));
    fireEvent.change(screen.getByLabelText(/Expiration warning days/), {
      target: { value: '30, 7' },
    });
    fireEvent.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
    expect(screen.getByLabelText(/Expiration warning days/)).toHaveValue('30, 7');
    expect(save).toBeEnabled();
  });
});

describe('TPRM failure recovery', () => {
  it('does not allow default configuration to overwrite an unavailable configuration', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('Offline'));
    show('/settings/tprm');
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load TPRM configuration");
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it.each([
    ['contracts', ['Contract Value']],
    ['assessments', ['Overall Score', 'Security Score', 'Privacy Score', 'Compliance Score']],
  ] as const)(
    'retains zeros while a required vendor is unavailable on %s',
    async (route, labels) => {
      vi.spyOn(vendorsApi, 'list').mockRejectedValue(new Error('Offline'));
      show(`/${route}/new`);
      expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load vendors");
      expect(screen.getByRole('combobox', { name: /Vendor/ })).toBeInvalid();
      for (const label of labels) {
        const field = screen.getByLabelText(new RegExp(label));
        fireEvent.change(field, { target: { value: '0' } });
        fireEvent.blur(field);
        expect(field).toHaveValue(0);
        fireEvent.change(field, { target: { value: '' } });
        expect(field).toHaveValue(null);
      }
    }
  );

  it('distinguishes a vendor list failure from an empty list and allows retry', async () => {
    const list = vi.spyOn(vendorsApi, 'list').mockRejectedValue(new Error('Offline'));
    show('/vendors');
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load vendors");
    expect(screen.queryByText('No vendors yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });

  it.each(['vendors', 'contracts', 'assessments'])(
    'recovers from a failed %s detail load',
    async (route) => {
      const read = vi.spyOn(api, 'get').mockRejectedValue(new Error('Offline'));
      show(`/${route}/qa-record`);
      expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load");
      expect(screen.getByRole('link', { name: 'Back to list' })).toHaveAttribute(
        'href',
        `/${route}`
      );
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    }
  );

  it('keeps a failed vendor draft, labels its dropdowns, and clears errors after correction', async () => {
    const create = vi.spyOn(vendorsApi, 'create').mockRejectedValue({
      response: { data: { message: ['Could not save draft.', 'Try again.'] } },
    });
    show('/vendors/new');
    const name = screen.getByLabelText(/Vendor Name/);
    const start = screen.getByLabelText('Contract Start');
    const submit = screen.getByRole('button', { name: 'Create Vendor' });
    fireEvent.change(name, { target: { value: 'QA draft' } });
    fireEvent.change(screen.getByLabelText('Criticality Tier'), { target: { value: 'tier_2' } });
    fireEvent.change(start, { target: { value: '2028-04-30' } });
    fireEvent.change(screen.getByLabelText('Contract End'), { target: { value: '2028-04-02' } });
    fireEvent.click(submit);
    expect(create).not.toHaveBeenCalled();
    expect(screen.getByText(/Contract end must be/)).toBeVisible();
    fireEvent.change(start, { target: { value: '2028-04-01' } });
    expect(screen.queryByText(/Contract end must be/)).not.toBeInTheDocument();
    fireEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save draft. Try again.');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'QA draft',
        tier: 'tier_2',
        category: 'software_vendor',
        contractStart: '2028-04-01',
        contractEnd: '2028-04-02',
      })
    );
    expect(name).toHaveValue('QA draft');
    fireEvent.change(name, { target: { value: 'QA corrected' } });
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
