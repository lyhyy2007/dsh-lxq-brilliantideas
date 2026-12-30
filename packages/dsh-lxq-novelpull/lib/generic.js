// Generic rule-driven engine for custom (user-probed / AI-authored) sources.
// Rule DSL (stored on each custom source):
// {
//   name, baseUrl,
//   search: { url: "/search/?q={{keyword}}" } | null,
//   categories: [{ name, url }], ranks: [{ name, url }],
//   list:    { item, title, link, author, intro, category, status, nextPage },
//   detail:  { title, author, intro, status, category, catalogLink },
//   catalog: { item, title, link, nextPage },
//   chapter: { title, content }
// }
// Expressions: "css selector" -> text, "css selector@attr" -> attribute, "@attr" -> attribute of the item node.

import { parseHtml, queryAll, queryFirst, pickValue, flatText, absUrl } from './html.js'
import { fetchText, isHttpUrl } from './fetch.js'
import { cleanChapterTitle } from './txt.js'

export function bookKeyFromUrl(url) {
  try { const u = new URL(url); return (u.pathname || '/') + (u.search || '') } catch { return String(url) }
}

function safePick(node, expr) {
  try { return expr ? pickValue(node, expr) : '' } catch { return '' }
}

/** Parse one list page into books. Returns { books, nextUrl, pageUrl }. */
export async function ruleListPage(rule, url) {
  const res = await fetchText(url)
  const tree = parseHtml(res.text)
  const list = rule.list || {}
  const itemSel = list.item || 'a'
  const nodes = queryAll(tree, itemSel)
  const books = []
  const seen = new Set()
  for (const node of nodes) {
    const title = safePick(node, list.title || '')
    const linkRaw = safePick(node, list.link || '@href')
    if (!linkRaw || !title) continue
    const bookUrl = absUrl(res.url || url, linkRaw)
    if (!isHttpUrl(bookUrl)) continue
    if (seen.has(bookUrl)) continue
    seen.add(bookUrl)
    books.push({
      sourceId: rule.id, id: bookKeyFromUrl(bookUrl), url: bookUrl, title, author: safePick(node, list.author),
      intro: safePick(node, list.intro), category: safePick(node, list.category), status: safePick(node, list.status),
      cover: list.cover ? absUrl(res.url || url, safePick(node, list.cover) || '') : '',
    })
  }
  let nextUrl = ''
  if (list.nextPage) {
    const href = safePick(tree, list.nextPage)
    if (href && isHttpUrl(absUrl(res.url || url, href))) nextUrl = absUrl(res.url || url, href)
  }
  if (nextUrl && nextUrl === url) nextUrl = ''
  return { books, nextUrl, pageUrl: res.url || url }
}

function matchBook(list, rule) {
  const listSel = rule.list || {}
  return queryAll(parseHtml(list), listSel.item || 'a').map((node) => ({
    title: safePick(node, listSel.title || ''), url: safePick(node, listSel.link || '@href'),
  })).filter((x) => x.title && x.url)
}

function makeBooks(rule, items, pageUrl) {
  const out = []
  const seen = new Set()
  for (const it of items) {
    const bookUrl = absUrl(pageUrl, it.url)
    if (!isHttpUrl(bookUrl) || seen.has(bookUrl)) continue
    seen.add(bookUrl)
    out.push({ sourceId: rule.id, id: bookKeyFromUrl(bookUrl), url: bookUrl, title: it.title, author: it.author || '', intro: it.intro || '', category: it.category || '', status: it.status || '', cover: it.cover ? absUrl(pageUrl, it.cover) : '' })
  }
  return out
}

export function makeRuleBook(key, raw) {
  const rule = raw && raw.rule ? raw.rule : raw
  return { ...rule, id: key }
}

export async function ruleHome(rule) {
  const base = rule.baseUrl
  const categories = (rule.categories || []).map((c, i) => ({ id: String(i), name: c.name, url: c.url }))
  const ranks = (rule.ranks || []).map((c, i) => ({ key: String(i), name: c.name, url: c.url }))
  let recommended = []
  try {
    const res = await fetchText(absUrl(base, '/'))
    const tree = parseHtml(res.text)
    const list = rule.list || {}
    recommended = queryAll(tree, list.item || 'a').map((node) => ({
      title: safePick(node, list.title || ''), url: safePick(node, list.link || '@href'),
      author: safePick(node, list.author), intro: safePick(node, list.intro), category: safePick(node, list.category), status: safePick(node, list.status),
      cover: list.cover ? safePick(node, list.cover) : '',
    })).filter((x) => x.title && x.url)
    recommended = makeBooks(rule, recommended, res.url).slice(0, 18)
  } catch { recommended = [] }
  return { sourceId: rule.id, siteName: rule.name, categories, ranks, recommended, ranking: [], latest: [] }
}

export async function ruleCategory(rule, catIndex, page = 1) {
  const cats = rule.categories || []
  const idx = parseInt(catIndex, 10)
  const cat = cats[idx]
  if (!cat) throw new Error('分类不存在')
  let url
  if (cat.pageUrl && String(cat.pageUrl).includes('{{page}}') && page > 1) url = absUrl(rule.baseUrl, String(cat.pageUrl).replace('{{page}}', String(page)))
  else if (cat.pageUrl && String(cat.pageUrl).includes('{{page}}')) url = absUrl(rule.baseUrl, String(cat.pageUrl).replace('{{page}}', '1'))
  else url = absUrl(rule.baseUrl, cat.url)
  const r = await ruleListPage(rule, url)
  return { sourceId: rule.id, categoryId: String(idx), categoryName: cat.name, page: parseInt(page, 10) || 1, books: r.books, hasNext: !!r.nextUrl, nextUrl: r.nextUrl }
}

export async function ruleRank(rule, rankIndex) {
  const ranks = rule.ranks || []
  const idx = parseInt(rankIndex, 10)
  const item = ranks[idx]
  if (!item) throw new Error('榜单不存在')
  const r = await ruleListPage(rule, absUrl(rule.baseUrl, item.url))
  return { sourceId: rule.id, rankKey: String(idx), books: r.books.slice(0, 20) }
}

export async function ruleSearch(rule, keyword) {
  const kw = String(keyword || '').trim().slice(0, 60)
  if (!kw) return { sourceId: rule.id, keyword: '', books: [], total: 0 }
  if (!rule.search || !rule.search.url) throw new Error('该站点没有配置搜索')
  const tpl = String(rule.search.url)
  const url = absUrl(rule.baseUrl, tpl.split('{{keyword}}').join(encodeURIComponent(kw)))
  const r = await ruleListPage(rule, url)
  return { sourceId: rule.id, keyword: kw, books: r.books, total: r.books.length }
}

export async function ruleDetail(rule, bookUrl) {
  const url = absUrl(rule.baseUrl, bookUrl)
  const res = await fetchText(url)
  const tree = parseHtml(res.text)
  const d = rule.detail || {}
  let title = safePick(tree, d.title || 'h1')
  if (!title) {
    const t = queryFirst(tree, 'title')
    title = t ? flatText(t).split(/[_|\-—]/)[0].trim() : ''
  }
  const author = safePick(tree, d.author || '')
  const intro = safePick(tree, d.intro || '')
  const status = safePick(tree, d.status || '')
  const category = safePick(tree, d.category || '')
  let catalogUrl = ''
  if (d.catalogLink) {
    const href = safePick(tree, d.catalogLink)
    if (href) catalogUrl = absUrl(res.url || url, href)
  }
  if (!catalogUrl) catalogUrl = res.url || url
  let cover = d.cover ? safePick(tree, d.cover) : ''
  if (!cover) cover = safePick(tree, 'meta[property="og:image"]@content')
  if (!cover) cover = safePick(tree, 'meta[name="og:image"]@content')
  if (cover) cover = absUrl(res.url || url, cover)
  return { sourceId: rule.id, id: bookKeyFromUrl(url), url, title, author, category, status, intro, latestChapter: '', catalogUrl, update: '', cover }
}

export async function ruleCatalog(rule, bookUrl) {
  const url = absUrl(rule.baseUrl, bookUrl)
  const d = rule.detail || {}
  // Resolve the catalog URL via the detail rule when possible.
  let catalogUrl = url
  try {
    const det = await ruleDetail(rule, url)
    if (det.catalogUrl) catalogUrl = det.catalogUrl
  } catch { /* fall back to the given url */ }
  const cat = rule.catalog || {}
  if (!cat.item) throw new Error('该站点规则未提供目录解析规则')
  const out = []
  const seen = new Set()
  let pageUrl = catalogUrl
  for (let page = 0; page < 60 && pageUrl; page++) {
    const res = await fetchText(pageUrl)
    const tree = parseHtml(res.text)
    const nodes = queryAll(tree, cat.item)
    for (const node of nodes) {
      let linkRaw, titleRaw
      if (/^a$/i.test(String(cat.item).trim()) || /(^|[\s>])a(\.[^\s]*)?$/.test(String(cat.item).trim())) {
        linkRaw = safePick(node, cat.link || '@href')
        titleRaw = safePick(node, (cat.title === undefined || cat.title === '') ? '' : cat.title)
      } else {
        linkRaw = safePick(node, cat.link || 'a@href')
        titleRaw = safePick(node, (cat.title === undefined || cat.title === '') ? 'a' : cat.title)
      }
      if (!linkRaw) continue
      const abs = absUrl(res.url || pageUrl, linkRaw)
      if (!isHttpUrl(abs) || seen.has(abs)) continue
      let title = titleRaw
      if (!title) title = flatText(node)
      if (!title) continue
      seen.add(abs)
      out.push({ seq: out.length + 1, index: out.length, title: cleanChapterTitle(title), url: abs })
    }
    let next = ''
    const np = cat.nextPage || (rule.list && rule.list.nextPage)
    if (np) {
      const h = safePick(tree, np)
      if (h) next = absUrl(res.url || pageUrl, h)
    }
    if (!next || next === pageUrl || seen.has(next)) break
    pageUrl = next
  }
  return out
}

export async function ruleChapter(rule, chapterUrl) {
  const url = absUrl(rule.baseUrl, chapterUrl)
  const res = await fetchText(url)
  const tree = parseHtml(res.text)
  const ch = rule.chapter || {}
  const title = safePick(tree, ch.title || 'h1')
  const contentNode = queryFirst(tree, ch.content || 'body')
  if (!contentNode) throw new Error('未找到正文容器（规则：' + (ch.content || '') + '）')
  const raw = contentNode.children || []
  const paragraphs = []
  // Extract text lines: block boundaries and <br> become line breaks.
  const walk = (node, out) => {
    for (const c of node.children || []) {
      if (c.type === 'text') out += c.text
      else if (c.tag === 'br') out += '\n'
      else if (c.tag === 'script' || c.tag === 'style') continue
      else {
        out += walk(c, '')
        if (/^(p|div|li|h\d|tr|section|article|blockquote|pre)$/.test(c.tag)) out += '\n'
      }
    }
    return out
  }
  let text = walk(contentNode, '')
  // decodeEntities already applied to text nodes by the parser
  for (const line of String(text).split('\n')) {
    const t = line.replace(/\u00a0|\u3000/g, ' ').replace(/[ \t]+/g, ' ').trim()
    if (t) paragraphs.push(t)
  }
  if (!paragraphs.length) throw new Error('正文为空')
  return { title: cleanChapterTitle(title || ''), paragraphs, prevUrl: '', nextUrl: '' }
}

/** Fetch the home/listing page of a rule's base URL and return its book cards (for probing). */
export async function fetchPageTree(url) {
  const res = await fetchText(url)
  return { tree: parseHtml(res.text), res }
}

export { matchBook }
