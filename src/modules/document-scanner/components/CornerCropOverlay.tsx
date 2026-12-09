import { Check, Maximize2, Scan, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { cloneQuad } from '../imageAlgorithms'
import { FULL_FRAME_QUAD } from '../types'
import type { NormalizedQuad, PageRotation } from '../types'

interface CornerCropOverlayProps {
  imageUrl: string
  rotation: PageRotation
  initialQuad: NormalizedQuad
  detectedQuad: NormalizedQuad
  onApply: (quad: NormalizedQuad) => void
  onCancel: () => void
}

const CORNER_LABELS = ['Trên-Trái', 'Trên-Phải', 'Dưới-Phải', 'Dưới-Trái'] as const

/**
 * Interactive 4-corner perspective cropper rendered over the rotated source photo,
 * complete with pointer-captured drag handles and a 2.5x magnifier loupe for pixel-accurate alignment.
 */
export function CornerCropOverlay({
  imageUrl,
  rotation,
  initialQuad,
  detectedQuad,
  onApply,
  onCancel,
}: CornerCropOverlayProps) {
  const [quad, setQuad] = useState<NormalizedQuad>(() => cloneQuad(initialQuad))
  const [rotatedDataUrl, setRotatedDataUrl] = useState<string | null>(null)
  const [activeHandle, setActiveHandle] = useState<number | null>(null)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const sourceImgRef = useRef<HTMLImageElement | null>(null)
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null)

  // Produce a rotated copy of the display source image if rotation !== 0 so corner coordinates match visually
  useEffect(() => {
    if (rotation === 0) return
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      const canvas = document.createElement('canvas')
      const swap = rotation === 90 || rotation === 270
      canvas.width = swap ? img.naturalHeight : img.naturalWidth
      canvas.height = swap ? img.naturalWidth : img.naturalHeight
      const ctx = canvas.getContext('2d')!
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.rotate((rotation * Math.PI) / 180)
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
      setRotatedDataUrl(canvas.toDataURL('image/jpeg', 0.92))
    }
    img.src = imageUrl
    return () => {
      cancelled = true
    }
  }, [imageUrl, rotation])

  const rotatedSourceUrl = rotation === 0 ? imageUrl : (rotatedDataUrl ?? imageUrl)

  // Render 2.5x magnifier loupe whenever a corner handle is actively dragged
  useEffect(() => {
    if (activeHandle === null) return
    const canvas = loupeCanvasRef.current
    const img = sourceImgRef.current
    if (!canvas || !img || !img.complete || img.naturalWidth === 0) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const size = canvas.width
    const pt = quad[activeHandle]
    const cx = pt.x * img.naturalWidth
    const cy = pt.y * img.naturalHeight
    const sampleSpan = Math.max(48, Math.min(img.naturalWidth, img.naturalHeight) * 0.14)

    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(
      img,
      cx - sampleSpan / 2,
      cy - sampleSpan / 2,
      sampleSpan,
      sampleSpan,
      0,
      0,
      size,
      size,
    )

    // Crisp crosshair
    const half = size / 2
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.92)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(half - 16, half)
    ctx.lineTo(half + 16, half)
    ctx.moveTo(half, half - 16)
    ctx.lineTo(half, half + 16)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(half, half, 5, 0, Math.PI * 2)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.stroke()
  }, [activeHandle, quad])

  const updatePointFromEvent = (index: number, e: ReactPointerEvent) => {
    const el = stageRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))

    setQuad((prev) => {
      const next = cloneQuad(prev)
      next[index] = { x: nx, y: ny }
      return next
    })
  }

  const handlePointerDown = (index: number, e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setActiveHandle(index)
    updatePointFromEvent(index, e)
  }

  const handlePointerMove = (index: number, e: ReactPointerEvent<HTMLDivElement>) => {
    if (activeHandle !== index) return
    updatePointFromEvent(index, e)
  }

  const handlePointerUp = (index: number, e: ReactPointerEvent<HTMLDivElement>) => {
    if (activeHandle !== index) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setActiveHandle(null)
  }

  const polygonPointsAttr = quad
    .map((p) => `${(p.x * 100).toFixed(3)},${(p.y * 100).toFixed(3)}`)
    .join(' ')

  return (
    <div className="flex flex-col rounded-2xl border border-blue-200 bg-slate-900 text-white shadow-sm">
      {/* Top Crop Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Căn chỉnh 4 góc tài liệu</h3>
          <p className="text-xs text-slate-400">
            Kéo 4 chấm tròn vào đúng 4 góc tờ giấy để kéo phẳng góc chụp nghiêng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQuad(cloneQuad(detectedQuad))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            <Scan className="h-3.5 w-3.5 text-blue-400" />
            Tự nhận diện lại
          </button>

          <button
            type="button"
            onClick={() => setQuad(cloneQuad(FULL_FRAME_QUAD))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
            Chọn toàn ảnh
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            Hủy
          </button>

          <button
            type="button"
            onClick={() => onApply(quad)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500"
          >
            <Check className="h-3.5 w-3.5" />
            Áp dụng cắt phẳng
          </button>
        </div>
      </div>

      {/* Interactive Image + SVG Quad + Magnifier Loupe */}
      <div className="relative flex min-h-[460px] items-center justify-center overflow-hidden p-6 select-none">
        <div
          ref={stageRef}
          className="relative inline-block max-h-[560px] max-w-full touch-none"
        >
          <img
            ref={sourceImgRef}
            src={rotatedSourceUrl}
            alt="Ảnh gốc để căn 4 góc"
            draggable={false}
            className="block max-h-[560px] max-w-full rounded-md object-contain select-none"
          />

          {/* Shaded exterior + crisp quadrilateral edge lines */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <mask id="crop-quad-cutout">
                <rect x="0" y="0" width="100" height="100" fill="white" />
                <polygon points={polygonPointsAttr} fill="black" />
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              width="100"
              height="100"
              fill="rgba(15, 23, 42, 0.52)"
              mask="url(#crop-quad-cutout)"
            />
            <polygon
              points={polygonPointsAttr}
              fill="rgba(59, 130, 246, 0.08)"
              stroke="#3b82f6"
              strokeWidth="0.65"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* 4 Draggable Corner Handles */}
          {quad.map((pt, idx) => {
            const isDragging = activeHandle === idx
            return (
              <div
                key={idx}
                onPointerDown={(e) => handlePointerDown(idx, e)}
                onPointerMove={(e) => handlePointerMove(idx, e)}
                onPointerUp={(e) => handlePointerUp(idx, e)}
                onPointerCancel={(e) => handlePointerUp(idx, e)}
                title={`Kéo góc ${CORNER_LABELS[idx]}`}
                style={{
                  left: `${pt.x * 100}%`,
                  top: `${pt.y * 100}%`,
                }}
                className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full transition-transform active:cursor-grabbing ${
                  isDragging ? 'scale-125' : 'hover:scale-110'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full border-2 border-white shadow-md ${
                    isDragging ? 'bg-amber-400 ring-4 ring-amber-400/35' : 'bg-blue-600 ring-4 ring-blue-500/25'
                  }`}
                />
              </div>
            )
          })}
        </div>

        {/* 2.5x Magnifier Loupe shown in opposite corner while dragging */}
        {activeHandle !== null && (
          <div
            className={`pointer-events-none absolute top-4 z-20 overflow-hidden rounded-full border-2 border-white/90 bg-slate-950 shadow-2xl ${
              quad[activeHandle].x < 0.5 ? 'right-4' : 'left-4'
            }`}
          >
            <canvas ref={loupeCanvasRef} width={132} height={132} className="block h-32 w-32" />
            <div className="bg-slate-900/90 py-1 text-center text-[10px] font-semibold text-blue-300">
              {CORNER_LABELS[activeHandle]} (2.5×)
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
