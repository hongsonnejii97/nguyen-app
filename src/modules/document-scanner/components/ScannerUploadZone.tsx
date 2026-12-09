import {
  AlertCircle,
  Camera,
  ClipboardPaste,
  ImagePlus,
  ScanLine,
  Sparkles,
} from 'lucide-react'
import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'

interface ScannerUploadZoneProps {
  isLoading: boolean
  error: string | null
  onFilesSelected: (files: File[]) => void
  onLoadSample: () => void
}

export function ScannerUploadZone({
  isLoading,
  error,
  onFilesSelected,
  onLoadSample,
}: ScannerUploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const cameraInputRef = useRef<HTMLInputElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    const files = Array.from(e.dataTransfer.files ?? [])
    if (files.length > 0) onFilesSelected(files)
  }

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length > 0) {
      onFilesSelected(files)
      e.target.value = ''
    }
  }

  return (
    <div className="space-y-6">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isLoading && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isLoading) {
            e.preventDefault()
            fileInputRef.current?.click()
          }
        }}
        className={`group relative cursor-pointer rounded-2xl border-2 border-dashed bg-white p-10 text-center transition-all duration-150 ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 shadow-sm'
            : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50/60'
        } ${isLoading ? 'pointer-events-none opacity-70' : ''}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
          multiple
          onChange={handleInputChange}
          className="hidden"
          aria-label="Chọn ảnh tài liệu để scan"
        />

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleInputChange}
          className="hidden"
          aria-label="Chụp ảnh tài liệu bằng camera"
        />

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 transition-transform duration-150 group-hover:scale-105">
          {isLoading ? (
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          ) : (
            <ScanLine className="h-7 w-7" />
          )}
        </div>

        <h2 className="mt-5 text-lg font-semibold text-slate-900">
          {isLoading
            ? 'Đang phân tích ảnh, nhận diện 4 góc và làm nét...'
            : 'Tải ảnh chụp tài liệu lên để scan siêu nét sang PDF'}
        </h2>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-500">
          Hỗ trợ tải <strong className="font-medium text-slate-700">1 hoặc nhiều ảnh cùng lúc</strong>{' '}
          (<span className="font-medium text-slate-700">JPG, PNG, WEBP, BMP</span>). Tự động kéo phẳng
          góc nghiêng, khử bóng tay / bóng đèn, làm trắng nền giấy và tăng độ sắc nét chữ trước khi
          đóng gói thành file PDF nhiều trang.
        </p>

        <div
          className="mt-6 flex flex-wrap items-center justify-center gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4" />
            Chọn ảnh tài liệu
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
          >
            <Camera className="h-4 w-4 text-slate-600" />
            Chụp bằng Camera
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={onLoadSample}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-sm font-medium text-amber-800 transition hover:bg-amber-100/70"
          >
            <Sparkles className="h-4 w-4 text-amber-500" />
            Dùng ảnh tài liệu mẫu để thử
          </button>
        </div>

        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-100/90 px-3 py-1 text-xs text-slate-500">
          <ClipboardPaste className="h-3.5 w-3.5 text-slate-400" />
          Mẹo: Bạn có thể nhấn <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">Ctrl + V</kbd> để dán trực tiếp ảnh vừa copy
        </div>

        {error && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-auto mt-6 flex max-w-xl items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* 3-pillar explanation */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
              1
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Tự căn 4 góc &amp; kéo phẳng</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Tự động tìm 4 góc tờ giấy khi chụp trên mặt bàn, kèm công cụ chỉnh tay có kính lúp 2.5×
            để kéo thẳng mép giấy bị nghiêng mà không làm méo chữ.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
              2
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Khử bóng đổ &amp; giữ dấu đỏ</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Thuật toán ước lượng ánh sáng cục bộ triệt tiêu bóng tay/bóng điện thoại, làm trắng nền
            giấy đồng đều và giữ trọn độ sắc nét của chữ nhỏ, chữ ký xanh và mộc đỏ.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
              3
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Ghép PDF chuẩn in A4 (300 DPI)</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Quản lý nhiều trang trong một bộ tài liệu, sắp xếp thứ tự, tùy chọn khổ giấy A4/Letter,
            lề trang và độ phân giải lên tới 300 DPI trước khi xuất PDF.
          </p>
        </div>
      </div>
    </div>
  )
}
