// HTML helpers: entity decoding, text extraction, a tolerant HTML tree parser and a small CSS selector engine.
// Used by the built-in wcshuba parser and by the generic rule engine for custom sources.

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ldquo: '“', rdquo: '”',
  lsquo: '‘', rsquo: '’', hellip: '…', mdash: '—', ndash: '–', middot: '·', copy: '©',
  reg: '®', times: '×', divide: '÷', yuml: 'ÿ', laquo: '«', raquo: '»', bull: '•', prime: '′',
  Prime: '″', ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', zwnj: '\u200c', zwj: '\u200d',
}

export function decodeEntities(s) {
  if (s == null) return ''
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (m, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
      if (!Number.isFinite(code)) return m
      try { return String.fromCodePoint(code) } catch { return m }
    }
    return Object.prototype.hasOwnProperty.call(NAMED, body) ? NAMED[body] : m
  })
}

export function stripTags(s) {
  if (s == null) return ''
  return decodeEntities(String(s).replace(/<[^>]*>/g, '')).trim()
}

/** Collapse whitespace (including NBSP / full-width space) and trim. Keeps no line breaks. */
export function normText(s) {
  return String(s == null ? '' : s).replace(/[\u00a0\u3000\u2002\u2003\u2009\u200b\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function cleanMultiline(s) {
  return String(s == null ? '' : s)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00a0\u3000\u200b\ufeff]/g, ' ')
    .split('\n').map((x) => x.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n')
}

const RAW_TEXT_TAGS = new Set(['script', 'style', 'noscript', 'textarea', 'title'])
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])

function parseAttrs(src) {
  const attrs = {}
  const re = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let m
  while ((m = re.exec(src))) {
    const name = m[1].toLowerCase()
    const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''))
    attrs[name] = decodeEntities(val)
  }
  return attrs
}

/**
 * Tolerant HTML -> tree parser. Produces `{type:'root'|'element'|'text', tag, attrs, children, parent, text}`.
 * It is not a full HTML5 parser; it handles real-world novel site pages well enough for selector queries.
 */
export function parseHtml(html) {
  const s = String(html == null ? '' : html)
  const root = { type: 'root', tag: '#root', attrs: {}, children: [], parent: null }
  const stack = [root]
  const top = () => stack[stack.length - 1]
  const pushText = (raw) => {
    if (!raw) return
    const text = decodeEntities(raw).replace(/\u0000/g, '')
    if (!text) return
    const t = { type: 'text', text, parent: top() }
    top().children.push(t)
  }
  let i = 0
  const n = s.length
  while (i < n) {
    const lt = s.indexOf('<', i)
    if (lt === -1) { pushText(s.slice(i)); break }
    if (lt > i) pushText(s.slice(i, lt))
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt + 4)
      i = end === -1 ? n : end + 3
      continue
    }
    if (s.startsWith('<![CDATA[', lt)) {
      const end = s.indexOf(']]>', lt + 9)
      if (end === -1) break
      pushText(s.slice(lt + 9, end))
      i = end + 3
      continue
    }
    if (s[lt + 1] === '!' || s[lt + 1] === '?') {
      const end = s.indexOf('>', lt + 2)
      i = end === -1 ? n : end + 1
      continue
    }
    if (s[lt + 1] === '/') {
      const end = s.indexOf('>', lt + 2)
      if (end === -1) break
      const tag = s.slice(lt + 2, end).trim().split(/[\s/]/)[0].toLowerCase()
      // pop up to the nearest matching open tag
      for (let k = stack.length - 1; k >= 1; k--) {
        if (stack[k].tag === tag) { stack.length = k; break }
      }
      i = end + 1
      continue
    }
    // opening tag: find the closing '>' respecting quoted attribute values
    const m = /^<([a-zA-Z][a-zA-Z0-9:-]*)/.exec(s.slice(lt, lt + 64))
    if (!m) { pushText('<'); i = lt + 1; continue }
    const tag = m[1].toLowerCase()
    let j = lt + m[0].length
    let quote = null
    while (j < n) {
      const ch = s[j]
      if (quote) { if (ch === quote) quote = null }
      else if (ch === '"' || ch === "'") quote = ch
      else if (ch === '>') break
      j++
    }
    if (j >= n) break
    const inner = s.slice(lt + 1 + tag.length, j)
    const selfClose = /\/\s*$/.test(inner)
    const attrs = parseAttrs(selfClose ? inner.replace(/\/\s*$/, '') : inner)
    const el = { type: 'element', tag, attrs, children: [], parent: top() }
    top().children.push(el)
    i = j + 1
    if (RAW_TEXT_TAGS.has(tag) && !selfClose) {
      const closeRe = new RegExp('</' + tag + '\\s*>', 'i')
      const rest = s.slice(i)
      const cm = closeRe.exec(rest)
      const body = cm ? rest.slice(0, cm.index) : rest
      if (body) el.children.push({ type: 'text', text: decodeEntities(body), parent: el })
      i = cm ? i + cm.index + cm[0].length : n
      continue
    }
    if (!VOID_TAGS.has(tag) && !selfClose) stack.push(el)
  }
  return root
}

function descendants(node, out = []) {
  if (!node || !node.children) return out
  for (const c of node.children) {
    if (c.type === 'element') { out.push(c); descendants(c, out) }
  }
  return out
}

function textOfNode(node) {
  if (!node) return ''
  if (node.type === 'text') return node.text
  let out = ''
  for (const c of node.children || []) {
    if (c.type === 'text') out += c.text
    else if (c.tag === 'br') out += '\n'
    else if (c.tag === 'script' || c.tag === 'style') continue
    else {
      out += textOfNode(c)
      if (/^(p|div|li|h\d|tr|section|article|dd|dt|blockquote|pre)$/.test(c.tag)) out += '\n'
    }
  }
  return out
}

/** Visible text of a node: `<br>` and block boundaries become line breaks, whitespace collapsed per line. */
export function textOf(node) {
  return cleanMultiline(textOfNode(node))
}

/** Flattened text without line breaks (for titles, names, authors). */
export function flatText(node) {
  return normText(textOfNode(node))
}

function hasClass(el, cls) {
  const v = el.attrs && el.attrs.class
  if (!v) return false
  return (' ' + v.replace(/\s+/g, ' ') + ' ').includes(' ' + cls + ' ')
}

function parseCompound(src) {
  const c = { tag: null, id: null, classes: [], attrs: [], pseudos: [] }
  let rest = src
  // tag at the beginning
  const tm = /^([a-zA-Z][a-zA-Z0-9:-]*|\*)/.exec(rest)
  if (tm) { c.tag = tm[1].toLowerCase(); rest = rest.slice(tm[0].length) }
  while (rest.length) {
    if (rest[0] === '#') {
      const m = /^#([a-zA-Z0-9_:-]+)/.exec(rest)
      if (!m) break
      c.id = m[1]; rest = rest.slice(m[0].length)
    } else if (rest[0] === '.') {
      const m = /^\.([a-zA-Z0-9_:-]+)/.exec(rest)
      if (!m) break
      c.classes.push(m[1]); rest = rest.slice(m[0].length)
    } else if (rest[0] === '[') {
      const m = /^\[([^\]]+)\]/.exec(rest)
      if (!m) break
      const body = m[1]
      const am = /^\s*([a-zA-Z0-9_:-]+)\s*(?:([~^$*|]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?\s*$/.exec(body)
      if (am) {
        const val = am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : (am[5] !== undefined ? am[5] : null))
        c.attrs.push({ name: am[1].toLowerCase(), op: am[2] || 'exists', value: val })
      }
      rest = rest.slice(m[0].length)
    } else if (rest[0] === ':') {
      const m = /^:([a-zA-Z-]+)(?:\(([^)]*)\))?/.exec(rest)
      if (!m) break
      c.pseudos.push({ name: m[1].toLowerCase(), arg: m[2] === undefined ? null : m[2].trim() })
      rest = rest.slice(m[0].length)
    } else break
  }
  return c
}

function parseSelector(sel) {
  // split by top-level commas (no commas inside [] or ())
  const groups = []
  let depthParen = 0, depthBracket = 0, cur = ''
  for (const ch of String(sel || '')) {
    if (ch === '[') depthBracket++
    else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1)
    else if (ch === '(') depthParen++
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1)
    if (ch === ',' && depthBracket === 0 && depthParen === 0) { groups.push(cur); cur = '' } else cur += ch
  }
  if (cur.trim()) groups.push(cur)
  return groups.map((g) => {
    // split combinators while preserving '>' and spaces
    const tokens = []
    let buf = '', combo = null, depthB = 0, depthP = 0
    const flush = () => {
      const t = buf.trim()
      if (t) { tokens.push({ combo, compound: parseCompound(t) }); combo = null }
      buf = ''
    }
    for (let k = 0; k < g.length; k++) {
      const ch = g[k]
      if (ch === '[') depthB++
      else if (ch === ']') depthB = Math.max(0, depthB - 1)
      else if (ch === '(') depthP++
      else if (ch === ')') depthP = Math.max(0, depthP - 1)
      if (depthB === 0 && depthP === 0 && ch === '>') { flush(); combo = '>'; continue }
      if (depthB === 0 && depthP === 0 && /\s/.test(ch)) {
        // look ahead: if next non-space is '>', the combinator is handled there
        let k2 = k + 1
        while (k2 < g.length && /\s/.test(g[k2])) k2++
        if (g[k2] === '>') { continue }
        if (buf.trim()) { flush(); combo = ' ' }
        continue
      }
      buf += ch
    }
    flush()
    if (tokens.length && tokens[0].combo === ' ') tokens[0].combo = null
    return tokens
  }).filter((t) => t.length)
}

function matchCompound(el, c) {
  if (el.type !== 'element') return false
  if (c.tag && c.tag !== '*' && el.tag !== c.tag) return false
  if (c.id && el.attrs.id !== c.id) return false
  for (const cls of c.classes) if (!hasClass(el, cls)) return false
  for (const a of c.attrs) {
    const v = el.attrs[a.name]
    if (a.op === 'exists') { if (v === undefined) return false; continue }
    if (v === undefined) return false
    if (a.op === '=' && v !== a.value) return false
    if (a.op === '^=' && !v.startsWith(a.value)) return false
    if (a.op === '$=' && !v.endsWith(a.value)) return false
    if (a.op === '*=' && !v.includes(a.value)) return false
    if (a.op === '~=' && !(' ' + v + ' ').includes(' ' + a.value + ' ')) return false
  }
  for (const p of c.pseudos) {
    const sibs = (el.parent && el.parent.children || []).filter((x) => x.type === 'element')
    const idx = sibs.indexOf(el)
    if (p.name === 'first-child' && idx !== 0) return false
    if (p.name === 'last-child' && idx !== sibs.length - 1) return false
    if (p.name === 'nth-child') {
      const nn = parseInt(p.arg, 10)
      if (Number.isFinite(nn) && idx + 1 !== nn) return false
    }
    if (p.name === 'not') {
      const inner = parseCompound(p.arg || '')
      if (matchCompound(el, inner)) return false
    }
    if (p.name === 'first') { /* non-standard convenience: first matching sibling is handled elsewhere */ }
  }
  return true
}

function allDescendants(root) {
  return descendants(root)
}

function isDescendantOf(el, anc) {
  let p = el.parent
  while (p) { if (p === anc) return true; p = p.parent }
  return false
}

function selectOne(selector, root) {
  const tokens = parseSelector(selector)
  let out = []
  const seen = new Set()
  for (const parts of tokens) {
    let cands = allDescendants(root).filter((el) => matchCompound(el, parts[0].compound))
    for (let k = 1; k < parts.length; k++) {
      const part = parts[k]
      const all = allDescendants(root)
      const next = []
      const pool = part.combo === '>' ? cands : cands
      if (part.combo === '>') {
        for (const p of pool) {
          for (const ch of p.children || []) {
            if (ch.type === 'element' && matchCompound(ch, part.compound)) next.push(ch)
          }
        }
      } else {
        for (const el of all) {
          if (!matchCompound(el, part.compound)) continue
          if (pool.some((p) => isDescendantOf(el, p))) next.push(el)
        }
      }
      // dedupe while preserving document order
      const uniq = []
      const set = new Set()
      for (const el of next) { if (!set.has(el)) { set.add(el); uniq.push(el) } }
      cands = uniq
    }
    for (const el of cands) { if (!seen.has(el)) { seen.add(el); out.push(el) } }
  }
  return out
}

/** Query all matching elements under `root` in document order. Supports comma groups, descendant/child combinators and common attribute/pseudo selectors. */
export function queryAll(root, selector) {
  if (!root || !selector) return []
  return selectOne(selector, root)
}

export function queryFirst(root, selector) {
  const all = queryAll(root, selector)
  return all.length ? all[0] : null
}

/**
 * Extract a value by expression: `"selector"` -> text; `"selector@attr"` -> attribute;
 * `"@attr"` -> attribute on the node itself; `"text"/"@text"` -> flattened text.
 */
export function pickValue(node, expr) {
  if (!node) return ''
  if (!expr) return flatText(node)
  let sel = expr, attr = null
  const at = expr.lastIndexOf('@')
  if (at !== -1 && !/[\[\]()]/.test(expr.slice(at))) {
    sel = expr.slice(0, at).trim()
    attr = expr.slice(at + 1).trim()
  }
  const target = sel ? queryFirst(node, sel) : node
  if (!target) return ''
  if (!attr || attr === 'text') return flatText(target)
  if (attr === 'title' || attr === 'alt') {
    const v = target.attrs && target.attrs[attr]
    return normText(v || flatText(target))
  }
  return normText((target.attrs && target.attrs[attr]) || '')
}

export function pickText(node, expr) {
  if (!node) return ''
  if (!expr) return textOf(node)
  const target = queryFirst(node, expr)
  return target ? textOf(target) : ''
}

export function pickAttr(node, expr, attr) {
  const t = expr ? queryFirst(node, expr) : node
  if (!t) return ''
  return normText((t.attrs && t.attrs[attr]) || '')
}

export function absUrl(base, href) {
  if (!href) return ''
  try { return new URL(href, base).toString() } catch { return String(href) }
}

/** Extract meta refresh target from a short "redirect" page. */
export function metaRefreshTarget(html) {
  const m = /<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url=([^"'>\s]+)/i.exec(html || '')
  return m ? decodeEntities(m[1]) : null
}

export { parseSelector, matchCompound }
