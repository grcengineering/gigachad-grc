import { AxiosError } from 'axios';
import toast from 'react-hot-toast';
import { describe, expect, it, vi } from 'vitest';
import { categoryLabel, notifyRiskError, riskStatusParams } from './riskUi';

describe('risk register presentation', () => {
  it('keeps intake, open and treatment filters distinct', () => {
    expect(riskStatusParams('')).toEqual({});
    expect(riskStatusParams('risk_identified')).toEqual({ status: 'risk_identified' });
    expect(riskStatusParams('open')).toEqual({ isOpen: 'true' });
    for (const treatment of ['in_treatment', 'mitigated', 'mitigated_this_month']) {
      expect(riskStatusParams(treatment)).toEqual({ treatment });
    }
  });

  it('shows readable category names without discarding unfamiliar values', () => {
    expect(categoryLabel('third_party')).toBe('Third Party');
    expect(categoryLabel('process_compliance')).toBe('Process & Compliance');
    expect(categoryLabel('technical')).toBe('Technical');
    expect(categoryLabel('legacy')).toBe('legacy');
  });

  it('tells the user that a denied write was not saved', () => {
    const notice = vi.spyOn(toast, 'error');
    try {
      const denied = Object.assign(new AxiosError('Forbidden'), { response: { status: 403 } });
      notifyRiskError(denied);
      expect(notice).toHaveBeenCalledWith(expect.stringMatching(/not saved.*permission/i));
    } finally {
      notice.mockRestore();
      toast.remove();
    }
  });
});
