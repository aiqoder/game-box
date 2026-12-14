const $ = selector => document.querySelector(selector)
const canvas = $('canvas'), ctx = canvas.getContext('2d')
ctx.imageSmoothingEnabled = false
const modes = {
  flight: ['落日航线', '点击或按空格拉升，收集星星，避开气球和海面', 'sea', 220],
  grove: ['森林跃动', '点击或按空格跳过树桩，连续点击可二段跳', 'forest', 140],
  drift: ['霓虹疾驰', '方向键 ← → 或点击左右半屏变道，避开车辆', 'road', 140],
  tide: ['深海微光', '点击上浮的光球，漏掉三颗后结束', 'ocean', 140],
  bloom: ['樱落神社', '点击翻牌，在 45 秒内找到六对相同的花牌', 'bloom', 140],
  orbit: ['星轨引力', '点击或按空格切换星轨，避开红色陨石', 'orbit', 140],
}
const id = new URLSearchParams(location.search).get('game')
const [title, tip, background, crop] = modes[id]
document.title = title
const pictures = {}
let state = 'loading', score = 0, elapsed, player, objects, next, last, misses, cards, first, wait
let best = Number(localStorage.getItem(id)) || 0
const random = n => Math.floor(Math.random() * n)
const { abs, cos, sin, PI } = Math

function rect(x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), w, h)
}
function circle(x, y, r, color) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * PI)
  ctx.fillStyle = color
  ctx.fill()
}
function text(str, x, y, size, color = '#fff') {
  ctx.fillStyle = color
  ctx.font = `bold ${size}px sans-serif`
  ctx.textAlign = 'center'
  ctx.fillText(str, x, y)
}
function hud() {
  const extra = id === 'tide' ? `　剩余 ${3 - misses}` : id === 'bloom' ? `　${Math.max(0, Math.ceil(45 - elapsed))} s` : ''
  $('div').textContent = `得分 ${score}　最佳 ${best}${extra}`
}
function show(status, heading, caption, action) {
  state = status
  $('section').hidden = false
  $('#pause').hidden = true
  $('h1').textContent = heading
  $('p').textContent = caption
  $('#start').textContent = action
}
function end(won = false) {
  best = Math.max(score, best)
  localStorage.setItem(id, best)
  show('over', won ? '配对成功！' : '本局结束', `得分 ${score}　·　最佳 ${best}`, '再玩一次')
}
function pause() {
  if (state === 'playing') show('paused', '已暂停', tip, '继续游戏')
}
function start() {
  if (state === 'loading' || state === 'playing') return
  if (state !== 'paused') {
    score = elapsed = misses = wait = 0
    first = null
    player = { y: id === 'flight' ? 155 : 276, vy: 0, jumps: 0, lane: 1, radius: 94 }
    objects = []
    next = .45
    cards = Array.from('★♦☀♣♥♫★♦☀♣♥♫', value => ({ value }))
    for (let i = cards.length - 1; i > 0; i--) {
      const j = random(i + 1)
      ;[cards[i], cards[j]] = [cards[j], cards[i]]
    }
  }
  $('section').hidden = true
  $('#pause').hidden = false
  state = 'playing'
  last = performance.now()
}
function action(x, y, step = 0) {
  if (state !== 'playing') return
  if (id === 'flight') player.vy = -175
  if (id === 'grove' && player.jumps < 2) {
    player.vy = -370
    player.jumps++
  }
  if (id === 'drift') player.lane = Math.max(0, Math.min(2, player.lane + step))
  if (id === 'orbit') player.radius = 224 - player.radius
  if (id === 'tide') {
    const i = objects.findIndex(o => Math.hypot(o.x - x, o.y - y) < 25)
    if (i >= 0) { objects.splice(i, 1); score++ }
  }
  if (id === 'bloom' && !wait) {
    const card = cards.find(c => x >= c.x && x < c.x + 75 && y >= c.y && y < c.y + 80)
    if (!card || card.up) return
    card.up = true
    if (!first) first = card
    else if (first.value === card.value) {
      first.done = card.done = true
      first = null
      score += 10
      if (score === 60) {
        score += Math.ceil(45 - elapsed)
        end(true)
      }
    } else wait = elapsed + .6
  }
}
canvas.onpointerdown = e => {
  const bounds = canvas.getBoundingClientRect()
  const x = (e.clientX - bounds.x) * 640 / bounds.width
  action(x, (e.clientY - bounds.y) * 360 / bounds.height, x < 320 ? -1 : 1)
}
window.onkeydown = e => {
  if (e.repeat) return
  if (e.code === 'Escape' || e.code === 'KeyP') return state === 'paused' ? start() : pause()
  if (e.code === 'Space' || e.code.startsWith('Arrow')) {
    e.preventDefault()
    if (state !== 'playing') start()
    else action(-1, -1, e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0)
  }
}
window.onblur = pause
$('#start').onclick = start
$('#pause').onclick = pause

function flight(dt, speed) {
  if (elapsed > .65 || player.vy) {
    player.vy += 410 * dt
    player.y += player.vy * dt
  }
  if (player.y < 15) { player.y = 15; player.vy = 0 }
  if (player.y > 331) return end()
  ctx.drawImage(pictures.plane, 92, player.y - 15, 54, 30)
  if (elapsed >= next) {
    const y = 65 + random(205)
    objects.push({ x:680, y, star:true }, { x:680, y:y > 170 ? y - 105 : y + 105 })
    next += 1.25 / speed
  }
  for (const o of objects) {
    o.x -= dt * 175 * speed
    if (o.star) {
      circle(o.x, o.y, 16, '#803e27')
      text('★', o.x, o.y + 9, 25, '#ffe967')
    } else {
      circle(o.x, o.y, 21, '#501d46')
      circle(o.x, o.y, 18, '#f13348')
      circle(o.x - 6, o.y - 6, 5, '#ffb68b')
      rect(o.x - 6, o.y + 22, 12, 9, '#582c37')
    }
    if (Math.hypot(118 - o.x, player.y - o.y) < 32) {
      if (!o.star) return end()
      o.x = -100
      score += 5
    } else if (!o.star && !o.passed && o.x < 80) { o.passed = true; score++ }
  }
}
function grove(dt, speed) {
  player.vy += 960 * dt
  player.y += player.vy * dt
  if (player.y >= 276) { player.y = 276; player.vy = player.jumps = 0 }
  rect(0, 276, 640, 10, '#8ddc40')
  rect(0, 285, 640, 75, '#154533')
  ctx.drawImage(pictures.rabbit, 96, player.y - 48, 39, 48)
  if (elapsed >= next) {
    objects.push({ x:660, height:28 + random(37) })
    next += (1.15 + Math.random() * .75) / Math.sqrt(speed)
  }
  for (const o of objects) {
    o.x -= 220 * speed * dt
    rect(o.x, 276 - o.height, 32, o.height, '#532934')
    rect(o.x + 6, 276 - o.height, 16, o.height, '#ad5331')
    rect(o.x - 2, 276 - o.height, 36, 8, '#ffc071')
    if (o.x < 130 && o.x > 70 && player.y > 280 - o.height) return end()
    if (o.x < 65 && !o.passed) { o.passed = true; score++ }
  }
}
function drift(dt, speed) {
  const draw = (lane, z, color) => {
    const w = 19 + 55 * z, x = 320 + (lane - 1) * (32 + 94 * z), y = 219 + 105 * z
    rect(x - w / 2, y - w * .55, w, w * .55, '#14112c')
    rect(x - w * .35, y - w * .72, w * .7, w * .25, color)
    rect(x - w / 2, y - w * .45, w, w * .25, color)
    for (const s of [-1,1]) rect(x + s * w * .34 - w / 12, y - w * .4, w / 6, w * .1, '#fff8a1')
  }
  if (elapsed >= next) {
    objects.push({ lane:random(3), z:0 })
    next += 1.35 / speed
  }
  for (const o of objects) {
    o.z += dt * .62 * speed
    draw(o.lane, o.z, '#ff346a')
    if (o.z > .75 && o.z < 1.24 && player.lane === o.lane) return end()
    if (o.z > 1.24 && !o.passed) { o.passed = true; score++ }
  }
  draw(player.lane, 1, '#2febfe')
}
function tide(dt, speed) {
  if (elapsed >= next) {
    objects.push({ x:40 + random(560), y:382, v:70 + random(47) })
    next += .82 / speed
  }
  for (const o of objects) {
    o.y -= dt * speed * o.v
    circle(o.x, o.y, 23, '#5ff7ff77')
    circle(o.x, o.y, 16, '#fffaca')
    circle(o.x, o.y, 12, '#ffb837')
    circle(o.x - 4, o.y - 5, 5, '#fff')
    if (o.y < -23 && ++misses === 3) return end()
  }
}
function bloom() {
  if (elapsed >= 45) return end()
  if (wait && elapsed >= wait) {
    wait = first = null
    cards.forEach(c => c.up = c.done)
  }
  cards.forEach((card, i) => {
    card.x = 150 + i % 4 * 88
    card.y = 65 + Math.floor(i / 4) * 93
    rect(card.x, card.y, 75, 80, card.done ? '#a4ffe0' : card.up ? '#fff2cc' : '#522356')
    text(card.up ? card.value : '✿', card.x + 37, card.y + 52, 36, card.up ? '#ae355f' : '#ffa9c8')
  })
}
function orbit(dt, speed) {
  rect(0,0,640,360,'#100c37a6')
  for (const r of [94,130]) {
    ctx.beginPath()
    ctx.arc(320,180,r,0,2*PI)
    ctx.strokeStyle = '#fff9'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  if (elapsed >= next) {
    objects.push({ r: random(2) ? 94 : 130, angle: -PI })
    next += 1.42 / speed
  }
  for (const o of objects) {
    o.angle += dt * 1.6 * speed
    circle(320 + cos(o.angle) * o.r, 180 + sin(o.angle) * o.r, 14, '#ff394e')
    if (abs(o.angle) < .19 && o.r === player.radius) return end()
    if (o.angle > .19 && !o.passed) { o.passed = true; score++ }
  }
  circle(320 + player.radius, 180, 10, '#75ffff')
}

function drawBackground() {
  ctx.drawImage(pictures[background], crop, 0, 320, 180, 0, 0, 640, 360)
}
function frame(now) {
  if (state === 'playing') {
    const dt = Math.min(.04, (now - last) / 1000)
    elapsed += dt
    drawBackground()
    const update = { flight, grove, drift, tide, bloom, orbit }[id]
    update(dt, Math.min(2, 1 + elapsed / 65))
    objects = objects.filter(o => !(o.x < -40 || o.z > 1.6 || o.y < -23 || o.angle > 1.5))
    hud()
  }
  last = now
  requestAnimationFrame(frame)
}
Promise.all([background,'plane','rabbit'].map(name => {
  const img = pictures[name] = new Image()
  img.src = `${name}.png`
  return img.decode()
})).then(() => {
  drawBackground()
  show('ready', title, tip, '开始游戏')
  elapsed = misses = 0
  hud()
  requestAnimationFrame(frame)
})
