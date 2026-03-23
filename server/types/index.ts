export interface POItem {
  货号: string          // Part No.
  PO走货期: string      // Due Date (raw string "18 Mar 2026")
  数量: number          // Quantity
  factoryCode: string   // "RR01" or "RR02"
  外箱: number | null   // Carton packing (N EA/SET per MASTER CARTON)
}

export interface POData {
  tomyPO: string            // Purchase Order No
  customerPO: string        // Customer PO No
  handleBy: string          // Handle By
  customerName: string      // Customer Name from Shipment Info
  destCountry: string       // Port of Discharge / Destination Country (English)
  items: POItem[]           // One per SKU line in the PO
  sourceFile: string        // Original filename
  qcInstructions: string    // Full QC/remarks text from PDF (for 箱唛資料 rule evaluation)
}

export interface ScheduleRow {
  rowIndex: number
  接单期: Date | null
  国家: string | null
  第三客户名称: string | null
  客跟单: string | null
  tomyPO: string | null
  customerPO: string | null
  货号: string | null
  数量: number | null
  外箱: number | null
  总箱数: number | null
  PO走货期: Date | null
  日期码: string | null
  箱唛资料: string | null
}

export interface FileResult {
  filename: string
  status: 'done' | 'error'
  data: POData | null
  error?: string
}

export interface ProcessResponse {
  files: FileResult[]
  scheduleDg: {
    filename: string
    status: 'done' | 'error'
    rowCount: number
    error?: string
  } | null
  scheduleId: {
    filename: string
    status: 'done' | 'error'
    rowCount: number
    error?: string
  } | null
  reconciliationDg?: {
    matchedCount: number
    unmatchedCount: number
    ambiguousCount: number
    mismatchedFieldCount: number
    errors: string[]
  }
  reconciliationId?: {
    matchedCount: number
    unmatchedCount: number
    ambiguousCount: number
    mismatchedFieldCount: number
    errors: string[]
  }
  outputReady?: boolean
  sessionId?: string
}

export interface FieldMismatch {
  field: string           // column name: "货号", "PO走货期", etc.
  scheduleValue: unknown  // value in schedule cell (stays in cell)
  poValue: unknown        // value from PO (shown in Excel comment)
}

export interface RowMatchResult {
  scheduleRowIndex: number
  tomyPO: string
  货号: string
  status: 'matched' | 'unmatched' | 'ambiguous'
  mismatches: FieldMismatch[]
  dateCode: string | null
  sourceFile: string
}

export interface ReconciliationResult {
  matched: RowMatchResult[]
  unmatchedPOItems: Array<{ tomyPO: string; 货号: string; sourceFile: string; poItem: POItem; poData: POData }>
  ambiguousPOItems: Array<{ tomyPO: string; 货号: string; sourceFile: string; count: number }>
  errors: string[]
}
