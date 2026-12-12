const BASE = import.meta.env.VITE_API_URL || ''
const TOKEN_KEY = 'ellas_token'
const REFRESH_KEY = 'ellas_refresh'

const read = (k) => { try { return localStorage.getItem(k) || '' } catch { return '' } }
const write = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch {} }

export const getToken = () => read(TOKEN_KEY)
export const setToken = (token) => write(TOKEN_KEY, token)
// Store both tokens (the refresh token keeps people signed in after the first hour).
export function setSession(token, refresh) {
  write(TOKEN_KEY, token)
  if (refresh) write(REFRESH_KEY, refresh)
  if (!token) write(REFRESH_KEY, '')
}

// After a two-step sign-in the session is a server-signed token with no refresh token; drop the old one so it can't mint a weaker session.
export const dropRefresh = () => write(REFRESH_KEY, '')

let refreshing = null
function refreshSession() {
  const rt = read(REFRESH_KEY)
  if (!rt) return Promise.resolve(false)
  refreshing ||= fetch(`${BASE}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: rt }) })
    .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok || !j.token) return false; setSession(j.token, j.refresh_token); return true })
    .catch(() => false)
    .finally(() => { refreshing = null })
  return refreshing
}

export async function api(path, { method = 'GET', body } = {}, retry = true) {
  const headers = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${BASE}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  if (res.status === 401 && retry && token && (await refreshSession())) return api(path, { method, body }, false)
  const json = await res.json().catch(() => ({}))
  if (json.code === 'mfa_required') { // this account needs a two-step code: start the sign-in again
    setSession('')
    if (!location.pathname.startsWith('/admin/login')) location.assign('/admin/login?reason=2fa')
  }
  if (!res.ok) throw Object.assign(new Error(json.error || 'Something went wrong'), { code: json.code, status: res.status, data: json })
  return json
}

// Signed upload: ask the API for a signature, then send the file straight to Cloudinary.
async function upload(file, { folder = '', resource = 'image' } = {}) {
  const s = await api(`/uploads/signature${folder ? `?folder=${folder}` : ''}`)
  const f = new FormData()
  f.append('file', file)
  f.append('api_key', s.apiKey)
  f.append('timestamp', s.timestamp)
  f.append('signature', s.signature)
  f.append('folder', s.folder)
  const res = await fetch(`https://api.cloudinary.com/v1_1/${s.cloudName}/${resource}/upload`, { method: 'POST', body: f })
  if (!res.ok) throw new Error('Upload failed. Check your Cloudinary settings.')
  return res.json()
}

export const uploadImage = async (file) => (await upload(file)).secure_url

// Admin: photos or videos for the fitting media vault
export async function uploadMedia(file) {
  const j = await upload(file, { folder: 'fitting', resource: 'auto' })
  return { url: j.secure_url, kind: j.resource_type === 'video' ? 'video' : 'image' }
}
