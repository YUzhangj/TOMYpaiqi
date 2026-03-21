import express from 'express'
import multer from 'multer'
import { extractPO } from '../lib/pdfExtractor.js'
import { parseScheduleExcel } from '../lib/excelParser.js'
import type { FileResult, ProcessResponse } from '../types/index.js'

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

// POST /api/process - accepts PO PDFs and schedule Excel, returns per-file results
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
    if (scheduleFiles.length > 0) {
      const file = scheduleFiles[0]
      const displayName = scheduleName || fixFilename(file.originalname)
      try {
        const rows = await parseScheduleExcel(file.buffer)
        schedule = { filename: displayName, status: 'done', rowCount: rows.length }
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
    res.json(response)
  }
)

export { router as uploadRouter }
