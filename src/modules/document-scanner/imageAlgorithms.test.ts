import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import {
  applyDocumentFilter,
  applyHomographyPoint,
  computeHomography,
  detectDocumentQuad,
  isFullFrameQuad,
  removeDocumentShadows,
  rotateQuad,
  rotateRgbaImage,
  warpPerspective,
} from './imageAlgorithms'
import type { RawRgbaImage } from './imageAlgorithms'
import {
  PAPER_SIZES_PT,
  buildPdfFromPageImages,
  computePageDimensionsPt,
  normalizePdfFileName,
} from './pdfExporter'
import { DEFAULT_ADJUSTMENTS } from './types'
import type { NormalizedQuad, Point2D } from './types'

function createSolidImage(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
): RawRgbaImage {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const off = i * 4
    data[off] = r
    data[off + 1] = g
    data[off + 2] = b
    data[off + 3] = 255
  }
  return { data, width, height }
}

function setPixel(img: RawRgbaImage, x: number, y: number, r: number, g: number, b: number) {
  const off = (y * img.width + x) * 4
  img.data[off] = r
  img.data[off + 1] = g
  img.data[off + 2] = b
  img.data[off + 3] = 255
}

function getPixel(img: RawRgbaImage, x: number, y: number) {
  const off = (y * img.width + x) * 4
  return {
    r: img.data[off],
    g: img.data[off + 1],
    b: img.data[off + 2],
  }
}

// Valid minimal 1x1 white PNG bytes for pdf-lib embedding tests
const TINY_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xff, 0xff, 0x3f,
  0x00, 0x05, 0xfe, 0x02, 0xfe, 0xdc, 0xcc, 0x59, 0xe7, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
])

describe('homography and perspective dewarp', () => {
  it('computes an exact 3x3 homography between 4 corner pairs', () => {
    const src: [Point2D, Point2D, Point2D, Point2D] = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 150 },
      { x: 0, y: 150 },
    ]
    const dst: [Point2D, Point2D, Point2D, Point2D] = [
      { x: 20, y: 15 },
      { x: 180, y: 30 },
      { x: 165, y: 240 },
      { x: 10, y: 225 },
    ]

    const H = computeHomography(src, dst)
    expect(H).not.toBeNull()
    for (let i = 0; i < 4; i++) {
      const mapped = applyHomographyPoint(H!, src[i].x, src[i].y)
      expect(mapped.x).toBeCloseTo(dst[i].x, 4)
      expect(mapped.y).toBeCloseTo(dst[i].y, 4)
    }
  })

  it('dewarps an interior white sheet out of a dark background', () => {
    const img = createSolidImage(100, 120, 30, 20, 15)
    for (let y = 20; y <= 100; y++) {
      for (let x = 20; x <= 80; x++) {
        setPixel(img, x, y, 240, 240, 240)
      }
    }

    const quad: NormalizedQuad = [
      { x: 20 / 99, y: 20 / 119 },
      { x: 80 / 99, y: 20 / 119 },
      { x: 80 / 99, y: 100 / 119 },
      { x: 20 / 99, y: 100 / 119 },
    ]

    const dewarped = warpPerspective(img, quad, 500)
    expect(dewarped.width).toBeGreaterThan(50)
    expect(dewarped.height).toBeGreaterThan(70)
    const center = getPixel(
      dewarped,
      Math.floor(dewarped.width / 2),
      Math.floor(dewarped.height / 2),
    )
    expect(center.r).toBeGreaterThan(230)
  })
})

describe('auto 4-corner detection', () => {
  it('detects a tilted white document on a dark desk accurately', () => {
    const w = 200
    const h = 240
    const img = createSolidImage(w, h, 45, 32, 24) // dark desk

    // Fill a slightly tilted bright quadrilateral representing a paper sheet
    const trueCorners: [Point2D, Point2D, Point2D, Point2D] = [
      { x: 30, y: 26 },
      { x: 174, y: 36 },
      { x: 166, y: 214 },
      { x: 24, y: 204 },
    ]
    const unitRect: [Point2D, Point2D, Point2D, Point2D] = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ]
    const Hinv = computeHomography(trueCorners, unitRect)!
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pt = applyHomographyPoint(Hinv, x, y)
        if (pt.x >= 0 && pt.x <= 1 && pt.y >= 0 && pt.y <= 1) {
          setPixel(img, x, y, 232, 228, 220)
        }
      }
    }

    const detected = detectDocumentQuad(img)
    expect(isFullFrameQuad(detected)).toBe(false)
    // Verify each detected corner is close to the true normalized corner (within 5%)
    for (let i = 0; i < 4; i++) {
      expect(Math.abs(detected[i].x - trueCorners[i].x / (w - 1))).toBeLessThan(0.05)
      expect(Math.abs(detected[i].y - trueCorners[i].y / (h - 1))).toBeLessThan(0.05)
    }
  })

  it('keeps full frame when photo is already a close-up of bright paper', () => {
    const img = createSolidImage(160, 200, 235, 233, 228)
    // Draw a few dark text lines inside
    for (let x = 20; x < 140; x++) {
      setPixel(img, x, 60, 30, 30, 30)
      setPixel(img, x, 100, 30, 30, 30)
    }
    const detected = detectDocumentQuad(img)
    expect(isFullFrameQuad(detected)).toBe(true)
  })
})

describe('shadow removal and document enhancement filters', () => {
  it('normalizes heavy half-page shadows to clean white while keeping dark ink legible', () => {
    const w = 160
    const h = 120
    const img = createSolidImage(w, h, 240, 238, 232)

    // Cast dark shadow across right half of paper
    for (let y = 0; y < h; y++) {
      for (let x = 80; x < w; x++) {
        setPixel(img, x, y, 122, 118, 110)
      }
    }
    // Draw crisp dark ink line inside the shadowed right half (2px tall)
    for (let x = 100; x < 140; x++) {
      setPixel(img, x, 60, 24, 24, 24)
      setPixel(img, x, 61, 24, 24, 24)
    }

    const cleaned = removeDocumentShadows(img, 1.0)
    const shadowedPaper = getPixel(cleaned, 120, 30)
    const inkInShadow = getPixel(cleaned, 120, 60)

    expect(shadowedPaper.r).toBeGreaterThan(235)
    expect(shadowedPaper.g).toBeGreaterThan(235)
    expect(shadowedPaper.b).toBeGreaterThan(235)
    expect(inkInShadow.r).toBeLessThan(75)
  })

  it('Magic Color preserves vivid red company stamps while whitening paper background', () => {
    const w = 140
    const h = 120
    const img = createSolidImage(w, h, 185, 180, 170) // dim warm paper

    // Draw a 6x6 red stamp mark in the center
    for (let y = 55; y <= 61; y++) {
      for (let x = 65; x <= 71; x++) {
        setPixel(img, x, y, 175, 32, 32)
      }
    }

    const scanned = applyDocumentFilter(img, 'magic-color', DEFAULT_ADJUSTMENTS)
    const paper = getPixel(scanned, 20, 20)
    const stamp = getPixel(scanned, 68, 58)

    expect(paper.r).toBe(255)
    expect(paper.g).toBe(255)
    expect(paper.b).toBe(255)
    // Stamp stays distinctly vivid red
    expect(stamp.r).toBeGreaterThan(150)
    expect(stamp.r - stamp.g).toBeGreaterThan(95)
  })

  it('Sauvola Crisp B&W outputs pure white background and deep black text strokes', () => {
    const w = 140
    const h = 120
    const img = createSolidImage(w, h, 175, 172, 165)

    for (let y = 58; y <= 61; y++) {
      for (let x = 35; x <= 105; x++) {
        setPixel(img, x, y, 30, 30, 30)
      }
    }

    const bw = applyDocumentFilter(img, 'bw-crisp', DEFAULT_ADJUSTMENTS)
    const paper = getPixel(bw, 15, 15)
    const text = getPixel(bw, 70, 59)

    expect(paper.r).toBe(255)
    expect(paper.g).toBe(255)
    expect(paper.b).toBe(255)
    expect(text.r).toBeLessThan(40)
    expect(text.r).toBe(text.g)
    expect(text.g).toBe(text.b)
  })

  it('rotates images and quads cleanly through 360 degrees', () => {
    const quad: NormalizedQuad = [
      { x: 0.1, y: 0.2 },
      { x: 0.85, y: 0.15 },
      { x: 0.9, y: 0.88 },
      { x: 0.12, y: 0.92 },
    ]
    let q = quad
    for (let i = 0; i < 4; i++) q = rotateQuad(q, 'cw')
    for (let i = 0; i < 4; i++) {
      expect(q[i].x).toBeCloseTo(quad[i].x, 6)
      expect(q[i].y).toBeCloseTo(quad[i].y, 6)
    }

    const img = createSolidImage(4, 3, 10, 20, 30)
    setPixel(img, 0, 0, 255, 0, 0)
    const r90 = rotateRgbaImage(img, 90)
    expect(r90.width).toBe(3)
    expect(r90.height).toBe(4)
    // (0,0) rotated 90 deg CW lands at (height-1, 0) = (2, 0)
    expect(getPixel(r90, 2, 0).r).toBe(255)
  })
})

describe('PDF export via pdf-lib', () => {
  it('computes A4 portrait and landscape dimensions accurately', () => {
    const portrait = computePageDimensionsPt(1000, 1400, {
      fileName: 'test.pdf',
      paperSize: 'a4',
      orientation: 'auto',
      marginMm: 8,
      dpi: 200,
    })
    expect(portrait.pageWidth).toBeCloseTo(PAPER_SIZES_PT.a4.width, 2)
    expect(portrait.pageHeight).toBeCloseTo(PAPER_SIZES_PT.a4.height, 2)

    const landscape = computePageDimensionsPt(1600, 1000, {
      fileName: 'test.pdf',
      paperSize: 'a4',
      orientation: 'auto',
      marginMm: 8,
      dpi: 200,
    })
    expect(landscape.pageWidth).toBeCloseTo(PAPER_SIZES_PT.a4.height, 2)
    expect(landscape.pageHeight).toBeCloseTo(PAPER_SIZES_PT.a4.width, 2)
  })

  it('builds a valid multi-page PDF readable by pdf-lib', async () => {
    const res = await buildPdfFromPageImages(
      [
        { bytes: TINY_PNG_BYTES, mimeType: 'image/png', width: 1000, height: 1400 },
        { bytes: TINY_PNG_BYTES, mimeType: 'image/png', width: 1500, height: 1000 },
      ],
      {
        fileName: 'hop_dong_scan',
        paperSize: 'a4',
        orientation: 'auto',
        marginMm: 8,
        dpi: 200,
      },
    )

    expect(res.fileName).toBe('hop_dong_scan.pdf')
    expect(new TextDecoder().decode(res.bytes.slice(0, 5))).toBe('%PDF-')

    const parsed = await PDFDocument.load(res.bytes)
    expect(parsed.getPageCount()).toBe(2)

    const p1 = parsed.getPage(0).getSize()
    const p2 = parsed.getPage(1).getSize()
    expect(p1.width).toBeCloseTo(PAPER_SIZES_PT.a4.width, 1)
    expect(p1.height).toBeCloseTo(PAPER_SIZES_PT.a4.height, 1)
    expect(p2.width).toBeCloseTo(PAPER_SIZES_PT.a4.height, 1)
    expect(p2.height).toBeCloseTo(PAPER_SIZES_PT.a4.width, 1)
  })

  it('normalizes PDF filenames cleanly', () => {
    expect(normalizePdfFileName('bien_ban')).toBe('bien_ban.pdf')
    expect(normalizePdfFileName('bien_ban.PDF')).toBe('bien_ban.PDF')
  })
})
