import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })
dotenv.config()

import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import authRoutes from './routes/auth.js'
import publicRoutes from './routes/public.js'
import meRoutes from './routes/me.js'
import paymentRoutes, { webhook } from './routes/payments.js'
import adminAuthRoutes from './routes/adminAuth.js'
import adminRoutes from './routes/admin.js'

const app = express()
app.use(helmet())
app.use(cors({ origin: process.env.CLIENT_URL?.split(',').map((s) => s.trim()) || true }))

// Paystack webhook needs the RAW body to verify its signature, so it goes before express.json()
app.post('/api/payments/webhook', express.raw({ type: '*/*' }), webhook)
app.use(express.json({ limit: '1mb' }))

app.get('/api/health', (_req, res) => res.json({ ok: true, paystack: Boolean(process.env.PAYSTACK_SECRET_KEY) }))
app.use('/api/auth', authRoutes)
app.use('/api', publicRoutes)
app.use('/api', meRoutes)
app.use('/api', paymentRoutes)
app.use('/api/admin-auth', adminAuthRoutes)
app.use('/api/admin', adminRoutes)

app.use((_req, res) => res.status(404).json({ error: 'Not found' }))
app.use((err, _req, res, _next) => {
  if (!err.status || err.status >= 500) console.error(err)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Server error' })
})

const port = process.env.PORT || 4000
app.listen(port, () => console.log(`API listening on :${port}`))
