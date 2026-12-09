export interface Point2D {
  x: number
  y: number
}

/**
 * Four document corner coordinates normalized to [0..1] in the current (rotated) source image.
 * Always ordered as [TopLeft, TopRight, BottomRight, BottomLeft].
 */
export type NormalizedQuad = [Point2D, Point2D, Point2D, Point2D]

export type ScanFilterMode =
  | 'magic-color'
  | 'bw-crisp'
  | 'grayscale'
  | 'light-enhance'
  | 'original'

export interface ScanAdjustments {
  /** 0..100 — Controls paper background whitening / shadow removal intensity (default 65) */
  whiteness: number
  /** -50..50 — Ink contrast boost (default 15) */
  contrast: number
  /** 0..100 — Edge-preserving unsharp mask strength (default 55) */
  sharpness: number
  /** -50..50 — Overall brightness offset (default 0) */
  brightness: number
}

export type PageRotation = 0 | 90 | 180 | 270

export type PdfPaperSize = 'a4' | 'letter' | 'auto'
export type PdfOrientation = 'auto' | 'portrait' | 'landscape'
export type PdfMarginPreset = 0 | 8 | 15
export type PdfDpiPreset = 150 | 200 | 300

export interface PdfExportOptions {
  fileName: string
  paperSize: PdfPaperSize
  orientation: PdfOrientation
  marginMm: PdfMarginPreset
  dpi: PdfDpiPreset
}

export interface ScanPageItem {
  id: string
  name: string
  fileSize: number
  /** Base decoded source image data URL (unrotated original) */
  originalUrl: string
  originalWidth: number
  originalHeight: number
  rotation: PageRotation
  /** Auto-detected quad for quick reset (normalized to rotated image space) */
  detectedQuad: NormalizedQuad
  /** Active quad used for perspective dewarp */
  quad: NormalizedQuad
  filterMode: ScanFilterMode
  adjustments: ScanAdjustments
  /** Rendered processed preview data URL (and dimensions) */
  processedUrl: string | null
  /** Unfiltered perspective-dewarped data URL for exact Before/After comparison */
  dewarpedOriginalUrl: string | null
  processedWidth: number
  processedHeight: number
  status: 'pending' | 'processing' | 'ready' | 'error'
  errorMessage?: string
}

export const FULL_FRAME_QUAD: NormalizedQuad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
]

export const DEFAULT_ADJUSTMENTS: ScanAdjustments = {
  whiteness: 65,
  contrast: 15,
  sharpness: 55,
  brightness: 0,
}

export interface FilterPresetMeta {
  id: ScanFilterMode
  label: string
  shortLabel: string
  description: string
  defaultAdjustments: ScanAdjustments
}

export const FILTER_PRESETS: FilterPresetMeta[] = [
  {
    id: 'magic-color',
    label: 'Siêu nét có màu',
    shortLabel: 'Siêu nét màu',
    description: 'Khử bóng, nền trắng tinh, chữ sắc cạnh, giữ nguyên dấu đỏ & chữ ký xanh.',
    defaultAdjustments: { whiteness: 65, contrast: 15, sharpness: 55, brightness: 0 },
  },
  {
    id: 'bw-crisp',
    label: 'Đen trắng siêu nét',
    shortLabel: 'Đen trắng B&W',
    description: 'Ngưỡng thích ứng Sauvola chống răng cưa, tối ưu cho hợp đồng & hóa đơn mờ.',
    defaultAdjustments: { whiteness: 60, contrast: 20, sharpness: 50, brightness: 0 },
  },
  {
    id: 'grayscale',
    label: 'Xám sắc nét',
    shortLabel: 'Thang xám',
    description: 'Khử bóng đổ và tăng độ nét chữ, giữ sắc độ xám cho biểu đồ / hình vẽ.',
    defaultAdjustments: { whiteness: 60, contrast: 15, sharpness: 50, brightness: 0 },
  },
  {
    id: 'light-enhance',
    label: 'Làm sáng tự nhiên',
    shortLabel: 'Sáng tự nhiên',
    description: 'Giữ nguyên tông màu nền tài liệu, chỉ làm sáng nhẹ và làm rõ nét chữ.',
    defaultAdjustments: { whiteness: 35, contrast: 10, sharpness: 45, brightness: 5 },
  },
  {
    id: 'original',
    label: 'Ảnh gốc kéo phẳng',
    shortLabel: 'Ảnh gốc',
    description: 'Chỉ cắt 4 góc làm phẳng tài liệu, không áp bộ lọc màu.',
    defaultAdjustments: { whiteness: 0, contrast: 0, sharpness: 0, brightness: 0 },
  },
]
