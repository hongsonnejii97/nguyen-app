import {
  Check,
  CopyCheck,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { useState } from 'react'
import { FILTER_PRESETS } from '../types'
import type { ScanAdjustments, ScanFilterMode } from '../types'

interface FilterControlPanelProps {
  filterMode: ScanFilterMode
  adjustments: ScanAdjustments
  totalPages: number
  onSelectMode: (mode: ScanFilterMode) => void
  onChangeAdjustments: (next: ScanAdjustments) => void
  onApplyToAllPages: () => void
}

export function FilterControlPanel({
  filterMode,
  adjustments,
  totalPages,
  onSelectMode,
  onChangeAdjustments,
  onApplyToAllPages,
}: FilterControlPanelProps) {
  const [showAdvanced, setShowAdvanced] = useState(true)
  const [appliedFlash, setAppliedFlash] = useState(false)

  const activePreset =
    FILTER_PRESETS.find((p) => p.id === filterMode) ?? FILTER_PRESETS[0]

  const handleResetAdjustments = () => {
    onChangeAdjustments({ ...activePreset.defaultAdjustments })
  }

  const handleApplyAll = () => {
    onApplyToAllPages()
    setAppliedFlash(true)
    setTimeout(() => setAppliedFlash(false), 1800)
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs lg:w-76 lg:shrink-0">
      {/* Filter Preset Selector */}
      <div>
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-800 uppercase">
            <Sparkles className="h-3.5 w-3.5 text-blue-600" />
            Chế độ lọc Scan
          </h3>
        </div>

        <div className="mt-2.5 space-y-1.5">
          {FILTER_PRESETS.map((preset) => {
            const isSelected = preset.id === filterMode
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectMode(preset.id)}
                className={`flex w-full items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                  isSelected
                    ? 'border-blue-500 bg-blue-50/75 text-blue-950 shadow-2xs'
                    : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold">{preset.label}</span>
                    {preset.id === 'magic-color' && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Khuyên dùng
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                    {preset.description}
                  </p>
                </div>

                {isSelected && (
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Fine-tuning Sliders */}
      <div className="border-t border-slate-100 pt-3.5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-800 uppercase"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            Tinh chỉnh độ nét &amp; nền
          </button>

          <button
            type="button"
            onClick={handleResetAdjustments}
            title="Khôi phục thông số mặc định của chế độ này"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <RotateCcw className="h-3 w-3" />
            Mặc định
          </button>
        </div>

        {showAdvanced && (
          <div className="mt-3 space-y-3.5">
            {filterMode !== 'original' && (
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Độ trắng nền (Khử bóng)</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                    {adjustments.whiteness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={adjustments.whiteness}
                  onChange={(e) =>
                    onChangeAdjustments({
                      ...adjustments,
                      whiteness: Number(e.target.value),
                    })
                  }
                  className="h-1.5 w-full cursor-pointer accent-blue-600"
                />
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Độ đậm chữ (Tương phản)</span>
                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                  {adjustments.contrast > 0 ? `+${adjustments.contrast}` : adjustments.contrast}
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={50}
                step={5}
                value={adjustments.contrast}
                onChange={(e) =>
                  onChangeAdjustments({
                    ...adjustments,
                    contrast: Number(e.target.value),
                  })
                }
                className="h-1.5 w-full cursor-pointer accent-blue-600"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Độ sắc nét nét chữ</span>
                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                  {adjustments.sharpness}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={adjustments.sharpness}
                onChange={(e) =>
                  onChangeAdjustments({
                    ...adjustments,
                    sharpness: Number(e.target.value),
                  })
                }
                className="h-1.5 w-full cursor-pointer accent-blue-600"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Độ sáng tổng thể</span>
                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                  {adjustments.brightness > 0
                    ? `+${adjustments.brightness}`
                    : adjustments.brightness}
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={40}
                step={5}
                value={adjustments.brightness}
                onChange={(e) =>
                  onChangeAdjustments({
                    ...adjustments,
                    brightness: Number(e.target.value),
                  })
                }
                className="h-1.5 w-full cursor-pointer accent-blue-600"
              />
            </div>
          </div>
        )}
      </div>

      {/* Apply to all pages */}
      {totalPages > 1 && (
        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={handleApplyAll}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            <CopyCheck className="h-3.5 w-3.5" />
            {appliedFlash
              ? `Đã áp dụng cho tất cả ${totalPages} trang!`
              : `Áp dụng bộ lọc này cho cả ${totalPages} trang`}
          </button>
        </div>
      )}
    </div>
  )
}
