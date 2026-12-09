import {
  CheckCircle2,
  AlertTriangle,
  SlidersHorizontal,
  ArrowRightLeft,
} from 'lucide-react'
import type { AutoDetectionResult, ColumnInfo, DedupConfig, SheetData } from '../types'

interface ConfigBarProps {
  sheetNames: string[]
  activeSheet: SheetData
  columns: ColumnInfo[]
  config: DedupConfig
  detection: AutoDetectionResult
  validationError: string | null
  onChangeConfig: (patch: Partial<DedupConfig>) => void
  onChangeSheet: (sheetName: string) => void
}

export function ConfigBar({
  sheetNames,
  activeSheet,
  columns,
  config,
  detection,
  validationError,
  onChangeConfig,
  onChangeSheet,
}: ConfigBarProps) {
  const maxHeaderRowOptions = Math.min(20, Math.max(1, activeSheet.totalRows))

  const headerRowOptions = Array.from({ length: maxHeaderRowOptions }, (_, idx) => {
    const r = idx + 1
    const row = activeSheet.rows[idx]
    const previewTokens = row
      ? row.displayValues
          .filter((v) => v.trim().length > 0)
          .slice(0, 3)
          .map((v) => (v.length > 26 ? `${v.slice(0, 26)}…` : v))
      : []
    const previewText = previewTokens.length > 0 ? ` — ${previewTokens.join(' | ')}` : ' — (Trống)'
    return { rowNumber: r, label: `Dòng ${r}${previewText}` }
  })

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">Cấu hình đối chiếu cột</h3>
        </div>

        {validationError ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            {validationError}
          </span>
        ) : detection.confidence === 'exact' &&
          config.headerRow === detection.headerRow &&
          config.targetColIndex === detection.targetColIndex &&
          config.compareColIndex === detection.compareColIndex ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Tự động nhận diện: Dòng tiêu đề {config.headerRow} • Cột{' '}
            {columns[config.targetColIndex]?.letter} &amp; Cột{' '}
            {columns[config.compareColIndex]?.letter}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            <ArrowRightLeft className="h-3.5 w-3.5 text-slate-500" />
            Đang áp dụng cấu hình tùy chỉnh
          </span>
        )}
      </div>

      <div className="mt-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Sheet selector */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Trang tính (Sheet)</label>
          <select
            value={config.sheetName}
            onChange={(e) => onChangeSheet(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            {sheetNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {/* Header Row selector */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Dòng tiêu đề cột</label>
          <select
            value={config.headerRow}
            onChange={(e) => onChangeConfig({ headerRow: Number(e.target.value) })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            {headerRowOptions.map((opt) => (
              <option key={opt.rowNumber} value={opt.rowNumber}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Target column (to clear) */}
        <div>
          <label className="mb-1 block text-xs font-medium text-rose-700">
            Cột bị xóa dữ liệu khi trùng
          </label>
          <select
            value={config.targetColIndex}
            onChange={(e) => onChangeConfig({ targetColIndex: Number(e.target.value) })}
            className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2 text-sm font-medium text-slate-900 transition focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20"
          >
            <option value={-1}>-- Chọn cột --</option>
            {columns.map((col) => (
              <option key={col.index} value={col.index}>
                Cột {col.letter} — {col.header}
              </option>
            ))}
          </select>
        </div>

        {/* Compare column */}
        <div>
          <label className="mb-1 block text-xs font-medium text-blue-700">
            Cột đối chiếu (giữ nguyên)
          </label>
          <select
            value={config.compareColIndex}
            onChange={(e) => onChangeConfig({ compareColIndex: Number(e.target.value) })}
            className="w-full rounded-xl border border-blue-200 bg-blue-50/40 px-3 py-2 text-sm font-medium text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value={-1}>-- Chọn cột --</option>
            {columns.map((col) => (
              <option key={col.index} value={col.index}>
                Cột {col.letter} — {col.header}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Comparison options */}
      <div className="mt-3.5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <label className="inline-flex cursor-pointer items-center gap-2 select-none">
          <input
            type="checkbox"
            checked={config.trimWhitespace}
            onChange={(e) => onChangeConfig({ trimWhitespace: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>Chuẩn hóa khoảng trắng thừa khi so sánh (ví dụ 2 dấu cách liên tiếp)</span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2 select-none">
          <input
            type="checkbox"
            checked={config.ignoreCase}
            onChange={(e) => onChangeConfig({ ignoreCase: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>Không phân biệt chữ hoa / chữ thường</span>
        </label>
      </div>
    </div>
  )
}
