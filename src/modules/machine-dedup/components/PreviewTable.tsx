import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Eye,
  Search,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ColumnInfo, ProcessedRow, ProcessedRowStatus, ProcessingResult } from '../types'

type FilterTab = 'all' | ProcessedRowStatus
type ColumnViewMode = 'focused' | 'full'

interface PreviewTableProps {
  result: ProcessingResult
}

const numberFmt = new Intl.NumberFormat('vi-VN')

function pickFocusedColumnIndices(
  columns: ColumnInfo[],
  targetColIndex: number,
  compareColIndex: number,
): number[] {
  const chosen: number[] = []
  const add = (idx: number) => {
    if (idx >= 0 && idx < columns.length && !chosen.includes(idx)) {
      chosen.push(idx)
    }
  }

  // Always show target and compare columns side-by-side first!
  add(targetColIndex)
  add(compareColIndex)

  // Add useful context columns if present in the report
  const priorityMatchers = [
    /lenh san xuat|lệnh sản xuất/i,
    /khach hang|khách hàng/i,
    /ten sp|tên sp|san pham/i,
    /so luong loi|số lượng lỗi/i,
    /nguyen nhan loi|nguyên nhân lỗi/i,
    /ngay san xuat|ngày sản xuất/i,
  ]

  for (const matcher of priorityMatchers) {
    const found = columns.find(
      (col) => !chosen.includes(col.index) && matcher.test(col.header),
    )
    if (found) add(found.index)
  }

  // If table has different headers, fill up to 7 columns so preview is informative
  for (const col of columns) {
    if (chosen.length >= Math.min(7, columns.length)) break
    add(col.index)
  }

  return chosen
}

export function PreviewTable({ result }: PreviewTableProps) {
  const [filterTab, setFilterTab] = useState<FilterTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<ColumnViewMode>('focused')
  const [pageSize, setPageSize] = useState(50)
  const [currentPage, setCurrentPage] = useState(1)

  const { config, columns, rows, summary } = result

  const visibleColumnIndices = useMemo(() => {
    if (viewMode === 'full' || columns.length <= 8) {
      return columns.map((c) => c.index)
    }
    return pickFocusedColumnIndices(columns, config.targetColIndex, config.compareColIndex)
  }, [columns, config.compareColIndex, config.targetColIndex, viewMode])

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('vi-VN')
    return rows.filter((row) => {
      if (filterTab !== 'all' && row.status !== filterTab) return false
      if (!q) return true
      if (String(row.rowNumber).includes(q)) return true
      if (row.originalTargetValue.toLocaleLowerCase('vi-VN').includes(q)) return true
      for (const val of row.displayValues) {
        if (val && val.toLocaleLowerCase('vi-VN').includes(q)) return true
      }
      return false
    })
  }, [rows, filterTab, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize))

  const handleFilterChange = (nextTab: FilterTab) => {
    setFilterTab(nextTab)
    setCurrentPage(1)
  }

  const handleSearchChange = (nextQuery: string) => {
    setSearchQuery(nextQuery)
    setCurrentPage(1)
  }

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize)
    setCurrentPage(1)
  }

  const clampedPage = Math.min(currentPage, totalPages)
  const startIndex = (clampedPage - 1) * pageSize
  const pageRows = filteredRows.slice(startIndex, startIndex + pageSize)

  const renderStatusBadge = (row: ProcessedRow) => {
    if (row.status === 'cleared') {
      return (
        <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200/80">
          Đã xóa trùng
        </span>
      )
    }
    if (row.status === 'kept') {
      return (
        <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
          Giữ nguyên
        </span>
      )
    }
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
        Tổng / Trống
      </span>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: 'Tất cả', count: summary.totalRowsBelowHeader },
              { key: 'cleared', label: 'Đã xóa trùng', count: summary.clearedCount },
              { key: 'kept', label: 'Giữ nguyên', count: summary.keptCount },
              { key: 'skipped', label: 'Tổng / Trống', count: summary.skippedCount },
            ] as const
          ).map((tab) => {
            const active = filterTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleFilterChange(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {numberFmt.format(tab.count)}
                </span>
              </button>
            )
          })}
        </div>

        {/* Right controls: search + column mode */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Tìm lệnh SX, máy, khách hàng..."
              className="w-60 rounded-lg border border-slate-200 bg-white py-1.5 pr-8 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {columns.length > 8 && (
            <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('focused')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  viewMode === 'focused'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Cột chính
              </button>
              <button
                type="button"
                onClick={() => setViewMode('full')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  viewMode === 'full'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Columns3 className="h-3.5 w-3.5" />
                Đủ {columns.length} cột
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Table wrapper */}
      <div className="max-h-[540px] overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100/95 backdrop-blur-xs">
            <tr className="border-b border-slate-200">
              <th className="w-16 px-3 py-2.5 font-semibold text-slate-600 whitespace-nowrap">
                Dòng
              </th>
              <th className="w-28 px-3 py-2.5 font-semibold text-slate-600 whitespace-nowrap">
                Trạng thái
              </th>
              {visibleColumnIndices.map((colIdx) => {
                const col = columns[colIdx]
                const isTarget = colIdx === config.targetColIndex
                const isCompare = colIdx === config.compareColIndex
                return (
                  <th
                    key={col.index}
                    className={`px-3 py-2.5 font-semibold whitespace-nowrap ${
                      isTarget
                        ? 'bg-rose-50/90 text-rose-800'
                        : isCompare
                          ? 'bg-blue-50/90 text-blue-800'
                          : 'text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">
                        {col.letter}
                      </span>
                      <span>{col.header}</span>
                      {isTarget && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          Cột xử lý
                        </span>
                      )}
                      {isCompare && (
                        <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          Đối chiếu
                        </span>
                      )}
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleColumnIndices.length + 2}
                  className="px-4 py-12 text-center text-sm text-slate-500"
                >
                  Không tìm thấy dòng dữ liệu nào phù hợp với bộ lọc hiện tại.
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr
                  key={row.rowNumber}
                  className={`transition-colors ${
                    row.status === 'cleared'
                      ? 'bg-rose-50/25 hover:bg-rose-50/55'
                      : row.status === 'skipped'
                        ? 'bg-slate-50/70 hover:bg-slate-100/70'
                        : 'bg-white hover:bg-slate-50/80'
                  }`}
                >
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    #{row.rowNumber}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{renderStatusBadge(row)}</td>
                  {visibleColumnIndices.map((colIdx) => {
                    const isTarget = colIdx === config.targetColIndex
                    const isCompare = colIdx === config.compareColIndex
                    const cellText = row.displayValues[colIdx] ?? ''

                    if (isTarget) {
                      if (row.status === 'cleared') {
                        return (
                          <td
                            key={colIdx}
                            className="bg-rose-50/40 px-3 py-2 whitespace-nowrap"
                          >
                            <div className="flex items-center gap-2">
                              <span className="rounded border border-dashed border-rose-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                                Đã xóa
                              </span>
                              <span
                                className="max-w-[200px] truncate text-slate-400 line-through"
                                title={`Giá trị cũ: ${row.originalTargetDisplay}`}
                              >
                                {row.originalTargetDisplay}
                              </span>
                            </div>
                          </td>
                        )
                      }
                      if (row.status === 'kept') {
                        return (
                          <td
                            key={colIdx}
                            className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap"
                          >
                            {cellText}
                          </td>
                        )
                      }
                      return (
                        <td key={colIdx} className="px-3 py-2 text-slate-400 whitespace-nowrap">
                          {cellText || '—'}
                        </td>
                      )
                    }

                    if (isCompare) {
                      return (
                        <td
                          key={colIdx}
                          className={`px-3 py-2 whitespace-nowrap ${
                            row.status === 'kept'
                              ? 'font-medium text-blue-700'
                              : row.status === 'cleared'
                                ? 'font-medium text-slate-800'
                                : 'text-slate-400'
                          }`}
                        >
                          {cellText || '—'}
                        </td>
                      )
                    }

                    return (
                      <td
                        key={colIdx}
                        className="max-w-[280px] truncate px-3 py-2 text-slate-700"
                        title={cellText}
                      >
                        {cellText || <span className="text-slate-300">—</span>}
                      </td>
                    )
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
        <div className="flex items-center gap-3">
          <span className="tabular-nums">
            Hiển thị{' '}
            <strong className="text-slate-900">
              {filteredRows.length === 0 ? 0 : numberFmt.format(startIndex + 1)}–
              {numberFmt.format(Math.min(startIndex + pageSize, filteredRows.length))}
            </strong>{' '}
            trong <strong className="text-slate-900">{numberFmt.format(filteredRows.length)}</strong>{' '}
            dòng
          </span>

          <select
            value={pageSize}
            onChange={(e) => handlePageSizeChange(Number(e.target.value))}
            aria-label="Số dòng mỗi trang"
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value={25}>25 dòng / trang</option>
            <option value={50}>50 dòng / trang</option>
            <option value={100}>100 dòng / trang</option>
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={clampedPage <= 1}
            onClick={() => setCurrentPage(1)}
            aria-label="Trang đầu"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={clampedPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            aria-label="Trang trước"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <span className="px-2.5 font-medium text-slate-700 tabular-nums">
            Trang {numberFmt.format(clampedPage)} / {numberFmt.format(totalPages)}
          </span>

          <button
            type="button"
            disabled={clampedPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Trang sau"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={clampedPage >= totalPages}
            onClick={() => setCurrentPage(totalPages)}
            aria-label="Trang cuối"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
