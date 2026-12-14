// Rebuild the original, low-resolution artwork with `node scripts/art.js`.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'

const output = 'public/arcade'
mkdirSync(output, { recursive: true })
const W = 600, H = 180
const canvas = createCanvas(W, H)
const ctx = canvas.getContext('2d')
let seed = 21
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
const int = n => Math.floor(rand() * n)
const pick = a => a[int(a.length)]
const save = (name, image = canvas) => writeFileSync(`${output}/${name}.png`, image.toBuffer('image/png'))
const { sin, cos, abs, sqrt, round } = Math
function rect(x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(round(x), round(y), round(w), round(h))
}
function gradient(y, end, colors) {
  const g = ctx.createLinearGradient(0, y, 0, end)
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
  rect(0, y, W, end - y, g)
}
function glow(x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  rect(0, 0, W, H, g)
}
function oval(x, y, w, h, c) {
  for (let i = -h; i <= h; i++) {
    const a = round(w * sqrt(1 - (i / h) ** 2))
    rect(x - a, y + i, 2 * a + 1, 1, c)
  }
}
function line(x, y, X, Y, c, t = 1) {
  const n = Math.max(abs(x - X), abs(y - Y), 1)
  for (let i = 0; i <= n; i++) rect(x + (X - x) * i / n, y + (Y - y) * i / n, t, t, c)
}
function star(x, y, c, n = 2) {
  rect(x - n, y, n * 2 + 1, 1, c)
  rect(x, y - n, 1, n * 2 + 1, c)
}
function hills(y, amp, color, k, offset = 0) {
  for (let x = 0; x < W; x++) {
    const a = (x + offset) * k
    rect(x, y + amp * (sin(a) + 0.43 * cos(2.4 * a) + 0.15 * sin(8 * a)) + int(2), 1, H, color)
  }
}
function tree(x, y, h, c) {
  rect(x - 1, y - h, 2, h, c)
  for (let i = 2; i < h * .93; i++) {
    const w = round(i * .19 * (1 - (i % 7) / 16)) + int(3)
    rect(x - w, y - h + i, w * 2, 1, c)
  }
}
function clouds(palette) {
  for (let n = 0; n < 42; n++) {
    const x = int(W), y = int(95), a = int(25) + 5
    for (let j = 0; j < 10; j++) {
      const d = int(a * 3), h = int(a / 2) + 1
      oval(x + d, y - h, h * 2, h, palette[0])
      oval(x + d, y - h - 2, h * 2, h, palette[1])
    }
    for (let j = 0; j < 8; j++) rect(x + int(a * 4) - a, y + int(7), int(40), 1, palette[j % 2])
  }
}
function water(y, center, colors, sparkles) {
  gradient(y, H, colors)
  for (let i = 0; i < 2700; i++) {
    const x = int(W), v = int(H - y)
    const light = abs(x - center) < rand() * (36 + v * .5)
    rect(x, y + v, int(10) + 1, 1, light ? pick(sparkles) : pick(colors) + '75')
    if (light && rand() < .048) star(x, y + v, '#fffbc0')
  }
}

// Dusk over the islands
gradient(0, 125, ['#554096', '#cb5988', '#ff7961', '#ffc466', '#ffeaa2'])
clouds(['#ffb06ccc', '#a6447588'])
glow(416, 82, 122, '#ffb52aee')
oval(416, 83, 40, 40, '#fff4b1')
for (let i = 0; i < 20; i++) rect(365 + int(92), 84 + int(28), 5 + int(54), 1 + int(2), '#ffc36e')
hills(118, 11, '#ce6173', .057)
hills(121, 6, '#934a78', .055, 43)
water(121, 415, ['#ff9068', '#bc5277', '#603875', '#27254f'], ['#fff2a4', '#ffcd66', '#ff9372'])
for (const [x, y, w] of [[198, 126, 127], [287, 135, 49], [479, 128, 18], [515, 133, 7]]) {
  oval(x, y, w, round(w / 10), '#4a3161')
  for (let j = 0; j < w; j++) tree(x + int(w * 1.7) - w * .86, y, 3 + int(w / 4), '#4a3161')
}
for (let x = 478; x < W; x++) {
  const y = 162 - (x - 478) * .56 + 6 * sin(x * .19) + int(5)
  rect(x, y, 1, 70, '#211e42')
  rect(x, y, 1, int(9), '#562c55')
  if (int(5) === 0) tree(x, y + 4, 7 + int(x > 545 ? 64 : 13), '#241e41')
}
for (let i = 0; i < 64; i++) {
  const w = 8 + round(i / 14)
  rect(525 - w, 72 + i, 2 * w, 1, i % 34 < 16 ? '#fcdfb4' : '#e85345')
  rect(524, 72 + i, w + 1, 1, i % 34 < 16 ? '#9d7186' : '#852a4d')
  if (i % 16 < 6) rect(520, 72 + i, 3, 1, '#40274d')
}
rect(512, 69, 26, 4, '#39244b')
rect(516, 57, 18, 12, '#412349')
rect(519, 59, 11, 8, '#fffcc2')
line(525, 42, 525, 58, '#27213e')
for (let i = 0; i < 9; i++) rect(524 - i * 1.5, 49 + i, i * 3 + 2, 1, '#482244')
glow(524, 63, 23, '#ffde68af')
for (let i = 0; i < 25; i++) tree(532 + int(69), 142 + int(29), 35 + int(42), '#151831')
for (let i = 0; i < 7; i++) {
  const x = 448 + int(48), y = 32 + int(44), s = 2 + int(4)
  line(x - s, y - s / 2, x, y, '#52254a')
  line(x, y, x + s, y - s / 2, '#52254a')
}
for (let i = 0; i < 135; i++) {
  const y = 79 + i * .14 + sin(i / 20) * 2
  rect(352 - i, y + int(i / 13 + 1), 3, 1 + int(3), '#ffe5be77')
}
save('sea')

function sprite(name, pixels, palette, x, y, size) {
  const icon = createCanvas(Math.max(...pixels.map(r => r.length)), pixels.length)
  const g = icon.getContext('2d')
  pixels.forEach((row, j) => [...row].forEach((ch, i) => {
    if (palette[ch]) {
      g.fillStyle = palette[ch]
      g.fillRect(i, j, 1, 1)
    }
  }))
  save(name, icon)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(icon, x, y, icon.width * size, icon.height * size)
}
sprite('plane', [
  '         ddddddddddddd',
  '        dwwwwwwwwwwwrrd',
  '         drrrrrrrrrrrd   d',
  '           d    d  d    dw',
  '  ddd      d   dkkd     dw',
  ' drwwd     d   dkccd    dw',
  ' drrrd    ddddddddddrrd dw',
  ' drwrrddddwwwwwwwwrrrrodwww',
  'ddwwwwwwrrrwwrrrrrrrrod dk',
  ' drkrrrrrrrrrrrrrrooood dk',
  '   dddddddoooodddddddd  dk',
  '         dwwwwwwwwrd    d',
  '        drrrrrrrrrd d',
  '       ddddddddddd dkd',
  '                   dd',
], { d:'#391934', r:'#ed3832', o:'#922240', w:'#fff1be', k:'#26162f', c:'#69c0d2' }, 340, 59, 3)
save('flight')

// Sunlit forest
gradient(0, H, ['#389b9b', '#fff690', '#79d870', '#084956'])
for (let i = 0; i < 110; i++) {
  const x = int(W)
  rect(x, 0, int(10) + 1, 146, '#31978633')
  tree(x, 132 + int(20), 26 + int(74), '#3d988658')
}
for (const x of [140, 186, 221, 366, 412, 461, 492]) {
  rect(x, 0, 14, 165, '#185459')
  rect(x + 3, 0, 8, 149, '#226363')
  for (let i = 0; i < 42; i++) line(x, 65 - int(79), x + int(84) - 42, int(24), '#185459', 4)
  for (let i = 0; i < 65; i++) {
    const a = x + int(94) - 47, b = int(65) - 18
    oval(a, b, 13, 9, pick(['#116056','#077455','#268a4f','#62ae43']))
  }
}
for (let i = 0; i < 20; i++) line(360 + int(38), 0, 200 + int(58), 156, '#fff98909', 6)
glow(304, 63, 94, '#fff48cd9')
hills(142, 6, '#146450', .054)
for (let x = 0; x < W; x++) {
  const y = 141 - (x - 300) ** 2 * .0008 + 4 * cos(x / 16) + int(4)
  rect(x, y, 1, H, '#0b3f43')
  rect(x, y, 1, int(18), '#218b49')
  rect(x, y - int(5), 1, 6, '#a8da35')
  if (int(5) === 0) oval(x, y + int(44), int(6), 3, '#072f3d')
  if (int(7) === 0) {
    rect(x, y - 10, 1, 10, '#318335')
    star(x, y - 10, pick(['#fff9c8','#ff9b48','#ff7785']), 2)
  }
}
for (let i = 0; i < 62; i++) star(int(W), int(133), '#ffffae', int(3))
save('forest')
sprite('rabbit', [
  '  dd     dd',
  ' dwwd   dwwd',
  ' dwpwd dwpwd',
  ' dwpwd dwpwd',
  '  dwwdddwwd',
  ' ddwwwwwwwdd',
  'dwwwwwwwwwwwd',
  'dwwwkdwwwkdwd',
  'dwwwddwwwddwd',
  'dwppwwwdwwppd',
  ' dsssswwsssd',
  'grrrrrrrrrrrd',
  'rroddrrrrrdd',
  ' dwswwwwwwwd',
  'dwwswwwwwwswd',
  ' ddddddddddd',
], { d:'#40294a', w:'#fffee8', k:'#fff', p:'#ffa09c', s:'#ffca9b', r:'#fb5530', g:'#f29135', o:'#ce3334' }, 272, 71, 4)
save('grove')

// Neon causeway
gradient(0, 120, ['#271455','#682198','#ff449d','#ff946b'])
glow(300, 72, 94, '#fd3991ee')
oval(300, 69, 44, 44, '#ffcf7c')
for (let i = 0; i < 10; i++) rect(254, 55 + 6 * i, 94, i / 2, '#ff518c')
for (let i = 0; i < 170; i++) star(int(W), int(70), '#fff8fa', int(2))
for (const color of ['#702479', '#361659', '#131434']) {
  for (let x = 0; x < W; x += 6 + int(11)) {
    const w = 7 + int(17), h = 8 + int(Math.min(110, abs(x - 300) * 1.1))
    const neon = pick(['#fc2cb3', '#60d8fe', '#925bff'])
    rect(x, 111 - h, w, h, color)
    rect(x, 104 - h, 1, h, neon)
    for (let j = 0; j < h; j += 5) {
      if (int(2)) rect(x + 3, 112 - h + j, int(w - 3), 2, neon)
    }
  }
}
gradient(109, H, ['#932491','#210f47','#371457'])
for (let x = 0; x < W; x += 40) line(300, 105, (x - 300) * 2 + 300, H, '#f441cc')
for (let i = 0; i < 12; i++) rect(0, 109 + i * i * .57, W, 1, '#cf37bc')
for (let s of [-1, 1]) {
  line(300 + s * 10, 108, 300 + s * 170, H, '#69f7ff', 3)
  line(300 + s * 20, 108, 300 + s * 212, H, '#fa40b9', 4)
}
save('road')
function car(x,y) {
  oval(x, y+35, 71, 5, '#190d39')
  for (let s of [-1,1]) {
    rect(x+s*45-11,y+15,22,22,'#0a0c21')
    line(x+s*31,y-8,x+s*52,y+13,'#209ce8',4)
  }
  for (let j=0;j<22;j++) rect(x-30-j,y-8+j,61+j*2,1,j<4?'#89f5ff':'#18204e')
  rect(x-58,y+10,117,22,'#18142c')
  rect(x-58,y+9,117,5,'#6571ff')
  rect(x-57,y+8,115,2,'#8ef8ff')
  rect(x-53,y+26,107,2,'#6350ce')
  rect(x-10,y+19,21,7,'#fff4b9')
  for (let s of [-1,1]) {
    glow(x+s*39,y+18,32,'#ff0059ee')
    for(let i=0;i<3;i++) {
      rect(x+s*(25+i*11)-5,y+15,9,7,'#ff2a52')
      rect(x+s*(25+i*11)-5,y+16,9,3,'#ffdfce')
    }
    rect(x+s*44-7,y+30,14,2,'#7a6eb9')
  }
}
car(300,99)
save('drift')

// Moon jellies
gradient(0, H, ['#4ee4ee', '#097cc6', '#074399', '#0b1857'])
for (let i=0;i<220;i++) rect(int(W), int(19), 6+int(38), 2, '#cafffb70')
for(let i=0;i<32;i++) {
  const x=int(W)
  line(x,0,x-80,139,'#85ffff12',3+int(13))
}
for (let i=0;i<185;i++) {
  const x=int(W), y=int(H)
  oval(x,y,int(3),2,'#71fbff59')
  rect(x,y-1,1,1,'#c7faff')
}
for (let i=0;i<230;i++) {
  const x=int(W)
  const y=167-int(Math.min(95,abs(x-300)*.52))
  const c=pick(['#10154f','#092a63','#064d86'])
  for(let j=y;j<H;j++) rect(x+sin(j*.15)*5,j,5,1,c)
}
save('ocean')
function jelly(x,y,s) {
  glow(x,y,s*2.2,'#45fffbb5')
  for(let i=-3;i<=3;i++) {
    for(let j=0;j<s*(1.3+cos(i)*.55);j++)
      rect(x+i*s/4+4*sin(j*.16+i),y+j,round(s/13),2,i%2?'#b1fff9':'#64cfff')
  }
  oval(x,y,s,round(s*.53),'#58b1ed')
  oval(x,y-s*.23,s,round(s*.7),'#b6fffe')
  oval(x,y-s*.13,s-2,round(s*.6),'#75ddf8')
  oval(x-s*.35,y-s*.42,round(s/4),round(s/8),'#ffffff')
  for(let i=-3;i<=3;i++) oval(x+s*i/4,y+s*.3,round(s/7),round(s/9),'#dbffff')
}
jelly(222,97,14)
jelly(380,52,18)
jelly(306,66,37)
save('tide')

// Blossom shrine
gradient(0,H,['#877ace','#ffacd1','#ffd4b4','#ffa397'])
oval(316,77,45,45,'#fff3d8')
hills(100,12,'#df8ab4',.035)
hills(111,18,'#ab6799',.042)
water(124,315,['#fb9aba','#995693'],['#ffe1ab','#fff4c6'])
for(let x of [262,338]) {
  rect(x,63,10,77,'#9e224b')
  rect(x+1,71,6,60,'#ea534c')
  rect(x-3,130,16,13,'#51214e')
}
rect(245,58,121,10,'#ac2545')
rect(250,80,111,6,'#a52448')
rect(301,64,9,21,'#a62549')
for(let i=-71;i<=71;i++) rect(305+i,55-i*i/650,1,7,'#42214d')
for(let x of [161,197,408,452]) {
  rect(x,0,13,180,'#48214f')
  for(let i=0;i<35;i++) line(x,117,x+int(154)-77,int(62),'#48214f',3)
  for(let i=0;i<160;i++) {
    const dx=int(170)-85
    oval(x+dx,int(66)-abs(dx)*.45,5+int(12),4+int(9),pick(['#ff83a7','#ffb2ce','#ee537f','#ffe5de']))
  }
}
for(let i=0;i<270;i++) rect(int(W),int(H),3,2,'#ffe2ed')
save('bloom')

// Orbital field
gradient(0,H,['#090b29','#29175b','#66358e'])
for(let i=0;i<540;i++) star(int(W),int(H),'#efe6fb',int(2))
glow(300,82,100,'#d369ff99')
oval(300,84,53,53,'#ffc595')
for(let i=-51;i<=51;i++){
  const w=round(sqrt(51**2-i**2))
  rect(300-w,86+i,2*w,1,['#ff7e80','#f86399','#b0439f','#732d95'][Math.floor((i+51)/26)])
}
for(let i=-115;i<=115;i++){
  const y=84-i*.34+14*sqrt(1-(i/115)**2)
  rect(300+i,y,1,7,'#ffc2d3')
  rect(300+i,y+11,1,2,'#fb96ba')
}
for(let i=0;i<20;i++) {
  const x=int(W), y=int(H)
  if(abs(x-300)>62) {
    const r=3+int(11)
    oval(x,y,r,r,'#c66fc6')
    oval(x-2,y+2,r,r,'#2a1856')
  }
}
save('orbit')

// Opaque 1024 tile. macOS applies the dock mask; a smaller rounded plate leaves a gap.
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
mkdirSync('build', { recursive: true })
writeFileSync('build/icon.png', appIcon.toBuffer('image/png'))
