const fs = require('node:fs')
const path = require('node:path')

const file = path.join(process.env.PIXELPORT_SAVE_DIR, 'best.txt')
let best = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) : 0
process.parentPort.on('message', ({ data }) => {
  if (data?.type === 'score' && Number.isSafeInteger(data.value) && data.value > best) {
    best = data.value
    fs.writeFileSync(file, String(best))
  }
  process.parentPort.postMessage({ best, version: process.versions.node })
})
