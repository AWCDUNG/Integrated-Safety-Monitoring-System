// src/components/ui/DataTable.jsx
// Bảng dữ liệu chuẩn công nghiệp dùng TanStack Table v9 (Sắp xếp đa cột + Phân trang + Empty state)
import { useTable, flexRender } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { DATA_TABLE_FEATURES } from '@/lib/tableFeatures';

const PAGE_SIZES = [10, 25, 50];

export default function DataTable({
  data = [],
  columns = [],
  defaultSorting = [],
  defaultPageSize = 10,
  emptyState = null,
  emptyText = 'Không có dữ liệu phù hợp.',
  getRowClassName,
  getRowId,
}) {
  const table = useTable({
    features: DATA_TABLE_FEATURES,
    data,
    columns,
    getRowId,
    initialState: {
      sorting: defaultSorting,
      pagination: {
        pageIndex: 0,
        pageSize: defaultPageSize,
      },
    },
  });

  const rows = table.getRowModel().rows;
  const totalCount = data.length;
  const pageCount = Math.max(1, table.getPageCount());
  const { pageIndex, pageSize } = table.state.pagination;
  const startItem = totalCount === 0 ? 0 : pageIndex * pageSize + 1;
  const endItem = Math.min(totalCount, (pageIndex + 1) * pageSize);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-slate-200 bg-slate-50/70">
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      className={`text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-4 py-3 select-none whitespace-nowrap ${
                        canSort ? 'cursor-pointer hover:text-slate-900 transition-colors' : ''
                      }`}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                        {canSort && (
                          <span className="text-slate-400">
                            {sorted === 'asc' ? (
                              <ArrowUp className="size-3.5 text-blue-600 dark:text-blue-400" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="size-3.5 text-blue-600 dark:text-blue-400" />
                            ) : (
                              <ArrowUpDown className="size-3 opacity-55" />
                            )}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length > 0 ? (
              rows.map((row) => {
                const extraCls = getRowClassName ? getRowClassName(row.original) : '';
                return (
                  <tr
                    key={row.id}
                    className={`hover:bg-slate-50/80 transition-colors ${extraCls}`}
                  >
                    {row.getAllCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3.5 align-middle">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={Math.max(1, columns.length)} className="px-4 py-12 text-center text-sm text-slate-400">
                  {emptyState || emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span>
              Hiển thị <strong className="font-mono text-slate-800">{startItem}–{endItem}</strong> /{' '}
              <strong className="font-mono text-slate-800">{totalCount}</strong> bản ghi
            </span>
            <select
              aria-label="Số dòng mỗi trang"
              value={pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n} / trang
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronLeft className="size-3.5" /> Trước
            </button>
            <span className="px-2 font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {pageIndex + 1} / {pageCount}
            </span>
            <button
              type="button"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              Sau <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
