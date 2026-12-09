import {
  Columns2,
  Crop,
  Download,
  Eye,
  Loader2,
  MoveHorizontal,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { ScanPageItem } from '../types'

interface ScanPreviewStageProps {
  page: ScanPageItem
  pageIndex: number
  totalPages: number
  onOpenCropper: () => void
  onRotate: (direction: 'cw' | 'ccw') => void
  onDownloadSinglePng: () => void
}

export function ScanPreviewStage({
  page,
  pageIndex,
  totalPages,
  onOpenCropper,
  onRotate,
  onDownloadSinglePng,
}: ScanPreviewStageProps) {
  const [compareMode, setCompareMode] = useState(false)
  const [splitPercent, setSplitPercent] = useState(50)
  const [zoomPercent, setZoomPercent] = useState(100)
  const [isDraggingSplit, setIsDraggingSplit] = useState(false)

  const compareFrameRef = useRef<HTMLDivElement | null>(null)

  const updateSplitFromPointer = (e: ReactPointerEvent) => {
    const el = compareFrameRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return
    const pct = Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100))
    setSplitPercent(pct)
  }

  const handleSplitPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setIsDraggingSplit(true)
    updateSplitFromPointer(e)
  }

  const handleSplitPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingSplit) return
    updateSplitFromPointer(e)
  }

  const handleSplitPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingSplit) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setIsDraggingSplit(false)
  }

  const canCompare = Boolean(page.processedUrl && page.dewarpedOriginalUrl)
  const showCompare = compareMode && canCompare

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      {/* Stage Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* View mode toggle: Result vs Before/After Compare */}
          <div className="inline-flex rounded-lg bg-slate-200/75 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setCompareMode(false)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                !compareMode
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Kết quả Scan
            </button>
            <button
              type="button"
              disabled={!canCompare}
              onClick={() => setCompareMode(true)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition disabled:opacity-40 ${
                compareMode
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              So sánh Trước / Sau
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenCropper}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/80 px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
          >
            <Crop className="h-3.5 w-3.5" />
            Chỉnh 4 góc
          </button>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => onRotate('ccw')}
              title="Xoay trái 90°"
              className="rounded-l-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRotate('cw')}
              title="Xoay phải 90°"
              className="rounded-r-lg border-l border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Zoom + Single Page PNG Download */}
        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white text-xs">
            <button
              type="button"
              onClick={() => setZoomPercent((z) => Math.max(50, z - 25))}
              disabled={zoomPercent <= 50}
              aria-label="Thu nhỏ"
              className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomPercent(100)}
              title="Đặt lại 100%"
              className="min-w-[46px] border-x border-slate-200 px-1.5 py-1 text-center font-mono text-[11px] font-semibold text-slate-700 tabular-nums hover:bg-slate-50"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              onClick={() => setZoomPercent((z) => Math.min(200, z + 25))}
              disabled={zoomPercent >= 200}
              aria-label="Phóng to"
              className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            disabled={!page.processedUrl}
            onClick={onDownloadSinglePng}
            title="Tải riêng ảnh trang này (.png)"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">PNG</span>
          </button>
        </div>
      </div>

      {/* Main Preview Canvas Area */}
      <div className="relative flex min-h-[480px] flex-1 items-center justify-center overflow-auto bg-slate-100/90 p-5">
        {page.status === 'error' ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-center text-xs text-rose-700">
            {page.errorMessage || 'Không thể xử lý trang này.'}
          </div>
        ) : showCompare && page.processedUrl && page.dewarpedOriginalUrl ? (
          <div
            ref={compareFrameRef}
            onPointerDown={handleSplitPointerDown}
            onPointerMove={handleSplitPointerMove}
            onPointerUp={handleSplitPointerUp}
            onPointerCancel={handleSplitPointerUp}
            style={{ width: zoomPercent === 100 ? undefined : `${zoomPercent}%` }}
            className="relative inline-block max-w-full cursor-ew-resize overflow-hidden rounded-lg border border-slate-300 bg-white shadow-lg select-none touch-none"
          >
            {/* Right side (underneath): Processed sharp scan */}
            <img
              src={page.processedUrl}
              alt="Bản scan sau xử lý"
              draggable={false}
              className="block max-h-[560px] w-auto max-w-full object-contain"
            />

            {/* Left side (clipped overlay): Original dewarped photo */}
            <img
              src={page.dewarpedOriginalUrl}
              alt="Ảnh gốc trước khi lọc"
              draggable={false}
              style={{
                clipPath: `inset(0 ${(100 - splitPercent).toFixed(2)}% 0 0)`,
              }}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            {/* Labels */}
            <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-slate-900/75 px-2 py-1 text-[11px] font-semibold text-white">
              Ảnh gốc
            </span>
            <span className="pointer-events-none absolute top-3 right-3 rounded-md bg-emerald-600/90 px-2 py-1 text-[11px] font-semibold text-white">
              Sau khi Scan nét
            </span>

            {/* Vertical Divider Handle */}
            <div
              style={{ left: `${splitPercent}%` }}
              className="pointer-events-none absolute inset-y-0 -ml-px w-0.5 bg-blue-500 shadow"
            >
              <div className="absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-md">
                <MoveHorizontal className="h-4 w-4" />
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              transform: zoomPercent === 100 ? undefined : `scale(${zoomPercent / 100})`,
              transformOrigin: 'center top',
            }}
            className="relative transition-transform duration-150"
          >
            <img
              src={page.processedUrl || page.originalUrl}
              alt={`Trang ${pageIndex + 1} — ${page.name}`}
              className="block max-h-[580px] max-w-full rounded-md border border-slate-300/80 bg-white object-contain shadow-lg"
            />
          </div>
        )}

        {(page.status === 'processing' || page.status === 'pending') && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/15 backdrop-blur-[1px]">
            <div className="flex items-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-lg ring-1 ring-slate-200">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              Đang xử lý khử bóng &amp; làm nét chữ...
            </div>
          </div>
        )}
      </div>

      {/* Subtle footer metadata strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-4 py-2 text-[11px] text-slate-500">
        <span>
          Trang <strong className="text-slate-800">{pageIndex + 1}</strong> / {totalPages} •{' '}
          <span className="font-medium text-slate-700">{page.name}</span>
        </span>
        {page.processedWidth > 0 && (
          <span className="font-mono tabular-nums">
            Bản xem trước: {page.processedWidth} × {page.processedHeight} px
          </span>
        )}
      </div>
    </div>
  )
}
