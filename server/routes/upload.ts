import express from 'express'
import multer from 'multer'
import { extractPO } from '../lib/pdfExtractor.js'
import { parseScheduleExcel } from '../lib/excelParser.js'
import type { FileResult, ProcessResponse } from '../types/index.js'

const router = express.Router()

// Configure multer with memory storage and 25MB per-file limit (multer v2 API)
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

    // Process each PO PDF
    const results: FileResult[] = []
    for (const file of poFiles) {
      try {
        const data = await extractPO(file.buffer, file.originalname)
        results.push({ filename: file.originalname, status: 'done', data })
      } catch (err) {
        results.push({
          filename: file.originalname,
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
      try {
        const rows = await parseScheduleExcel(file.buffer)
        schedule = { filename: file.originalname, status: 'done', rowCount: rows.length }
      } catch (err) {
        schedule = {
          filename: file.originalname,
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
