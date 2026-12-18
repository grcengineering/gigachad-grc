import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import MyAuditRequests from './MyAuditRequests';

vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'employee', organizationId: 'org' } }),
}));

const item = {
  id: 'req-1',
  requestNumber: 'REQ-001',
  title: 'Access review',
  status: 'in_progress',
  dueDate: null,
};

function showPage(path = '/my/audit-requests') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/my/audit-requests/:id?" element={<MyAuditRequests />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('My audit requests', () => {
  it('preserves workspace selection and only links to the employee projection', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { items: [item], nextCursor: 'next' } })
      .mockResolvedValueOnce({ data: { ...item, description: 'Confirm group access' } });
    showPage('/my/audit-requests?workspace=ws-1&assignedTo=other');
    const link = await screen.findByRole('link', { name: item.title });
    expect(api.get).toHaveBeenCalledWith(
      '/api/audit-requests/self',
      expect.objectContaining({
        headers: { 'X-Workspace-Id': 'ws-1' },
        params: {},
      })
    );
    expect(screen.getByText('Next requests')).toHaveAttribute(
      'href',
      '/my/audit-requests?workspace=ws-1&cursor=next'
    );
    fireEvent.click(link);
    expect(await screen.findByText('Confirm group access')).toBeInTheDocument();
    expect(api.get).toHaveBeenLastCalledWith(
      '/api/audit-requests/self/req-1',
      expect.objectContaining({ headers: { 'X-Workspace-Id': 'ws-1' } })
    );
    expect(screen.getByText('No due date')).toBeInTheDocument();
  });

  it('does not represent an access failure as an empty assignment list', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('Access denied'));
    showPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load');
    expect(screen.queryByText(/No audit requests/)).not.toBeInTheDocument();
  });

  it('shows the empty state only for a successful empty response', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: { items: [], nextCursor: null } });
    showPage();
    expect(await screen.findByText('No audit requests assigned to you')).toBeInTheDocument();
  });
});
