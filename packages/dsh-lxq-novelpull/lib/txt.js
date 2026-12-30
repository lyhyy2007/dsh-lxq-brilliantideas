// Local TXT parsing (chapter detection + sequential numbering) and canonical pulled-TXT building.

const CN_DIGITS = { '零': 0, '〇': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 }
const CN_UNITS = { '十': 10, '百': 100, '千': 1000, '万': 10000 }

/** Parse an integer written in Arabic digits or Chinese numerals (supports up to 万). */
export function parseNumberToken(tok) {
  const raw = String(tok || '').trim()
  if (!raw) return NaN
  if (/^[0-9]+$/.test(raw)) return parseInt(raw, 10)
  if (/^[０-９]+$/.test(raw)) return parseInt(raw.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xff10 + 48)), 10)
  if (!/^[零〇一二两三四五六七八九十百千万]+$/.test(raw)) return NaN
  let total = 0, section = 0, number = 0
  for (const ch of raw) {
    if (Object.prototype.hasOwnProperty.call(CN_DIGITS, ch)) {
      number = CN_DIGITS[ch]
    } else if (ch === '万') {
      section = (section + number) * 10000
      total += section
      section = 0; number = 0
    } else if (CN_UNITS[ch]) {
      const unit = CN_UNITS[ch]
      if (unit === 10000) { total += (section + number) * 10000; section = 0; number = 0 }
      else {
        if (number === 0 && unit === 10 && section === 0) number = 1
        section += number * unit
        number = 0
      }
    }
  }
  return total + section + number
}

function decodeBufferToText(buffer) {
  if (!buffer || !buffer.length) return ''
  // BOMs
  if (buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) return buffer.subarray(3).toString('utf8')
  if (buffer[0] === 0xff && buffer[1] === 0xfe) {
    try { return new TextDecoder('utf-16le').decode(buffer.subarray(2)) } catch { /* ignore */ }
  }
  if (buffer[0] === 0xfe && buffer[1] === 0xff) {
    try { return new TextDecoder('utf-16be').decode(buffer.subarray(2)) } catch { /* ignore */ }
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer) } catch { /* not utf-8 */ }
  try { return new TextDecoder('gb18030').decode(buffer) } catch { return buffer.toString('utf8') }
}

export function decodeTxtBuffer(buffer) {
  let text = decodeBufferToText(buffer)
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  return text.replace(/\r\n?/g, '\n')
}

/** Normalize a heading/line for tests without destroying the original. */
function shortLine(s) { return String(s || '').trim() }

function numberedHeadingInfo(line) {
  const t = shortLine(line)
  if (!t || t.length > 70) return null
  if (/[。]/.test(t)) return null
  let m = /^第\s*([0-9０-９零〇一二两三四五六七八九十百千万]+)\s*([章节回])/.exec(t)
  if (m) {
    const num = parseNumberToken(m[1])
    if (Number.isFinite(num)) return { kind: 'numbered', num, style: m[2] }
  }
  m = /^(?:Chapter|CHAPTER|chapter)\s*([0-9０-９]+)(?:[\s:：.\-、]+([\s\S]*))?$/.exec(t)
  if (m) {
    const arabic = m[1].replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xff10 + 48))
    return { kind: 'chapter', num: parseInt(arabic, 10) }
  }
  return null
}

function volumeHeadingInfo(line) {
  const t = shortLine(line)
  if (!t || t.length > 64) return null
  if (/[。]/.test(t)) return null
  const lead = /^[\s:：、.．\-—_]+/
  function result(rest) {
    const attached = rest && !/^[\s:：、.．\-—_]/.test(rest)
    const name = rest.replace(lead, '').trim()
    // A name glued directly to "卷" is only accepted when it is short (avoids matching body sentences).
    if (attached && Array.from(name).length > 20) return null
    return { kind: 'volume', name }
  }
  let m = /^第\s*([0-9０-９零〇一二两三四五六七八九十百千万]+)\s*卷([\s\S]*)$/.exec(t)
  if (m) return result(m[2])
  m = /^卷\s*([0-9０-９零〇一二两三四五六七八九十百千万]+)([\s\S]*)$/.exec(t)
  if (m) return result(m[2])
  m = /^(?:Volume|VOLUME|Vol\.?)\s*([0-9]+)([\s\S]*)$/i.exec(t)
  if (m) return result(m[2])
  m = /^([上中下])\s*卷([\s\S]*)$/.exec(t)
  if (m) return result(m[2])
  return null
}

/** Drop a leading numeric serial from a chapter-name fragment: "001觉醒" -> "觉醒", "002 决断" -> "决断", "013、临别" -> "临别". */
export function stripLeadingNumberPrefix(name) {
  return String(name == null ? '' : name).replace(/^\s+/, '').replace(/^[0-9０-９]{1,6}[\s\u3000:：、.．\-—_]*/, '').trim()
}

/** The name part of a chapter heading: text after the old number (and separators); empty for a number-only heading. */
export function chapterNameOf(rawTitle) {
  const t = shortLine(rawTitle)
  let m = /^第\s*[0-9０-９零〇一二两三四五六七八九十百千万]+\s*[章节回]\s*[:：、.．\-—_\s]*([\s\S]*)$/.exec(t)
  if (m) return stripLeadingNumberPrefix(m[1] || '')
  m = /^Chapter\s*[0-9]+\s*[:：.\-—_]?\s*([\s\S]*)$/i.exec(t)
  if (m) return stripLeadingNumberPrefix(m[1] || '')
  return stripLeadingNumberPrefix(t)
}

/**
 * Display title for network chapters: keep the site's own chapter-number prefix (第N章 / Chapter N),
 * but drop a numeric serial at the start of the name part (第1章 001觉醒 -> 第1章 觉醒).
 */
export function cleanChapterTitle(title) {
  const raw = String(title || '').trim()
  if (!raw) return raw
  let m = /^(第\s*[0-9０-９零〇一二两三四五六七八九十百千万]+\s*[章节回](?:\s*[:：、.．\-—_]?\s*))([\s\S]*)$/.exec(raw)
  if (!m) m = /^((?:Chapter|CHAPTER|chapter)\s*[0-9０-９]+(?:\s*[:：.\-、]?\s*))([\s\S]*)$/.exec(raw)
  if (m) {
    const name = stripLeadingNumberPrefix(m[2])
    return name ? (m[1].replace(/\s+$/, ' ') + name) : m[1].trim()
  }
  const stripped = stripLeadingNumberPrefix(raw)
  return stripped || raw
}

function specialHeading(line) {
  const t = shortLine(line)
  if (!t || t.length > 40) return false
  if (/^(楔子|序章|序幕|引子|尾声|后记|终章|尾章)([\s:：、.．\-].*)?$/.test(t)) return true
  if (/^番外(?:[0-9零〇一二两三四五六七八九十]*)?(?:[\s:：、.．\-].*)?$/.test(t)) return true
  return false
}

function looksLikeUnnumberedHeading(lines, i, bookTitle) {
  const t = shortLine(lines[i])
  if (!t || t.length > 22) return false
  if (!/[\u4e00-\u9fa5A-Za-z0-9]/.test(t)) return false
  if (/[。！？，；：""''“”‘’<>《》()（）\[\]【】]/.test(t)) return false
  if (/^(简介|内容简介|作者|书名|类别|状态|最后更新|最新章节|来源|目录)\s*[:：]?/.test(t)) return false
  if (bookTitle && (t === bookTitle || t.includes(bookTitle) && t.length <= bookTitle.length + 2)) return false
  if (/^第\s*[0-9０-９零〇一二两三四五六七八九十百千万]+\s*[章节回卷部]/.test(t)) return false
  if (/^(?:第|Page)\s*\d+\s*页$/.test(t)) return false
  // previous line empty (or the heading opens the file) and next line is non-empty body text
  const prevOk = i === 0 ? true : shortLine(lines[i - 1]) === ''
  const next = i + 1 < lines.length ? shortLine(lines[i + 1]) : ''
  if (!prevOk || !next) return false
  return true
}

function metaFromHeader(headerLines) {
  let author = ''
  let intro = ''
  const joined = headerLines.join('\n')
  const am = /(?:^|\n)\s*作\s*者\s*[:：]\s*([^\n]{1,40})/.exec(joined)
  if (am) author = shortLine(am[1]).replace(/\s{2,}.*$/, '')
  // Prefer the canonical "内容简介：" block; otherwise fall back to the first "简介" label.
  let lm = /(?:^|\n)\s*内容简\s*介\s*[:：]?\s*([^\n]*)/.exec(joined)
  if (!lm) lm = /(?:^|\n)\s*简\s*介\s*[:：]?\s*([^\n]*)/.exec(joined)
  if (lm) {
    const inline = shortLine(lm[1])
    const rest = joined.slice((lm.index || 0) + lm[0].length).split('\n')
    const paras = []
    if (inline) paras.push(inline)
    for (const ln of rest) {
      const t = shortLine(ln)
      if (!t) { if (paras.length) break; else continue }
      if (/^(书\s*名|作\s*者|类\s*别|状\s*态|最后更新|最新章节|来\s*源|内\s*容\s*简\s*介|简\s*介)\s*[:：]?/.test(t)) break
      if (/^第\s*[0-9０-９零〇一二两三四五六七八九十百千万]+\s*[章节回]/.test(t)) break
      if (paras.length > 30) break
      paras.push(t)
    }
    intro = paras.join('\n').trim().replace(/（全书共\s*\d+\s*章，本文件为全本正文）\s*$/, '').trim()
  }
  return { author, intro }
}

/**
 * Parse a TXT book into volumes and chapters with line ranges.
 * Display titles always use system numbering: volumes count from 第1卷 in appearance order (name = text after the old 卷号),
 * and chapters restart at 第1章 in each volume (or once for the whole book when there are no volumes). Only the name part of
 * the old chapter heading is kept; a heading that is only a number yields just "第N章".
 * @returns {{ author:string, intro:string, totalChars:number, volumes:Array<{index:number,seq:number,name:string,displayTitle:string}>, chapters:Array<{seq:number,volumeIndex:number,volumeSeq:number,rawTitle:string,displayTitle:string,lineStart:number,lineEnd:number,chars:number}> }}
 */
export function parseTxtBook(text, fileName) {
  const source = String(text || '').replace(/\r\n?/g, '\n')
  const lines = source.split('\n')
  const bookTitle = String(fileName || '').replace(/\.txt$/i, '').trim()
  const totalChars = source.replace(/\s+/g, '').length

  // 1) collect headings (volume + numbered chapter + special)
  let heads = []
  for (let i = 0; i < lines.length; i++) {
    const t = shortLine(lines[i])
    if (!t) continue
    const vinfo = volumeHeadingInfo(t)
    if (vinfo) { heads.push({ line: i, rawTitle: t, info: vinfo }); continue }
    const info = numberedHeadingInfo(t)
    if (info) heads.push({ line: i, rawTitle: t, info })
    else if (specialHeading(t)) heads.push({ line: i, rawTitle: t, info: { kind: 'special' } })
  }

  // Drop a duplicated heading that immediately follows the previous heading with no body in between.
  // Some chapters start their text with a repeated chapter title (sometimes with a small typo);
  // without this merge the book would gain a zero-length chapter and every later chapter would shift by one.
  if (heads.length > 1) {
    const deduped = []
    for (const h of heads) {
      if (deduped.length) {
        const prev = deduped[deduped.length - 1]
        let bodyBetween = false
        for (let i = prev.line + 1; i < h.line; i++) { if (shortLine(lines[i]) !== '') { bodyBetween = true; break } }
        const pn = prev.info && prev.info.num
        const hn = h.info && h.info.num
        const sameVol = prev.info.kind === 'volume' && h.info.kind === 'volume' && prev.info.name === h.info.name
        if (!bodyBetween && ((pn !== undefined && hn !== undefined && pn === hn) || prev.rawTitle === h.rawTitle || sameVol)) continue
      }
      deduped.push(h)
    }
    heads = deduped
  }
  let numberedCount = heads.filter((h) => h.info.kind === 'numbered' || h.info.kind === 'chapter').length

  // 2) fallback: unnumbered short headings when the book has no numbered headings at all
  if (heads.length === 0) {
    const cand = []
    for (let i = 0; i < lines.length; i++) {
      if (looksLikeUnnumberedHeading(lines, i, bookTitle)) cand.push({ line: i, rawTitle: shortLine(lines[i]), info: { kind: 'unnumbered' } })
    }
    if (cand.length >= 2 || (cand.length === 1 && cand[0].line > 0)) heads = cand
  }

  // 3) nothing recognizable -> ~3000 chars per page
  if (heads.length === 0) {
    const pages = chunkByChars(lines, 3000)
    const chapters = pages.map((p, idx) => ({
      seq: idx + 1, volumeIndex: -1, volumeSeq: idx + 1, rawTitle: '', displayTitle: '第' + (idx + 1) + '页', synthetic: true,
      lineStart: p.start, lineEnd: p.end, chars: p.chars,
    }))
    const meta = metaFromHeader(lines.slice(0, 40))
    return { author: meta.author, intro: meta.intro, totalChars, volumes: [], chapters, numberedCount: 0, paged: true }
  }

  // 4) build volumes and chapters with system numbering
  const chapters = []
  const volumes = []
  let curVol = -1
  let groupSeq = 0
  for (let k = 0; k < heads.length; k++) {
    const h = heads[k]
    if (h.info.kind === 'volume') {
      const name = String(h.info.name || '').replace(/\s+/g, ' ').trim()
      const vseq = volumes.length + 1
      volumes.push({ index: volumes.length, seq: vseq, name, displayTitle: '第' + vseq + '卷' + (name ? ' ' + name : '') })
      curVol = volumes.length - 1
      groupSeq = 0
      continue
    }
    groupSeq += 1
    const name = chapterNameOf(h.rawTitle)
    const displayTitle = '第' + groupSeq + '章' + (name ? ' ' + name : '')
    const start = h.line + 1
    const end = k + 1 < heads.length ? heads[k + 1].line : lines.length
    const body = lines.slice(start, end)
    const chars = body.join('').replace(/\s+/g, '').length
    chapters.push({
      seq: chapters.length + 1, volumeIndex: curVol, volumeSeq: groupSeq,
      rawTitle: h.rawTitle, displayTitle, lineStart: start, lineEnd: end, chars,
    })
  }
  if (!chapters.length) {
    // A file that only has volume labels (no chapter heading): fall back to ~3000-char pages.
    const pages = chunkByChars(lines, 3000)
    const pagedChapters = pages.map((p, idx) => ({
      seq: idx + 1, volumeIndex: -1, volumeSeq: idx + 1, rawTitle: '', displayTitle: '第' + (idx + 1) + '页', synthetic: true,
      lineStart: p.start, lineEnd: p.end, chars: p.chars,
    }))
    const meta = metaFromHeader(lines.slice(0, 40))
    return { author: meta.author, intro: meta.intro, totalChars, volumes: [], chapters: pagedChapters, numberedCount: 0, paged: true }
  }
  const headerLines = lines.slice(0, heads[0].line)
  const meta = metaFromHeader(headerLines.length ? headerLines : lines.slice(0, 0))
  return { author: meta.author, intro: meta.intro, totalChars, volumes, chapters, numberedCount, paged: false }
}

function chunkByChars(lines, limit) {
  const pages = []
  let start = 0, count = 0
  for (let i = 0; i < lines.length; i++) {
    const add = lines[i].replace(/\s+/g, '').length
    if (count + add > limit && count > 0) {
      pages.push({ start, end: i, chars: count })
      start = i; count = 0
    }
    count += add
  }
  if (start < lines.length) pages.push({ start, end: lines.length, chars: count })
  if (!pages.length) pages.push({ start: 0, end: lines.length, chars: 0 })
  return pages
}

/** Paragraphs of one chapter (each non-empty line is a paragraph; a line may contain inner text). */
export function chapterParagraphs(text, chapter) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
  const out = []
  for (let i = chapter.lineStart; i < chapter.lineEnd && i < lines.length; i++) {
    const t = lines[i].replace(/\u00a0|\u3000/g, ' ').replace(/[ \t]+/g, ' ').trim()
    if (t) out.push(t)
  }
  return out
}

// ───────────────────────── canonical TXT building ─────────────────────────

/** A chapter kept in a pulled TXT: numbered chapters and recognizable story specials; announcements are dropped. */
export function isStoryChapterTitle(title) {
  const t = String(title || '').trim()
  if (/^第\s*[0-9０-９零〇一二两三四五六七八九十百千万]+\s*[章节回]/.test(t)) return true
  if (/^(楔子|序章|序幕|引子|尾声|后记|终章|尾章)/.test(t)) return true
  if (/^番外/.test(t)) return true
  return false
}

function oneLine(s) { return String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim() }

/**
 * Build the canonical TXT (UTF-8 BOM + CRLF) following lxq-novel-txt-pull's fixed output format.
 * @param {{title:string,author:string,category:string,status:string,update:string,latestChapter:string,sourceUrl:string,intro:string,chapters:Array<{title:string,paragraphs:string[]}>}} data
 */
export function buildPulledTxt(data) {
  const chapters = (data.chapters || []).filter((c) => c && c.title).map((c) => ({
    title: oneLine(c.title),
    paragraphs: (c.paragraphs || []).map((p) => String(p || '').replace(/[\r\n]+/g, ' ').trim()).filter(Boolean),
  }))
  const N = chapters.length
  const fixed = '（全书共 ' + N + ' 章，本文件为全本正文）'
  const introLines = String(data.intro || '').replace(/\r\n?/g, '\n').split('\n').map((x) => x.replace(/[\r\n]+/g, ' ').trim()).filter(Boolean)
  const intro = introLines.length ? introLines.slice() : ['（源站未提供内容简介）']
  intro[intro.length - 1] = intro[intro.length - 1] + fixed
  const lines = [
    '简介',
    '书名：' + oneLine(data.title),
    '作者：' + (oneLine(data.author) || '未知'),
    '类别：' + (oneLine(data.category) || '未知'),
    '状态：' + (oneLine(data.status) || '未知'),
    '最后更新：' + (oneLine(data.update) || '未知'),
    '最新章节：' + (oneLine(data.latestChapter) || (N ? chapters[N - 1].title : '未知')),
    '来源：' + oneLine(data.sourceUrl),
    '内容简介：',
    ...intro,
    '',
  ]
  for (let i = 0; i < chapters.length; i++) {
    lines.push(chapters[i].title)
    lines.push('')
    for (const p of chapters[i].paragraphs) lines.push(p)
    if (i !== chapters.length - 1) lines.push('')
  }
  const text = lines.join('\r\n')
  return { text, buffer: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text, 'utf8')]), chapterCount: N, fixed }
}

export function safeFileName(name) {
  const cleaned = String(name || '未命名').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/g, '').trim()
  return cleaned || '未命名'
}
