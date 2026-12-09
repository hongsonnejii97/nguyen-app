import { useCallback, useEffect, useRef, useState } from 'react'
import { triggerBrowserDownload } from '../machine-dedup/excelEngine'
import { CornerCropOverlay } from './components/CornerCropOverlay'
import { FilterControlPanel } from './components/FilterControlPanel'
import { PageThumbnailRail } from './components/PageThumbnailRail'
import { PdfExportBar } from './components/PdfExportBar'
import { ScanPreviewStage } from './components/ScanPreviewStage'
import { ScannerUploadZone } from './components/ScannerUploadZone'
import { cloneQuad, rotateQuad } from './imageAlgorithms'
import type { RawRgbaImage } from './imageAlgorithms'
import {
  buildDefaultPdfFileName,
  buildPdfFromPageImages,
  getJpegQualityForDpi,
  getMaxLongEdgeForDpi,
} from './pdfExporter'
import type { PdfInputPageImage } from './pdfExporter'
import { createSampleCapturedDocumentFile } from './sampleDocumentGenerator'
import {
  DocumentScannerWorkerClient,
  decodeImageFile,
  rgbaToDataUrl,
  rgbaToEncodedBytes,
} from './scannerClient'
import { DEFAULT_ADJUSTMENTS, FILTER_PRESETS, FULL_FRAME_QUAD } from './types'
import type {
  NormalizedQuad,
  PageRotation,
  PdfExportOptions,
  ScanAdjustments,
  ScanFilterMode,
  ScanPageItem,
} from './types'

const PREVIEW_MAX_LONG_EDGE = 1280

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function nextRotation(current: PageRotation, dir: 'cw' | 'ccw'): PageRotation {
  const delta = dir === 'cw' ? 90 : 270
  return (((current + delta) % 360) as PageRotation)
}

export function DocumentScannerModule() {
  const [pages, setPages] = useState<ScanPageItem[]>([])
  const [activePageId, setActivePageId] = useState<string | null>(null)
  const [isCropping, setIsCropping] = useState(false)

  const [isLoadingFiles, setIsLoadingFiles] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [exportProgressText, setExportProgressText] = useState<string | null>(null)
  const [exportSuccessNotice, setExportSuccessNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [pdfOptions, setPdfOptions] = useState<PdfExportOptions>(() => ({
    fileName: buildDefaultPdfFileName(),
    paperSize: 'a4',
    orientation: 'auto',
    marginMm: 8,
    dpi: 200,
  }))

  // Dedicated background Worker & in-memory high-res RGBA cache per page
  const workerRef = useRef<DocumentScannerWorkerClient | null>(null)
  const sourceCacheRef = useRef<Map<string, RawRgbaImage>>(new Map())
  const pageJobVersionRef = useRef<Map<string, number>>(new Map())
  const debounceTimersRef = useRef<Map<string, number>>(new Map())

  const getWorker = useCallback(() => {
    if (!workerRef.current) {
      workerRef.current = new DocumentScannerWorkerClient()
    }
    return workerRef.current
  }, [])

  useEffect(() => {
    const timers = debounceTimersRef.current
    const cache = sourceCacheRef.current
    return () => {
      for (const t of timers.values()) window.clearTimeout(t)
      timers.clear()
      cache.clear()
      workerRef.current?.dispose()
      workerRef.current = null
    }
  }, [])

  const runPreviewRenderForPage = useCallback(
    async (
      pageId: string,
      params: {
        rotation: PageRotation
        quad: NormalizedQuad
        filterMode: ScanFilterMode
        adjustments: ScanAdjustments
      },
    ) => {
      const sourceRgba = sourceCacheRef.current.get(pageId)
      if (!sourceRgba) return

      const nextVer = (pageJobVersionRef.current.get(pageId) ?? 0) + 1
      pageJobVersionRef.current.set(pageId, nextVer)

      setPages((prev) =>
        prev.map((p) => (p.id === pageId ? { ...p, status: 'processing', errorMessage: undefined } : p)),
      )

      try {
        const worker = getWorker()
        const res = await worker.processPage(sourceRgba, {
          rotation: params.rotation,
          quad: params.quad,
          filterMode: params.filterMode,
          adjustments: params.adjustments,
          maxLongEdge: PREVIEW_MAX_LONG_EDGE,
          includeDewarpedOriginal: true,
        })

        // Ignore stale job if user already triggered a newer change
        if (pageJobVersionRef.current.get(pageId) !== nextVer) return

        const processedMime = params.filterMode === 'bw-crisp' ? 'image/png' : 'image/jpeg'
        const processedUrl = rgbaToDataUrl(res.processed, processedMime, 0.92)
        const dewarpedOriginalUrl = res.dewarped
          ? rgbaToDataUrl(res.dewarped, 'image/jpeg', 0.88)
          : null

        setPages((prev) =>
          prev.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  processedUrl,
                  dewarpedOriginalUrl,
                  processedWidth: res.processed.width,
                  processedHeight: res.processed.height,
                  status: 'ready',
                }
              : p,
          ),
        )
      } catch (err) {
        if (pageJobVersionRef.current.get(pageId) !== nextVer) return
        const msg = err instanceof Error ? err.message : 'Lỗi xử lý trang.'
        setPages((prev) =>
          prev.map((p) =>
            p.id === pageId ? { ...p, status: 'error', errorMessage: msg } : p,
          ),
        )
      }
    },
    [getWorker],
  )

  const handleAddFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      setIsLoadingFiles(true)
      setError(null)
      setExportSuccessNotice(null)

      const worker = getWorker()
      const createdPages: ScanPageItem[] = []
      const failedMessages: string[] = []

      for (const file of files) {
        try {
          const decoded = await decodeImageFile(file)
          const id = `page_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
          sourceCacheRef.current.set(id, decoded.rgba)

          let detectedQuad = cloneQuad(FULL_FRAME_QUAD)
          try {
            detectedQuad = await worker.detectQuad(decoded.rgba, 0)
          } catch {
            detectedQuad = cloneQuad(FULL_FRAME_QUAD)
          }

          const newPage: ScanPageItem = {
            id,
            name: file.name || `anh_tai_lieu_${createdPages.length + 1}.jpg`,
            fileSize: file.size,
            originalUrl: decoded.originalUrl,
            originalWidth: decoded.width,
            originalHeight: decoded.height,
            rotation: 0,
            detectedQuad,
            quad: cloneQuad(detectedQuad),
            filterMode: 'magic-color',
            adjustments: { ...DEFAULT_ADJUSTMENTS },
            processedUrl: null,
            dewarpedOriginalUrl: null,
            processedWidth: 0,
            processedHeight: 0,
            status: 'pending',
          }
          createdPages.push(newPage)
        } catch (err) {
          failedMessages.push(err instanceof Error ? err.message : `Không thể đọc "${file.name}".`)
        }
      }

      if (createdPages.length > 0) {
        setPages((prev) => {
          const merged = [...prev, ...createdPages]
          return merged
        })
        setActivePageId((prevActive) => prevActive ?? createdPages[0].id)
        setIsCropping(false)

        // Kick off preview rendering for each newly added page sequentially so UI stays responsive
        for (const page of createdPages) {
          void runPreviewRenderForPage(page.id, {
            rotation: page.rotation,
            quad: page.quad,
            filterMode: page.filterMode,
            adjustments: page.adjustments,
          })
        }
      }

      if (failedMessages.length > 0) {
        setError(failedMessages.join(' '))
      }

      setIsLoadingFiles(false)
    },
    [getWorker, runPreviewRenderForPage],
  )

  // Support global Ctrl+V clipboard image pasting inside this module
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const pastedImages: File[] = []
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile()
          if (f) {
            const named =
              f.name && f.name !== 'image.png'
                ? f
                : new File([f], `anh_dan_clipboard_${Date.now()}.png`, { type: f.type })
            pastedImages.push(named)
          }
        }
      }
      if (pastedImages.length > 0) {
        e.preventDefault()
        void handleAddFiles(pastedImages)
      }
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [handleAddFiles])

  const handleLoadSample = async () => {
    setIsLoadingFiles(true)
    setError(null)
    try {
      const sampleFile = await createSampleCapturedDocumentFile()
      await handleAddFiles([sampleFile])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo ảnh tài liệu mẫu.')
      setIsLoadingFiles(false)
    }
  }

  const activePage =
    pages.find((p) => p.id === activePageId) ?? pages[0] ?? null
  const activePageIndex = activePage
    ? pages.findIndex((p) => p.id === activePage.id)
    : -1

  const handleMovePage = (id: string, delta: -1 | 1) => {
    setExportSuccessNotice(null)
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === id)
      if (idx < 0) return prev
      const targetIdx = idx + delta
      if (targetIdx < 0 || targetIdx >= prev.length) return prev
      const copy = prev.slice()
      const [moved] = copy.splice(idx, 1)
      copy.splice(targetIdx, 0, moved)
      return copy
    })
  }

  const handleDeletePage = (id: string) => {
    setExportSuccessNotice(null)
    sourceCacheRef.current.delete(id)
    pageJobVersionRef.current.delete(id)
    const timer = debounceTimersRef.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      debounceTimersRef.current.delete(id)
    }

    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === id)
      const nextPages = prev.filter((p) => p.id !== id)
      if (activePageId === id) {
        const fallback = nextPages[Math.min(idx, nextPages.length - 1)]
        setActivePageId(fallback?.id ?? null)
        setIsCropping(false)
      }
      return nextPages
    })
  }

  const handleClearAll = () => {
    for (const t of debounceTimersRef.current.values()) window.clearTimeout(t)
    debounceTimersRef.current.clear()
    sourceCacheRef.current.clear()
    pageJobVersionRef.current.clear()
    setPages([])
    setActivePageId(null)
    setIsCropping(false)
    setError(null)
    setExportSuccessNotice(null)
    setPdfOptions((prev) => ({ ...prev, fileName: buildDefaultPdfFileName() }))
  }

  const handleRotatePage = (id: string, direction: 'cw' | 'ccw') => {
    setExportSuccessNotice(null)
    const target = pages.find((p) => p.id === id)
    if (!target) return

    const updatedRotation = nextRotation(target.rotation, direction)
    const updatedQuad = rotateQuad(target.quad, direction)
    const updatedDetected = rotateQuad(target.detectedQuad, direction)

    setPages((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              rotation: updatedRotation,
              quad: updatedQuad,
              detectedQuad: updatedDetected,
            }
          : p,
      ),
    )

    void runPreviewRenderForPage(id, {
      rotation: updatedRotation,
      quad: updatedQuad,
      filterMode: target.filterMode,
      adjustments: target.adjustments,
    })
  }

  const handleSelectFilterMode = (mode: ScanFilterMode) => {
    if (!activePage) return
    setExportSuccessNotice(null)
    const preset = FILTER_PRESETS.find((p) => p.id === mode) ?? FILTER_PRESETS[0]
    const nextAdjustments = { ...preset.defaultAdjustments }

    setPages((prev) =>
      prev.map((p) =>
        p.id === activePage.id
          ? { ...p, filterMode: mode, adjustments: nextAdjustments }
          : p,
      ),
    )

    void runPreviewRenderForPage(activePage.id, {
      rotation: activePage.rotation,
      quad: activePage.quad,
      filterMode: mode,
      adjustments: nextAdjustments,
    })
  }

  const handleChangeAdjustments = (nextAdjustments: ScanAdjustments) => {
    if (!activePage) return
    setExportSuccessNotice(null)
    const pageId = activePage.id
    const snapshot = {
      rotation: activePage.rotation,
      quad: activePage.quad,
      filterMode: activePage.filterMode,
      adjustments: nextAdjustments,
    }

    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, adjustments: nextAdjustments } : p)),
    )

    const existingTimer = debounceTimersRef.current.get(pageId)
    if (existingTimer) window.clearTimeout(existingTimer)
    const timerId = window.setTimeout(() => {
      debounceTimersRef.current.delete(pageId)
      void runPreviewRenderForPage(pageId, snapshot)
    }, 110)
    debounceTimersRef.current.set(pageId, timerId)
  }

  const handleApplyFilterToAllPages = () => {
    if (!activePage) return
    setExportSuccessNotice(null)
    const mode = activePage.filterMode
    const adj = { ...activePage.adjustments }

    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        filterMode: mode,
        adjustments: { ...adj },
      })),
    )

    for (const p of pages) {
      if (p.id === activePage.id) continue
      void runPreviewRenderForPage(p.id, {
        rotation: p.rotation,
        quad: p.quad,
        filterMode: mode,
        adjustments: adj,
      })
    }
  }

  const handleApplyCropQuad = (nextQuad: NormalizedQuad) => {
    if (!activePage) return
    setExportSuccessNotice(null)
    const cleaned = cloneQuad(nextQuad)
    setPages((prev) =>
      prev.map((p) => (p.id === activePage.id ? { ...p, quad: cleaned } : p)),
    )
    setIsCropping(false)

    void runPreviewRenderForPage(activePage.id, {
      rotation: activePage.rotation,
      quad: cleaned,
      filterMode: activePage.filterMode,
      adjustments: activePage.adjustments,
    })
  }

  const handleDownloadSinglePng = async () => {
    if (!activePage) return
    const source = sourceCacheRef.current.get(activePage.id)
    if (!source) return
    setError(null)

    try {
      const worker = getWorker()
      const res = await worker.processPage(source, {
        rotation: activePage.rotation,
        quad: activePage.quad,
        filterMode: activePage.filterMode,
        adjustments: activePage.adjustments,
        maxLongEdge: getMaxLongEdgeForDpi(300),
        includeDewarpedOriginal: false,
      })
      const pngBytes = await rgbaToEncodedBytes(res.processed, 'image/png')
      const blob = new Blob([pngBytes.buffer as ArrayBuffer], { type: 'image/png' })
      const base = activePage.name.replace(/\.[^.]+$/, '') || `trang_${activePageIndex + 1}`
      triggerBrowserDownload(blob, `${base}_scan.png`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xuất ảnh PNG.')
    }
  }

  const handleExportPdf = async () => {
    if (pages.length === 0) return
    setIsExporting(true)
    setError(null)
    setExportSuccessNotice(null)

    try {
      const worker = getWorker()
      const maxLongEdge = getMaxLongEdgeForDpi(pdfOptions.dpi)
      const jpegQuality = getJpegQualityForDpi(pdfOptions.dpi)
      const encodedPages: PdfInputPageImage[] = []

      for (let i = 0; i < pages.length; i++) {
        const page = pages[i]
        setExportProgressText(`Đang scan trang ${i + 1}/${pages.length} (${pdfOptions.dpi} DPI)...`)

        const source = sourceCacheRef.current.get(page.id)
        if (!source) {
          throw new Error(`Không tìm thấy dữ liệu ảnh gốc của trang ${i + 1}.`)
        }

        const res = await worker.processPage(source, {
          rotation: page.rotation,
          quad: page.quad,
          filterMode: page.filterMode,
          adjustments: page.adjustments,
          maxLongEdge,
          includeDewarpedOriginal: false,
        })

        // Use lossless PNG for B&W crisp text (zero JPEG mosquito artifacts); high-quality JPEG for color/gray
        const mimeType: 'image/png' | 'image/jpeg' =
          page.filterMode === 'bw-crisp' ? 'image/png' : 'image/jpeg'
        const bytes = await rgbaToEncodedBytes(res.processed, mimeType, jpegQuality)

        encodedPages.push({
          bytes,
          mimeType,
          width: res.processed.width,
          height: res.processed.height,
        })
      }

      setExportProgressText('Đang đóng gói file PDF...')
      const pdfResult = await buildPdfFromPageImages(encodedPages, pdfOptions)
      triggerBrowserDownload(pdfResult.blob, pdfResult.fileName)

      setExportSuccessNotice(
        `Đã xuất thành công "${pdfResult.fileName}" (${pages.length} trang • ${pdfOptions.dpi} DPI • ${formatFileSize(
          pdfResult.bytes.byteLength,
        )}).`,
      )
    } catch (err) {
      setError(err instanceof Error ? `Lỗi xuất PDF: ${err.message}` : 'Không thể tạo file PDF.')
    } finally {
      setIsExporting(false)
      setExportProgressText(null)
    }
  }

  if (pages.length === 0 || !activePage) {
    return (
      <ScannerUploadZone
        isLoading={isLoadingFiles}
        error={error}
        onFilesSelected={(files) => void handleAddFiles(files)}
        onLoadSample={() => void handleLoadSample()}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* Top PDF Settings & Export Action Bar */}
      <PdfExportBar
        pageCount={pages.length}
        options={pdfOptions}
        isExporting={isExporting}
        exportProgressText={exportProgressText}
        exportSuccessNotice={exportSuccessNotice}
        error={error}
        onChangeOptions={(patch) => {
          setExportSuccessNotice(null)
          setPdfOptions((prev) => ({ ...prev, ...patch }))
        }}
        onExportPdf={() => void handleExportPdf()}
        onAddFiles={(files) => void handleAddFiles(files)}
        onClearAll={handleClearAll}
      />

      {/* Main 3-Column Studio Workspace */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Left: Multi-page Thumbnail Rail */}
        <PageThumbnailRail
          pages={pages}
          activePageId={activePage.id}
          onSelectPage={(id) => {
            setActivePageId(id)
            setIsCropping(false)
          }}
          onAddFiles={(files) => void handleAddFiles(files)}
          onMovePage={handleMovePage}
          onRotatePage={handleRotatePage}
          onDeletePage={handleDeletePage}
        />

        {/* Center: Preview Stage OR 4-Corner Perspective Cropper */}
        {isCropping ? (
          <div className="min-w-0 flex-1">
            <CornerCropOverlay
              key={`${activePage.id}_${activePage.rotation}`}
              imageUrl={activePage.originalUrl}
              rotation={activePage.rotation}
              initialQuad={activePage.quad}
              detectedQuad={activePage.detectedQuad}
              onApply={handleApplyCropQuad}
              onCancel={() => setIsCropping(false)}
            />
          </div>
        ) : (
          <ScanPreviewStage
            page={activePage}
            pageIndex={activePageIndex}
            totalPages={pages.length}
            onOpenCropper={() => setIsCropping(true)}
            onRotate={(dir) => handleRotatePage(activePage.id, dir)}
            onDownloadSinglePng={() => void handleDownloadSinglePng()}
          />
        )}

        {/* Right: Scan Filter Presets & Fine-Tuning Sliders */}
        <FilterControlPanel
          filterMode={activePage.filterMode}
          adjustments={activePage.adjustments}
          totalPages={pages.length}
          onSelectMode={handleSelectFilterMode}
          onChangeAdjustments={handleChangeAdjustments}
          onApplyToAllPages={handleApplyFilterToAllPages}
        />
      </div>
    </div>
  )
}
