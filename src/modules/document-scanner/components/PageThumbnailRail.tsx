import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  RotateCw,
  Trash2,
} from 'lucide-react'
import { useRef } from 'react'
import type { ChangeEvent } from 'react'
import type { ScanPageItem } from '../types'

interface PageThumbnailRailProps {
  pages: ScanPageItem[]
  activePageId: string
  onSelectPage: (id: string) => void
  onAddFiles: (files: File[]) => void
  onMovePage: (id: string, delta: -1 | 1) => void
  onRotatePage: (id: string, direction: 'cw' | 'ccw') => void
  onDeletePage: (id: string) => void
}

export function PageThumbnailRail({
  pages,
  activePageId,
  onSelectPage,
  onAddFiles,
  onMovePage,
  onRotatePage,
  onDeletePage,
}: PageThumbnailRailProps) {
  const addInputRef = useRef<HTMLInputElement | null>(null)

  const handleAddChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length > 0) {
      onAddFiles(files)
      e.target.value = ''
    }
  }

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs lg:w-52 lg:shrink-0">
      <input
        ref={addInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
        multiple
        onChange={handleAddChange}
        className="hidden"
      />

      <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-3">
        <span className="text-xs font-semibold text-slate-800">
          Danh sách trang ({pages.length})
        </span>
        <button
          type="button"
          onClick={() => addInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          Thêm
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto p-3 lg:max-h-[680px] lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto">
        {pages.map((page, idx) => {
          const isActive = page.id === activePageId
          const thumbSrc = page.processedUrl || page.originalUrl
          return (
            <div
              key={page.id}
              onClick={() => onSelectPage(page.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectPage(page.id)
                }
              }}
              className={`group relative flex w-36 shrink-0 cursor-pointer flex-col rounded-xl border p-2 transition lg:w-full ${
                isActive
                  ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-500/20'
                  : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-white">
                <img
                  src={thumbSrc}
                  alt={`Trang ${idx + 1}: ${page.name}`}
                  className="h-full w-full object-contain"
                />

                <span
                  className={`absolute top-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow-2xs ${
                    isActive ? 'bg-blue-600 text-white' : 'bg-slate-900/75 text-white'
                  }`}
                >
                  Trang {idx + 1}
                </span>

                {(page.status === 'processing' || page.status === 'pending') && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
                    <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                  </div>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-medium text-slate-600" title={page.name}>
                  {page.name}
                </span>
              </div>

              <div
                className="mt-1.5 flex items-center justify-between gap-1 border-t border-slate-200/60 pt-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMovePage(page.id, -1)}
                    title="Đưa lên trước"
                    className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pages.length - 1}
                    onClick={() => onMovePage(page.id, 1)}
                    title="Đưa xuống sau"
                    className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotatePage(page.id, 'cw')}
                    title="Xoay phải 90°"
                    className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                  >
                    <RotateCw className="h-3 w-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onDeletePage(page.id)}
                  title="Xóa trang này"
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
