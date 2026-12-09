import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Eraser,
  ShieldCheck,
  Table2,
  Percent,
} from 'lucide-react'
import { useState } from 'react'
import type { ProcessingSummary } from '../types'

interface SummaryStatsProps {
  summary: ProcessingSummary
  targetColumnName: string
  compareColumnName: string
}

const numberFmt = new Intl.NumberFormat('vi-VN')

export function SummaryStats({
  summary,
  targetColumnName,
  compareColumnName,
}: SummaryStatsProps) {
  const [showBreakdown, setShowBreakdown] = useState(false)

  const maxClearedCount = summary.clearedByMachine[0]?.count ?? 1
  const maxKeptPairCount = summary.keptPairs[0]?.count ?? 1

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Comparable data rows */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tổng dòng đối chiếu</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Table2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {numberFmt.format(summary.comparableRows)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {summary.skippedCount > 0
              ? `+ ${numberFmt.format(summary.skippedCount)} dòng trống / dòng tổng giữ nguyên`
              : `Trên tổng ${numberFmt.format(summary.totalRowsBelowHeader)} dòng dữ liệu`}
          </p>
        </div>

        {/* Card 2: Cleared count */}
        <div className="rounded-2xl border border-rose-200/80 bg-gradient-to-br from-white to-rose-50/40 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-rose-700">Ô đã xóa do trùng nhau</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-600">
              <Eraser className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-rose-700 tabular-nums">
            {numberFmt.format(summary.clearedCount)}
          </div>
          <p className="mt-1 truncate text-xs text-rose-600/90" title={targetColumnName}>
            Đã làm trống cột &ldquo;{targetColumnName}&rdquo;
          </p>
        </div>

        {/* Card 3: Kept count */}
        <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-white to-blue-50/40 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-blue-700">Dòng giữ nguyên (khác máy)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-blue-700 tabular-nums">
            {numberFmt.format(summary.keptCount)}
          </div>
          <p className="mt-1 truncate text-xs text-blue-700/80" title={compareColumnName}>
            Khác với cột &ldquo;{compareColumnName}&rdquo;
          </p>
        </div>

        {/* Card 4: Match rate */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tỷ lệ trùng lặp</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {summary.matchRate.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-500">
              ({summary.clearedByMachine.length} loại máy trùng)
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-rose-500 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, summary.matchRate))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Collapsible Machine Analytics Breakdown */}
      {(summary.clearedByMachine.length > 0 || summary.keptPairs.length > 0) && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <button
            type="button"
            onClick={() => setShowBreakdown((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-50/80"
          >
            <span className="inline-flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              Thống kê chi tiết theo máy công cụ ({summary.clearedByMachine.length} máy trùng,{' '}
              {summary.keptPairs.length} cặp máy chéo được giữ lại)
            </span>
            {showBreakdown ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showBreakdown && (
            <div className="grid gap-6 border-t border-slate-100 p-4 lg:grid-cols-2">
              <div>
                <h4 className="text-xs font-semibold tracking-wide text-rose-700 uppercase">
                  Top máy bị xóa dữ liệu do trùng ({numberFmt.format(summary.clearedCount)} ô)
                </h4>
                {summary.clearedByMachine.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">Không có dòng nào trùng nhau.</p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {summary.clearedByMachine.slice(0, 10).map((item) => (
                      <div key={item.machine} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-slate-800" title={item.machine}>
                            {item.machine}
                          </span>
                          <span className="shrink-0 font-semibold text-rose-700 tabular-nums">
                            {numberFmt.format(item.count)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-rose-400"
                            style={{ width: `${(item.count / maxClearedCount) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wide text-blue-700 uppercase">
                  Top cặp máy khác nhau được giữ nguyên ({numberFmt.format(summary.keptCount)} dòng)
                </h4>
                {summary.keptPairs.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">Không có cặp máy khác nhau.</p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {summary.keptPairs.slice(0, 10).map((pair) => (
                      <div key={`${pair.machine}::${pair.faultMachine}`} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate text-slate-700">
                            <strong className="font-semibold text-slate-900">{pair.machine}</strong>
                            <span className="mx-1.5 text-slate-400">← lỗi từ</span>
                            <span className="text-blue-700">{pair.faultMachine}</span>
                          </span>
                          <span className="shrink-0 font-semibold text-blue-700 tabular-nums">
                            {numberFmt.format(pair.count)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-blue-400"
                            style={{ width: `${(pair.count / maxKeptPairCount) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
