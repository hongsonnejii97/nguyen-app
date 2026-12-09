import {
  detectDocumentQuad,
  processDocumentImage,
  rotateRgbaImage,
} from './imageAlgorithms'
import type { RawRgbaImage } from './imageAlgorithms'
import type { WorkerRequest, WorkerResponse } from './scannerWorker'
import type {
  NormalizedQuad,
  PageRotation,
  ScanAdjustments,
  ScanFilterMode,
} from './types'

const MAX_STORED_SOURCE_LONG_EDGE = 2600

export interface DecodedSourceAsset {
  rgba: RawRgbaImage
  originalUrl: string
  width: number
  height: number
}

/**
 * Decodes an uploaded image File into an RGBA buffer (respecting EXIF orientation via
 * createImageBitmap where supported) and caps extreme camera resolutions cleanly at 300 DPI range.
 */
export async function decodeImageFile(file: File): Promise<DecodedSourceAsset> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|bmp)$/i.test(file.name)) {
    throw new Error(
      `File "${file.name}" không phải định dạng ảnh được hỗ trợ (JPG, PNG, WEBP, BMP).`,
    )
  }

  let drawSource: CanvasImageSource
  let natW = 0
  let natH = 0
  let cleanup: () => void = () => {}

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      drawSource = bitmap
      natW = bitmap.width
      natH = bitmap.height
      cleanup = () => bitmap.close()
    } catch {
      const loaded = await loadHtmlImageFromFile(file)
      drawSource = loaded.img
      natW = loaded.img.naturalWidth
      natH = loaded.img.naturalHeight
      cleanup = loaded.cleanup
    }
  } else {
    const loaded = await loadHtmlImageFromFile(file)
    drawSource = loaded.img
    natW = loaded.img.naturalWidth
    natH = loaded.img.naturalHeight
    cleanup = loaded.cleanup
  }

  try {
    if (natW <= 0 || natH <= 0) {
      throw new Error(`Không thể đọc kích thước ảnh "${file.name}".`)
    }

    const longEdge = Math.max(natW, natH)
    const scale = longEdge > MAX_STORED_SOURCE_LONG_EDGE ? MAX_STORED_SOURCE_LONG_EDGE / longEdge : 1
    const width = Math.max(1, Math.round(natW * scale))
    const height = Math.max(1, Math.round(natH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.')

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(drawSource, 0, 0, width, height)

    const imgData = ctx.getImageData(0, 0, width, height)

    // Create a crisp preview-sized data URL for CornerCropOverlay display
    const previewLong = Math.min(longEdge, 1400)
    const pScale = previewLong / Math.max(width, height)
    let originalUrl: string
    if (pScale < 0.98) {
      const pCanvas = document.createElement('canvas')
      pCanvas.width = Math.max(1, Math.round(width * pScale))
      pCanvas.height = Math.max(1, Math.round(height * pScale))
      const pCtx = pCanvas.getContext('2d')!
      pCtx.drawImage(canvas, 0, 0, pCanvas.width, pCanvas.height)
      originalUrl = pCanvas.toDataURL('image/jpeg', 0.9)
    } else {
      originalUrl = canvas.toDataURL('image/jpeg', 0.92)
    }

    return {
      rgba: { data: imgData.data, width, height },
      originalUrl,
      width,
      height,
    }
  } finally {
    cleanup()
  }
}

function loadHtmlImageFromFile(
  file: File,
): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(url) })
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`Không thể giải mã hình ảnh "${file.name}".`))
    }
    img.src = url
  })
}

export function rgbaToDataUrl(
  rgba: RawRgbaImage,
  mimeType: 'image/png' | 'image/jpeg' = 'image/jpeg',
  quality = 0.92,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = rgba.width
  canvas.height = rgba.height
  const ctx = canvas.getContext('2d')!
  const imgData = new ImageData(new Uint8ClampedArray(rgba.data), rgba.width, rgba.height)
  ctx.putImageData(imgData, 0, 0)
  return mimeType === 'image/png'
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', quality)
}

export async function rgbaToEncodedBytes(
  rgba: RawRgbaImage,
  mimeType: 'image/png' | 'image/jpeg',
  quality = 0.92,
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = rgba.width
  canvas.height = rgba.height
  const ctx = canvas.getContext('2d')!
  const imgData = new ImageData(new Uint8ClampedArray(rgba.data), rgba.width, rgba.height)
  ctx.putImageData(imgData, 0, 0)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Không thể nén ảnh trang tài liệu.'))),
      mimeType,
      mimeType === 'image/jpeg' ? quality : undefined,
    )
  })

  return new Uint8Array(await blob.arrayBuffer())
}

interface PendingJob {
  resolve: (value: WorkerResponse) => void
  reject: (err: Error) => void
}

/**
 * Manages a dedicated background Web Worker for non-blocking high-resolution document scanning,
 * with transparent main-thread fallback if Web Workers are unavailable.
 */
export class DocumentScannerWorkerClient {
  private worker: Worker | null = null
  private nextId = 1
  private pending = new Map<number, PendingJob>()

  constructor() {
    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./scannerWorker.ts', import.meta.url), {
          type: 'module',
        })
        this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
          const msg = event.data
          const job = this.pending.get(msg.id)
          if (!job) return
          this.pending.delete(msg.id)
          if (msg.type === 'error') {
            job.reject(new Error(msg.message))
          } else {
            job.resolve(msg)
          }
        }
        this.worker.onerror = () => {
          // Gracefully degrade to main-thread execution on worker load issues
          this.terminateWorkerOnly()
        }
      } catch {
        this.worker = null
      }
    }
  }

  private terminateWorkerOnly(): void {
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
    for (const [, job] of this.pending) {
      job.reject(new Error('Worker xử lý ảnh đã khởi động lại.'))
    }
    this.pending.clear()
  }

  dispose(): void {
    this.terminateWorkerOnly()
  }

  async detectQuad(source: RawRgbaImage, rotation: PageRotation): Promise<NormalizedQuad> {
    if (!this.worker) {
      const rotated = rotateRgbaImage(source, rotation)
      return detectDocumentQuad(rotated)
    }

    const id = this.nextId++
    const copyBuf = source.data.slice().buffer as ArrayBuffer
    const req: WorkerRequest = {
      id,
      type: 'detect-quad',
      width: source.width,
      height: source.height,
      rotation,
      buffer: copyBuf,
    }

    const res = await this.dispatch(id, req, [copyBuf])
    if (res.type !== 'detect-quad-result') {
      throw new Error('Phản hồi không hợp lệ khi nhận diện 4 góc.')
    }
    return res.quad
  }

  async processPage(
    source: RawRgbaImage,
    options: {
      rotation: PageRotation
      quad: NormalizedQuad
      filterMode: ScanFilterMode
      adjustments: ScanAdjustments
      maxLongEdge: number
      includeDewarpedOriginal: boolean
    },
  ): Promise<{ processed: RawRgbaImage; dewarped?: RawRgbaImage }> {
    if (!this.worker) {
      const result = processDocumentImage(source, options)
      return {
        processed: result.processed,
        dewarped: options.includeDewarpedOriginal ? result.dewarped : undefined,
      }
    }

    const id = this.nextId++
    const copyBuf = source.data.slice().buffer as ArrayBuffer
    const req: WorkerRequest = {
      id,
      type: 'process-page',
      width: source.width,
      height: source.height,
      rotation: options.rotation,
      quad: options.quad,
      filterMode: options.filterMode,
      adjustments: options.adjustments,
      maxLongEdge: options.maxLongEdge,
      includeDewarpedOriginal: options.includeDewarpedOriginal,
      buffer: copyBuf,
    }

    const res = await this.dispatch(id, req, [copyBuf])
    if (res.type !== 'process-page-result') {
      throw new Error('Phản hồi không hợp lệ khi xử lý trang scan.')
    }

    return {
      processed: {
        data: new Uint8ClampedArray(res.processedBuffer),
        width: res.processedWidth,
        height: res.processedHeight,
      },
      dewarped: res.dewarpedBuffer
        ? {
            data: new Uint8ClampedArray(res.dewarpedBuffer),
            width: res.processedWidth,
            height: res.processedHeight,
          }
        : undefined,
    }
  }

  private dispatch(
    id: number,
    req: WorkerRequest,
    transfer: Transferable[],
  ): Promise<WorkerResponse> {
    return new Promise((resolve, reject) => {
      if (!this.worker) {
        reject(new Error('Worker không khả dụng.'))
        return
      }
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage(req, transfer)
    })
  }
}
