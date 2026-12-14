// Rebuild the app icon with `node scripts/art.js`.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'

// macOS Tahoe squircle. Dock.setIcon does not apply the system mask, so the
// corners are cut here. Radius matches the 208×54.5 continuous corner.
function squircleCorner(radius, smoothing, budget) {
  let used = smoothing
  let p = (1 + used) * radius
  if (p > budget) {
    used = budget / radius - 1
    p = budget
  }
  const arcMeasure = 90 * (1 - used)
  const rad = Math.PI / 180
  const arcSectionLength = Math.sin(arcMeasure / 2 * rad) * radius * Math.SQRT2
  const angleAlpha = (90 - arcMeasure) / 2
  const handle = radius * Math.tan(angleAlpha / 2 * rad)
  const angleBeta = 45 * used
  const c = handle * Math.cos(angleBeta * rad)
  const d = c * Math.tan(angleBeta * rad)
  const b = (p - arcSectionLength - c - d) / 3
  const a = 2 * b
  return { a, b, c, d, p, arcSectionLength, radius }
}
function squircleSvg(size) {
  const { a, b, c, d, p, arcSectionLength: s, radius } = squircleCorner(size * 54.5 / 208, 0.6, size / 2)
  const f = n => n.toFixed(2)
  const path = [
    `M ${f(size - p)} 0`,
    `c ${f(a)} 0 ${f(a + b)} 0 ${f(a + b + c)} ${f(d)}`,
    `a ${f(radius)} ${f(radius)} 0 0 1 ${f(s)} ${f(s)}`,
    `c ${f(d)} ${f(c)} ${f(d)} ${f(b + c)} ${f(d)} ${f(a + b + c)}`,
    `L ${size} ${f(size - p)}`,
    `c 0 ${f(a)} 0 ${f(a + b)} ${f(-d)} ${f(a + b + c)}`,
    `a ${f(radius)} ${f(radius)} 0 0 1 ${f(-s)} ${f(s)}`,
    `c ${f(-c)} ${f(d)} ${f(-(b + c))} ${f(d)} ${f(-(a + b + c))} ${f(d)}`,
    `L ${f(p)} ${size}`,
    `c ${f(-a)} 0 ${f(-(a + b))} 0 ${f(-(a + b + c))} ${f(-d)}`,
    `a ${f(radius)} ${f(radius)} 0 0 1 ${f(-s)} ${f(-s)}`,
    `c ${f(-d)} ${f(-c)} ${f(-d)} ${f(-(b + c))} ${f(-d)} ${f(-(a + b + c))}`,
    `L 0 ${f(p)}`,
    `c 0 ${f(-a)} 0 ${f(-(a + b))} ${f(d)} ${f(-(a + b + c))}`,
    `a ${f(radius)} ${f(radius)} 0 0 1 ${f(s)} ${f(-s)}`,
    `c ${f(c)} ${f(-d)} ${f(b + c)} ${f(-d)} ${f(a + b + c)} ${f(-d)}`,
    'Z',
  ].join(' ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><path fill="#fff" d="${path}"/></svg>`
}

const appIcon = createCanvas(1024, 1024)
const brush = appIcon.getContext('2d')
const sky = brush.createLinearGradient(0, 0, 0, 1024)
sky.addColorStop(0, '#242530')
sky.addColorStop(0.48, '#171821')
sky.addColorStop(1, '#101116')
brush.fillStyle = sky
brush.fillRect(0, 0, 1024, 1024)
const mark = createCanvas(36, 32)
const stamp = mark.getContext('2d')
stamp.imageSmoothingEnabled = false
const logo = readFileSync('public/port.svg', 'utf8').replace('<svg ', '<svg width="36" height="32" ')
stamp.drawImage(await loadImage(Buffer.from(logo)), 0, 0, 36, 32)
const pixels = stamp.getImageData(0, 0, 36, 32).data
const scale = 24
const originX = (1024 - 36 * scale) / 2
const originY = (1024 - 32 * scale) / 2 - 16
const coral = Array.from({ length: 32 }, () => Array(36).fill(false))
for (let y = 0; y < 32; y++) {
  for (let x = 0; x < 36; x++) {
    const i = (y * 36 + x) * 4
    coral[y][x] = pixels[i + 3] >= 128 && pixels[i] > 80
  }
}
const outside = Array.from({ length: 32 }, () => Array(36).fill(false))
const stack = []
for (let x = 0; x < 36; x++) stack.push([x, 0], [x, 31])
for (let y = 0; y < 32; y++) stack.push([0, y], [35, y])
while (stack.length) {
  const [x, y] = stack.pop()
  if (x < 0 || y < 0 || x >= 36 || y >= 32 || outside[y][x] || coral[y][x]) continue
  outside[y][x] = true
  stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
}
for (let y = 0; y < 32; y++) {
  for (let x = 0; x < 36; x++) {
    if (outside[y][x]) continue
    brush.fillStyle = coral[y][x] ? '#ff704d' : '#101116'
    brush.fillRect(originX + x * scale, originY + y * scale, scale, scale)
  }
}
brush.globalCompositeOperation = 'destination-in'
brush.drawImage(await loadImage(Buffer.from(squircleSvg(1024))), 0, 0)
mkdirSync('build', { recursive: true })
writeFileSync('build/icon.png', appIcon.toBuffer('image/png'))
