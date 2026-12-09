import {
  detectDocumentQuad,
  processDocumentImage,
  rotateRgbaImage,
} from './imageAlgorithms'
import type {
  NormalizedQuad,
  PageRotation,
  ScanAdjustments,
  ScanFilterMode,
} from './types'

export type WorkerRequest =
  | {
      id: number
      type: 'detect-quad'
      width: number
      height: number
      rotation: PageRotation
      buffer: ArrayBuffer
    }
  | {
      id: number
      type: 'process-page'
      width: number
      height: number
      rotation: PageRotation
      quad: NormalizedQuad
      filterMode: ScanFilterMode
      adjustments: ScanAdjustments
      maxLongEdge: number
      includeDewarpedOriginal: boolean
      buffer: ArrayBuffer
    }

export type WorkerResponse =
  | {
      id: number
      type: 'detect-quad-result'
      quad: NormalizedQuad
    }
  | {
      id: number
      type: 'process-page-result'
      processedWidth: number
      processedHeight: number
      processedBuffer: ArrayBuffer
      dewarpedBuffer?: ArrayBuffer
    }
  | {
      id: number
      type: 'error'
      message: string
    }

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'detect-quad') {
      const source = {
        data: new Uint8ClampedArray(msg.buffer),
        width: msg.width,
        height: msg.height,
      }
      const rotated = rotateRgbaImage(source, msg.rotation)
      const quad = detectDocumentQuad(rotated)
      const response: WorkerResponse = {
        id: msg.id,
        type: 'detect-quad-result',
        quad,
      }
      self.postMessage(response)
      return
    }

    if (msg.type === 'process-page') {
      const source = {
        data: new Uint8ClampedArray(msg.buffer),
        width: msg.width,
        height: msg.height,
      }
      const { dewarped, processed } = processDocumentImage(source, {
        rotation: msg.rotation,
        quad: msg.quad,
        filterMode: msg.filterMode,
        adjustments: msg.adjustments,
        maxLongEdge: msg.maxLongEdge,
      })

      const processedBuf = processed.data.buffer as ArrayBuffer
      const transferList: Transferable[] = [processedBuf]
      let dewarpedBuf: ArrayBuffer | undefined
      if (msg.includeDewarpedOriginal) {
        dewarpedBuf = dewarped.data.buffer as ArrayBuffer
        transferList.push(dewarpedBuf)
      }

      const response: WorkerResponse = {
        id: msg.id,
        type: 'process-page-result',
        processedWidth: processed.width,
        processedHeight: processed.height,
        processedBuffer: processedBuf,
        dewarpedBuffer: dewarpedBuf,
      }
      self.postMessage(response, { transfer: transferList })
    }
  } catch (err) {
    const response: WorkerResponse = {
      id: msg.id,
      type: 'error',
      message: err instanceof Error ? err.message : 'Lỗi xử lý ảnh tài liệu.',
    }
    self.postMessage(response)
  }
}
