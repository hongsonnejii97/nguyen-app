import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import {
  autoDetectSheetStructure,
  buildOutputFileName,
  clearCellsInWorksheetXml,
  exportProcessedWorkbook,
  normalizeCellComparisonValue,
  normalizeVietnameseHeader,
  parseWorkbookFromBuffer,
  processSheet,
} from './excelEngine'
import { createSampleReportBuffer } from './sampleGenerator'

describe('normalize helpers', () => {
  it('normalizes Vietnamese headers including đ/Đ and accents', () => {
    expect(normalizeVietnameseHeader('  Máy công cụ  ')).toBe('may cong cu')
    expect(normalizeVietnameseHeader('Máy công cụ phát sinh lỗi')).toBe(
      'may cong cu phat sinh loi',
    )
    expect(normalizeVietnameseHeader('Đóng gói')).toBe('dong goi')
  })

  it('normalizes comparison values according to options', () => {
    expect(
      normalizeCellComparisonValue('  Bế đớp nhỏ  2 二号啤机 ', {
        trimWhitespace: true,
        ignoreCase: true,
      }),
    ).toBe('bế đớp nhỏ 2 二号啤机')

    expect(
      normalizeCellComparisonValue('In 4 Tone', {
        trimWhitespace: false,
        ignoreCase: false,
      }),
    ).toBe('In 4 Tone')
  })
})

describe('clearCellsInWorksheetXml', () => {
  it('surgically clears matched inlineStr and sharedString cells while keeping style `s` and untouched cells intact', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="4"><c r="A4" s="23" t="inlineStr"><is><t>模切</t></is></c><c r="B4" s="24" t="inlineStr"><is><t>Máy bổ chạp</t></is></c><c r="H4" s="30" t="inlineStr"><is><t>Máy bổ chạp</t></is></c></row>
<row r="5"><c r="A5" s="23" t="s"><v>0</v></c><c r="B5" s="24" t="s"><v>1</v></c><c r="H5" s="30" t="s"><v>2</v></c></row>
<row r="6"><c r="B6" s="24"><f>H6</f><v>Máy sóng</v></c></row>
</sheetData><mergeCells><mergeCell ref="A1:U1"/></mergeCells></worksheet>`

    const { xml, clearedCount, clearedHadFormula } = clearCellsInWorksheetXml(
      sampleXml,
      new Set(['B4', 'B6']),
    )

    expect(clearedCount).toBe(2)
    expect(clearedHadFormula).toBe(true)
    expect(xml).toContain('<c r="B4" s="24"/>')
    expect(xml).toContain('<c r="B6" s="24"/>')
    // Untouched cells remain identical
    expect(xml).toContain('<c r="A4" s="23" t="inlineStr"><is><t>模切</t></is></c>')
    expect(xml).toContain('<c r="H4" s="30" t="inlineStr"><is><t>Máy bổ chạp</t></is></c>')
    expect(xml).toContain('<c r="B5" s="24" t="s"><v>1</v></c>')
    expect(xml).toContain('<mergeCell ref="A1:U1"/>')
  })
})

describe('sample report end-to-end processing & lossless export', () => {
  it('auto-detects header row 3, clears only matching Máy công cụ cells, preserves metadata & footer, and exports valid .xlsx', async () => {
    const { buffer, fileName } = createSampleReportBuffer()
    const parsed = parseWorkbookFromBuffer(buffer, fileName)

    expect(parsed.sheetNames).toEqual(['Sheet1'])
    const sheet = parsed.sheets['Sheet1']
    expect(sheet.totalRows).toBe(18) // 2 metadata + 1 header + 14 data + 1 footer total
    expect(sheet.totalCols).toBe(21)

    const detection = autoDetectSheetStructure(sheet)
    expect(detection.headerRow).toBe(3)
    expect(detection.targetColIndex).toBe(1) // Col B: Máy công cụ
    expect(detection.compareColIndex).toBe(7) // Col H: Máy công cụ phát sinh lỗi
    expect(detection.confidence).toBe('exact')

    const result = processSheet(sheet, {
      sheetName: 'Sheet1',
      headerRow: detection.headerRow,
      targetColIndex: detection.targetColIndex,
      compareColIndex: detection.compareColIndex,
      trimWhitespace: true,
      ignoreCase: true,
    })

    expect(result.validationError).toBeNull()
    expect(result.metadataRows).toHaveLength(2)
    expect(result.summary.clearedCount).toBe(8)
    expect(result.summary.keptCount).toBe(6)
    expect(result.summary.skippedCount).toBe(1) // Footer total row
    expect(result.summary.comparableRows).toBe(14)

    // Export lossless .xlsx and re-parse to verify output integrity
    const exported = await exportProcessedWorkbook(parsed, result)
    expect(exported.preservedOriginalFormat).toBe(true)
    expect(exported.fileName).toBe('bao_cao_loi_may_cong_cu_mau_da_xu_ly.xlsx')

    const reParsed = parseWorkbookFromBuffer(
      exported.bytes.buffer.slice(
        exported.bytes.byteOffset,
        exported.bytes.byteOffset + exported.bytes.byteLength,
      ) as ArrayBuffer,
      exported.fileName,
    )
    const outSheet = reParsed.sheets['Sheet1']
    expect(outSheet.totalRows).toBe(18)

    // Rows 1-2 metadata preserved
    expect(outSheet.rows[0].rawValues[0]).toContain('报表RptWorkProdBListWE')
    expect(outSheet.rows[1].rawValues[0]).toContain('2026-11-01')

    // Row 4 matched ("Máy bổ chạp" == "Máy bổ chạp") -> Col B cleared, Col H untouched
    expect(outSheet.rows[3].rawValues[1]).toBe('')
    expect(outSheet.rows[3].rawValues[7]).toBe('Máy bổ chạp')

    // Row 6 unmatched ("Đóng gói" != "In 4 Tone") -> Col B preserved
    expect(outSheet.rows[5].rawValues[1]).toBe('Đóng gói')
    expect(outSheet.rows[5].rawValues[7]).toBe('In 4 Tone')

    // Footer row 18 totals preserved
    expect(outSheet.rows[17].rawValues[11]).toBe('34542')
    expect(outSheet.rows[17].rawValues[12]).toBe('164')
    expect(outSheet.rows[17].rawValues[20]).toBe('104.77')

    // Merged cells still exist inside exported zip XML
    const outZip = await JSZip.loadAsync(exported.bytes)
    const outSheetXml = await outZip.file('xl/worksheets/sheet1.xml')!.async('string')
    expect(outSheetXml).toContain('A1:U1')
    expect(outSheetXml).toContain('A2:U2')
  })

  it('prevents clearing when target and compare columns are identical', () => {
    const { buffer, fileName } = createSampleReportBuffer()
    const parsed = parseWorkbookFromBuffer(buffer, fileName)
    const sheet = parsed.sheets['Sheet1']

    const result = processSheet(sheet, {
      sheetName: 'Sheet1',
      headerRow: 3,
      targetColIndex: 1,
      compareColIndex: 1,
      trimWhitespace: true,
      ignoreCase: true,
    })

    expect(result.validationError).toBeTruthy()
    expect(result.clearedCellRefs).toHaveLength(0)
  })

  it('supports CSV input and exports valid .xlsx', async () => {
    const csvContent = [
      'Loại quy trình,Máy công cụ,Máy công cụ phát sinh lỗi,Số lượng lỗi',
      '模切,Máy bổ chạp,Máy bổ chạp,5',
      '打包,Đóng gói,In 4 Tone,10',
      ',,,15',
    ].join('\n')
    const buffer = new TextEncoder().encode(csvContent).buffer
    const parsed = parseWorkbookFromBuffer(buffer, 'report.csv')
    const sheet = parsed.sheets[parsed.sheetNames[0]]
    const detected = autoDetectSheetStructure(sheet)

    expect(detected.headerRow).toBe(1)
    expect(detected.targetColIndex).toBe(1)
    expect(detected.compareColIndex).toBe(2)

    const result = processSheet(sheet, {
      sheetName: sheet.name,
      headerRow: detected.headerRow,
      targetColIndex: detected.targetColIndex,
      compareColIndex: detected.compareColIndex,
      trimWhitespace: true,
      ignoreCase: true,
    })

    expect(result.summary.clearedCount).toBe(1)
    expect(result.summary.keptCount).toBe(1)
    expect(result.summary.skippedCount).toBe(1)

    const exported = await exportProcessedWorkbook(parsed, result)
    expect(exported.fileName).toBe('report_da_xu_ly.xlsx')

    const wb = XLSX.read(exported.bytes, { type: 'array' })
    const ws = wb.Sheets[wb.SheetNames[0]]
    expect(ws['B2']).toBeUndefined()
    expect(ws['C2'].v).toBe('Máy bổ chạp')
    expect(ws['B3'].v).toBe('Đóng gói')
  })

  it('builds clean output filenames', () => {
    expect(buildOutputFileName('nguyen.xlsx')).toBe('nguyen_da_xu_ly.xlsx')
    expect(buildOutputFileName('Bao cao.xls')).toBe('Bao cao_da_xu_ly.xlsx')
    expect(buildOutputFileName('data.csv')).toBe('data_da_xu_ly.xlsx')
  })
})
