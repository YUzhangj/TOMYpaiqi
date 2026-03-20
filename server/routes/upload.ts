import express from 'express'
import multer from 'multer'

const router = express.Router()

// Configure multer with memory storage and 25MB per-file limit (multer v2 API)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
})

// POST /api/process - stub route accepting PO PDFs and schedule Excel
router.post(
  '/process',
  upload.fields([
    { name: 'pos', maxCount: 20 },
    { name: 'schedule', maxCount: 1 },
  ]),
  (_req, res) => {
    res.json({ status: 'ok', message: 'Phase 1 stub - not yet implemented' })
  }
)

export { router as uploadRouter }
