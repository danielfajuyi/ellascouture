import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import publicRoutes from './routes/public.js'
import configRoutes from './routes/config.js'
import authRoutes from './routes/auth.js'
import meRoutes from './routes/me.js'
import paymentRoutes, { webhook } from './routes/payments.js'
import adminAuthRoutes from './routes/adminAuth.js'
import adminRoutes from './routes/admin.js'
import studioRoutes from './routes/studio.js'
import gateRoutes from './routes/gate.js'
import staffRoutes from './routes/staff.js'
import followupRoutes from './routes/followups.js'
import moneyRoutes from './routes/money.js'
import reviewsAdmin, { publicReviews } from './routes/reviews.js'
import agreementsAdmin, { clientAgreements } from './routes/agreements.js'
import quotesAdmin, { publicQuotes } from './routes/quotes.js'
import measureAdmin, { publicMeasure } from './routes/measureRequests.js'
import moodAdmin, { clientMood } from './routes/moodboard.js'
import libraryAdmin from './routes/library.js'
import backupsAdmin from './routes/backups.js'
import analyticsAdmin from './routes/analytics.js'
import pushRoutes from './routes/push.js'
import cronRoutes from './routes/cron.js'

// The Express app, shared by the local server (index.js) and Vercel (api/index.js at the project root).
const app = express()
app.set('trust proxy', 1) // behind Vercel's proxy
app.use(helmet())
app.use(cors({ origin: process.env.CLIENT_URL?.split(',').map((s) => s.trim()) || true }))

// Vercel may read JSON bodies before Express does. If so, tell body-parser not to read them again.
app.use((req, _res, next) => { if (req.body !== undefined) req._body = true; next() })

// Paystack webhook: raw body (when available) so the signature can be checked. Must come before express.json()
app.post('/api/payments/webhook', express.raw({ type: '*/*' }), webhook)
app.use(express.json({ limit: '1mb' }))

app.get('/api/health', (_req, res) => res.json({ ok: true, paystack: Boolean(process.env.PAYSTACK_SECRET_KEY) }))
app.use('/api', publicReviews)
app.use('/api', publicQuotes)
app.use('/api', clientAgreements)
app.use('/api', publicMeasure)
app.use('/api', clientMood)
app.use('/api', pushRoutes)
app.use('/api', publicRoutes)
app.use('/api', configRoutes)
app.use('/api/auth', authRoutes)
app.use('/api', meRoutes)
app.use('/api', paymentRoutes)
app.use('/api/admin-auth', adminAuthRoutes)
// Order matters: the gate checks sign-in, role permissions and writes the audit log before anything else runs.
app.use('/api/admin', gateRoutes)
app.use('/api/admin', staffRoutes)
app.use('/api/admin', followupRoutes)
app.use('/api/admin', moneyRoutes)
app.use('/api/admin', reviewsAdmin)
app.use('/api/admin', quotesAdmin)
app.use('/api/admin', agreementsAdmin)
app.use('/api/admin', measureAdmin)
app.use('/api/admin', moodAdmin)
app.use('/api/admin', libraryAdmin)
app.use('/api/admin', backupsAdmin)
app.use('/api/admin', analyticsAdmin)
app.use('/api/admin', studioRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/cron', cronRoutes)

app.use((_req, res) => res.status(404).json({ error: 'Not found' }))
app.use((err, _req, res, _next) => {
  if (!err.status || err.status >= 500) console.error('API Error:', err)
  res.status(err.status || 500).json({ error: err.message || 'Server error' })
})

export default app
