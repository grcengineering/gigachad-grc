import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TasksPanel from './TasksPanel';

const tasksApi = vi.hoisted(() => ({ list: vi.fn(), update: vi.fn(), create: vi.fn() }));
vi.mock('@/lib/api', () => ({
  tasksApi,
  usersApi: { list: async () => ({ data: { users: [] } }) },
}));

const initial = {
  id: 'task-1',
  title: 'Draft brief',
  description: 'Initial notes',
  priority: 'medium',
  status: 'open',
  dueDate: '2028-02-29T00:00:00.000Z',
};

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TasksPanel entityType="control" entityId="implementation-1" />
    </QueryClientProvider>
  );
}

describe('Task editor', () => {
  beforeEach(() => {
    const record = { ...initial };
    tasksApi.list.mockImplementation(async () => ({ data: [{ ...record }] }));
    tasksApi.update.mockImplementation(async (id, changes) => {
      if (id !== record.id) throw new Error('Unknown task');
      Object.assign(record, changes);
      return { data: { ...record } };
    });
  });

  it('discards canceled title and date, then saves only the later draft across remount', async () => {
    const user = userEvent.setup();
    const view = mount();
    await user.click(await screen.findByText(initial.title));
    await user.type(screen.getByLabelText('Task title'), ' abandoned');
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2029-01-01' } });
    await user.click(screen.getByText('Cancel'));
    expect(tasksApi.update).not.toHaveBeenCalled();
    await user.click(screen.getByText(initial.title));
    expect(screen.getByLabelText('Task title')).toHaveValue(initial.title);
    expect(screen.getByLabelText('Due date')).toHaveValue('2028-02-29');
    await user.type(screen.getByLabelText('Task description'), ' edited');
    await user.click(screen.getByText('Save'));
    expect(await screen.findByText('Initial notes edited')).toBeVisible();
    view.unmount();
    mount();
    expect(await screen.findByText(initial.title)).toBeVisible();
    expect(screen.getByText('Initial notes edited')).toBeVisible();
    expect(tasksApi.update).toHaveBeenCalledWith(
      initial.id,
      expect.objectContaining({
        title: initial.title,
        dueDate: '2028-02-29',
      })
    );
  });

  it('blocks empty and whitespace-only edits and trims a corrected title', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByText(initial.title));
    const title = screen.getByLabelText('Task title');
    await user.clear(title);
    expect(screen.getByText('Save')).toBeDisabled();
    await user.type(title, '   ');
    expect(title).toBeInvalid();
    await user.click(screen.getByText('Save'));
    expect(tasksApi.update).not.toHaveBeenCalled();
    await user.type(title, 'New brief   ');
    await user.click(screen.getByText('Save'));
    expect(await screen.findByText('New brief')).toBeVisible();
  });

  it('discards a canceled creation and blocks a blank new title', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByText('Add Task'));
    await user.type(screen.getByLabelText('Task title'), 'Draft');
    await user.click(screen.getByText('Cancel'));
    await user.click(screen.getByText('Add Task'));
    const title = screen.getByLabelText('Task title');
    expect(title).toHaveValue('');
    await user.type(title, '   ');
    expect(screen.getByText('Create Task')).toBeDisabled();
    expect(tasksApi.create).not.toHaveBeenCalled();
  });

  it('renders the same calendar day as the date editor and does not flag today as overdue', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2028, 1, 29, 20));
      mount();
      await screen.findByText(initial.title);
      expect(screen.getByText(new Date(2028, 1, 29, 12).toLocaleDateString())).toBeVisible();
      expect(screen.queryByText(/Overdue/)).toBeNull();
      fireEvent.click(screen.getByText(initial.title));
      expect(screen.getByLabelText('Due date')).toHaveValue('2028-02-29');
      vi.setSystemTime(new Date(2028, 2, 1, 1));
      fireEvent.click(screen.getByText('Cancel'));
      expect(screen.getByText(/Overdue/)).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows retry after a failed list request without presenting an empty list', async () => {
    tasksApi.list.mockRejectedValueOnce(new Error('Offline'));
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load tasks');
    expect(screen.queryByText(/No tasks yet/)).toBeNull();
    await userEvent.click(screen.getByText('Try again'));
    await waitFor(() => expect(screen.getByText(initial.title)).toBeVisible());
  });
});
