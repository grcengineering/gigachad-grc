import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationSettings from '@/pages/NotificationSettings';
import NotificationBell from './NotificationBell';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  getUnreadCount: vi.fn(),
  markOneAsRead: vi.fn(),
  getPreferences: vi.fn(),
  updatePreferences: vi.fn(),
}));
vi.mock('@/lib/api', () => ({ notificationsApi: api }));

const notice = {
  id: 'notice-1',
  entityId: 'item-1',
  title: 'Review due',
  message: 'Please check this record.',
  severity: 'info',
  isRead: false,
  createdAt: '2026-12-18T12:00:00Z',
};
const empty = { data: { notifications: [], unreadCount: 0 } };

function Location() {
  const { pathname, search } = useLocation();
  return <div data-testid="current-path">{pathname + search}</div>;
}

function mount(history = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[history ? '/settings/notifications' : '/dashboard']}>
        {history ? <NotificationSettings /> : <NotificationBell />}
        <Location />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return userEvent.setup();
}

beforeEach(() => {
  vi.resetAllMocks();
  api.getUnreadCount.mockResolvedValue({ data: { count: 1 } });
  api.list.mockResolvedValue(empty);
});

describe('Notification destinations', () => {
  it.each([
    ['control', {}, '/controls/item-1'],
    ['control', { controlId: 'parent-1' }, '/controls/parent-1'],
    ['evidence', {}, '/evidence/item-1'],
    ['policy', {}, '/policies/item-1'],
    ['task', { controlId: 'parent-1' }, '/controls/parent-1'],
    ['task', {}, '/settings/notifications'],
    ['requirement', { frameworkId: 'frame-1' }, '/frameworks/frame-1?requirement=item-1'],
    ['risk_workflow_task', { riskId: 'risk-1' }, '/risks/risk-1'],
  ] as const)('opens %s at %s → %s and marks it read once', async (entityType, metadata, route) => {
    api.list.mockResolvedValue({ data: { notifications: [{ ...notice, entityType, metadata }] } });
    const user = mount();
    const toggle = screen.getByRole('button', { name: 'Notifications' });
    await user.click(toggle);
    const link = await screen.findByRole('link', { name: /Review due/ });
    expect(link).toHaveAttribute('href', route);
    expect(link.querySelector('button')).toBeNull();
    await user.click(link);
    expect(screen.getByTestId('current-path').textContent).toBe(route);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(api.markOneAsRead).toHaveBeenCalledExactlyOnceWith(notice.id);
  });

  it('opens the same detail from history and does not re-mark a read item', async () => {
    api.list.mockResolvedValue({
      data: { notifications: [{ ...notice, entityType: 'policy', isRead: true }] },
    });
    const user = mount(true);
    await user.click(await screen.findByRole('link', { name: notice.title }));
    expect(screen.getByTestId('current-path').textContent).toBe('/policies/item-1');
    expect(api.markOneAsRead).not.toHaveBeenCalled();
  });

  it('refreshes the list after marking read without following the row link', async () => {
    const item = { ...notice, entityType: 'policy' };
    api.list.mockImplementation(async () => ({ data: { notifications: [{ ...item }] } }));
    api.markOneAsRead.mockImplementation(async (id) => {
      if (id === item.id) item.isRead = true;
    });
    const user = mount();
    const toggle = screen.getByRole('button', { name: 'Notifications' });
    await user.click(toggle);
    await user.click(await screen.findByTitle('Mark as read'));
    await waitFor(() => expect(screen.queryByTitle('Mark as read')).toBeNull());
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('current-path').textContent).toBe('/dashboard');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(toggle).toHaveFocus();
  });
});

describe('Notification failures', () => {
  it.each([false, true])(
    'distinguishes request failure from successful empty response (history=%s)',
    async (history) => {
      api.list.mockRejectedValueOnce(new Error('Offline'));
      const user = mount(history);
      if (!history) await user.click(screen.getByRole('button', { name: 'Notifications' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not load notifications');
      expect(screen.queryByText(/No notifications/)).toBeNull();
      await user.click(screen.getByText('Try again'));
      expect(await screen.findByText(/No notifications/)).toBeVisible();
      expect(screen.queryByRole('alert')).toBeNull();
    }
  );

  it('retries the unread filter after an invalid response', async () => {
    const user = mount(true);
    await screen.findByText('No notifications');
    api.list.mockResolvedValueOnce({ data: {} });
    await user.click(screen.getByText('Unread'));
    await screen.findByRole('alert');
    expect(screen.queryByText(/caught up/)).toBeNull();
    await user.click(screen.getByText('Try again'));
    expect(await screen.findByText(/caught up/)).toBeVisible();
    expect(api.list).toHaveBeenLastCalledWith({ limit: 50, unreadOnly: true });
  });

  it('keeps preference edits after save failure and supports retry', async () => {
    const pref = {
      notificationType: 'task_assigned',
      typeName: 'Task assigned',
      category: 'Tasks',
      inApp: false,
      email: false,
    };
    api.getPreferences
      .mockRejectedValueOnce(new Error('Offline'))
      .mockImplementation(async () => ({ data: [{ ...pref }] }));
    api.updatePreferences
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockImplementation(async ([next]) => Object.assign(pref, next));
    const user = mount(true);
    await user.click(screen.getByText('Settings'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load notification preferences'
    );
    await user.click(screen.getByText('Try again'));
    const toggle = await screen.findByRole('checkbox', { name: 'Task assigned in-app' });
    await user.click(toggle);
    await user.click(screen.getByText('Save Changes'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
    expect(toggle).toBeChecked();
    await user.click(screen.getByText('Save Changes'));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(pref.inApp).toBe(true);
    expect(pref.email).toBe(false);
  });
});
