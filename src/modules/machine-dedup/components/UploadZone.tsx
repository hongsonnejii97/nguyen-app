import { FileSpreadsheet, Sparkles, Upload, Download, AlertCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import type { DragEvent, ChangeEvent } from 'react'

interface UploadZoneProps {
  isLoading: boolean
  error: string | null
  onFileSelected: (file: File) => void
  onLoadSample: () => void
  onDownloadSample: () => void
}

export function UploadZone({
  isLoading,
  error,
  onFileSelected,
  onLoadSample,
  onDownloadSample,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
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
    const file = e.dataTransfer.files?.[0]
    if (file) onFileSelected(file)
  }

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      onFileSelected(file)
      e.target.value = ''
    }
  }

  return (
    <div className="space-y-6">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isLoading && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isLoading) {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        className={`group relative cursor-pointer rounded-2xl border-2 border-dashed bg-white p-10 text-center transition-all duration-150 ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 shadow-sm'
            : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50/60'
        } ${isLoading ? 'pointer-events-none opacity-70' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.xlsm,.csv"
          onChange={handleInputChange}
          className="hidden"
          aria-label="Chọn file Excel để tải lên"
        />

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 transition-transform duration-150 group-hover:scale-105">
          {isLoading ? (
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          ) : (
            <Upload className="h-7 w-7" />
          )}
        </div>

        <h2 className="mt-5 text-lg font-semibold text-slate-900">
          {isLoading ? 'Đang đọc và phân tích file Excel...' : 'Kéo thả file Excel vào đây hoặc bấm để chọn file'}
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">
          Hỗ trợ <span className="font-medium text-slate-700">.xlsx</span>,{' '}
          <span className="font-medium text-slate-700">.xls</span>,{' '}
          <span className="font-medium text-slate-700">.csv</span>. Hệ thống tự động nhận diện dòng
          tiêu đề (kể cả file báo cáo ERP có dòng tiêu đề ở dòng 3), xóa ô cột{' '}
          <span className="font-medium text-slate-800">Máy công cụ</span> khi trùng với{' '}
          <span className="font-medium text-slate-800">Máy công cụ phát sinh lỗi</span>.
        </p>

        <div
          className="mt-6 flex flex-wrap items-center justify-center gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={isLoading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Chọn file từ máy tính
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={onLoadSample}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
          >
            <Sparkles className="h-4 w-4 text-amber-500" />
            Dùng dữ liệu mẫu để thử
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={onDownloadSample}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <Download className="h-4 w-4" />
            Tải file mẫu (.xlsx)
          </button>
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

      {/* Concise 3-step explanation strip */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
              1
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Tự động nhận diện cấu trúc</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Tự tìm dòng tiêu đề bảng và hai cột <strong className="text-slate-700">Máy công cụ</strong>,{' '}
            <strong className="text-slate-700">Máy công cụ phát sinh lỗi</strong>. Giữ nguyên các dòng
            tiêu đề báo cáo phía trên và dòng tổng cộng cuối bảng.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
              2
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Xóa đúng ô trùng, giữ toàn bộ dòng</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Chỉ xóa trắng giá trị tại ô <strong className="text-slate-700">Máy công cụ</strong> trên các
            dòng trùng khớp. Không xóa dòng, không làm thay đổi cột lỗi hay các số liệu sản xuất khác.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
              3
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Xuất .xlsx giữ 100% định dạng</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Với file <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">.xlsx</code>, hệ
            thống chỉ làm trống đúng các ô trùng và giữ nguyên font chữ, đường viền, độ rộng cột, ô gộp
            và định dạng ngày/số gốc.
          </p>
        </div>
      </div>
    </div>
  )
}
