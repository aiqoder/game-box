const { deflateSync } = require('node:zlib')

function crc32(buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i]
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(4 + body.length + 4)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), 4 + body.length)
  return out
}

function coverPng() {
  const width = 480
  const height = 270
  const raw = Buffer.alloc((width * 4 + 1) * height)
  const cx = width * 0.5
  const cy = height * 0.46
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1)
    raw[row] = 0
    const t = y / (height - 1)
    for (let x = 0; x < width; x++) {
      let r = 22 + (1 - t) * 28
      let g = 16 + t * 18
      let b = 46 + (1 - t) * 36
      const dx = (x - cx) / 72
      const dy = (y - cy) / 72
      const radius = Math.hypot(dx, dy)
      const spike = 0.36 + 0.64 * Math.abs(Math.cos(Math.atan2(dy, dx) * 2.5)) ** 0.55
      if (radius < spike * 0.92) {
        const light = 1 - radius / spike
        r = 255
        g = 176 + light * 48
        b = 82 + light * 36
      } else if (((x * 17 + y * 13) % 113) === 0 && radius > 1.5) {
        r = g = b = 232
      }
      const i = row + 1 + x * 4
      raw[i] = r
      raw[i + 1] = g
      raw[i + 2] = b
      raw[i + 3] = 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

module.exports = { coverPng }
