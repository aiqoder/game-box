function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inline(raw) {
  const re = /(`[^`\n]+`|\*\*[^*]+\*\*)/g
  let html = ''
  let last = 0
  for (const match of raw.matchAll(re)) {
    html += escapeHtml(raw.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('`')) html += `<code>${escapeHtml(token.slice(1, -1))}</code>`
    else html += `<strong>${escapeHtml(token.slice(2, -2))}</strong>`
    last = match.index + token.length
  }
  return html + escapeHtml(raw.slice(last))
}

function blocks(text) {
  const lines = text.split('\n')
  let html = ''
  let index = 0
  const para = []
  const flush = () => {
    const body = para.join('\n').trim()
    para.length = 0
    if (body) html += `<p>${inline(body).replace(/\n/g, '<br>')}</p>`
  }
  while (index < lines.length) {
    const line = lines[index]
    const heading = /^(#{1,3})\s+(.+)$/.exec(line)
    if (heading) {
      flush()
      html += `<p class="h">${inline(heading[2])}</p>`
      index += 1
      continue
    }
    const bullet = /^[-*]\s+/.test(line)
    const ordered = /^\d+[.)]\s+/.test(line)
    if (bullet || ordered) {
      flush()
      const tag = bullet ? 'ul' : 'ol'
      const rule = bullet ? /^[-*]\s+/ : /^\d+[.)]\s+/
      const items = []
      while (index < lines.length && rule.test(lines[index])) {
        const mark = rule.exec(lines[index])
        items.push(`<li>${inline(lines[index].slice(mark[0].length))}</li>`)
        index += 1
      }
      html += `<${tag}>${items.join('')}</${tag}>`
      continue
    }
    if (!line.trim()) {
      flush()
      index += 1
      continue
    }
    para.push(line)
    index += 1
  }
  flush()
  return html
}

function codeBlock(lang, code) {
  const label = lang ? `<span class="lang">${escapeHtml(lang.slice(0, 24))}</span>` : ''
  return `<pre>${label}<code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre>`
}

export function renderMarkdown(source) {
  const text = String(source ?? '').replace(/\r\n/g, '\n')
  if (!text.trim()) return ''
  const re = /```([^\n`]*)\n?([\s\S]*?)```/g
  let html = ''
  let last = 0
  for (const match of text.matchAll(re)) {
    html += blocks(text.slice(last, match.index))
    html += codeBlock(match[1].trim(), match[2])
    last = match.index + match[0].length
  }
  return html + blocks(text.slice(last))
}
