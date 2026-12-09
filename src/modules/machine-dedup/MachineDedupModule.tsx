import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  FileText,
  AlertCircle,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { ConfigBar } from './components/ConfigBar'
import { PreviewTable } from './components/PreviewTable'
import { SummaryStats } from './components/SummaryStats'
import { UploadZone } from './components/UploadZone'
import {
  autoDetectSheetStructure,
  buildOutputFileName,
  exportProcessedWorkbook,
  normalizeVietnameseHeader,
  parseWorkbookFromBuffer,
  processSheet,
  triggerBrowserDownload,
} from './excelEngine'
import { createSampleReportBuffer } from './sampleGenerator'
import type { AutoDetectionResult, DedupConfig, ParsedWorkbook, SheetData } from './types'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function buildInitialConfigForSheet(
  sheet: SheetData,
  prevOptions?: { trimWhitespace: boolean; ignoreCase: boolean },
): { config: DedupConfig; detection: AutoDetectionResult } {
  const detection = autoDetectSheetStructure(sheet)
  return {
    detection,
    config: {
      sheetName: sheet.name,
      headerRow: detection.headerRow,
      targetColIndex: detection.targetColIndex,
      compareColIndex: detection.compareColIndex,
      trimWhitespace: prevOptions?.trimWhitespace ?? true,
      ignoreCase: prevOptions?.ignoreCase ?? true,
    },
  }
}

function detectColumnsInSpecificRow(
  sheet: SheetData,
  headerRow: number,
): { targetColIndex: number; compareColIndex: number } | null {
  const row = sheet.rows[headerRow - 1]
  if (!row) return null
  let targetCol = -1
  let compareCol = -1
  for (let c = 0; c < row.rawValues.length; c++) {
    const norm = normalizeVietnameseHeader(row.rawValues[c] ?? '')
    if (norm === 'may cong cu') targetCol = c
    else if (norm === 'may cong cu phat sinh loi') compareCol = c
  }
  if (targetCol !== -1 && compareCol !== -1) {
    return { targetColIndex: targetCol, compareColIndex: compareCol }
  }
  return null
}

const numberFmt = new Intl.NumberFormat('vi-VN')

export function MachineDedupModule() {
  const replaceInputRef = useRef<HTMLInputElement | null>(null)

  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null)
  const [config, setConfig] = useState<DedupConfig | null>(null)
  const [detection, setDetection] = useState<AutoDetectionResult | null>(null)

  const [isLoading, setIsLoading] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exportNotice, setExportNotice] = useState<string | null>(null)

  const loadBuffer = (buffer: ArrayBuffer, fileName: string) => {
    setError(null)
    setExportNotice(null)
    try {
      const parsed = parseWorkbookFromBuffer(buffer, fileName)
      const firstSheetName = parsed.sheetNames[0]
      const firstSheet = parsed.sheets[firstSheetName]
      if (!firstSheet || firstSheet.totalRows === 0) {
        throw new Error(`Sheet "${firstSheetName}" không có dữ liệu.`)
      }
      const initial = buildInitialConfigForSheet(firstSheet)
      setWorkbook(parsed)
      setConfig(initial.config)
      setDetection(initial.detection)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý file đã chọn.')
    }
  }

  const handleFileSelected = async (file: File) => {
    setIsLoading(true)
    setError(null)
    setExportNotice(null)
    try {
      const buffer = await file.arrayBuffer()
      loadBuffer(buffer, file.name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã xảy ra lỗi khi đọc file.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleReplaceFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      void handleFileSelected(file)
      e.target.value = ''
    }
  }

  const handleLoadSample = () => {
    setIsLoading(true)
    try {
      const { buffer, fileName } = createSampleReportBuffer()
      loadBuffer(buffer, fileName)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDownloadSample = () => {
    const { buffer, fileName } = createSampleReportBuffer()
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    triggerBrowserDownload(blob, fileName)
  }

  const handleReset = () => {
    setWorkbook(null)
    setConfig(null)
    setDetection(null)
    setError(null)
    setExportNotice(null)
  }

  const activeSheet = useMemo(() => {
    if (!workbook || !config) return null
    return workbook.sheets[config.sheetName] ?? null
  }, [workbook, config])

  const processingResult = useMemo(() => {
    if (!activeSheet || !config) return null
    return processSheet(activeSheet, config)
  }, [activeSheet, config])

  const handleChangeSheet = (sheetName: string) => {
    if (!workbook || !config) return
    const nextSheet = workbook.sheets[sheetName]
    if (!nextSheet) return
    setExportNotice(null)
    const next = buildInitialConfigForSheet(nextSheet, {
      trimWhitespace: config.trimWhitespace,
      ignoreCase: config.ignoreCase,
    })
    setConfig(next.config)
    setDetection(next.detection)
  }

  const handleChangeConfig = (patch: Partial<DedupConfig>) => {
    if (!config || !activeSheet) return
    setExportNotice(null)

    const updated: DedupConfig = { ...config, ...patch }

    // If user changes headerRow manually and that row contains exact machine columns, auto-select them
    if (patch.headerRow !== undefined && patch.headerRow !== config.headerRow) {
      const detectedCols = detectColumnsInSpecificRow(activeSheet, patch.headerRow)
      if (detectedCols) {
        updated.targetColIndex = detectedCols.targetColIndex
        updated.compareColIndex = detectedCols.compareColIndex
      }
    }

    setConfig(updated)
  }

  const handleExport = async () => {
    if (!workbook || !processingResult || processingResult.validationError) return
    setIsExporting(true)
    setError(null)
    setExportNotice(null)
    try {
      const exported = await exportProcessedWorkbook(workbook, processingResult)
      triggerBrowserDownload(exported.blob, exported.fileName)
      setExportNotice(
        `Đã tải xuống "${exported.fileName}" — xóa ${numberFmt.format(
          processingResult.summary.clearedCount,
        )} ô trùng${
          exported.preservedOriginalFormat ? ' và giữ nguyên 100% định dạng .xlsx gốc.' : '.'
        }`,
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? `Lỗi xuất file Excel: ${err.message}`
          : 'Không thể tạo file Excel đầu ra.',
      )
    } finally {
      setIsExporting(false)
    }
  }

  if (!workbook || !config || !detection || !activeSheet || !processingResult) {
    return (
      <UploadZone
        isLoading={isLoading}
        error={error}
        onFileSelected={(file) => void handleFileSelected(file)}
        onLoadSample={handleLoadSample}
        onDownloadSample={handleDownloadSample}
      />
    )
  }

  const targetColName =
    processingResult.columns[config.targetColIndex]?.header ?? 'Máy công cụ'
  const compareColName =
    processingResult.columns[config.compareColIndex]?.header ?? 'Máy công cụ phát sinh lỗi'
  const outputFileName = buildOutputFileName(workbook.fileName)

  const metadataTexts = processingResult.metadataRows
    .map((row) => ({
      rowNumber: row.rowNumber,
      text: row.displayValues.filter((v) => v.trim().length > 0).join(' • '),
    }))
    .filter((item) => item.text.length > 0)

  return (
    <div className="space-y-5">
      <input
        ref={replaceInputRef}
        type="file"
        accept=".xlsx,.xls,.xlsm,.csv"
        onChange={handleReplaceFileChange}
        className="hidden"
      />

      {/* File & Export Action Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold text-slate-900" title={workbook.fileName}>
                  {workbook.fileName}
                </h2>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 uppercase">
                  .{workbook.format}
                </span>
                {workbook.format === 'xlsx' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                    <ShieldCheck className="h-3 w-3" />
                    Giữ nguyên định dạng gốc
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Dung lượng {formatFileSize(workbook.fileSize)} • {workbook.sheetNames.length} sheet •{' '}
                {numberFmt.format(activeSheet.totalRows)} dòng × {activeSheet.totalCols} cột
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => replaceInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Chọn file khác
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center rounded-xl px-3 py-2.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              Đóng file
            </button>

            <button
              type="button"
              disabled={isExporting || Boolean(processingResult.validationError)}
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              title={`Tải xuống ${outputFileName}`}
            >
              {isExporting ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Tải xuống Excel đã xử lý</span>
            </button>
          </div>
        </div>

        {/* Preserved metadata rows strip (Row 1, Row 2...) */}
        {metadataTexts.length > 0 && (
          <div className="mt-3.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              Dòng thông tin đầu báo cáo (được giữ nguyên khi xuất)
            </div>
            <div className="mt-1.5 space-y-1">
              {metadataTexts.map((item) => (
                <div key={item.rowNumber} className="flex items-baseline gap-2 text-xs text-slate-700">
                  <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-400">
                    Dòng {item.rowNumber}:
                  </span>
                  <span className="truncate" title={item.text}>
                    {item.text}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Export success / error toast banner */}
        {exportNotice && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{exportNotice}</span>
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Column & Rule Configuration */}
      <ConfigBar
        sheetNames={workbook.sheetNames}
        activeSheet={activeSheet}
        columns={processingResult.columns}
        config={config}
        detection={detection}
        validationError={processingResult.validationError}
        onChangeConfig={handleChangeConfig}
        onChangeSheet={handleChangeSheet}
      />

      {/* KPI Summary & Machine Analytics */}
      {!processingResult.validationError && (
        <SummaryStats
          summary={processingResult.summary}
          targetColumnName={targetColName}
          compareColumnName={compareColName}
        />
      )}

      {/* Interactive Preview Table */}
      {!processingResult.validationError ? (
        <PreviewTable result={processingResult} />
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-8 text-center">
          <Sparkles className="mx-auto h-7 w-7 text-amber-500" />
          <p className="mt-2 text-sm font-semibold text-amber-900">
            {processingResult.validationError}
          </p>
          <p className="mt-1 text-xs text-amber-700">
            Hãy chọn đúng Dòng tiêu đề, Cột cần xóa dữ liệu và Cột đối chiếu ở thanh cấu hình phía trên.
          </p>
        </div>
      )}
    </div>
  )
}
