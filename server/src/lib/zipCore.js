// A small ZIP writer/reader using only node:zlib (the project adds no dependencies). PURE.
// Enough for backups: files are deflated, names are UTF-8, no ZIP64 (so < 4 GB and < 65,535 files).
import zlib from 'node:zlib'

const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
export function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

const dos = (d) => ({ time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1), date: (Math.max(0, d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate() })
export const safeName = (n) => { const s = String(n || '').replace(/\\/g, '/'); if (!s || s.startsWith('/') || s.split('/').some((p) => p === '..' || p === '') || /[\x00-\x1f]/.test(s)) throw new Error(`Unsafe file name in archive: ${n}`); return s }

export function createZip(files, now = new Date()) {
  if (files.length > 65_000) throw new Error('Too many files for a ZIP')
  const { time, date } = dos(now), locals = [], centrals = []
  let offset = 0
  for (const f of files) {
    const name = Buffer.from(safeName(f.name), 'utf8'), raw = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8')
    const deflated = zlib.deflateRawSync(raw), useDeflate = deflated.length < raw.length, body = useDeflate ? deflated : raw, method = useDeflate ? 8 : 0, crc = crc32(raw)
    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(method, 8); lh.writeUInt16LE(time, 10); lh.writeUInt16LE(date, 12)
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28)
    locals.push(lh, name, body)
    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(method, 10); ch.writeUInt16LE(time, 12); ch.writeUInt16LE(date, 14)
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42)
    centrals.push(ch, name)
    offset += lh.length + name.length + body.length
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}

// Read a ZIP back (used to verify backups and in tests). Throws on anything that does not check out.
export function readZip(buf) {
  let e = buf.length - 22
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--
  if (e < 0) throw new Error('Not a ZIP file')
  const count = buf.readUInt16LE(e + 10), cdOff = buf.readUInt32LE(e + 16), out = []
  let p = cdOff
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Corrupt ZIP directory')
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24)
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42)
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8')
    const lnlen = buf.readUInt16LE(lo + 26), lelen = buf.readUInt16LE(lo + 28), start = lo + 30 + lnlen + lelen
    const body = buf.slice(start, start + csize), data = method === 8 ? zlib.inflateRawSync(body) : method === 0 ? body : null
    if (!data) throw new Error(`Unsupported compression for ${name}`)
    if (data.length !== usize || crc32(data) !== crc) throw new Error(`Checksum mismatch in ${name}`)
    out.push({ name: safeName(name), data })
    p += 46 + nlen + elen + clen
  }
  return out
}
