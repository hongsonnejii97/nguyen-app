import { PDFDocument, rgb } from 'pdf-lib'
import type { PdfDpiPreset, PdfExportOptions } from './types'

const MM_TO_PT = 72 / 25.4

export const PAPER_SIZES_PT = {
  a4: { width: 210 * MM_TO_PT, height: 297 * MM_TO_PT }, // 595.28 x 841.89 pt
  letter: { width: 8.5 * 72, height: 11 * 72 }, // 612 x 792 pt
} as const

export interface PdfInputPageImage {
  bytes: Uint8Array
  mimeType: 'image/png' | 'image/jpeg'
  width: number
  height: number
}

export function getMaxLongEdgeForDpi(dpi: PdfDpiPreset): number {
  switch (dpi) {
    case 300:
      return 2480 // ~A4 300 DPI long/short balanced crispness (up to 3508px if vertical -> cap 2800 for speed)
    case 200:
      return 1900
    case 150:
      return 1400
  }
}

export function getJpegQualityForDpi(dpi: PdfDpiPreset): number {
  switch (dpi) {
    case 300:
      return 0.93
    case 200:
      return 0.89
    case 150:
      return 0.82
  }
}

export function buildDefaultPdfFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours(),
  )}${pad(now.getMinutes())}`
  return `scan_tai_lieu_${stamp}.pdf`
}

export function normalizePdfFileName(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return buildDefaultPdfFileName()
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`
}

export function computePageDimensionsPt(
  imgW: number,
  imgH: number,
  options: PdfExportOptions,
): { pageWidth: number; pageHeight: number } {
  if (options.paperSize === 'auto') {
    const marginPt = options.marginMm * MM_TO_PT
    const ptPerPx = 72 / options.dpi
    const rawW = Math.max(72, imgW * ptPerPx) + marginPt * 2
    const rawH = Math.max(72, imgH * ptPerPx) + marginPt * 2
    return { pageWidth: rawW, pageHeight: rawH }
  }

  const base = PAPER_SIZES_PT[options.paperSize]
  const isImageLandscape = imgW > imgH

  let landscape = false
  if (options.orientation === 'landscape') landscape = true
  else if (options.orientation === 'portrait') landscape = false
  else landscape = isImageLandscape

  return landscape
    ? { pageWidth: base.height, pageHeight: base.width }
    : { pageWidth: base.width, pageHeight: base.height }
}

/**
 * Generates a multi-page printable PDF document from processed page images using pdf-lib.
 */
export async function buildPdfFromPageImages(
  pages: PdfInputPageImage[],
  options: PdfExportOptions,
): Promise<{ bytes: Uint8Array; blob: Blob; fileName: string }> {
  if (pages.length === 0) {
    throw new Error('Không có trang tài liệu nào để xuất PDF.')
  }

  const pdfDoc = await PDFDocument.create()
  const finalName = normalizePdfFileName(options.fileName)

  pdfDoc.setTitle(finalName.replace(/\.pdf$/i, ''))
  pdfDoc.setCreator('Nguyen Data Studio — Scan Tài liệu PDF')
  pdfDoc.setProducer('Nguyen Data Studio (pdf-lib)')
  pdfDoc.setCreationDate(new Date())

  const marginPt = options.marginMm * MM_TO_PT

  for (const item of pages) {
    const { pageWidth, pageHeight } = computePageDimensionsPt(
      item.width,
      item.height,
      options,
    )
    const page = pdfDoc.addPage([pageWidth, pageHeight])

    // Pure white background sheet
    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
      color: rgb(1, 1, 1),
    })

    const embedded =
      item.mimeType === 'image/png'
        ? await pdfDoc.embedPng(item.bytes)
        : await pdfDoc.embedJpg(item.bytes)

    const availW = Math.max(20, pageWidth - marginPt * 2)
    const availH = Math.max(20, pageHeight - marginPt * 2)

    const scale = Math.min(availW / item.width, availH / item.height)
    const drawW = item.width * scale
    const drawH = item.height * scale
    const drawX = (pageWidth - drawW) / 2
    const drawY = (pageHeight - drawH) / 2

    page.drawImage(embedded, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    })
  }

  const bytes = await pdfDoc.save({ useObjectStreams: true })
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/pdf',
  })

  return { bytes, blob, fileName: finalName }
}
