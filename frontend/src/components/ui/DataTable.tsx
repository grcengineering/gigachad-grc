import { ReactNode, useState } from 'react';
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
  Row,
} from '@tanstack/react-table';
import { ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SkeletonRows } from './Skeleton';
import { EmptyState } from './EmptyState';
import { activateOnKey, isContainerClick } from './activation';

export type DataTableDensity = 'compact' | 'cozy' | 'comfy';

export type DataTableColumn<TData> = ColumnDef<TData, unknown> & {
  /** Mobile label. Unlabelled data columns are hidden; the actions column defaults to "Actions". */
  mobileLabel?: string;
  /** Hide this column on mobile entirely (default true if no mobileLabel). */
  hideOnMobile?: boolean;
};

export interface DataTableProps<TData> {
  data: TData[];
  columns: DataTableColumn<TData>[];
  loading?: boolean;
  density?: DataTableDensity;
  /** Click handler for a row (e.g., open drawer). */
  onRowClick?: (row: TData) => void;
  /** Function to derive a stable key from a row. Defaults to row index. */
  getRowId?: (row: TData, index: number) => string;
  /** Custom empty state. Defaults to a generic message. */
  emptyState?: ReactNode;
  /** Optional className for the outer wrapper. */
  className?: string;
  /** Skeleton row count when loading. */
  loadingRows?: number;
  /** Mobile breakpoint behavior: 'cards' switches to card-stack below md; 'scroll' keeps the table. */
  mobileBehavior?: 'cards' | 'scroll';
}

const densityRow: Record<DataTableDensity, string> = {
  compact: 'py-2',
  cozy: 'py-3',
  comfy: 'py-4',
};

const densityHead: Record<DataTableDensity, string> = {
  compact: 'py-2',
  cozy: 'py-2.5',
  comfy: 'py-3',
};

export function DataTable<TData>({
  data,
  columns,
  loading,
  density = 'cozy',
  onRowClick,
  getRowId,
  emptyState,
  className,
  loadingRows = 8,
  mobileBehavior = 'cards',
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: getRowId ? (row, index) => getRowId(row, index) : undefined,
  });

  if (loading) {
    return (
      <div
        className={cn(
          'rounded-lg border border-surface-200 bg-white p-4 dark:bg-surface-900 dark:border-surface-800',
          className
        )}
      >
        <SkeletonRows rows={loadingRows} />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div
        className={cn(
          'rounded-lg border border-surface-200 bg-white dark:bg-surface-900 dark:border-surface-800',
          className
        )}
      >
        {emptyState ?? <EmptyState title="No results" description="Try adjusting your filters." />}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'rounded-lg border border-surface-200 bg-white overflow-hidden dark:bg-surface-900 dark:border-surface-800',
        className
      )}
    >
      {/* Desktop table */}
      <div className={cn('overflow-x-auto', mobileBehavior === 'cards' && 'hidden md:block')}>
        <table className="w-full text-small">
          <thead className="bg-surface-50/40 dark:bg-surface-950/40">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-surface-200 dark:border-surface-800"
              >
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const label = flexRender(header.column.columnDef.header, header.getContext());
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className={cn(
                        'px-4 text-left text-xs font-medium text-surface-600 uppercase tracking-wider dark:text-surface-400',
                        densityHead[density],
                        canSort &&
                          'cursor-pointer select-none hover:text-surface-800 dark:hover:text-surface-200'
                      )}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          className="inline-flex w-full items-center gap-1 rounded text-left uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        >
                          {label}
                          <span
                            aria-hidden="true"
                            className="text-surface-500 dark:text-surface-400"
                          >
                            {sorted === 'asc' ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : sorted === 'desc' ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronsUpDown className="h-3 w-3" />
                            )}
                          </span>
                        </button>
                      ) : (
                        label
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={onRowClick ? activateOnKey : undefined}
                onClick={
                  onRowClick &&
                  ((event) => {
                    if (isContainerClick(event)) onRowClick(row.original);
                  })
                }
                className={cn(
                  'border-b border-surface-200/60 last:border-b-0 transition-colors dark:border-surface-800/60',
                  onRowClick &&
                    'cursor-pointer hover:bg-surface-100/50 dark:hover:bg-surface-800/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500'
                )}
              >
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={cn(
                      'px-4 text-surface-800 align-middle dark:text-surface-200',
                      densityRow[density]
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile card stack */}
      {mobileBehavior === 'cards' && (
        <div className="md:hidden divide-y divide-surface-200/60 dark:divide-surface-800/60">
          {table.getRowModel().rows.map((row) => (
            <MobileRow
              key={row.id}
              row={row}
              onClick={onRowClick ? () => onRowClick(row.original) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MobileRow<TData>({ row, onClick }: { row: Row<TData>; onClick?: () => void }) {
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? activateOnKey : undefined}
      onClick={
        onClick &&
        ((event) => {
          if (isContainerClick(event)) onClick();
        })
      }
      className={cn(
        'p-4 transition-colors',
        onClick &&
          'cursor-pointer hover:bg-surface-100/40 active:bg-surface-100/60 dark:hover:bg-surface-800/40 dark:active:bg-surface-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500'
      )}
    >
      <div className="space-y-2">
        {row.getVisibleCells().map((cell) => {
          const col = cell.column.columnDef as DataTableColumn<TData>;
          const label = col.mobileLabel ?? (cell.column.id === 'actions' ? 'Actions' : undefined);
          if (col.hideOnMobile ?? !label) return null;
          return (
            <div key={cell.id} className="flex items-start justify-between gap-3">
              {label && (
                <span className="text-xs font-medium text-surface-500 uppercase tracking-wider shrink-0 dark:text-surface-400">
                  {label}
                </span>
              )}
              <div
                className={cn(
                  'text-small text-surface-800 min-w-0 dark:text-surface-200',
                  label && 'text-right'
                )}
              >
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
