import { FULL_FRAME_QUAD } from './types'
import type {
  NormalizedQuad,
  PageRotation,
  Point2D,
  ScanAdjustments,
  ScanFilterMode,
} from './types'

export interface RawRgbaImage {
  data: Uint8ClampedArray
  width: number
  height: number
}

function clampByte(v: number): number {
  if (v <= 0) return 0
  if (v >= 255) return 255
  return v | 0
}

function clamp01(v: number): number {
  if (v < 0) return 0
  if (v > 1) return 1
  return v
}

export function cloneQuad(quad: NormalizedQuad): NormalizedQuad {
  return [
    { x: quad[0].x, y: quad[0].y },
    { x: quad[1].x, y: quad[1].y },
    { x: quad[2].x, y: quad[2].y },
    { x: quad[3].x, y: quad[3].y },
  ]
}

export function isFullFrameQuad(quad: NormalizedQuad, epsilon = 0.004): boolean {
  return (
    Math.abs(quad[0].x) <= epsilon &&
    Math.abs(quad[0].y) <= epsilon &&
    Math.abs(quad[1].x - 1) <= epsilon &&
    Math.abs(quad[1].y) <= epsilon &&
    Math.abs(quad[2].x - 1) <= epsilon &&
    Math.abs(quad[2].y - 1) <= epsilon &&
    Math.abs(quad[3].x) <= epsilon &&
    Math.abs(quad[3].y - 1) <= epsilon
  )
}

export function orderQuadPoints(points: [Point2D, Point2D, Point2D, Point2D]): NormalizedQuad {
  // Sort by y+x -> min is TL, max is BR; sort remaining by x-y -> max is TR, min is BL
  const indexed = points.map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }))
  let tlIdx = 0
  let brIdx = 0
  for (let i = 1; i < 4; i++) {
    if (indexed[i].x + indexed[i].y < indexed[tlIdx].x + indexed[tlIdx].y) tlIdx = i
    if (indexed[i].x + indexed[i].y > indexed[brIdx].x + indexed[brIdx].y) brIdx = i
  }
  if (tlIdx === brIdx) {
    return cloneQuad(FULL_FRAME_QUAD)
  }

  const remaining = [0, 1, 2, 3].filter((i) => i !== tlIdx && i !== brIdx)
  const [a, b] = remaining
  const trIdx = indexed[a].x - indexed[a].y >= indexed[b].x - indexed[b].y ? a : b
  const blIdx = trIdx === a ? b : a

  return [indexed[tlIdx], indexed[trIdx], indexed[brIdx], indexed[blIdx]]
}

export function rotateQuad(
  quad: NormalizedQuad,
  direction: 'cw' | 'ccw',
): NormalizedQuad {
  const transformed = quad.map((p) =>
    direction === 'cw' ? { x: 1 - p.y, y: p.x } : { x: p.y, y: 1 - p.x },
  ) as [Point2D, Point2D, Point2D, Point2D]

  // Re-index cleanly: CW shifts [TL, TR, BR, BL] -> [BL', TL', TR', BR'] so order stays [TL, TR, BR, BL]
  if (direction === 'cw') {
    return [transformed[3], transformed[0], transformed[1], transformed[2]]
  }
  return [transformed[1], transformed[2], transformed[3], transformed[0]]
}

export function rotateRgbaImage(image: RawRgbaImage, rotation: PageRotation): RawRgbaImage {
  if (rotation === 0) return image

  const { data, width, height } = image
  if (rotation === 180) {
    const out = new Uint8ClampedArray(data.length)
    const totalPixels = width * height
    for (let i = 0; i < totalPixels; i++) {
      const srcOff = i * 4
      const dstOff = (totalPixels - 1 - i) * 4
      out[dstOff] = data[srcOff]
      out[dstOff + 1] = data[srcOff + 1]
      out[dstOff + 2] = data[srcOff + 2]
      out[dstOff + 3] = data[srcOff + 3]
    }
    return { data: out, width, height }
  }

  const outW = height
  const outH = width
  const out = new Uint8ClampedArray(data.length)

  if (rotation === 90) {
    for (let y = 0; y < height; y++) {
      const dstX = height - 1 - y
      for (let x = 0; x < width; x++) {
        const srcOff = (y * width + x) * 4
        const dstOff = (x * outW + dstX) * 4
        out[dstOff] = data[srcOff]
        out[dstOff + 1] = data[srcOff + 1]
        out[dstOff + 2] = data[srcOff + 2]
        out[dstOff + 3] = data[srcOff + 3]
      }
    }
  } else {
    // 270 deg (90 CCW)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dstY = width - 1 - x
        const srcOff = (y * width + x) * 4
        const dstOff = (dstY * outW + y) * 4
        out[dstOff] = data[srcOff]
        out[dstOff + 1] = data[srcOff + 1]
        out[dstOff + 2] = data[srcOff + 2]
        out[dstOff + 3] = data[srcOff + 3]
      }
    }
  }

  return { data: out, width: outW, height: outH }
}

/**
 * Solves an 8x8 linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solveLinearSystem8(A: number[][], b: number[]): number[] | null {
  const n = 8
  const M = A.map((row, i) => [...row, b[i]])

  for (let col = 0; col < n; col++) {
    let pivotRow = col
    let maxAbs = Math.abs(M[col][col])
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col])
      if (val > maxAbs) {
        maxAbs = val
        pivotRow = row
      }
    }

    if (maxAbs < 1e-10) return null
    if (pivotRow !== col) {
      const tmp = M[col]
      M[col] = M[pivotRow]
      M[pivotRow] = tmp
    }

    const pivot = M[col][col]
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = M[row][col]
      if (factor === 0) continue
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j]
      }
    }
  }

  return M.map((row) => row[n])
}

/**
 * Computes 3x3 homography matrix mapping 4 `from` points to 4 `to` points.
 * Returned as a 9-element tuple [h0..h7, 1].
 */
export function computeHomography(
  from: [Point2D, Point2D, Point2D, Point2D],
  to: [Point2D, Point2D, Point2D, Point2D],
): number[] | null {
  const A: number[][] = []
  const b: number[] = []

  for (let i = 0; i < 4; i++) {
    const sx = from[i].x
    const sy = from[i].y
    const dx = to[i].x
    const dy = to[i].y
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy])
    b.push(dx)
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy])
    b.push(dy)
  }

  const sol = solveLinearSystem8(A, b)
  if (!sol) return null
  return [...sol, 1]
}

export function applyHomographyPoint(H: number[], x: number, y: number): Point2D {
  const w = H[6] * x + H[7] * y + H[8]
  if (Math.abs(w) < 1e-9) return { x: 0, y: 0 }
  return {
    x: (H[0] * x + H[1] * y + H[2]) / w,
    y: (H[3] * x + H[4] * y + H[5]) / w,
  }
}

export function resizeRgbaBilinear(
  image: RawRgbaImage,
  targetW: number,
  targetH: number,
): RawRgbaImage {
  const { data, width, height } = image
  if (width === targetW && height === targetH) {
    return { data: new Uint8ClampedArray(data), width, height }
  }

  const out = new Uint8ClampedArray(targetW * targetH * 4)
  const scaleX = width / targetW
  const scaleY = height / targetH

  for (let y = 0; y < targetH; y++) {
    const sy = (y + 0.5) * scaleY - 0.5
    const y0 = Math.max(0, Math.min(height - 1, Math.floor(sy)))
    const y1 = Math.min(height - 1, y0 + 1)
    const fy = Math.max(0, sy - y0)
    const row0 = y0 * width
    const row1 = y1 * width

    for (let x = 0; x < targetW; x++) {
      const sx = (x + 0.5) * scaleX - 0.5
      const x0 = Math.max(0, Math.min(width - 1, Math.floor(sx)))
      const x1 = Math.min(width - 1, x0 + 1)
      const fx = Math.max(0, sx - x0)

      const w00 = (1 - fx) * (1 - fy)
      const w10 = fx * (1 - fy)
      const w01 = (1 - fx) * fy
      const w11 = fx * fy

      const i00 = (row0 + x0) * 4
      const i10 = (row0 + x1) * 4
      const i01 = (row1 + x0) * 4
      const i11 = (row1 + x1) * 4
      const dst = (y * targetW + x) * 4

      out[dst] = data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11 + 0.5
      out[dst + 1] =
        data[i00 + 1] * w00 +
        data[i10 + 1] * w10 +
        data[i01 + 1] * w01 +
        data[i11 + 1] * w11 +
        0.5
      out[dst + 2] =
        data[i00 + 2] * w00 +
        data[i10 + 2] * w10 +
        data[i01 + 2] * w01 +
        data[i11 + 2] * w11 +
        0.5
      out[dst + 3] = 255
    }
  }

  return { data: out, width: targetW, height: targetH }
}

/**
 * Perspective-dewarps the quadrilateral region from `image` into a flat rectangle.
 * Output long edge is capped at `maxLongEdge` while never excessively upscaling small sources.
 */
export function warpPerspective(
  image: RawRgbaImage,
  quad: NormalizedQuad,
  maxLongEdge: number,
): RawRgbaImage {
  const { data, width, height } = image

  // Fast path: full-frame untouched quad
  if (isFullFrameQuad(quad)) {
    const longEdge = Math.max(width, height)
    if (longEdge <= maxLongEdge) {
      return { data: new Uint8ClampedArray(data), width, height }
    }
    const scale = maxLongEdge / longEdge
    return resizeRgbaBilinear(
      image,
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
    )
  }

  const srcPts: [Point2D, Point2D, Point2D, Point2D] = [
    { x: quad[0].x * (width - 1), y: quad[0].y * (height - 1) },
    { x: quad[1].x * (width - 1), y: quad[1].y * (height - 1) },
    { x: quad[2].x * (width - 1), y: quad[2].y * (height - 1) },
    { x: quad[3].x * (width - 1), y: quad[3].y * (height - 1) },
  ]

  const dist = (a: Point2D, b: Point2D) => Math.hypot(a.x - b.x, a.y - b.y)
  const rawW = Math.max(dist(srcPts[0], srcPts[1]), dist(srcPts[3], srcPts[2]))
  const rawH = Math.max(dist(srcPts[0], srcPts[3]), dist(srcPts[1], srcPts[2]))

  const rawLong = Math.max(rawW, rawH, 1)
  const scale = rawLong > maxLongEdge ? maxLongEdge / rawLong : 1
  const outW = Math.max(16, Math.round(rawW * scale))
  const outH = Math.max(16, Math.round(rawH * scale))

  const dstPts: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ]

  // Inverse homography: maps destination pixel (dx, dy) -> source pixel (sx, sy)
  const Hinv = computeHomography(dstPts, srcPts)
  if (!Hinv) {
    return resizeRgbaBilinear(image, outW, outH)
  }

  const out = new Uint8ClampedArray(outW * outH * 4)
  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = Hinv
  const maxX = width - 1
  const maxY = height - 1

  for (let y = 0; y < outH; y++) {
    const h1y2 = h1 * y + h2
    const h4y5 = h4 * y + h5
    const h7y8 = h7 * y + h8
    const outRow = y * outW

    for (let x = 0; x < outW; x++) {
      const denom = h6 * x + h7y8
      const sx = (h0 * x + h1y2) / denom
      const sy = (h3 * x + h4y5) / denom
      const dst = (outRow + x) * 4

      if (sx < 0 || sy < 0 || sx >= maxX || sy >= maxY) {
        const cx = Math.max(0, Math.min(maxX, Math.round(sx)))
        const cy = Math.max(0, Math.min(maxY, Math.round(sy)))
        const idx = (cy * width + cx) * 4
        out[dst] = data[idx]
        out[dst + 1] = data[idx + 1]
        out[dst + 2] = data[idx + 2]
        out[dst + 3] = 255
        continue
      }

      const x0 = sx | 0
      const y0 = sy | 0
      const fx = sx - x0
      const fy = sy - y0
      const w00 = (1 - fx) * (1 - fy)
      const w10 = fx * (1 - fy)
      const w01 = (1 - fx) * fy
      const w11 = fx * fy

      const row0 = y0 * width
      const row1 = (y0 + 1) * width
      const i00 = (row0 + x0) * 4
      const i10 = (row0 + x0 + 1) * 4
      const i01 = (row1 + x0) * 4
      const i11 = (row1 + x0 + 1) * 4

      out[dst] = data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11 + 0.5
      out[dst + 1] =
        data[i00 + 1] * w00 +
        data[i10 + 1] * w10 +
        data[i01 + 1] * w01 +
        data[i11 + 1] * w11 +
        0.5
      out[dst + 2] =
        data[i00 + 2] * w00 +
        data[i10 + 2] * w10 +
        data[i01 + 2] * w01 +
        data[i11 + 2] * w11 +
        0.5
      out[dst + 3] = 255
    }
  }

  return { data: out, width: outW, height: outH }
}

/**
 * 1D sliding-window maximum (O(N) monotonic deque) applied horizontally then vertically
 * on a single-channel Float32Array plane.
 */
function dilatePlane2D(
  src: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  const temp = new Float32Array(width * height)
  const out = new Float32Array(width * height)
  const deque = new Int32Array(Math.max(width, height))

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOff = y * width
    let head = 0
    let tail = 0

    // Seed initial window [0 .. min(radius, width-1)]
    const initEnd = Math.min(radius, width - 1)
    for (let x = 0; x <= initEnd; x++) {
      const v = src[rowOff + x]
      while (tail > head && src[rowOff + deque[tail - 1]] <= v) tail--
      deque[tail++] = x
    }

    for (let x = 0; x < width; x++) {
      const right = x + radius
      if (right < width && right > initEnd) {
        const v = src[rowOff + right]
        while (tail > head && src[rowOff + deque[tail - 1]] <= v) tail--
        deque[tail++] = right
      }
      const left = x - radius
      while (head < tail && deque[head] < left) head++
      temp[rowOff + x] = src[rowOff + deque[head]]
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let head = 0
    let tail = 0
    const initEnd = Math.min(radius, height - 1)
    for (let y = 0; y <= initEnd; y++) {
      const v = temp[y * width + x]
      while (tail > head && temp[deque[tail - 1] * width + x] <= v) tail--
      deque[tail++] = y
    }

    for (let y = 0; y < height; y++) {
      const bottom = y + radius
      if (bottom < height && bottom > initEnd) {
        const v = temp[bottom * width + x]
        while (tail > head && temp[deque[tail - 1] * width + x] <= v) tail--
        deque[tail++] = bottom
      }
      const top = y - radius
      while (head < tail && deque[head] < top) head++
      out[y * width + x] = temp[deque[head] * width + x]
    }
  }

  return out
}

function boxBlurPlane2D(
  src: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  const temp = new Float32Array(width * height)
  const out = new Float32Array(width * height)
  const win = 2 * radius + 1

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOff = y * width
    let acc = 0
    for (let k = -radius; k <= radius; k++) {
      const cx = Math.max(0, Math.min(width - 1, k))
      acc += src[rowOff + cx]
    }
    for (let x = 0; x < width; x++) {
      temp[rowOff + x] = acc / win
      const removeIdx = Math.max(0, Math.min(width - 1, x - radius))
      const addIdx = Math.max(0, Math.min(width - 1, x + radius + 1))
      acc += src[rowOff + addIdx] - src[rowOff + removeIdx]
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let acc = 0
    for (let k = -radius; k <= radius; k++) {
      const cy = Math.max(0, Math.min(height - 1, k))
      acc += temp[cy * width + x]
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = acc / win
      const removeIdx = Math.max(0, Math.min(height - 1, y - radius))
      const addIdx = Math.max(0, Math.min(height - 1, y + radius + 1))
      acc += temp[addIdx * width + x] - temp[removeIdx * width + x]
    }
  }

  return out
}

/**
 * Estimates smooth per-channel local paper background illumination B(x,y,c) via
 * downscaled morphological dilation (erases all dark text/lines without halos) + box blur.
 */
function estimateBackgroundPlanes(
  image: RawRgbaImage,
): { bgR: Float32Array; bgG: Float32Array; bgB: Float32Array; bw: number; bh: number } {
  const { width, height } = image
  const longEdge = Math.max(width, height)
  const targetLong = Math.min(longEdge, 320)
  const scale = targetLong / longEdge
  const bw = Math.max(16, Math.round(width * scale))
  const bh = Math.max(16, Math.round(height * scale))

  const small = resizeRgbaBilinear(image, bw, bh)
  const n = bw * bh
  const rPlane = new Float32Array(n)
  const gPlane = new Float32Array(n)
  const bPlane = new Float32Array(n)

  for (let i = 0; i < n; i++) {
    const off = i * 4
    rPlane[i] = small.data[off]
    gPlane[i] = small.data[off + 1]
    bPlane[i] = small.data[off + 2]
  }

  const minDim = Math.min(bw, bh)
  const dilateRadius = Math.max(4, Math.min(18, Math.round(minDim * 0.045)))
  const blurRadius = Math.max(3, Math.round(dilateRadius * 0.9))

  const processChannel = (plane: Float32Array) => {
    const dilated = dilatePlane2D(plane, bw, bh, dilateRadius)
    const smooth1 = boxBlurPlane2D(dilated, bw, bh, blurRadius)
    return boxBlurPlane2D(smooth1, bw, bh, Math.max(2, Math.round(blurRadius * 0.6)))
  }

  return {
    bgR: processChannel(rPlane),
    bgG: processChannel(gPlane),
    bgB: processChannel(bPlane),
    bw,
    bh,
  }
}

function samplePlaneBilinear(
  plane: Float32Array,
  pw: number,
  ph: number,
  sx: number,
  sy: number,
): number {
  const x0 = Math.max(0, Math.min(pw - 1, sx | 0))
  const y0 = Math.max(0, Math.min(ph - 1, sy | 0))
  const x1 = Math.min(pw - 1, x0 + 1)
  const y1 = Math.min(ph - 1, y0 + 1)
  const fx = sx - x0
  const fy = sy - y0
  const row0 = y0 * pw
  const row1 = y1 * pw
  return (
    plane[row0 + x0] * (1 - fx) * (1 - fy) +
    plane[row0 + x1] * fx * (1 - fy) +
    plane[row1 + x0] * (1 - fx) * fy +
    plane[row1 + x1] * fx * fy
  )
}

/**
 * Normalizes uneven lighting / shadows by dividing each channel by the estimated local paper
 * background B(x,y,c). Returns a new RGBA image.
 */
export function removeDocumentShadows(
  image: RawRgbaImage,
  strength: number, // 0..1
): RawRgbaImage {
  if (strength <= 0.01) {
    return { data: new Uint8ClampedArray(image.data), width: image.width, height: image.height }
  }

  const { data, width, height } = image
  const { bgR, bgG, bgB, bw, bh } = estimateBackgroundPlanes(image)
  const out = new Uint8ClampedArray(data.length)

  const scaleX = (bw - 1) / Math.max(1, width - 1)
  const scaleY = (bh - 1) / Math.max(1, height - 1)
  const invStrength = 1 - strength

  for (let y = 0; y < height; y++) {
    const sy = y * scaleY
    const rowOff = y * width
    for (let x = 0; x < width; x++) {
      const sx = x * scaleX
      const br = Math.max(28, samplePlaneBilinear(bgR, bw, bh, sx, sy))
      const bg = Math.max(28, samplePlaneBilinear(bgG, bw, bh, sx, sy))
      const bb = Math.max(28, samplePlaneBilinear(bgB, bw, bh, sx, sy))

      const off = (rowOff + x) * 4
      const r = data[off]
      const g = data[off + 1]
      const b = data[off + 2]

      const nr = Math.min(255, (r / br) * 255)
      const ng = Math.min(255, (g / bg) * 255)
      const nb = Math.min(255, (b / bb) * 255)

      out[off] = clampByte(r * invStrength + nr * strength)
      out[off + 1] = clampByte(g * invStrength + ng * strength)
      out[off + 2] = clampByte(b * invStrength + nb * strength)
      out[off + 3] = 255
    }
  }

  return { data: out, width, height }
}

/**
 * Thresholded Luminance Unsharp Mask: sharpens real text strokes cleanly without amplifying
 * flat white-paper grain or creating color fringing on stamps/signatures.
 */
export function applyThresholdedUnsharpMask(
  image: RawRgbaImage,
  amount: number, // 0..2.2
  threshold = 5,
): RawRgbaImage {
  if (amount <= 0.02) {
    return { data: new Uint8ClampedArray(image.data), width: image.width, height: image.height }
  }

  const { data, width, height } = image
  const n = width * height
  const lum = new Float32Array(n)

  for (let i = 0; i < n; i++) {
    const off = i * 4
    lum[i] = 0.299 * data[off] + 0.587 * data[off + 1] + 0.114 * data[off + 2]
  }

  // Separable 5-tap Gaussian [1, 4, 6, 4, 1] / 16
  const tmp = new Float32Array(n)
  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      const xm2 = x >= 2 ? x - 2 : 0
      const xm1 = x >= 1 ? x - 1 : 0
      const xp1 = x + 1 < width ? x + 1 : width - 1
      const xp2 = x + 2 < width ? x + 2 : width - 1
      tmp[row + x] =
        (lum[row + xm2] +
          4 * lum[row + xm1] +
          6 * lum[row + x] +
          4 * lum[row + xp1] +
          lum[row + xp2]) *
        0.0625
    }
  }

  const blurred = new Float32Array(n)
  for (let y = 0; y < height; y++) {
    const ym2 = (y >= 2 ? y - 2 : 0) * width
    const ym1 = (y >= 1 ? y - 1 : 0) * width
    const y0 = y * width
    const yp1 = (y + 1 < height ? y + 1 : height - 1) * width
    const yp2 = (y + 2 < height ? y + 2 : height - 1) * width
    for (let x = 0; x < width; x++) {
      blurred[y0 + x] =
        (tmp[ym2 + x] + 4 * tmp[ym1 + x] + 6 * tmp[y0 + x] + 4 * tmp[yp1 + x] + tmp[yp2 + x]) *
        0.0625
    }
  }

  const out = new Uint8ClampedArray(data.length)
  for (let i = 0; i < n; i++) {
    const off = i * 4
    const yVal = lum[i]
    const bVal = blurred[i]
    const diff = yVal - bVal

    if (Math.abs(diff) <= threshold || (yVal >= 249 && bVal >= 249)) {
      out[off] = data[off]
      out[off + 1] = data[off + 1]
      out[off + 2] = data[off + 2]
      out[off + 3] = 255
      continue
    }

    const delta = diff * amount
    out[off] = clampByte(data[off] + delta)
    out[off + 1] = clampByte(data[off + 1] + delta)
    out[off + 2] = clampByte(data[off + 2] + delta)
    out[off + 3] = 255
  }

  return { data: out, width, height }
}

/**
 * Applies Sauvola adaptive thresholding with smooth anti-aliased edge transitions
 * using O(1) Integral Image & Squared Integral Image queries.
 */
function applySauvolaCrispBW(
  shadowFreeImage: RawRgbaImage,
  adjustments: ScanAdjustments,
): RawRgbaImage {
  const { data, width, height } = shadowFreeImage
  const n = width * height
  const gray = new Float32Array(n)
  const brightnessOffset = adjustments.brightness * 0.9

  for (let i = 0; i < n; i++) {
    const off = i * 4
    gray[i] = clampByte(
      0.299 * data[off] + 0.587 * data[off + 1] + 0.114 * data[off + 2] + brightnessOffset,
    )
  }

  // Build padded (width+1) x (height+1) Integral Images
  const stride = width + 1
  const sum = new Float64Array(stride * (height + 1))
  const sumSq = new Float64Array(stride * (height + 1))

  for (let y = 0; y < height; y++) {
    let rowSum = 0
    let rowSumSq = 0
    const prevRow = y * stride
    const curRow = (y + 1) * stride
    const srcRow = y * width
    for (let x = 0; x < width; x++) {
      const v = gray[srcRow + x]
      rowSum += v
      rowSumSq += v * v
      sum[curRow + x + 1] = sum[prevRow + x + 1] + rowSum
      sumSq[curRow + x + 1] = sumSq[prevRow + x + 1] + rowSumSq
    }
  }

  const radius = Math.max(10, Math.min(36, Math.round(Math.min(width, height) * 0.018)))
  // Higher whiteness lowers k slightly (making slightly dark gray specks snap to white)
  // Higher contrast raises threshold slightly (making fainter ink darker)
  const k = Math.max(0.06, Math.min(0.45, 0.22 - (adjustments.contrast / 100) * 0.14))
  const paperWhiteFloor = 252 - (adjustments.whiteness / 100) * 28 // ~224..252
  const rampHalfWidth = 14 // Smooth anti-aliased transition band around threshold

  const out = new Uint8ClampedArray(data.length)

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - radius)
    const y2 = Math.min(height - 1, y + radius)
    const r1 = y1 * stride
    const r2 = (y2 + 1) * stride
    const rowOff = y * width

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - radius)
      const x2 = Math.min(width - 1, x + radius)
      const area = (x2 - x1 + 1) * (y2 - y1 + 1)

      const s1 = sum[r2 + x2 + 1] - sum[r1 + x2 + 1] - sum[r2 + x1] + sum[r1 + x1]
      const s2 = sumSq[r2 + x2 + 1] - sumSq[r1 + x2 + 1] - sumSq[r2 + x1] + sumSq[r1 + x1]
      const mean = s1 / area
      const variance = Math.max(0, s2 / area - mean * mean)
      const std = Math.sqrt(variance)

      const thresh = mean * (1 + k * (std / 128 - 1))
      const v = gray[rowOff + x]

      let bwVal: number
      if (v >= paperWhiteFloor && v >= thresh) {
        bwVal = 255
      } else if (v <= thresh - rampHalfWidth) {
        bwVal = 0
      } else if (v >= thresh + rampHalfWidth) {
        bwVal = 255
      } else {
        // Smooth S-curve anti-aliasing across the stroke edge
        const t = (v - (thresh - rampHalfWidth)) / (2 * rampHalfWidth)
        const smooth = t * t * (3 - 2 * t)
        bwVal = clampByte(smooth * 255)
      }

      const off = (rowOff + x) * 4
      out[off] = bwVal
      out[off + 1] = bwVal
      out[off + 2] = bwVal
      out[off + 3] = 255
    }
  }

  return { data: out, width, height }
}

/**
 * Applies the selected document scan enhancement filter to a perspective-dewarped image.
 */
export function applyDocumentFilter(
  dewarped: RawRgbaImage,
  mode: ScanFilterMode,
  adjustments: ScanAdjustments,
): RawRgbaImage {
  const sharpAmount = (adjustments.sharpness / 100) * 1.85

  if (mode === 'original') {
    if (adjustments.brightness === 0 && adjustments.contrast === 0 && adjustments.sharpness === 0) {
      return {
        data: new Uint8ClampedArray(dewarped.data),
        width: dewarped.width,
        height: dewarped.height,
      }
    }
    const contrastFactor = 1 + adjustments.contrast / 80
    const brightOffset = adjustments.brightness * 1.2
    const out = new Uint8ClampedArray(dewarped.data.length)
    for (let i = 0; i < dewarped.data.length; i += 4) {
      out[i] = clampByte((dewarped.data[i] - 128) * contrastFactor + 128 + brightOffset)
      out[i + 1] = clampByte((dewarped.data[i + 1] - 128) * contrastFactor + 128 + brightOffset)
      out[i + 2] = clampByte((dewarped.data[i + 2] - 128) * contrastFactor + 128 + brightOffset)
      out[i + 3] = 255
    }
    return applyThresholdedUnsharpMask(
      { data: out, width: dewarped.width, height: dewarped.height },
      sharpAmount,
    )
  }

  if (mode === 'bw-crisp') {
    const shadowStrength = 0.72 + (adjustments.whiteness / 100) * 0.25
    const shadowFree = removeDocumentShadows(dewarped, Math.min(1, shadowStrength))
    const bw = applySauvolaCrispBW(shadowFree, adjustments)
    return applyThresholdedUnsharpMask(bw, sharpAmount * 0.65, 6)
  }

  if (mode === 'magic-color') {
    const shadowStrength = Math.min(1, 0.55 + (adjustments.whiteness / 100) * 0.45)
    const shadowFree = removeDocumentShadows(dewarped, shadowStrength)
    const { data, width, height } = shadowFree
    const out = new Uint8ClampedArray(data.length)

    // White point clips near-white gray background cleanly to 255
    const whitePoint = 250 - (adjustments.whiteness / 100) * 42 // ~208..250 (default ~223)
    const blackPoint = Math.max(0, 12 + (adjustments.contrast / 50) * 24) // ~0..36
    const range = Math.max(40, whitePoint - blackPoint)
    const gamma = Math.max(0.55, 1.0 + (adjustments.contrast / 50) * 0.32)
    const brightOffset = adjustments.brightness * 1.1

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i] + brightOffset
      let g = data[i + 1] + brightOffset
      let b = data[i + 2] + brightOffset

      const maxC = Math.max(r, g, b)
      const minC = Math.min(r, g, b)
      const chroma = maxC - minC
      const lum = 0.299 * r + 0.587 * g + 0.114 * b

      // Neutral bright paper snaps smoothly to pure white
      if (lum >= whitePoint && chroma < 24) {
        out[i] = 255
        out[i + 1] = 255
        out[i + 2] = 255
        out[i + 3] = 255
        continue
      }

      // Apply levels stretch + gamma deepening for crisp ink strokes
      const stretch = (val: number) => {
        const norm = clamp01((val - blackPoint) / range)
        return Math.pow(norm, gamma) * 255
      }

      r = stretch(r)
      g = stretch(g)
      b = stretch(b)

      // Boost chromatic ink (red stamps, blue pen signatures) so they remain vivid and distinct
      if (chroma >= 24) {
        const mean = (r + g + b) / 3
        const satBoost = 1.24
        r = mean + (r - mean) * satBoost
        g = mean + (g - mean) * satBoost
        b = mean + (b - mean) * satBoost
      }

      out[i] = clampByte(r)
      out[i + 1] = clampByte(g)
      out[i + 2] = clampByte(b)
      out[i + 3] = 255
    }

    return applyThresholdedUnsharpMask({ data: out, width, height }, sharpAmount, 5)
  }

  if (mode === 'grayscale') {
    const shadowStrength = Math.min(1, 0.55 + (adjustments.whiteness / 100) * 0.42)
    const shadowFree = removeDocumentShadows(dewarped, shadowStrength)
    const { data, width, height } = shadowFree
    const out = new Uint8ClampedArray(data.length)

    const whitePoint = 250 - (adjustments.whiteness / 100) * 38
    const blackPoint = Math.max(0, 10 + (adjustments.contrast / 50) * 22)
    const range = Math.max(40, whitePoint - blackPoint)
    const gamma = Math.max(0.6, 1.0 + (adjustments.contrast / 50) * 0.28)
    const brightOffset = adjustments.brightness * 1.1

    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] + brightOffset
      const norm = clamp01((lum - blackPoint) / range)
      const val = clampByte(Math.pow(norm, gamma) * 255)
      out[i] = val
      out[i + 1] = val
      out[i + 2] = val
      out[i + 3] = 255
    }

    return applyThresholdedUnsharpMask({ data: out, width, height }, sharpAmount, 5)
  }

  // 'light-enhance': gentle shadow balance + natural colors + sharp text
  const gentleShadow = Math.min(0.55, 0.18 + (adjustments.whiteness / 100) * 0.35)
  const balanced = removeDocumentShadows(dewarped, gentleShadow)
  const { data, width, height } = balanced
  const out = new Uint8ClampedArray(data.length)
  const contrastFactor = 1.06 + (adjustments.contrast / 100) * 0.55
  const brightOffset = adjustments.brightness * 1.1 + 4

  for (let i = 0; i < data.length; i += 4) {
    out[i] = clampByte((data[i] - 128) * contrastFactor + 128 + brightOffset)
    out[i + 1] = clampByte((data[i + 1] - 128) * contrastFactor + 128 + brightOffset)
    out[i + 2] = clampByte((data[i + 2] - 128) * contrastFactor + 128 + brightOffset)
    out[i + 3] = 255
  }

  return applyThresholdedUnsharpMask({ data: out, width, height }, sharpAmount * 0.85, 6)
}

/**
 * Computes convex hull using Andrew's monotone chain algorithm.
 */
function computeConvexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points
  const sorted = points
    .slice()
    .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y))

  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)

  const lower: Point2D[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop()
    }
    lower.push(p)
  }

  const upper: Point2D[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop()
    }
    upper.push(p)
  }

  lower.pop()
  upper.pop()
  return [...lower, ...upper]
}

function quadArea(q: NormalizedQuad): number {
  let area = 0
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    area += q[i].x * q[j].y - q[j].x * q[i].y
  }
  return Math.abs(area) * 0.5
}

function isValidDocumentQuad(q: NormalizedQuad): boolean {
  const area = quadArea(q)
  if (area < 0.18 || area > 0.985) return false

  // Check strict convexity and interior angle bounds (45°..135°)
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const prev = q[(i + 3) % 4]
    const curr = q[i]
    const next = q[(i + 1) % 4]
    const ux = prev.x - curr.x
    const uy = prev.y - curr.y
    const vx = next.x - curr.x
    const vy = next.y - curr.y
    const lenU = Math.hypot(ux, uy)
    const lenV = Math.hypot(vx, vy)
    if (lenU < 0.15 || lenV < 0.15) return false

    const cross = ux * vy - uy * vx
    if (Math.abs(cross) < 1e-5) return false
    const curSign = cross > 0 ? 1 : -1
    if (sign === 0) sign = curSign
    else if (sign !== curSign) return false

    const cosAngle = (ux * vx + uy * vy) / (lenU * lenV)
    const angleDeg = (Math.acos(Math.max(-1, Math.min(1, cosAngle))) * 180) / Math.PI
    if (angleDeg < 45 || angleDeg > 135) return false
  }

  return true
}

/**
 * Automatically detects the 4 corners of a bright document sheet placed against a contrasting
 * desk/surface. Safely falls back to the full frame if the photo is already tightly cropped
 * or has no clear outer document boundary.
 */
export function detectDocumentQuad(image: RawRgbaImage): NormalizedQuad {
  const longEdge = Math.max(image.width, image.height)
  const scale = longEdge > 300 ? 300 / longEdge : 1
  const w = Math.max(24, Math.round(image.width * scale))
  const h = Math.max(24, Math.round(image.height * scale))
  const small = resizeRgbaBilinear(image, w, h)
  const { data } = small

  // 1. Estimate border background color/brightness from outer 3-pixel perimeter ring
  let borderSumR = 0
  let borderSumG = 0
  let borderSumB = 0
  let borderLumSum = 0
  let borderCount = 0

  const ring = Math.max(2, Math.round(Math.min(w, h) * 0.02))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < ring || x >= w - ring || y < ring || y >= h - ring) {
        const off = (y * w + x) * 4
        const r = data[off]
        const g = data[off + 1]
        const b = data[off + 2]
        borderSumR += r
        borderSumG += g
        borderSumB += b
        borderLumSum += 0.299 * r + 0.587 * g + 0.114 * b
        borderCount++
      }
    }
  }

  const bgR = borderSumR / borderCount
  const bgG = borderSumG / borderCount
  const bgB = borderSumB / borderCount
  const bgLum = borderLumSum / borderCount

  // Estimate center brightness (document center is typically brighter than desk surface)
  let centerLumSum = 0
  let centerCount = 0
  for (let y = Math.floor(h * 0.3); y < Math.floor(h * 0.7); y++) {
    for (let x = Math.floor(w * 0.3); x < Math.floor(w * 0.7); x++) {
      const off = (y * w + x) * 4
      centerLumSum += 0.299 * data[off] + 0.587 * data[off + 1] + 0.114 * data[off + 2]
      centerCount++
    }
  }
  const centerLum = centerLumSum / Math.max(1, centerCount)

  // If border is already almost as bright as center (close-up paper shot), keep full frame
  if (centerLum - bgLum < 16 && bgLum > 155) {
    return cloneQuad(FULL_FRAME_QUAD)
  }

  // 2. Build foreground paper mask via combined color-distance from border + brightness threshold
  const mask = new Uint8Array(w * h)
  const lumThreshold = bgLum + Math.max(18, (centerLum - bgLum) * 0.42)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const off = (y * w + x) * 4
      const r = data[off]
      const g = data[off + 1]
      const b = data[off + 2]
      const lum = 0.299 * r + 0.587 * g + 0.114 * b
      const colorDist = Math.hypot(r - bgR, g - bgG, b - bgB)

      if (lum >= lumThreshold && colorDist >= 26) {
        mask[y * w + x] = 1
      }
    }
  }

  // 3. Extract largest 4-connected component (the document sheet)
  const visited = new Uint8Array(w * h)
  const queue = new Int32Array(w * h)
  let bestComp: number[] = []

  for (let idx = 0; idx < w * h; idx++) {
    if (mask[idx] === 0 || visited[idx]) continue
    let head = 0
    let tail = 0
    queue[tail++] = idx
    visited[idx] = 1
    const comp: number[] = []

    while (head < tail) {
      const cur = queue[head++]
      comp.push(cur)
      const cx = cur % w
      const cy = (cur / w) | 0

      if (cx > 0) {
        const n = cur - 1
        if (mask[n] && !visited[n]) {
          visited[n] = 1
          queue[tail++] = n
        }
      }
      if (cx + 1 < w) {
        const n = cur + 1
        if (mask[n] && !visited[n]) {
          visited[n] = 1
          queue[tail++] = n
        }
      }
      if (cy > 0) {
        const n = cur - w
        if (mask[n] && !visited[n]) {
          visited[n] = 1
          queue[tail++] = n
        }
      }
      if (cy + 1 < h) {
        const n = cur + w
        if (mask[n] && !visited[n]) {
          visited[n] = 1
          queue[tail++] = n
        }
      }
    }

    if (comp.length > bestComp.length) {
      bestComp = comp
    }
  }

  if (bestComp.length < w * h * 0.18) {
    return cloneQuad(FULL_FRAME_QUAD)
  }

  // Keep only boundary pixels of the largest component for fast convex hull computation
  const compSet = new Uint8Array(w * h)
  for (let i = 0; i < bestComp.length; i++) compSet[bestComp[i]] = 1

  const boundaryPts: Point2D[] = []
  for (let i = 0; i < bestComp.length; i++) {
    const idx = bestComp[i]
    const cx = idx % w
    const cy = (idx / w) | 0
    if (
      cx === 0 ||
      cy === 0 ||
      cx === w - 1 ||
      cy === h - 1 ||
      !compSet[idx - 1] ||
      !compSet[idx + 1] ||
      !compSet[idx - w] ||
      !compSet[idx + w]
    ) {
      boundaryPts.push({ x: cx / (w - 1), y: cy / (h - 1) })
    }
  }

  const hull = computeConvexHull(boundaryPts)
  if (hull.length < 4) {
    return cloneQuad(FULL_FRAME_QUAD)
  }

  // 4. Find the 4-vertex subset of the convex hull with maximum quadrilateral area
  // Downsample hull slightly if very many vertices (> 36)
  const candidates =
    hull.length <= 36
      ? hull
      : Array.from({ length: 36 }, (_, i) => hull[Math.floor((i * hull.length) / 36)])

  const m = candidates.length
  let bestArea = -1
  let bestQuad: [Point2D, Point2D, Point2D, Point2D] | null = null

  const triArea = (a: Point2D, b: Point2D, c: Point2D) =>
    Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) * 0.5

  // O(m^3) using antipodal advancement for the 4th vertex -> super fast for m <= 36
  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      let k = j + 1
      let l = (j + 2) % m
      for (; k < m; k++) {
        const baseArea = triArea(candidates[i], candidates[j], candidates[k])
        if (l === k) l = (k + 1) % m
        let bestL = l
        let bestL2 = triArea(candidates[i], candidates[k], candidates[l])
        for (let step = k + 1; step < m; step++) {
          const a2 = triArea(candidates[i], candidates[k], candidates[step])
          if (a2 > bestL2) {
            bestL2 = a2
            bestL = step
          }
        }
        const total = baseArea + bestL2
        if (bestL > k && total > bestArea) {
          bestArea = total
          bestQuad = [candidates[i], candidates[j], candidates[k], candidates[bestL]]
        }
      }
    }
  }

  if (!bestQuad) {
    return cloneQuad(FULL_FRAME_QUAD)
  }

  const ordered = orderQuadPoints(bestQuad)
  if (!isValidDocumentQuad(ordered)) {
    return cloneQuad(FULL_FRAME_QUAD)
  }

  // If detected quad already covers >= 96% of frame, prefer exact full frame
  if (quadArea(ordered) >= 0.96) {
    return cloneQuad(FULL_FRAME_QUAD)
  }

  return ordered
}

export interface ProcessDocumentPipelineOptions {
  rotation: PageRotation
  quad: NormalizedQuad
  filterMode: ScanFilterMode
  adjustments: ScanAdjustments
  maxLongEdge: number
}

export interface ProcessDocumentPipelineOutput {
  dewarped: RawRgbaImage
  processed: RawRgbaImage
}

/**
 * Complete end-to-end document scanning pipeline:
 * Rotate -> Perspective Dewarp -> Illumination Shadow Removal + Filter + Thresholded Sharpen
 */
export function processDocumentImage(
  source: RawRgbaImage,
  options: ProcessDocumentPipelineOptions,
): ProcessDocumentPipelineOutput {
  const rotated = rotateRgbaImage(source, options.rotation)
  const dewarped = warpPerspective(rotated, options.quad, options.maxLongEdge)
  const processed = applyDocumentFilter(dewarped, options.filterMode, options.adjustments)
  return { dewarped, processed }
}
