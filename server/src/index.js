import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../.env') })
dotenv.config()

// Local development only. On Vercel the app is served by api/index.js at the project root.
const { default: app } = await import('./app.js')
const port = process.env.PORT || 4000
app.listen(port, () => console.log(`API listening on :${port}`))
