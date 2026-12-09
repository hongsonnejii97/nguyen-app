import {
  AlertCircle,
  CheckCircle2,
  FileDown,
  FileText,
  ImagePlus,
  Loader2,
  Trash2,
} from 'lucide-react'
import { useRef } from 'react'
import type { ChangeEvent } from 'react'
import type {
  PdfDpiPreset,
  PdfExportOptions,
  PdfMarginPreset,
  PdfOrientation,
  PdfPaperSize,
} from '../types'

interface PdfExportBarProps {
  pageCount: number
  options: PdfExportOptions
  isExporting: boolean
  exportProgressText: string | null
  exportSuccessNotice: string | null
  error: string | null
  onChangeOptions: (patch: Partial<PdfExportOptions>) => void
  onExportPdf: () => void
  onAddFiles: (files: File[]) => void
  onClearAll: () => void
}

export function PdfExportBar({
  pageCount,
  options,
  isExporting,
  exportProgressText,
  exportSuccessNotice,
  error,
  onChangeOptions,
  onExportPdf,
  onAddFiles,
  onClearAll,
}: PdfExportBarProps) {
  const addMoreRef = useRef<HTMLInputElement | null>(null)

  const handleAddChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length > 0) {
      onAddFiles(files)
      e.target.value = ''
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      <input
        ref={addMoreRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
        multiple
        onChange={handleAddChange}
        className="hidden"
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        {/* PDF settings inputs */}
        <div className="grid flex-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Tên file PDF</label>
            <div className="relative">
              <FileText className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={options.fileName}
                onChange={(e) => onChangeOptions({ fileName: e.target.value })}
                placeholder="scan_tai_lieu.pdf"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-2.5 pl-8 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Khổ giấy</label>
            <select
              value={options.paperSize}
              onChange={(e) => onChangeOptions({ paperSize: e.target.value as PdfPaperSize })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">Letter (216 × 279 mm)</option>
              <option value="auto">Tự khớp tỷ lệ ảnh</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Hướng trang</label>
            <select
              value={options.orientation}
              disabled={options.paperSize === 'auto'}
              onChange={(e) => onChangeOptions({ orientation: e.target.value as PdfOrientation })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
            >
              <option value="auto">Tự động theo từng ảnh</option>
              <option value="portrait">Luôn dọc (Portrait)</option>
              <option value="landscape">Luôn ngang (Landscape)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Lề giấy</label>
            <select
              value={options.marginMm}
              onChange={(e) =>
                onChangeOptions({ marginMm: Number(e.target.value) as PdfMarginPreset })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value={0}>Không lề (0 mm)</option>
              <option value={8}>Lề gọn (8 mm)</option>
              <option value={15}>Lề chuẩn (15 mm)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              Độ nét xuất PDF
            </label>
            <select
              value={options.dpi}
              onChange={(e) => onChangeOptions({ dpi: Number(e.target.value) as PdfDpiPreset })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value={300}>300 DPI — Siêu nét in ấn</option>
              <option value={200}>200 DPI — Chuẩn văn phòng</option>
              <option value={150}>150 DPI — Gọn nhẹ gửi nhanh</option>
            </select>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={() => addMoreRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Thêm ảnh
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={onClearAll}
            title="Xóa toàn bộ bộ trang để bắt đầu lại"
            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Làm mới
          </button>

          <button
            type="button"
            disabled={isExporting || pageCount === 0}
            onClick={onExportPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            <span>
              {isExporting
                ? exportProgressText || 'Đang tạo PDF...'
                : `Xuất & Tải PDF (${pageCount} trang)`}
            </span>
          </button>
        </div>
      </div>

      {exportSuccessNotice && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{exportSuccessNotice}</span>
        </div>
      )}

      {error && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
