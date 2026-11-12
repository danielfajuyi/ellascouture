const BASE = import.meta.env.VITE_API_URL || ''

export function getToken() {
  try {
    return localStorage.getItem('ellas_token') || ''
  } catch {
    return ''
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem('ellas_token', token)
    else localStorage.removeItem('ellas_token')
  } catch {}
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${BASE}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Something went wrong')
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
