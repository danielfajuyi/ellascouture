// The public address of the site (used for Paystack and sign-in redirects).
export function siteUrl(req) {
  const fromEnv = (process.env.CLIENT_URL || '').split(',')[0].trim()
  if (fromEnv) return fromEnv.replace(/\/$/, '')
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0]
  const host = req.headers['x-forwarded-host'] || req.get('host')
  return `${proto}://${host}`
}
