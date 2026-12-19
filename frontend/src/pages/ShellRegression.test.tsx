import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { useCommandPalette } from '@/components/CommandPalette';
import { useKeyboardShortcuts } from '@/components/KeyboardShortcuts';
import api, { dashboardApi } from '@/lib/api';
import Dashboard from './Dashboard';
import CustomDashboards from './CustomDashboards';
import HelpArticle from './HelpArticle';
import HelpCenter from './HelpCenter';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/api', () => {
  const unavailable = () => vi.fn().mockRejectedValue(new Error('Offline'));
  return {
    default: { get: unavailable() },
    dashboardApi: { getSummary: unavailable(), getComplianceTrend: unavailable() },
    frameworksApi: { list: unavailable() },
    policiesApi: { getStats: unavailable() },
  };
});

function showPage(page: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>{page}</QueryClientProvider>
    </MemoryRouter>
  );
}

describe('shell regressions', () => {
  it('retains working dashboard links and never reports a failed read as all caught up', async () => {
    showPage(<Dashboard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load dashboard data');
    expect(screen.queryByText("You're all caught up")).not.toBeInTheDocument();
    expect(screen.queryByText('No controls yet')).not.toBeInTheDocument();
    expect(screen.queryByText('No frameworks')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Compliance Score/ })).toHaveTextContent('Unavailable');
    expect(screen.getByRole('link', { name: /Policies Published/ })).toHaveAttribute(
      'href',
      '/policies'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(dashboardApi.getSummary).toHaveBeenCalledTimes(2));
  });

  it('offers a retry instead of an empty saved-dashboard list when offline', async () => {
    showPage(<CustomDashboards />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Dashboards unavailable');
    expect(screen.queryByText('No dashboards yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  });

  it('reserves global shortcuts for the owner of the active modal', () => {
    const modal = render(<div role="dialog" aria-modal="true" />);
    const palette = renderHook(useCommandPalette);
    const shortcuts = renderHook(useKeyboardShortcuts);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(window, { key: '?' });
    expect(palette.result.current.open).toBe(false);
    expect(shortcuts.result.current.open).toBe(false);
    modal.unmount();
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(palette.result.current.open).toBe(true);
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(palette.result.current.open).toBe(false);
    fireEvent.keyDown(window, { key: '?' });
    expect(shortcuts.result.current.open).toBe(true);
  });

  it('keeps category names out of the link list and returns to filtered Help', async () => {
    render(
      <MemoryRouter initialEntries={['/help?search=Awareness+Training']}>
        <Breadcrumbs />
        <Routes>
          <Route path="/help" element={<HelpCenter />} />
          <Route path="/help/:category/:article" element={<HelpArticle />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('link', { name: 'Awareness Training' }));
    expect(await screen.findByText('Training Programs')).toBeInTheDocument();
    const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(crumbs.getByText(/employee compliance/i)).toBeInTheDocument();
    expect(crumbs.queryByRole('link', { name: /employee compliance/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Back to Help Center' }));
    expect(screen.getByRole('textbox', { name: 'Search help' })).toHaveValue('Awareness Training');
  });
});
