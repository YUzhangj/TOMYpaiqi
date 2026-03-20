import express from 'express'
import cors from 'cors'
import { uploadRouter } from './routes/upload.js'

const app = express()
const PORT = process.env.PORT || 3000

app.use(cors())
app.use(express.json({ limit: '50mb' }))

// Mount upload router at /api
app.use('/api', uploadRouter)

// Health check (used by Docker HEALTHCHECK)
app.get('/health', (_req, res) => {
  res.json({ status: 'healthy' })
})

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})

export default app
