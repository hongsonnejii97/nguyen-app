import JSZip from 'jszip'
import * as XLSX from 'xlsx'
import type {
  AutoDetectionResult,
  ColumnInfo,
  DedupConfig,
  MachineCountStat,
  MachinePairStat,
  ParsedWorkbook,
  ProcessedRow,
  ProcessingResult,
  SheetData,
  SheetRowData,
  SourceFileFormat,
} from './types'

export function detectFileFormat(fileName: string): SourceFileFormat {
  const lower = fileName.toLowerCase().trim()
  if (lower.endsWith('.xlsx') || lower.endsWith('.xlsm')) return 'xlsx'
  if (lower.endsWith('.xls')) return 'xls'
  if (lower.endsWith('.csv')) return 'csv'
  throw new Error(
    'Định dạng file chưa được hỗ trợ. Vui lòng tải lên file Excel (.xlsx, .xls) hoặc .csv.',
  )
}

export function normalizeVietnameseHeader(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeCellComparisonValue(
  value: string,
  options: { trimWhitespace: boolean; ignoreCase: boolean },
): string {
  let result = value
  if (options.trimWhitespace) {
    result = result.trim().replace(/\s+/g, ' ')
  }
  if (options.ignoreCase) {
    result = result.toLocaleLowerCase('vi-VN')
  }
  return result
}

function computeTrueSheetBounds(ws: XLSX.WorkSheet): { maxRow: number; maxCol: number } {
  let maxRow = -1
  let maxCol = -1

  if (ws['!ref']) {
    try {
      const refRange = XLSX.utils.decode_range(ws['!ref'])
      maxRow = Math.max(maxRow, refRange.e.r)
      maxCol = Math.max(maxCol, refRange.e.c)
    } catch {
      // Ignore malformed !ref and compute directly from cell keys
    }
  }

  for (const key of Object.keys(ws)) {
    if (key.startsWith('!')) continue
    const decoded = XLSX.utils.decode_cell(key)
    if (decoded.r > maxRow) maxRow = decoded.r
    if (decoded.c > maxCol) maxCol = decoded.c
  }

  return { maxRow, maxCol }
}

function extractCellStrings(cell: XLSX.CellObject | undefined): {
  raw: string
  display: string
} {
  if (!cell) return { raw: '', display: '' }

  const display =
    cell.w !== undefined && cell.w !== null
      ? String(cell.w)
      : cell.v !== undefined && cell.v !== null
        ? String(cell.v)
        : ''

  const raw =
    typeof cell.v === 'string'
      ? cell.v
      : cell.w !== undefined && cell.w !== null
        ? String(cell.w)
        : cell.v !== undefined && cell.v !== null
          ? String(cell.v)
          : ''

  return { raw, display }
}

function readSheetJsWorkbook(buffer: ArrayBuffer, format: SourceFileFormat): XLSX.WorkBook {
  if (format === 'csv') {
    const decoded = new TextDecoder('utf-8').decode(new Uint8Array(buffer)).replace(/^\uFEFF/, '')
    return XLSX.read(decoded, {
      type: 'string',
      cellNF: true,
      cellDates: false,
      raw: false,
    })
  }

  return XLSX.read(new Uint8Array(buffer), {
    type: 'array',
    cellNF: true,
    cellDates: false,
    raw: false,
  })
}

export function parseWorkbookFromBuffer(
  buffer: ArrayBuffer,
  fileName: string,
): ParsedWorkbook {
  const format = detectFileFormat(fileName)

  let workbook: XLSX.WorkBook
  try {
    workbook = readSheetJsWorkbook(buffer, format)
  } catch (err) {
    throw new Error(
      `Không thể đọc file "${fileName}". Vui lòng kiểm tra file không bị hỏng hoặc có mật khẩu bảo vệ. (${
        err instanceof Error ? err.message : 'Lỗi không xác định'
      })`,
    )
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('File Excel không chứa sheet dữ liệu nào.')
  }

  const sheets: Record<string, SheetData> = {}

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName]
    if (!ws) continue

    const { maxRow, maxCol } = computeTrueSheetBounds(ws)
    const totalRows = maxRow >= 0 ? maxRow + 1 : 0
    const totalCols = maxCol >= 0 ? maxCol + 1 : 0

    const rows: SheetRowData[] = new Array(totalRows)
    for (let r = 0; r < totalRows; r++) {
      const rawValues: string[] = new Array(totalCols)
      const displayValues: string[] = new Array(totalCols)

      for (let c = 0; c < totalCols; c++) {
        const ref = XLSX.utils.encode_cell({ r, c })
        const cell = ws[ref] as XLSX.CellObject | undefined
        const extracted = extractCellStrings(cell)
        rawValues[c] = extracted.raw
        displayValues[c] = extracted.display
      }

      rows[r] = {
        rowNumber: r + 1,
        rawValues,
        displayValues,
      }
    }

    sheets[sheetName] = {
      name: sheetName,
      totalRows,
      totalCols,
      rows,
    }
  }

  // Keep a dedicated copy of rawBuffer so nothing can mutate or detach it
  const safeCopy = buffer.slice(0)

  return {
    fileName,
    fileSize: safeCopy.byteLength,
    format,
    rawBuffer: safeCopy,
    sheetNames: workbook.SheetNames,
    sheets,
  }
}

export function autoDetectSheetStructure(sheet: SheetData): AutoDetectionResult {
  if (sheet.rows.length === 0) {
    return {
      headerRow: 1,
      targetColIndex: -1,
      compareColIndex: -1,
      confidence: 'fallback',
    }
  }

  const scanLimit = Math.min(25, sheet.rows.length)
  let bestScore = -1
  let bestRow = 1
  let bestTarget = -1
  let bestCompare = -1
  let bestExactTarget = false
  let bestExactCompare = false

  for (let r = 0; r < scanLimit; r++) {
    const row = sheet.rows[r]
    let targetCol = -1
    let compareCol = -1
    let exactTarget = false
    let exactCompare = false
    let nonEmptyTextCount = 0

    for (let c = 0; c < row.rawValues.length; c++) {
      const val = row.rawValues[c]
      if (!val || !val.trim()) continue
      nonEmptyTextCount++

      const norm = normalizeVietnameseHeader(val)

      if (norm === 'may cong cu') {
        targetCol = c
        exactTarget = true
      } else if (norm === 'may cong cu phat sinh loi') {
        compareCol = c
        exactCompare = true
      } else {
        if (
          !exactCompare &&
          compareCol === -1 &&
          norm.includes('may cong cu') &&
          (norm.includes('loi') || norm.includes('phat sinh'))
        ) {
          compareCol = c
        } else if (
          !exactTarget &&
          targetCol === -1 &&
          norm.includes('may cong cu') &&
          !norm.includes('loi') &&
          !norm.includes('phat sinh')
        ) {
          targetCol = c
        }
      }
    }

    let score = Math.min(nonEmptyTextCount, 30)
    if (exactTarget) score += 120
    else if (targetCol !== -1) score += 45

    if (exactCompare) score += 120
    else if (compareCol !== -1) score += 50

    if (score > bestScore) {
      bestScore = score
      bestRow = r + 1
      bestTarget = targetCol
      bestCompare = compareCol
      bestExactTarget = exactTarget
      bestExactCompare = exactCompare
    }
  }

  const confidence: AutoDetectionResult['confidence'] =
    bestExactTarget && bestExactCompare
      ? 'exact'
      : bestTarget !== -1 && bestCompare !== -1
        ? 'partial'
        : 'fallback'

  return {
    headerRow: bestRow,
    targetColIndex: bestTarget,
    compareColIndex: bestCompare,
    confidence,
  }
}

export function getColumnsForHeaderRow(sheet: SheetData, headerRow: number): ColumnInfo[] {
  const rowIndex = Math.max(0, Math.min(sheet.rows.length - 1, headerRow - 1))
  const row = sheet.rows[rowIndex]
  const cols: ColumnInfo[] = []

  for (let c = 0; c < sheet.totalCols; c++) {
    const letter = XLSX.utils.encode_col(c)
    const rawHeader = row?.displayValues[c]?.trim() || ''
    cols.push({
      index: c,
      letter,
      header: rawHeader || `Cột ${letter}`,
    })
  }

  return cols
}

export function processSheet(sheet: SheetData, config: DedupConfig): ProcessingResult {
  const safeHeaderRow = Math.max(1, Math.min(Math.max(1, sheet.totalRows), config.headerRow))
  const columns = getColumnsForHeaderRow(sheet, safeHeaderRow)
  const metadataRows = sheet.rows.slice(0, safeHeaderRow - 1)

  const emptyResult = (validationError: string): ProcessingResult => ({
    config: { ...config, headerRow: safeHeaderRow },
    columns,
    metadataRows,
    rows: [],
    summary: {
      totalRowsBelowHeader: Math.max(0, sheet.rows.length - safeHeaderRow),
      comparableRows: 0,
      clearedCount: 0,
      keptCount: 0,
      skippedCount: Math.max(0, sheet.rows.length - safeHeaderRow),
      matchRate: 0,
      clearedByMachine: [],
      keptPairs: [],
    },
    clearedCellRefs: [],
    validationError,
  })

  if (config.targetColIndex < 0 || config.targetColIndex >= sheet.totalCols) {
    return emptyResult('Vui lòng chọn cột cần xóa dữ liệu (ví dụ: Máy công cụ).')
  }
  if (config.compareColIndex < 0 || config.compareColIndex >= sheet.totalCols) {
    return emptyResult('Vui lòng chọn cột đối chiếu (ví dụ: Máy công cụ phát sinh lỗi).')
  }
  if (config.targetColIndex === config.compareColIndex) {
    return emptyResult('Cột cần xóa và cột đối chiếu không thể là cùng một cột.')
  }

  const targetColLetter = XLSX.utils.encode_col(config.targetColIndex)
  const normOpts = {
    trimWhitespace: config.trimWhitespace,
    ignoreCase: config.ignoreCase,
  }

  const processedRows: ProcessedRow[] = []
  const clearedCellRefs: string[] = []
  const clearedByMachineMap = new Map<string, number>()
  const keptPairsMap = new Map<string, { machine: string; faultMachine: string; count: number }>()

  let clearedCount = 0
  let keptCount = 0
  let skippedCount = 0

  for (let r = safeHeaderRow; r < sheet.rows.length; r++) {
    const row = sheet.rows[r]
    const rawTarget = row.rawValues[config.targetColIndex] ?? ''
    const rawCompare = row.rawValues[config.compareColIndex] ?? ''
    const displayTarget = row.displayValues[config.targetColIndex] ?? ''

    const targetHasValue = rawTarget.trim().length > 0
    const compareHasValue = rawCompare.trim().length > 0

    let status: ProcessedRow['status'] = 'skipped'
    let finalTargetValue = rawTarget
    let nextDisplayValues = row.displayValues

    if (targetHasValue && compareHasValue) {
      const normTarget = normalizeCellComparisonValue(rawTarget, normOpts)
      const normCompare = normalizeCellComparisonValue(rawCompare, normOpts)

      if (normTarget === normCompare) {
        status = 'cleared'
        finalTargetValue = ''
        clearedCount++
        clearedCellRefs.push(`${targetColLetter}${row.rowNumber}`)

        // Clone row display values only when modified to keep memory low
        nextDisplayValues = row.displayValues.slice()
        nextDisplayValues[config.targetColIndex] = ''

        const label = rawTarget.trim()
        clearedByMachineMap.set(label, (clearedByMachineMap.get(label) ?? 0) + 1)
      } else {
        status = 'kept'
        keptCount++

        const machineLabel = rawTarget.trim()
        const faultLabel = rawCompare.trim()
        const pairKey = `${machineLabel}\u0000${faultLabel}`
        const existing = keptPairsMap.get(pairKey)
        if (existing) {
          existing.count++
        } else {
          keptPairsMap.set(pairKey, {
            machine: machineLabel,
            faultMachine: faultLabel,
            count: 1,
          })
        }
      }
    } else {
      skippedCount++
    }

    processedRows.push({
      rowNumber: row.rowNumber,
      status,
      originalTargetValue: rawTarget,
      finalTargetValue,
      compareValue: rawCompare,
      displayValues: nextDisplayValues,
      originalTargetDisplay: displayTarget,
    })
  }

  const comparableRows = clearedCount + keptCount
  const matchRate = comparableRows > 0 ? (clearedCount / comparableRows) * 100 : 0

  const clearedByMachine: MachineCountStat[] = Array.from(clearedByMachineMap.entries())
    .map(([machine, count]) => ({ machine, count }))
    .sort((a, b) => b.count - a.count)

  const keptPairs: MachinePairStat[] = Array.from(keptPairsMap.values()).sort(
    (a, b) => b.count - a.count,
  )

  return {
    config: { ...config, headerRow: safeHeaderRow },
    columns,
    metadataRows,
    rows: processedRows,
    summary: {
      totalRowsBelowHeader: processedRows.length,
      comparableRows,
      clearedCount,
      keptCount,
      skippedCount,
      matchRate,
      clearedByMachine,
      keptPairs,
    },
    clearedCellRefs,
    validationError: null,
  }
}

function unescapeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function parseXmlAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const regex = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(attrString)) !== null) {
    attrs[match[1]] = unescapeXmlEntities(match[2] ?? match[3] ?? '')
  }
  return attrs
}

function resolveZipTargetPath(baseDir: string, target: string): string {
  const cleaned = target.replace(/\\/g, '/')
  if (cleaned.startsWith('/')) {
    return cleaned.slice(1)
  }
  const parts = [...baseDir.split('/').filter(Boolean), ...cleaned.split('/')]
  const resolved: string[] = []
  for (const part of parts) {
    if (part === '.' || part === '') continue
    if (part === '..') resolved.pop()
    else resolved.push(part)
  }
  return resolved.join('/')
}

async function resolveWorksheetZipPath(zip: JSZip, sheetName: string): Promise<string | null> {
  const workbookFile = zip.file('xl/workbook.xml')
  const relsFile = zip.file('xl/_rels/workbook.xml.rels')
  if (!workbookFile || !relsFile) return null

  const workbookXml = await workbookFile.async('string')
  const relsXml = await relsFile.async('string')

  let targetRelId: string | null = null
  const sheetTagRegex = /<(?:[\w.-]+:)?sheet\b([^>]*?)\/?>/g
  let sheetMatch: RegExpExecArray | null
  while ((sheetMatch = sheetTagRegex.exec(workbookXml)) !== null) {
    const attrs = parseXmlAttributes(sheetMatch[1])
    if (attrs.name === sheetName) {
      targetRelId =
        attrs['r:id'] ??
        Object.entries(attrs).find(([k]) => k.endsWith(':id') || k === 'id')?.[1] ??
        null
      break
    }
  }

  if (!targetRelId) return null

  const relTagRegex = /<(?:[\w.-]+:)?Relationship\b([^>]*?)\/?>/g
  let relMatch: RegExpExecArray | null
  while ((relMatch = relTagRegex.exec(relsXml)) !== null) {
    const attrs = parseXmlAttributes(relMatch[1])
    if (attrs.Id === targetRelId && attrs.Target) {
      return resolveZipTargetPath('xl', attrs.Target)
    }
  }

  return null
}

/**
 * Surgically clears only the specified cell references in an OOXML worksheet XML string.
 * Preserves 100% of original cell styles (`s`), borders, column widths, merged cells,
 * date number formats, metadata rows, and every untouched cell byte-for-byte.
 */
export function clearCellsInWorksheetXml(
  worksheetXml: string,
  clearedRefs: ReadonlySet<string>,
): { xml: string; clearedCount: number; clearedHadFormula: boolean } {
  if (clearedRefs.size === 0) {
    return { xml: worksheetXml, clearedCount: 0, clearedHadFormula: false }
  }

  const sheetDataRegex =
    /(<(?:[\w.-]+:)?sheetData\b[^>]*>)([\s\S]*?)(<\/(?:[\w.-]+:)?sheetData>)/
  const sheetDataMatch = sheetDataRegex.exec(worksheetXml)
  if (!sheetDataMatch) {
    return { xml: worksheetXml, clearedCount: 0, clearedHadFormula: false }
  }

  let clearedCount = 0
  let clearedHadFormula = false

  const cellRegex = /(<(?:[\w.-]+:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?c>)/g

  const updatedInner = sheetDataMatch[2].replace(
    cellRegex,
    (fullMatch, openTag: string, attrStr: string, innerContent: string | undefined) => {
      // Already self-closing empty cell
      if (innerContent === undefined) return fullMatch

      const refMatch = /\br\s*=\s*"([A-Z]+\d+)"|\br\s*=\s*'([A-Z]+\d+)'/.exec(attrStr)
      const cellRef = refMatch?.[1] ?? refMatch?.[2]
      if (!cellRef || !clearedRefs.has(cellRef)) {
        return fullMatch
      }

      clearedCount++
      if (/<(?:[\w.-]+:)?f\b/.test(innerContent)) {
        clearedHadFormula = true
      }

      // Preserve style (`s`) and reference (`r`), remove value type (`t`) and metadata pointers
      const cleanedAttrs = attrStr
        .replace(/\s+\bt\s*=\s*(?:"[^"]*"|'[^']*')/g, '')
        .replace(/\s+\bcm\s*=\s*(?:"[^"]*"|'[^']*')/g, '')
        .replace(/\s+\bvm\s*=\s*(?:"[^"]*"|'[^']*')/g, '')
        .replace(/\s+\bph\s*=\s*(?:"[^"]*"|'[^']*')/g, '')
        .trimEnd()

      // Preserve <extLst> if present on cell
      const extLstMatch = /<(?:[\w.-]+:)?extLst\b[\s\S]*?<\/(?:[\w.-]+:)?extLst>/.exec(
        innerContent,
      )
      if (extLstMatch) {
        const tagName = openTag.slice(1)
        return `${openTag}${cleanedAttrs}>${extLstMatch[0]}</${tagName}>`
      }

      return `${openTag}${cleanedAttrs}/>`
    },
  )

  const updatedXml =
    worksheetXml.slice(0, sheetDataMatch.index) +
    sheetDataMatch[1] +
    updatedInner +
    sheetDataMatch[3] +
    worksheetXml.slice(sheetDataMatch.index + sheetDataMatch[0].length)

  return { xml: updatedXml, clearedCount, clearedHadFormula }
}

async function removeCalcChainFromZip(zip: JSZip): Promise<void> {
  if (!zip.file('xl/calcChain.xml')) return

  zip.remove('xl/calcChain.xml')

  const contentTypesFile = zip.file('[Content_Types].xml')
  if (contentTypesFile) {
    const ctXml = await contentTypesFile.async('string')
    const cleanedCt = ctXml.replace(
      /<Override\b[^>]*PartName\s*=\s*"\/xl\/calcChain\.xml"[^>]*\/>/gi,
      '',
    )
    zip.file('[Content_Types].xml', cleanedCt)
  }

  const relsFile = zip.file('xl/_rels/workbook.xml.rels')
  if (relsFile) {
    const relsXml = await relsFile.async('string')
    const cleanedRels = relsXml.replace(
      /<Relationship\b[^>]*Target\s*=\s*"(?:\/xl\/)?calcChain\.xml"[^>]*\/>/gi,
      '',
    )
    zip.file('xl/_rels/workbook.xml.rels', cleanedRels)
  }
}

export function buildOutputFileName(originalName: string): string {
  const trimmed = originalName.trim()
  const dotIdx = trimmed.lastIndexOf('.')
  const baseName = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed || 'du_lieu_excel'
  return `${baseName}_da_xu_ly.xlsx`
}

export interface ExportWorkbookResult {
  bytes: Uint8Array
  blob: Blob
  fileName: string
  preservedOriginalFormat: boolean
}

export async function exportProcessedWorkbook(
  workbook: ParsedWorkbook,
  result: ProcessingResult,
): Promise<ExportWorkbookResult> {
  const fileName = buildOutputFileName(workbook.fileName)
  const clearedSet = new Set(result.clearedCellRefs)

  if (workbook.format === 'xlsx') {
    const zip = await JSZip.loadAsync(workbook.rawBuffer)
    const sheetPath = await resolveWorksheetZipPath(zip, result.config.sheetName)

    if (sheetPath) {
      const sheetFile = zip.file(sheetPath)
      if (sheetFile) {
        const xml = await sheetFile.async('string')
        const { xml: updatedXml, clearedHadFormula } = clearCellsInWorksheetXml(
          xml,
          clearedSet,
        )
        zip.file(sheetPath, updatedXml)

        if (clearedHadFormula) {
          await removeCalcChainFromZip(zip)
        }

        const bytes = await zip.generateAsync({
          type: 'uint8array',
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
        })

        const blob = new Blob([bytes.buffer as ArrayBuffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })

        return {
          bytes,
          blob,
          fileName,
          preservedOriginalFormat: true,
        }
      }
    }
  }

  // Fallback for legacy .xls / .csv (or non-standard zip structure): export clean .xlsx via SheetJS
  const wb = readSheetJsWorkbook(workbook.rawBuffer, workbook.format)
  const ws = wb.Sheets[result.config.sheetName]
  if (ws) {
    for (const ref of clearedSet) {
      delete ws[ref]
    }
  }
  const outArray = XLSX.write(wb, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer

  const bytes = new Uint8Array(outArray)
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })

  return {
    bytes,
    blob,
    fileName,
    preservedOriginalFormat: false,
  }
}

export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
