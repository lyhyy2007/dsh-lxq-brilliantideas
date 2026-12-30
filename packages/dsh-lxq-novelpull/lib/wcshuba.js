// Built-in engine for the default source: 无错书吧 https://www.wcshuba.com/
// Book lists / search / book pages are plain HTML; catalog pages and chapter pages carry
// the site's own obfuscated decoder, which is executed in an isolated Node vm with a minimal
// fake DOM (same approach as the lxq-novel-txt-pull skill's wcshuba templates).

import vm from 'node:vm'
import { decodeEntities, normText, cleanMultiline, absUrl } from './html.js'
import { fetchText } from './fetch.js'
import { cleanChapterTitle } from './txt.js'

export const WCSHUBA_BASE = 'https://www.wcshuba.com'
export const WCSHUBA_SOURCE_ID = 'wcshuba'
export const WCSHUBA_CATEGORIES = [
  { id: '1', name: '玄幻' }, { id: '2', name: '仙侠' }, { id: '3', name: '都市' },
  { id: '4', name: '历史' }, { id: '5', name: '游戏' }, { id: '6', name: '科幻' },
  { id: '7', name: '灵异' }, { id: '8', name: '言情' }, { id: '9', name: '同人' },
]
export const WCSHUBA_RANKS = [
  { key: 'allvisit', name: '总点击榜' }, { key: 'monthvisit', name: '月点击榜' },
  { key: 'weekvisit', name: '周点击榜' }, { key: 'dayvisit', name: '日点击榜' },
  { key: 'allvote', name: '总推荐榜' }, { key: 'monthvote', name: '月推荐榜' },
  { key: 'weekvote', name: '周推荐榜' }, { key: 'dayvote', name: '日推荐榜' },
  { key: 'goodnum', name: '收藏榜' }, { key: 'lastupdate', name: '最近更新' },
  { key: 'postdate', name: '最新入库' }, { key: 'words', name: '字数榜' },
]

const CACHE_LIMIT = 600
const cache = new Map()

function cacheGet(key) {
  const hit = cache.get(key)
  if (!hit) return null
  if (hit.exp < Date.now()) { cache.delete(key); return null }
  return hit.promise
}

function cacheSet(key, ttlMs, promise) {
  if (cache.size > CACHE_LIMIT) {
    const now = Date.now()
    for (const [k, v] of cache) if (v.exp < now) cache.delete(k)
    while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value)
  }
  cache.set(key, { exp: Date.now() + ttlMs, promise })
}

function cached(key, ttlMs, fn) {
  const hit = cacheGet(key)
  if (hit) return hit
  const promise = Promise.resolve().then(fn).catch((err) => { cache.delete(key); throw err })
  cacheSet(key, ttlMs, promise)
  return promise
}

export function bookIdFromUrl(url) {
  const s = String(url || '')
  let m = /\/book\/(\d+)\.html/.exec(s)
  if (m) return m[1]
  m = /\/chapterlist\/(\d+)/.exec(s)
  if (m) return m[1]
  m = /\/read\/(\d+)\//.exec(s)
  if (m) return m[1]
  return null
}

// ───────────────────────── HTML list parsing ─────────────────────────

function stripTagsSoft(s) {
  return decodeEntities(String(s || '').replace(/<span[^>]*class="[^"]*rank-num[^"]*"[^>]*>[\s\S]*?<\/span>/g, '').replace(/<[^>]*>/g, '')).trim()
}

function parseCard(block) {
  const cover = /<a[^>]*class="[^"]*book-cover[^"]*"[^>]*href="([^"]+)"[^>]*title="([^"]*)"/.exec(block)
    || /<a[^>]*href="([^"]+)"[^>]*title="([^"]*)"[^>]*>[\s\S]*?class="[^"]*book-cover/.exec(block)
  let link = cover ? cover[1] : ''
  let title = cover ? decodeEntities(cover[2]) : ''
  const nm = /<h2[^>]*class="[^"]*book-name[^"]*"[^>]*>([\s\S]*?)<\/h2>/.exec(block)
  if (nm) {
    const a = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(nm[1])
    if (a) {
      if (!link) link = a[1]
      const t = stripTagsSoft(a[2])
      if (t) title = t
    }
  }
  if (!link) {
    const any = /href="(\/book\/\d+\.html)"/.exec(block)
    if (any) link = any[1]
  }
  if (!link) return null
  const url = absUrl(WCSHUBA_BASE + '/', link)
  const id = bookIdFromUrl(url) || link
  const descM = /<p[^>]*class="[^"]*book-desc[^"]*"[^>]*>([\s\S]*?)<\/p>/.exec(block)
  const intro = descM ? normText(stripTagsSoft(descM[1])) : ''
  const footM = /<div[^>]*class="[^"]*book-foot[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(block)
  let author = '', category = '', status = ''
  if (footM) {
    const fa = /<a[^>]*>([\s\S]*?)<\/a>/.exec(footM[1])
    author = fa ? stripTagsSoft(fa[1]) : ''
    const badges = [...footM[1].matchAll(/<span[^>]*class="([^"]*badge[^"]*)"[^>]*>([\s\S]*?)<\/span>/g)]
      .map((m) => ({ cls: m[1], text: stripTagsSoft(m[2]) }))
    const cat = badges.find((b) => /badge-accent/.test(b.cls))
    if (cat) category = cat.text
    if (badges.length) status = badges[badges.length - 1].text
  }
  let coverUrl = ''
  const imgTag = /<img\b[^>]*>/i.exec(block)
  if (imgTag) {
    // Match attributes only after whitespace: the onerror="this.src='...nocover.jpg'" attribute also contains "src=".
    const tag = imgTag[0]
    const dm = /\s(?:data-src|data-original|data-lazy-src)\s*=\s*["']([^"']+)["']/i.exec(tag)
    const sm = /\ssrc\s*=\s*["']([^"']+)["']/i.exec(tag)
    const raw = (dm && dm[1]) || (sm && sm[1]) || ''
    if (raw && !/^data:/i.test(raw)) {
      const c = absUrl(WCSHUBA_BASE + '/', decodeEntities(raw))
      if (c && !/nocover\.(jpe?g|png|webp)/i.test(c)) coverUrl = c
    }
  }
  return { sourceId: WCSHUBA_SOURCE_ID, id, title, author, intro, category, status, url, cover: coverUrl }
}

export function parseBookCards(html) {
  const out = []
  const seen = new Set()
  const re = /<article[^>]*class="[^"]*\bbook-item\b[^"]*"[^>]*>([\s\S]*?)<\/article>/g
  let m
  while ((m = re.exec(html))) {
    const card = parseCard(m[1])
    if (card && !seen.has(card.url)) { seen.add(card.url); out.push(card) }
  }
  return out
}

function findNextPageHref(html) {
  const a = /<a[^>]*href="([^"]+)"[^>]*title="下一页"/.exec(html)
  if (a) return a[1]
  const b = /<a[^>]*title="下一页"[^>]*href="([^"]+)"/.exec(html)
  return b ? b[1] : null
}

// ───────────────────────── Secret decoder: chapter ─────────────────────────

function extractScripts(html) {
  const scripts = []
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/g
  let m
  while ((m = re.exec(html))) {
    const attrs = m[1]; const body = m[2]
    if (!body.trim()) continue
    if (/ld\+json/i.test(attrs)) continue
    if (/^\s*\{"@context"/.test(body)) continue
    scripts.push(body)
  }
  return scripts
}

function parseTagAttrs(src) {
  const attrs = {}
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g
  let m
  while ((m = re.exec(src))) {
    const v = m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : (m[5] !== undefined ? m[5] : ''))
    attrs[m[1].toLowerCase()] = decodeEntities(v)
  }
  return attrs
}

function extractTargetAttrs(html, targetId) {
  if (!targetId) return {}
  const esc = targetId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp('<[a-zA-Z][^>]*\\bid=["\']' + esc + '["\'][^>]*>')
  const m = re.exec(html)
  return m ? parseTagAttrs(m[0]) : {}
}

function makeSandbox(extra) {
  const document = extra.document
  const sandbox = {
    document,
    navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32', language: 'zh-CN' },
    location: { href: WCSHUBA_BASE + '/', search: '', pathname: '/', reload() {} },
    atob: (s) => Buffer.from(String(s), 'base64').toString('latin1'),
    btoa: (s) => Buffer.from(String(s), 'latin1').toString('base64'),
    TextDecoder, TextEncoder, Uint8Array, ArrayBuffer, DataView,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    localStorage: { getItem() { return null }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null }, setItem() {}, removeItem() {} },
    addEventListener() {}, removeEventListener() {}, open() {},
    JSON: extra.JSON || JSON,
  }
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox
  sandbox.top = sandbox; sandbox.parent = sandbox
  return sandbox
}

/**
 * Run the chapter page's own obfuscated decoder in a vm and reconstruct the content HTML.
 * Returns { ok, html, prev, next, error }.
 */
export function decodeChapterHtml(html) {
  const scripts = extractScripts(html)
  let script = null
  for (const s of scripts) {
    if (/getElementById/.test(s) && /JSON\.parse/.test(s) && /TextDecoder/.test(s)) {
      if (!script || s.length > script.length) script = s
    }
  }
  if (!script) {
    // Plaintext fallback (site layout change or ordinary pages)
    const body = /<div[^>]*id=["']booktxt["'][^>]*>([\s\S]*?)<\/div>/.exec(html)
    if (body && /[\u4e00-\u9fa5]/.test(body[1])) {
      return { ok: true, html: body[1], prev: '', next: '', error: null, plaintext: true }
    }
    return { ok: false, html: '', prev: '', next: '', error: '未找到正文解码脚本，站点结构可能已变化' }
  }
  const idm = /getElementById\(\s*["']([^"']+)["']\s*\)/.exec(script)
  const targetId = idm ? idm[1] : null
  const attrs = extractTargetAttrs(html, targetId)

  function makeNode(nodeName) {
    return {
      nodeName: nodeName || 'DIV', tagName: nodeName || 'DIV', _html: '', _text: '', attributes: [],
      children: [], childNodes: [], firstChild: null, parentNode: null,
      querySelectorAll() { return [] }, querySelector() { return null },
      appendChild() {}, removeChild() {}, insertBefore() {}, replaceChild() {},
      addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {},
      getAttribute() { return null },
      get innerHTML() { return this._html }, set innerHTML(v) { this._html = String(v) },
      get outerHTML() { return this._html }, set outerHTML(v) { this._html = String(v) },
      get textContent() { return this._text }, set textContent(v) { this._text = String(v) },
      get text() { return this._text }, set text(v) { this._text = String(v) },
      classList: { add() {}, remove() {}, contains() { return false } }, style: {},
    }
  }
  const parentNode = makeNode('DIV')
  const target = makeNode('DIV')
  target.id = targetId || ''
  target._attrs = attrs
  target.parentNode = parentNode
  target.getAttribute = function (k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null }
  target.setAttribute = function (k, v) { this._attrs[k] = String(v) }
  target.removeAttribute = function (k) { delete this._attrs[k] }

  const document = {
    body: makeNode('BODY'), documentElement: makeNode('HTML'), readyState: 'complete',
    currentScript: null, cookie: '',
    getElementById(id) { return id === targetId ? target : null },
    querySelector() { return null }, querySelectorAll() { return [] },
    createElement(tag) { return makeNode(String(tag).toUpperCase()) },
    createDocumentFragment() { return makeNode('FRAGMENT') },
    createTextNode(t) { const n = makeNode('TEXT'); n._text = String(t); return n },
    addEventListener() {}, removeEventListener() {},
  }
  const payloads = []
  const fakeJSON = {
    parse(text, reviver) {
      const obj = JSON.parse(text, reviver)
      try { if (obj && typeof obj === 'object' && obj.c !== undefined) payloads.push(obj) } catch { /* ignore */ }
      return obj
    },
    stringify: JSON.stringify,
  }
  const sandbox = makeSandbox({ document, JSON: fakeJSON })
  try {
    vm.createContext(sandbox)
    vm.runInContext(script, sandbox, { timeout: 5000 })
  } catch (e) {
    return { ok: false, html: '', prev: '', next: '', error: String(e && e.message || e) }
  }
  for (const raw of payloads) {
    if (raw.c !== undefined && raw.o !== undefined && Array.isArray(raw.c) && Array.isArray(raw.o)) {
      let out = ''
      for (const idx of raw.o) out += (raw.c[idx] || '')
      return { ok: true, html: out, prev: raw.p || '', next: raw.n || '', error: null }
    }
  }
  return { ok: false, html: '', prev: '', next: '', error: '未捕获到正文载荷' }
}

// ───────────────────────── Secret decoder: catalog ─────────────────────────

export function decodeDirHtml(html) {
  const scripts = extractScripts(html)
  let script = null
  for (const s of scripts) {
    if (/getElementById/.test(s) && /\.split\(\s*['"]\\n['"]\s*\)/.test(s)) { script = s; break }
  }
  if (!script) return { ok: false, lines: null, error: '未找到目录解码脚本，站点结构可能已变化' }
  const idm = /getElementById\(\s*["']([^"']+)["']\s*\)/.exec(script)
  const targetId = idm ? idm[1] : null
  const attrs = extractTargetAttrs(html, targetId)
  const assignRe = /var\s+([A-Za-z0-9_$]+)\s*=\s*[^;]*?\.split\(\s*['"]\\n['"]\s*\)\s*;/
  const am = assignRe.exec(script)
  if (!am) return { ok: false, lines: null, error: '未找到目录分割赋值语句' }
  const varName = am[1]
  script = script.replace(assignRe, am[0] + 'globalThis.__cap=' + varName + ';')

  function makeEl(id, attrMap) {
    return {
      id: id || '', _attrs: Object.assign({}, attrMap || {}), _html: '', _text: '',
      tagName: 'DIV', children: [], classList: { add() {}, remove() {}, contains() { return false } }, style: {},
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null },
      setAttribute(k, v) { this._attrs[k] = String(v) },
      removeAttribute(k) { delete this._attrs[k] },
      addEventListener() {}, removeEventListener() {},
      querySelectorAll() { return [] }, querySelector() { return null },
      appendChild() {}, removeChild() {}, insertBefore() {}, insertAdjacentHTML() {},
      get innerHTML() { return this._html }, set innerHTML(v) { this._html = String(v) },
      get outerHTML() { return this._html }, set outerHTML(v) { this._html = String(v) },
      get textContent() { return this._text }, set textContent(v) { this._text = String(v) },
      get text() { return this._text }, set text(v) { this._text = String(v) },
      get parentNode() { return null }, get firstChild() { return null },
    }
  }
  const els = {}
  if (targetId) els[targetId] = makeEl(targetId, attrs)
  const document = {
    body: makeEl('body'), documentElement: makeEl('html'), readyState: 'complete', cookie: '',
    getElementById(id) { return els[id] || null },
    querySelector() { return null }, querySelectorAll() { return [] },
    createElement() { return makeEl('', {}) }, createTextNode(t) { return { textContent: String(t) } },
    addEventListener() {}, removeEventListener() {},
  }
  const sandbox = makeSandbox({ document })
  try {
    vm.createContext(sandbox)
    vm.runInContext(script, sandbox, { timeout: 5000 })
  } catch (e) {
    return { ok: false, lines: null, error: String(e && e.message || e) }
  }
  const cap = sandbox.__cap
  if (!cap) return { ok: false, lines: null, error: '未捕获到目录行' }
  return { ok: true, lines: Array.from(cap).map((x) => String(x)), error: null }
}

// ───────────────────────── Content extraction helpers ─────────────────────────

function cleanPara(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\u0000/g, '')
    .replace(/\u200b|\ufeff/g, '')
    .replace(/\u00a0|\u3000/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

/** Convert an HTML fragment of `<p>` paragraphs into an array of clean single-line paragraphs. */
export function paragraphsFromHtml(fragment) {
  const html = String(fragment || '')
  let blocks = []
  const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi
  let m
  while ((m = pRe.exec(html))) blocks.push(m[1])
  if (!blocks.length) blocks = [html.replace(/<div\b[^>]*>/gi, '\n').replace(/<\/div>/gi, '\n')]
  const out = []
  for (const b of blocks) {
    const text = cleanPara(decodeEntities(b.replace(/<[^>]*>/g, '')))
    for (const line of text.split('\n')) { const t = line.trim(); if (t) out.push(t) }
  }
  return out
}

export function parseChapterTitle(html) {
  const m = /<h1[^>]*class="[^"]*reader-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/.exec(html) || /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)
  return m ? normText(decodeEntities(m[1].replace(/<[^>]*>/g, ''))) : ''
}

// ───────────────────────── Public wcshuba API ─────────────────────────

export async function fetchHome() {
  // Host-side caching is intentionally disabled: the client keeps this session's data in page memory
  // (so leaving/re-entering the page does not refetch, while a page reload / restart fetches fresh data).
  return cached('wcshuba:home', 0, async () => {
    const [homeRes, rankRes, latestRes1] = await Promise.all([
      fetchText(WCSHUBA_BASE + '/', { timeoutMs: 20000 }),
      fetchText(WCSHUBA_BASE + '/rank/allvisit', { timeoutMs: 20000 }),
      fetchText(WCSHUBA_BASE + '/rank/postdate', { timeoutMs: 20000 }),
    ])
    const home = parseBookCards(homeRes.text)
    const seen = new Set()
    const recommended = []
    for (const b of home) { if (!seen.has(b.url)) { seen.add(b.url); recommended.push(b) } if (recommended.length >= 18) break }
    const ranking = parseBookCards(rankRes.text).slice(0, 12)
    let latestCards = parseBookCards(latestRes1.text)
    if (latestCards.length < 70) {
      try {
        // /rank/postdate has no working page 2 (it repeats the first 50); top up from 最近更新 and dedupe.
        const res2 = await fetchText(WCSHUBA_BASE + '/rank/lastupdate', { timeoutMs: 20000 })
        latestCards = latestCards.concat(parseBookCards(res2.text))
      } catch { /* keep the first page when the top-up list is unavailable */ }
    }
    const latest = []
    const seenL = new Set()
    for (const b of latestCards) {
      if (seenL.has(b.url)) continue
      seenL.add(b.url); latest.push(b)
      if (latest.length >= 70) break
    }
    return {
      sourceId: WCSHUBA_SOURCE_ID, siteName: '无错书吧',
      categories: WCSHUBA_CATEGORIES, ranks: WCSHUBA_RANKS,
      recommended, ranking, latest,
    }
  })
}

export async function fetchCategory(catId, page = 1) {
  const id = String(catId || '1').replace(/[^0-9]/g, '') || '1'
  const pg = Math.max(1, Math.min(500, parseInt(page, 10) || 1))
  return cached('wcshuba:cat:' + id + ':' + pg, 0, async () => {
    const url = WCSHUBA_BASE + '/sort/' + id + '/' + pg + '.html'
    const res = await fetchText(url)
    const books = parseBookCards(res.text)
    const nextHref = findNextPageHref(res.text)
    const category = WCSHUBA_CATEGORIES.find((c) => c.id === id)
    return { sourceId: WCSHUBA_SOURCE_ID, categoryId: id, categoryName: category ? category.name : ('分类 ' + id), page: pg, books, hasNext: !!nextHref }
  })
}

export async function fetchRank(rankKey = 'allvisit') {
  const key = WCSHUBA_RANKS.some((r) => r.key === rankKey) ? rankKey : 'allvisit'
  return cached('wcshuba:rank:' + key, 0, async () => {
    const res = await fetchText(WCSHUBA_BASE + '/rank/' + key)
    return { sourceId: WCSHUBA_SOURCE_ID, rankKey: key, books: parseBookCards(res.text).slice(0, 20) }
  })
}

export async function fetchSearch(keyword) {
  const kw = String(keyword || '').trim().slice(0, 60)
  if (!kw) return { sourceId: WCSHUBA_SOURCE_ID, keyword: '', books: [], total: 0 }
  const url = WCSHUBA_BASE + '/search/?searchkey=' + encodeURIComponent(kw)
  const res = await fetchText(url)
  const books = parseBookCards(res.text)
  const tm = /找到\s*(\d+)\s*部/.exec(res.text)
  return { sourceId: WCSHUBA_SOURCE_ID, keyword: kw, books, total: tm ? parseInt(tm[1], 10) : books.length }
}

export async function fetchBookDetail(bookUrl) {
  const id = bookIdFromUrl(bookUrl)
  if (!id) throw new Error('无法从链接识别书号')
  return cached('wcshuba:detail:' + id, 0, async () => {
    const url = WCSHUBA_BASE + '/book/' + id + '.html'
    const res = await fetchText(url)
    const html = res.text
    const titleM = /<h1[^>]*class="[^"]*hero-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/.exec(html) || /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)
    const title = titleM ? normText(decodeEntities(titleM[1].replace(/<[^>]*>/g, ''))) : ''
    let author = '', category = '', status = '', update = '', extra = ''
    const subM = /<div[^>]*class="[^"]*hero-sub[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html)
    if (subM) {
      const spans = [...subM[1].matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => normText(decodeEntities(m[1].replace(/<[^>]*>/g, ''))))
      for (const s of spans) {
        const mm = /^([^：:]+)[：:]\s*(.*)$/.exec(s)
        if (mm) {
          const k = mm[1].trim(); const v = mm[2].trim()
          if (k === '作者') author = v
          else if (k === '分类') category = v
          else if (k === '状态') status = v
          else if (k === '更新') update = v
        } else if (s) extra = s
      }
    }
    let intro = ''
    const introM = /<div[^>]*class="[^"]*intro-box[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html)
    if (introM) {
      const ps = [...introM[1].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => normText(decodeEntities(m[1].replace(/<[^>]*>/g, '')))).filter(Boolean)
      intro = ps.length ? ps.join('\n') : normText(decodeEntities(introM[1].replace(/<[^>]*>/g, '')))
    }
    let latestChapter = ''
    const latestM = /<h2[^>]*class="[^"]*sec-title[^"]*"[^>]*>\s*最新章节\s*<\/h2>([\s\S]*?)<\/section>/.exec(html)
    if (latestM) {
      // The section head also contains a "完整目录（共N章）→" link; take the first chapter link (/read/...) instead.
      const aRe = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g
      let a
      while ((a = aRe.exec(latestM[1]))) {
        if (!/\/read\/\d+\//.test(a[1])) continue
        latestChapter = normText(decodeEntities(a[2].replace(/<[^>]*>/g, '')))
        if (!latestChapter) {
          const tm = /title="([^"]*)"/.exec(a[0])
          if (tm) latestChapter = normText(decodeEntities(tm[1]))
        }
        break
      }
    }
    const catalogUrl = WCSHUBA_BASE + '/chapterlist/' + id + '.html'
    let cover = ''
    const heroCoverM = /<div[^>]*class="[^"]*hero-cover[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html)
    if (heroCoverM) {
      const im = /<img\b[^>]*>/i.exec(heroCoverM[1])
      if (im) {
        const dm = /\s(?:data-src|data-original|data-lazy-src)\s*=\s*["']([^"']+)["']/i.exec(im[0])
        const sm = /\ssrc\s*=\s*["']([^"']+)["']/i.exec(im[0])
        const raw = (dm && dm[1]) || (sm && sm[1]) || ''
        if (raw) cover = absUrl(WCSHUBA_BASE + '/', decodeEntities(raw))
      }
    }
    if (!cover) {
      const im = /<img\b[^>]*\ssrc\s*=\s*["'](https?:\/\/pic\.wcshuba\.com[^"']+)["']/i.exec(html)
      if (im) cover = decodeEntities(im[1])
    }
    if (cover && /nocover/i.test(cover)) cover = ''
    return {
      sourceId: WCSHUBA_SOURCE_ID, id, url, title, author, category, status, update,
      wordCount: extra, intro, latestChapter: cleanChapterTitle(latestChapter), catalogUrl, cover, lastModified: res.lastModified || '',
    }
  })
}

function dirAnchors(html) {
  const m = /<ul[^>]*class="[^"]*chap-grid[^"]*"[^>]*>([\s\S]*?)<\/ul>/.exec(html)
  const scope = m ? m[1] : html
  const anchors = []
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/g
  let a
  while ((a = re.exec(scope))) {
    const attrs = a[1]
    if (/href\s*=\s*["']javascript:/.test(attrs)) {
      const tm = /title="([^"]*)"/.exec(attrs)
      anchors.push(tm ? decodeEntities(tm[1]) : normText(decodeEntities(a[2].replace(/<[^>]*>/g, ''))))
    }
  }
  if (anchors.length) return anchors
  // generic fallback: any anchor inside chap-grid
  let b
  while ((b = re.exec(scope))) anchors.push(normText(decodeEntities(b[2].replace(/<[^>]*>/g, ''))))
  return anchors
}

function dirPageCount(html) {
  const sel = /<select[^>]*id="indexselect-top"[^>]*>([\s\S]*?)<\/select>/.exec(html)
  if (!sel) return 1
  const opts = sel[1].match(/<option/gi) || []
  return Math.max(1, opts.length)
}

function decodeDirPage(html) {
  const dec = decodeDirHtml(html)
  if (!dec.ok) return { ok: false, error: dec.error, chapters: [] }
  const lines = dec.lines
  if (!lines || lines.length < 4) return { ok: false, error: '目录数据格式异常', chapters: [] }
  if (lines[0] !== '1') return { ok: false, error: '暂不支持的目录加密模式: ' + lines[0], chapters: [] }
  const prefix = lines[1], suffix = lines[2]
  const parts = String(lines[3]).split(',')
  let acc = 0
  const ids = parts.map((p, i) => { const v = parseInt(p, 36); acc = i === 0 ? v : acc + v; return acc })
  const anchors = dirAnchors(html)
  if (anchors.length !== ids.length) return { ok: false, error: '目录条目数与解码数不一致（' + anchors.length + ' vs ' + ids.length + '）', chapters: [] }
  const chapters = []
  const seen = new Set()
  for (let i = 0; i < ids.length; i++) {
    const url = absUrl(WCSHUBA_BASE + '/', prefix + ids[i] + suffix)
    if (seen.has(url)) continue
    seen.add(url)
    chapters.push({ id: String(ids[i]), title: anchors[i], url })
  }
  return { ok: true, chapters, lines }
}

export async function fetchCatalog(bookUrl) {
  const id = bookIdFromUrl(bookUrl)
  if (!id) throw new Error('无法从链接识别书号')
  return cached('wcshuba:catalog:' + id, 0, async () => {
    const firstUrl = WCSHUBA_BASE + '/chapterlist/' + id + '.html'
    const firstRes = await fetchText(firstUrl)
    const firstHtml = firstRes.text
    let pages = dirPageCount(firstHtml)
    const firstDec = decodeDirPage(firstHtml)
    if (!firstDec.ok) throw new Error('目录解析失败：' + firstDec.error)
    let pagedPrefix = firstDec.lines && firstDec.lines[5]
    let pagedSuffix = firstDec.lines && firstDec.lines[6]
    if (!pagedPrefix) pagedPrefix = '/chapterlist/' + id + '/'
    if (!pagedSuffix) pagedSuffix = '.html'
    const all = firstDec.chapters.slice()
    for (let page = 2; page <= pages; page++) {
      const pageUrl = absUrl(WCSHUBA_BASE + '/', pagedPrefix + page + pagedSuffix)
      const res = await fetchText(pageUrl)
      const dec = decodeDirPage(res.text)
      if (!dec.ok) throw new Error('目录第 ' + page + ' 页解析失败：' + dec.error)
      for (const c of dec.chapters) all.push(c)
    }
    const seen = new Set()
    const out = []
    for (const c of all) {
      if (seen.has(c.url)) continue
      seen.add(c.url)
      out.push({ ...c, title: cleanChapterTitle(c.title), seq: out.length + 1, index: out.length })
    }
    return out
  })
}

export async function fetchChapter(chapterUrl) {
  const url = absUrl(WCSHUBA_BASE + '/', String(chapterUrl || ''))
  if (!/\/read\/\d+\//.test(url)) throw new Error('章节链接不合法')
  return cached('wcshuba:chapter:' + url, 0, async () => {
    const res = await fetchText(url)
    const dec = decodeChapterHtml(res.text)
    if (!dec.ok) throw new Error('章节解码失败：' + dec.error)
    const paragraphs = paragraphsFromHtml(dec.html)
    if (!paragraphs.length) throw new Error('章节正文为空')
    const title = cleanChapterTitle(parseChapterTitle(res.text))
    return {
      title, paragraphs,
      prevUrl: dec.prev ? absUrl(url, dec.prev) : '',
      nextUrl: dec.next ? absUrl(url, dec.next) : '',
    }
  })
}

/** Reserve a stable "authored" text for embedding in prompts / reports. */
export function describeWcshuba() {
  return { baseUrl: WCSHUBA_BASE, categories: WCSHUBA_CATEGORIES, ranks: WCSHUBA_RANKS }
}
