import { useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { ArrowUpDown, Columns3 } from 'lucide-react';
import { LoadingSkeleton } from './FeedbackStates.jsx';

export function DataTable({
  data = [],
  columns = [],
  isLoading = false,
  emptyState = null,
  sortBy = '',
  sortOrder = 'desc',
  onSortChange = null,
  enableColumnVisibility = true,
  onRowClick = null,
}) {
  const [columnVisibility, setColumnVisibility] = useState({});
  const [showColMenu, setShowColMenu] = useState(false);

  const table = useReactTable({
    data,
    columns,
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
  });

  if (isLoading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (!data || data.length === 0) {
    return emptyState || null;
  }

  return (
    <div className="bg-surface border border-line rounded-[8px] overflow-hidden">
      {enableColumnVisibility && (
        <div className="flex justify-end px-4 py-2 border-b border-line bg-surface-secondary relative">
          <button
            type="button"
            onClick={() => setShowColMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[13px] font-normal text-ink-secondary hover:text-ink-primary px-2.5 py-1 rounded-[4px] hover:bg-surface-hover transition-colors"
          >
            <Columns3 className="w-4 h-4" strokeWidth={1.75} />
            Columns
          </button>
          {showColMenu && (
            <div className="absolute right-4 top-10 z-20 w-56 bg-surface border border-line rounded-[8px] shadow-lg p-2 space-y-1">
              {table.getAllLeafColumns().map((col) => {
                if (!col.getCanHide()) return null;
                return (
                  <label
                    key={col.id}
                    className="flex items-center gap-2 px-2 py-1.5 text-[13px] text-ink-primary hover:bg-surface-hover rounded-[4px] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={col.getIsVisible()}
                      onChange={col.getToggleVisibilityHandler()}
                      className="rounded border-line-strong"
                    />
                    <span>{typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line bg-surface-secondary">
                {hg.headers.map((header) => {
                  const sortKey = header.column.columnDef.meta?.sortKey;
                  return (
                    <th
                      key={header.id}
                      className="px-4 py-3 text-[13px] font-bold text-ink-secondary whitespace-nowrap leading-[1.4]"
                    >
                      {sortKey && onSortChange ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSortChange(
                              sortKey,
                              sortBy === sortKey && sortOrder === 'desc' ? 'asc' : 'desc'
                            )
                          }
                          className="inline-flex items-center gap-1.5 hover:text-ink-primary transition-colors"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="w-3.5 h-3.5 opacity-60" strokeWidth={1.75} />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-divider">
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                className={
                  onRowClick
                    ? 'hover:bg-surface-hover transition-colors duration-[150ms] ease-swiss-out cursor-pointer min-h-[52px]'
                    : 'hover:bg-surface-hover/60 transition-colors duration-[150ms] ease-swiss-out min-h-[52px]'
                }
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-3.5 text-[14px] text-ink-primary align-middle leading-[1.5]">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
