import { normalize } from './normalize.js'
import { parse } from 'date-fns'
import { generateDateCode } from './dateCodeGenerator.js'
import type {
  POData,
  POItem,
  ScheduleRow,
  RowMatchResult,
  FieldMismatch,
  ReconciliationResult,
} from '../types/index.js'

// Country name EN → ZH translation table
const COUNTRY_MAP: Record<string, string> = {
  'BELGIUM': '比利时',
  'BEL': '比利时',
  'UK': '英国',
  'UNITED KINGDOM': '英国',
  'USA': '美国',
  'UNITED STATES': '美国',
  'AUSTRALIA': '澳大利亚',
  'AUS': '澳大利亚',
  'INDONESIA': '印尼',
  'CHINA': '中国',
}

/**
 * Build an index from schedule rows keyed by normalized composite key:
 * normalize(tomyPO) + ":" + normalize(货号)
 */
function buildScheduleIndex(rows: ScheduleRow[]): Map<string, ScheduleRow[]> {
  const index = new Map<string, ScheduleRow[]>()
  for (const row of rows) {
    const key = normalize(row.tomyPO) + ':' + normalize(row.货号)
    const existing = index.get(key)
    if (existing) {
      existing.push(row)
    } else {
      index.set(key, [row])
    }
  }
  return index
}

/**
 * Generate the expected 箱唛资料 value from business rules:
 * - customerName is "TOMY" → base is "标准唛", otherwise "待定"
 * - qcInstructions contains "TTT" → append "+TTT"
 * - qcInstructions contains EU shipments text → append "+欧盟联盟"
 */
function generate箱唛资料(customerName: string, qcInstructions: string): string {
  const base = normalize(customerName).toUpperCase() === 'TOMY' ? '标准唛' : '待定'
  let result = base
  if (qcInstructions.includes('TTT')) {
    result += '+TTT'
  }
  if (/For\s+EU\s+shipments?/i.test(qcInstructions) || qcInstructions.includes('欧盟')) {
    result += '+欧盟联盟'
  }
  return result
}

/**
 * Compare all active fields between a POData/POItem and a ScheduleRow.
 * Returns an array of FieldMismatch for every field that differs.
 *
 * Fields compared:
 *   国家, 第三客户名称, 客跟单, TOMY PO, CUSTOMER PO, 货号,
 *   数量, 外箱, PO走货期, 箱唛资料
 *
 * Field 总箱数 is ALWAYS SKIPPED (not present in PDF — COMP-10).
 */
function compareFields(
  poData: POData,
  poItem: POItem,
  scheduleRow: ScheduleRow
): FieldMismatch[] {
  const mismatches: FieldMismatch[] = []

  // 国家: translate PO destCountry EN→ZH, then compare with schedule 国家
  const translatedCountry = COUNTRY_MAP[normalize(poData.destCountry).toUpperCase()] ?? normalize(poData.destCountry)
  const scheduleCountry = normalize(scheduleRow.国家)
  if (translatedCountry !== scheduleCountry) {
    mismatches.push({
      field: '国家',
      scheduleValue: scheduleRow.国家,
      poValue: translatedCountry,
    })
  }

  // 第三客户名称: normalize text comparison
  if (normalize(poData.customerName) !== normalize(scheduleRow.第三客户名称)) {
    mismatches.push({
      field: '第三客户名称',
      scheduleValue: scheduleRow.第三客户名称,
      poValue: poData.customerName,
    })
  }

  // 客跟单: normalize text comparison
  if (normalize(poData.handleBy) !== normalize(scheduleRow.客跟单)) {
    mismatches.push({
      field: '客跟单',
      scheduleValue: scheduleRow.客跟单,
      poValue: poData.handleBy,
    })
  }

  // TOMY PO: normalize text comparison
  if (normalize(poData.tomyPO) !== normalize(scheduleRow.tomyPO)) {
    mismatches.push({
      field: 'TOMY PO',
      scheduleValue: scheduleRow.tomyPO,
      poValue: poData.tomyPO,
    })
  }

  // CUSTOMER PO: normalize text comparison
  if (normalize(poData.customerPO) !== normalize(scheduleRow.customerPO)) {
    mismatches.push({
      field: 'CUSTOMER PO',
      scheduleValue: scheduleRow.customerPO,
      poValue: poData.customerPO,
    })
  }

  // 货号: normalize text comparison
  if (normalize(poItem.货号) !== normalize(scheduleRow.货号)) {
    mismatches.push({
      field: '货号',
      scheduleValue: scheduleRow.货号,
      poValue: poItem.货号,
    })
  }

  // 数量: numeric equality (skip if PO value is null/undefined)
  if (poItem.数量 != null) {
    if (poItem.数量 !== scheduleRow.数量) {
      mismatches.push({
        field: '数量',
        scheduleValue: scheduleRow.数量,
        poValue: poItem.数量,
      })
    }
  }

  // 外箱: numeric equality (skip if PO value is null)
  if (poItem.外箱 != null) {
    if (poItem.外箱 !== scheduleRow.外箱) {
      mismatches.push({
        field: '外箱',
        scheduleValue: scheduleRow.外箱,
        poValue: poItem.外箱,
      })
    }
  }

  // 总箱数: ALWAYS SKIP — field not in PDF (COMP-10)

  // PO走货期: parse PO string with date-fns, compare year/month/day against schedule Date
  const poDate = parse(poItem.PO走货期, 'd MMM yyyy', new Date())
  if (!isNaN(poDate.getTime())) {
    const schedDate = scheduleRow.PO走货期
    if (
      schedDate == null ||
      poDate.getFullYear() !== schedDate.getFullYear() ||
      poDate.getMonth() !== schedDate.getMonth() ||
      poDate.getDate() !== schedDate.getDate()
    ) {
      mismatches.push({
        field: 'PO走货期',
        scheduleValue: scheduleRow.PO走货期,
        poValue: poItem.PO走货期,
      })
    }
  }

  // 箱唛资料: generate expected value from rules, compare against schedule value
  const expected箱唛 = generate箱唛资料(poData.customerName, poData.qcInstructions)
  if (normalize(expected箱唛) !== normalize(scheduleRow.箱唛资料)) {
    mismatches.push({
      field: '箱唛资料',
      scheduleValue: scheduleRow.箱唛资料,
      poValue: expected箱唛,
    })
  }

  return mismatches
}

/**
 * Reconcile PO data against schedule rows.
 *
 * Matching: composite key normalize(tomyPO) + ":" + normalize(货号)
 * Duplicate 货号 within the same PO are flagged as ambiguous.
 * Unmatched items are collected separately.
 *
 * @param poDataList - Parsed PO data from all uploaded PDFs
 * @param scheduleRows - Parsed schedule rows from the Excel file
 * @returns ReconciliationResult with matched, unmatchedPOItems, ambiguousPOItems, errors
 */
export function reconcile(
  poDataList: POData[],
  scheduleRows: ScheduleRow[]
): ReconciliationResult {
  const matched: RowMatchResult[] = []
  const unmatchedPOItems: ReconciliationResult['unmatchedPOItems'] = []
  const ambiguousPOItems: ReconciliationResult['ambiguousPOItems'] = []
  const errors: string[] = []

  const scheduleIndex = buildScheduleIndex(scheduleRows)

  for (const poData of poDataList) {
    // Detect duplicate 货号 within the same PO
    const goodsNoCounts = new Map<string, number>()
    for (const item of poData.items) {
      const key = normalize(item.货号)
      goodsNoCounts.set(key, (goodsNoCounts.get(key) ?? 0) + 1)
    }

    // Identify unique 货号 keys that have duplicates
    const ambiguousKeys = new Set<string>()
    const seenAmbiguous = new Set<string>()
    for (const [key, count] of goodsNoCounts.entries()) {
      if (count > 1) {
        ambiguousKeys.add(key)
      }
    }

    for (const item of poData.items) {
      const normalizedGoodsNo = normalize(item.货号)

      // Check for ambiguous (duplicate) 货号 within this PO
      if (ambiguousKeys.has(normalizedGoodsNo)) {
        if (!seenAmbiguous.has(normalizedGoodsNo)) {
          seenAmbiguous.add(normalizedGoodsNo)
          ambiguousPOItems.push({
            tomyPO: poData.tomyPO,
            货号: item.货号,
            sourceFile: poData.sourceFile,
            count: goodsNoCounts.get(normalizedGoodsNo)!,
          })
        }
        continue // skip ambiguous items — do not match them
      }

      // Look up in schedule index
      const compositeKey = normalize(poData.tomyPO) + ':' + normalizedGoodsNo
      const candidateRows = scheduleIndex.get(compositeKey)

      if (!candidateRows || candidateRows.length === 0) {
        // No match found
        unmatchedPOItems.push({
          tomyPO: poData.tomyPO,
          货号: item.货号,
          sourceFile: poData.sourceFile,
          poItem: item,
          poData,
        })
        continue
      }

      // Use the first matching row (multiple schedule rows with same key is unusual)
      const scheduleRow = candidateRows[0]

      const matchResult: RowMatchResult = {
        scheduleRowIndex: scheduleRow.rowIndex,
        tomyPO: poData.tomyPO,
        货号: item.货号,
        status: 'matched',
        mismatches: compareFields(poData, item, scheduleRow),
        dateCode: generateDateCode(item.PO走货期, item.factoryCode),
        sourceFile: poData.sourceFile,
      }

      matched.push(matchResult)
    }
  }

  return { matched, unmatchedPOItems, ambiguousPOItems, errors }
}
