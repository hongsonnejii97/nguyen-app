export type SourceFileFormat = 'xlsx' | 'xls' | 'csv'

export interface ColumnInfo {
  index: number // 0-based column index
  letter: string // A, B, C, ...
  header: string // Display label from header row
}

export interface SheetMetadata {
  name: string
  totalRows: number
  totalCols: number
  topPreviewRows: string[][] // First up to 15 rows for header inspection
}

export interface ParsedWorkbook {
  fileName: string
  fileSize: number
  format: SourceFileFormat
  rawBuffer: ArrayBuffer
  sheetNames: string[]
  sheets: Record<string, SheetData>
}

export interface SheetData {
  name: string
  totalRows: number // 1-based max row number in sheet
  totalCols: number // count of columns
  /**
   * Rows indexed by 0-based position (index 0 = Excel Row 1).
   * Each cell stores both raw text (for exact comparison) and display text (for UI preview).
   */
  rows: SheetRowData[]
}

export interface SheetRowData {
  rowNumber: number // 1-based Excel row number
  rawValues: string[]
  displayValues: string[]
}

export interface DedupConfig {
  sheetName: string
  headerRow: number // 1-based Excel row number
  targetColIndex: number // 0-based index of column to clear ("Máy công cụ")
  compareColIndex: number // 0-based index of column to compare against ("Máy công cụ phát sinh lỗi")
  trimWhitespace: boolean
  ignoreCase: boolean
}

export interface AutoDetectionResult {
  headerRow: number // 1-based
  targetColIndex: number // -1 if not found
  compareColIndex: number // -1 if not found
  confidence: 'exact' | 'partial' | 'fallback'
}

export type ProcessedRowStatus = 'cleared' | 'kept' | 'skipped'

export interface ProcessedRow {
  rowNumber: number // 1-based Excel row number
  status: ProcessedRowStatus
  originalTargetValue: string
  finalTargetValue: string
  compareValue: string
  /** Display values across all columns AFTER processing (target col cleared if status === 'cleared') */
  displayValues: string[]
  /** Original display value of target column before clearing */
  originalTargetDisplay: string
}

export interface MachineCountStat {
  machine: string
  count: number
}

export interface MachinePairStat {
  machine: string
  faultMachine: string
  count: number
}

export interface ProcessingSummary {
  totalRowsBelowHeader: number
  comparableRows: number
  clearedCount: number
  keptCount: number
  skippedCount: number
  matchRate: number // 0..100
  clearedByMachine: MachineCountStat[]
  keptPairs: MachinePairStat[]
}

export interface ProcessingResult {
  config: DedupConfig
  columns: ColumnInfo[]
  metadataRows: SheetRowData[] // Rows above headerRow (e.g. Row 1 & Row 2)
  rows: ProcessedRow[]
  summary: ProcessingSummary
  clearedCellRefs: string[]
  validationError: string | null
}
