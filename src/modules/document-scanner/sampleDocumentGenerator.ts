import { applyHomographyPoint, computeHomography } from './imageAlgorithms'
import type { Point2D } from './types'

/**
 * Generates a realistic simulated phone-captured document photo on a dark wooden desk:
 * - Slightly tilted perspective quadrilateral (tests auto 4-corner detection & dewarp)
 * - Diagonal shadow + warm yellow lighting cast across half the page (tests shadow removal)
 * - Crisp Vietnamese production handover text, table, blue pen signature, and red company stamp
 */
export async function createSampleCapturedDocumentFile(): Promise<File> {
  // 1. Render a clean virtual A4-proportion document onto an offscreen canvas
  const docW = 900
  const docH = 1240
  const docCanvas = document.createElement('canvas')
  docCanvas.width = docW
  docCanvas.height = docH
  const dctx = docCanvas.getContext('2d')!

  // Slightly warm paper base
  dctx.fillStyle = '#f5f1e6'
  dctx.fillRect(0, 0, docW, docH)

  // Header border
  dctx.strokeStyle = '#334155'
  dctx.lineWidth = 2
  dctx.strokeRect(48, 48, docW - 96, docH - 96)

  // Company header
  dctx.fillStyle = '#1e293b'
  dctx.font = 'bold 26px "Segoe UI", Arial, sans-serif'
  dctx.fillText('CÔNG TY TNHH BAO BÌ PACIFIC VIỆT NAM', 80, 108)

  dctx.font = '18px "Segoe UI", Arial, sans-serif'
  dctx.fillStyle = '#475569'
  dctx.fillText('KCN VSIP II — Bình Dương • ĐT: (0274) 3888 999', 80, 138)

  dctx.beginPath()
  dctx.moveTo(76, 158)
  dctx.lineTo(docW - 76, 158)
  dctx.strokeStyle = '#94a3b8'
  dctx.lineWidth = 1.5
  dctx.stroke()

  // Document title
  dctx.fillStyle = '#0f172a'
  dctx.font = 'bold 34px "Segoe UI", Arial, sans-serif'
  dctx.textAlign = 'center'
  dctx.fillText('BIÊN BẢN GIAO NHẬN & KIỂM TRA CHẤT LƯỢNG', docW / 2, 218)

  dctx.font = 'italic 19px "Segoe UI", Arial, sans-serif'
  dctx.fillStyle = '#334155'
  dctx.fillText('Số phiếu: QC-2026-1209-08  •  Ngày lập: 09/12/2026', docW / 2, 252)

  // Metadata lines
  dctx.textAlign = 'left'
  dctx.fillStyle = '#1e293b'
  dctx.font = '20px "Segoe UI", Arial, sans-serif'
  const metaLines = [
    'Khách hàng: Công ty Cổ phần Glitter Việt Nam (Mã KH: 1282)',
    'Lệnh sản xuất: T261209015T  —  Ca làm việc: Ca 1 (06:00 - 14:00)',
    'Bộ phận kiểm tra: Tổ QC Thành phẩm & Máy sóng 纸板线',
    'Ghi chú: Kiểm tra ngẫu nhiên 50 thùng đạt chuẩn xuất khẩu Mỹ.',
  ]
  metaLines.forEach((line, i) => {
    dctx.fillText(line, 82, 312 + i * 36)
  })

  // Table
  const tableTop = 472
  const colXs = [80, 145, 420, 560, 690, 820]
  const headers = ['STT', 'Tên quy cách sản phẩm', 'Máy công cụ', 'SL Đạt', 'SL Lỗi']
  const rows = [
    ['01', 'Thùng BE 5 lớp nắp chồm 420*85*395', 'In 4 Tone', '1.200', '4'],
    ['02', 'Tấm carton 5 lớp sóng BC nâu mộc', 'Máy sóng', '5.205', '3'],
    ['03', 'Hộp bế tròn 3 lớp sóng E in Offset', 'Bế phẳng 1', '850', '0'],
    ['04', 'Thùng A1 xuất khẩu 500*350*320', 'Máy dán 3', '2.402', '6'],
    ['05', 'Khay bế sóng B 310*210*75 (Có trừ hao)', 'Bế đớp 2', '1.612', '2'],
  ]

  dctx.fillStyle = '#e2e8f0'
  dctx.fillRect(colXs[0], tableTop, colXs[5] - colXs[0], 46)
  dctx.strokeStyle = '#334155'
  dctx.lineWidth = 1.5
  dctx.strokeRect(colXs[0], tableTop, colXs[5] - colXs[0], 46 + rows.length * 48)

  dctx.fillStyle = '#0f172a'
  dctx.font = 'bold 18px "Segoe UI", Arial, sans-serif'
  headers.forEach((h, i) => {
    dctx.fillText(h, colXs[i] + 10, tableTop + 30)
  })

  dctx.font = '18px "Segoe UI", Arial, sans-serif'
  rows.forEach((r, rIdx) => {
    const y = tableTop + 46 + rIdx * 48
    dctx.beginPath()
    dctx.moveTo(colXs[0], y)
    dctx.lineTo(colXs[5], y)
    dctx.strokeStyle = '#64748b'
    dctx.lineWidth = 1
    dctx.stroke()

    r.forEach((cell, cIdx) => {
      dctx.fillStyle = '#1e293b'
      dctx.fillText(cell, colXs[cIdx] + 10, y + 31)
    })
  })

  // Vertical table borders
  for (let i = 1; i < colXs.length - 1; i++) {
    dctx.beginPath()
    dctx.moveTo(colXs[i], tableTop)
    dctx.lineTo(colXs[i], tableTop + 46 + rows.length * 48)
    dctx.strokeStyle = '#64748b'
    dctx.stroke()
  }

  // Paragraph with small text (tests crisp sharpening!)
  dctx.fillStyle = '#1e293b'
  dctx.font = '17px "Segoe UI", Arial, sans-serif'
  dctx.fillText(
    'Kết luận: Toàn bộ lô hàng đạt yêu cầu về độ nén biên, độ bám dính sóng và sắc độ in.',
    80,
    808,
  )
  dctx.fillText(
    'Hai bên thống nhất ký xác nhận để làm căn cứ nhập kho thành phẩm và quyết toán.',
    80,
    838,
  )

  // Signature block
  dctx.font = 'bold 19px "Segoe UI", Arial, sans-serif'
  dctx.fillText('NGƯỜI GIAO HÀNG', 135, 920)
  dctx.fillText('TRƯỞNG BỘ PHẬN QC', 540, 920)

  // Blue pen signature on left
  dctx.strokeStyle = '#1d4ed8'
  dctx.lineWidth = 3.2
  dctx.lineCap = 'round'
  dctx.beginPath()
  dctx.moveTo(140, 1020)
  dctx.bezierCurveTo(175, 955, 205, 1065, 240, 985)
  dctx.bezierCurveTo(265, 935, 275, 1030, 325, 995)
  dctx.stroke()

  dctx.fillStyle = '#1e293b'
  dctx.font = '18px "Segoe UI", Arial, sans-serif'
  dctx.fillText('Nguyễn Văn Minh', 155, 1095)
  dctx.fillText('Trần Thị Lan Anh', 575, 1095)

  // Red circular company stamp on right (tests Magic Color red stamp preservation!)
  dctx.save()
  dctx.translate(645, 1010)
  dctx.strokeStyle = '#dc2626'
  dctx.lineWidth = 4
  dctx.beginPath()
  dctx.arc(0, 0, 62, 0, Math.PI * 2)
  dctx.stroke()
  dctx.lineWidth = 1.5
  dctx.beginPath()
  dctx.arc(0, 0, 52, 0, Math.PI * 2)
  dctx.stroke()
  dctx.fillStyle = '#dc2626'
  dctx.font = 'bold 15px "Segoe UI", Arial, sans-serif'
  dctx.textAlign = 'center'
  dctx.fillText('PACIFIC VN', 0, -10)
  dctx.font = 'bold 13px "Segoe UI", Arial, sans-serif'
  dctx.fillText('ĐÃ KIỂM TRA QC', 0, 12)
  dctx.fillText('★ 2026 ★', 0, 32)
  dctx.restore()

  // 2. Project onto a larger dark wooden desk photo with perspective tilt + realistic phone shadow
  const outW = 1120
  const outH = 1440
  const photoCanvas = document.createElement('canvas')
  photoCanvas.width = outW
  photoCanvas.height = outH
  const pctx = photoCanvas.getContext('2d')!

  // Dark walnut wooden desk texture
  const woodGrad = pctx.createLinearGradient(0, 0, outW, outH)
  woodGrad.addColorStop(0, '#3a2a20')
  woodGrad.addColorStop(0.5, '#4b3629')
  woodGrad.addColorStop(1, '#2b1e16')
  pctx.fillStyle = woodGrad
  pctx.fillRect(0, 0, outW, outH)

  // Perspective corners on the desk
  const dstQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 138, y: 112 },
    { x: 1002, y: 158 },
    { x: 966, y: 1336 },
    { x: 96, y: 1288 },
  ]
  const srcQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: docW - 1, y: 0 },
    { x: docW - 1, y: docH - 1 },
    { x: 0, y: docH - 1 },
  ]

  const Hinv = computeHomography(dstQuad, srcQuad)!
  const docImg = dctx.getImageData(0, 0, docW, docH)
  const photoImg = pctx.getImageData(0, 0, outW, outH)
  const srcData = docImg.data
  const dstData = photoImg.data

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const pt = applyHomographyPoint(Hinv, x, y)
      if (pt.x >= 0 && pt.x < docW - 1 && pt.y >= 0 && pt.y < docH - 1) {
        const x0 = pt.x | 0
        const y0 = pt.y | 0
        const fx = pt.x - x0
        const fy = pt.y - y0
        const w00 = (1 - fx) * (1 - fy)
        const w10 = fx * (1 - fy)
        const w01 = (1 - fx) * fy
        const w11 = fx * fy

        const i00 = (y0 * docW + x0) * 4
        const i10 = (y0 * docW + x0 + 1) * 4
        const i01 = ((y0 + 1) * docW + x0) * 4
        const i11 = ((y0 + 1) * docW + x0 + 1) * 4

        let r = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11
        let g =
          srcData[i00 + 1] * w00 +
          srcData[i10 + 1] * w10 +
          srcData[i01 + 1] * w01 +
          srcData[i11 + 1] * w11
        let b =
          srcData[i00 + 2] * w00 +
          srcData[i10 + 2] * w10 +
          srcData[i01 + 2] * w01 +
          srcData[i11 + 2] * w11

        // Simulate diagonal hand/phone shadow + warm indoor lamp gradient
        const nx = x / outW
        const ny = y / outH
        const shadowWave = 1 - 0.36 * Math.exp(-Math.pow((nx * 0.85 + ny * 0.55 - 0.92) / 0.38, 2))
        const warmLamp = 0.96 - 0.12 * ny
        const shade = shadowWave * warmLamp

        r *= shade
        g *= shade * 0.97
        b *= shade * 0.9

        const off = (y * outW + x) * 4
        dstData[off] = Math.max(0, Math.min(255, r))
        dstData[off + 1] = Math.max(0, Math.min(255, g))
        dstData[off + 2] = Math.max(0, Math.min(255, b))
        dstData[off + 3] = 255
      }
    }
  }

  pctx.putImageData(photoImg, 0, 0)

  const blob = await new Promise<Blob>((resolve, reject) => {
    photoCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Không thể tạo ảnh mẫu.'))),
      'image/jpeg',
      0.92,
    )
  })

  return new File([blob], 'bien_ban_qc_chup_dien_thoai_mau.jpg', {
    type: 'image/jpeg',
  })
}
