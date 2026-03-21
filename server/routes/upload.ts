import express from 'express'
import multer from 'multer'
import crypto from 'crypto'
import { extractPO } from '../lib/pdfExtractor.js'
import { parseScheduleExcel } from '../lib/excelParser.js'
import { reconcile } from '../lib/reconciler.js'
import { writeAnnotatedSchedule } from '../lib/excelWriter.js'
import type { FileResult, ProcessResponse, POData } from '../types/index.js'

// Fix multer's Latin-1 decoded filename back to correct UTF-8.
// Multer decodes multipart filenames as Latin-1 (binary), but browsers send UTF-8.
function fixFilename(name: string): string {
  try {
    const fixed = Buffer.from(name, 'binary').toString('utf8')
    if (!fixed.includes('\ufffd')) return fixed
    return name
  } catch {
    return name
  }
}

const router = express.Router()

// Configure multer with memory storage and 25MB per-file limit
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
})

// Session-scoped output buffer store: sessionId → { buffer, timer }
const outputStore = new Map<string, { buffer: Buffer; timer: ReturnType<typeof setTimeout> }>()

const SESSION_TTL_MS = 30 * 60 * 1000 // 30 minutes

function storeOutput(buffer: Buffer): string {
  const sessionId = crypto.randomUUID()
  const timer = setTimeout(() => {
    outputStore.delete(sessionId)
  }, SESSION_TTL_MS)
  outputStore.set(sessionId, { buffer, timer })
  return sessionId
}

// POST /api/process - accepts PO PDFs and schedule Excel, returns per-file results + reconciliation summary
router.post(
  '/process',
  upload.fields([
    { name: 'pos', maxCount: 20 },
    { name: 'schedule', maxCount: 1 },
  ]),
  async (req, res) => {
    const files = req.files as { [fieldname: string]: Express.Multer.File[] }
    const poFiles = files?.pos || []
    const scheduleFiles = files?.schedule || []

    // Use clean filenames sent from frontend (avoids multer encoding issues)
    let poNames: string[] = []
    try {
      poNames = JSON.parse((req.body?.poNames as string) || '[]')
    } catch { /* use multer names as fallback */ }
    const scheduleName = (req.body?.scheduleName as string) || ''

    // Process each PO PDF
    const results: FileResult[] = []
    for (let i = 0; i < poFiles.length; i++) {
      const file = poFiles[i]
      const displayName = poNames[i] || fixFilename(file.originalname)
      try {
        const data = await extractPO(file.buffer, displayName)
        results.push({ filename: displayName, status: 'done', data })
      } catch (err) {
        results.push({
          filename: displayName,
          status: 'error',
          data: null,
          error: err instanceof Error ? err.message : 'Unknown error',
        })
      }
    }

    // Process schedule Excel
    let schedule: ProcessResponse['schedule'] = null
    let scheduleBuffer: Buffer | null = null

    if (scheduleFiles.length > 0) {
      const file = scheduleFiles[0]
      const displayName = scheduleName || fixFilename(file.originalname)
      try {
        const rows = await parseScheduleExcel(file.buffer)
        schedule = { filename: displayName, status: 'done', rowCount: rows.length }
        scheduleBuffer = file.buffer
      } catch (err) {
        schedule = {
          filename: displayName,
          status: 'error',
          rowCount: 0,
          error: err instanceof Error ? err.message : 'Unknown error',
        }
      }
    }

    const response: ProcessResponse = { files: results, schedule }

    // Run reconciliation if both PO data and schedule are available
    if (scheduleBuffer !== null) {
      const poDataList: POData[] = results
        .filter((r) => r.status === 'done' && r.data !== null)
        .map((r) => r.data!)

      try {
        const scheduleRows = await parseScheduleExcel(scheduleBuffer)
        const reconciliationResult = reconcile(poDataList, scheduleRows)

        // Count total mismatched fields across all matched rows
        const mismatchedFieldCount = reconciliationResult.matched.reduce(
          (sum, m) => sum + m.mismatches.length,
          0
        )

        response.reconciliation = {
          matchedCount: reconciliationResult.matched.length,
          unmatchedCount: reconciliationResult.unmatchedPOItems.length,
          ambiguousCount: reconciliationResult.ambiguousPOItems.length,
          mismatchedFieldCount,
          errors: reconciliationResult.errors,
        }

        // Generate annotated Excel output
        const outputBuffer = await writeAnnotatedSchedule(
          scheduleBuffer,
          reconciliationResult,
          scheduleRows
        )

        const sessionId = storeOutput(outputBuffer)
        response.outputReady = true
        response.sessionId = sessionId
      } catch (err) {
        // Reconciliation failure is non-fatal: still return parse results
        response.reconciliation = {
          matchedCount: 0,
          unmatchedCount: 0,
          ambiguousCount: 0,
          mismatchedFieldCount: 0,
          errors: [err instanceof Error ? err.message : 'Reconciliation failed'],
        }
        response.outputReady = false
      }
    }

    res.json(response)
  }
)

// GET /api/download/:sessionId - returns the annotated Excel buffer
router.get('/download/:sessionId', (req, res) => {
  const { sessionId } = req.params
  const entry = outputStore.get(sessionId)

  if (!entry) {
    res.status(404).json({ error: 'Session not found or expired' })
    return
  }

  // Clear the auto-cleanup timer and remove from store (one-time download)
  clearTimeout(entry.timer)
  outputStore.delete(sessionId)

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', 'attachment; filename="reconciliation_result.xlsx"')
  res.send(entry.buffer)
})

export { router as uploadRouter }
