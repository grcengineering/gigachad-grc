import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Card, DataTable, Select, StatCard, Tabs, Textarea } from './index';

it('keeps prefilled text outside the textarea label and focuses the right field', async () => {
  const user = userEvent.setup();
  render(
    <>
      <Textarea label="Task description" defaultValue="First review" />
      <Textarea label="Other notes" id="extra-notes" defaultValue="Other" />
    </>
  );
  const description = screen.getByRole('textbox', { name: 'Task description' });
  expect(description).toHaveValue('First review');
  await user.click(screen.getByText('Task description', { selector: 'label' }));
  expect(description).toHaveFocus();
  await user.click(screen.getByText('Other notes', { selector: 'label' }));
  expect(screen.getByLabelText('Other notes')).toHaveAttribute('id', 'extra-notes');
  expect(screen.getByLabelText('Other notes')).toHaveFocus();
});

describe('Clickable cards', () => {
  it('only adds a tab stop for an action, and activates metrics by Enter and Space', async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    render(
      <>
        <Card interactive>Static</Card>
        <StatCard label="Controls" value={14} onClick={open} />
      </>
    );
    await user.tab();
    expect(screen.getByRole('button', { name: /Controls/ })).toHaveFocus();
    await user.keyboard('{Enter} ');
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('does not trigger a card action from a nested control', async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    const download = vi.fn();
    render(
      <Card onClick={open}>
        <button onClick={download}>Download</button>
      </Card>
    );
    await user.click(screen.getByText('Download'));
    await user.keyboard('{Enter}');
    expect(download).toHaveBeenCalledTimes(2);
    expect(open).not.toHaveBeenCalled();
  });
});

describe('DataTable interactions', () => {
  const data = [
    { name: 'Zulu', note: 'A' },
    { name: 'Alpha', note: 'B' },
  ];
  const columns = [
    { accessorKey: 'name', header: 'Name', mobileLabel: 'Item' },
    { accessorKey: 'note', header: 'Note', enableSorting: false },
  ];

  it('sorts and opens the correct sorted row by keyboard without losing row semantics', async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    render(<DataTable data={data} columns={columns} onRowClick={open} mobileBehavior="scroll" />);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Name' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute(
      'aria-sort',
      'ascending'
    );
    await user.tab();
    expect(screen.getAllByRole('row')[1]).toHaveFocus();
    await user.keyboard(' ');
    expect(open).toHaveBeenCalledWith(data[1]);
  });

  it('uses mobile visibility defaults, keeps action buttons separate, and opens by Enter', async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    const remove = vi.fn();
    render(
      <DataTable
        data={data}
        columns={[
          ...columns,
          { id: 'hidden', mobileLabel: 'Hidden', hideOnMobile: true, cell: () => 'Hidden detail' },
          { id: 'extra', hideOnMobile: false, cell: () => 'Visible detail' },
          { id: 'actions', cell: () => <button onClick={remove}>Remove</button> },
        ]}
        onRowClick={open}
      />
    );
    const card = screen.getByRole('button', { name: /Item Zulu/ });
    expect(within(card).queryByText('A')).toBeNull();
    expect(within(card).queryByText('Hidden detail')).toBeNull();
    expect(within(card).getByText('Visible detail')).toBeVisible();
    await user.click(within(card).getByText('Remove'));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    card.focus();
    await user.keyboard('{Enter}');
    expect(open).toHaveBeenCalledWith(data[0]);
  });
});

describe('Tabs', () => {
  const tabs = [
    { label: 'Summary', content: 'Overview' },
    { label: 'Unavailable', content: 'Hidden', disabled: true },
    { label: 'Details', content: 'Records' },
  ];

  it('skips disabled tabs, reports original indexes and wraps in both directions', async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    render(<Tabs tabs={tabs} onChange={change} />);
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Records');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Overview');
    await user.keyboard('{ArrowLeft}{Home}{End}');
    await user.click(screen.getByText('Unavailable'));
    expect(change.mock.calls).toEqual([[2], [0], [2], [0], [2]]);
  });

  it('never renders a disabled panel, including when all tabs are disabled', () => {
    const { rerender } = render(<Tabs tabs={tabs} defaultIndex={1} />);
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Records');
    rerender(<Tabs tabs={tabs.map((tab) => ({ ...tab, disabled: true }))} />);
    expect(screen.queryByRole('tabpanel')).toBeNull();
  });
});

describe('Select', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta', description: 'Second' },
  ];
  function Picker({ searchable }: { searchable: boolean }) {
    const [value, setValue] = useState('');
    return (
      <Select
        label="Team"
        value={value}
        options={options}
        onChange={setValue}
        searchable={searchable}
        clearable
      />
    );
  }

  it.each([false, true])(
    'selects from a labelled menu and closes on choice (searchable=%s)',
    async (searchable) => {
      const user = userEvent.setup();
      render(<Picker searchable={searchable} />);
      const trigger = screen.getByLabelText('Team');
      if (searchable) await user.type(trigger, 'Second');
      else await user.click(trigger);
      await user.click(await screen.findByText('Beta'));
      // Headless UI returns focus and closes Combobox on the next animation frame.
      await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));
      expect(screen.queryByRole('listbox')).toBeNull();
      if (searchable) expect(trigger).toHaveValue('Beta');
      else expect(trigger).toHaveTextContent('Beta');
      await user.click(screen.getByRole('button', { name: 'Clear selection' }));
      expect(screen.queryByLabelText('Clear selection')).toBeNull();
    }
  );

  it.each([false, true])('supports a programmatic name and hint (searchable=%s)', (searchable) => {
    render(
      <>
        <span id="team-name">Team name</span>
        <span id="team-hint">Choose a team</span>
        <Select
          aria-labelledby="team-name"
          aria-describedby="team-hint"
          value="a"
          onChange={vi.fn()}
          options={options}
          searchable={searchable}
        />
      </>
    );
    const trigger = screen.getByRole(searchable ? 'combobox' : 'button');
    expect(trigger).toHaveAccessibleName('Team name');
    expect(trigger).toHaveAccessibleDescription('Choose a team');
  });

  it.each([false, true])(
    'honors an external label and disabled state (searchable=%s)',
    async (searchable) => {
      const change = vi.fn();
      render(
        <>
          <label htmlFor="tier">Tier</label>
          <Select
            id="tier"
            value="a"
            onChange={change}
            options={options}
            searchable={searchable}
            clearable
            disabled
          />
        </>
      );
      const trigger = screen.getByLabelText('Tier');
      expect(trigger).toHaveAccessibleName('Tier');
      expect(trigger).toBeDisabled();
      expect(screen.queryByLabelText('Clear selection')).toBeNull();
      await userEvent.click(trigger);
      expect(change).not.toHaveBeenCalled();
    }
  );
});
