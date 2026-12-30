// Lightweight automatic source probing: fill in a site name + homepage URL, try to infer a rule set.
// This is heuristic: it handles common static novel-site layouts; anything else should use the AI rule analysis.

import { parseHtml, queryAll, queryFirst, absUrl, flatText, normText } from './html.js'
import { fetchText, isHttpUrl } from './fetch.js'
import { ruleDetail, ruleCatalog, ruleChapter, ruleListPage, bookKeyFromUrl } from './generic.js'

const SKIP_HREF = /(^|[/#?])(login|logout|register|search|sort|rank|top|user|member|bookcase|history|recentread|javascript|mailto|tel)([/?#.]|$)/i
const BOOKISH = /(book|novel|read|info|txt|xiaoshuo|shu|article|story)/i

function normSiteUrl(input) {
  let s = String(input || '').trim()
  if (!s) throw new Error('请输入站点网址')
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s
  const u = new URL(s)
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('只支持 http/https 站点')
  return u
}

function firstClass(el) {
  const c = (el.attrs && el.attrs.class || '').trim().split(/\s+/).filter(Boolean)[0]
  return c && /^[A-Za-z_][\w-]*$/.test(c) ? c : ''
}

function elSelector(el) {
  if (!el || el.type !== 'element') return ''
  const id = el.attrs && el.attrs.id
  if (id && /^[A-Za-z_][\w-]*$/.test(id)) return '#' + id
  const cls = firstClass(el)
  return el.tag + (cls ? '.' + cls : '')
}

function ancestors(el, root) {
  const out = []
  let cur = el
  while (cur && cur !== root) { out.push(cur); cur = cur.parent }
  return out
}

function absSelector(el, root) {
  if (!el || el === root) return ''
  const chain = ancestors(el, root).reverse()
  return chain.map(elSelector).join(' ')
}

function relativeSelector(item, node) {
  const chain = []
  let cur = node
  while (cur && cur !== item && cur.parent) { chain.push(elSelector(cur)); cur = cur.parent }
  if (cur !== item) return ''
  return chain.reverse().join(' ')
}

function sameOrigin(url, origin) {
  try { return new URL(url).origin === origin } catch { return false }
}

function linkPattern(href) {
  try {
    const u = new URL(href)
    return u.pathname.replace(/\d+/g, '{d}')
  } catch { return '' }
}

function findSearch(tree, pageUrl, origin) {
  const forms = queryAll(tree, 'form')
  for (const form of forms) {
    if ((form.attrs.method || 'get').toLowerCase() !== 'get') continue
    const inputs = queryAll(form, 'input')
    const inp = inputs.find((i) => {
      const type = (i.attrs.type || 'text').toLowerCase()
      const name = (i.attrs.name || '').toLowerCase()
      return (type === 'search' || type === 'text') && name && !/^(submit|button|reset)$/.test(type) && (type === 'search' || /search|key|keyword|kw|^q$|query|wd|word/.test(name))
    })
    if (!inp) continue
    let action = form.attrs.action || pageUrl
    action = absUrl(pageUrl, action)
    if (!sameOrigin(action, origin)) continue
    const sep = action.includes('?') ? '&' : '?'
    return { url: action + sep + encodeURIComponent(inp.attrs.name) + '={{keyword}}' }
  }
  return null
}

function findNavLinks(tree, pageUrl, origin) {
  const cats = [], ranks = []
  const seenC = new Set(), seenR = new Set()
  for (const a of queryAll(tree, 'a')) {
    const href = a.attrs.href
    if (!href || /^(javascript:|#|mailto:|tel:)/i.test(href)) continue
    const abs = absUrl(pageUrl, href)
    if (!sameOrigin(abs, origin)) continue
    const u = new URL(abs)
    if (u.pathname === '/' && !u.search) continue
    const text = flatText(a)
    if (!text || text.length > 16) continue
    if (/排行|榜单|点击榜|推荐榜|收藏榜|月榜|周榜|日榜|总榜|热门/.test(text) || /(^|\/)(rank|top)/i.test(u.pathname)) {
      if (ranks.length < 6 && !seenR.has(abs)) { seenR.add(abs); ranks.push({ name: text, url: u.pathname + u.search }) }
      continue
    }
    if (/分类|书库|书城|全部小说|玄幻|仙侠|都市|历史|游戏|科幻|灵异|言情|同人|武侠|军事|体育|竞技|轻小说|all/i.test(text) || /(^|\/)(sort|category|class)(\/|$|\.)/i.test(u.pathname)) {
      // "/sort/..." links are also navigation, not book links; let them through here.
      if (cats.length < 8 && !seenC.has(abs)) { seenC.add(abs); cats.push({ name: text, url: u.pathname + u.search }) }
      continue
    }
  }
  return { cats, ranks }
}

function detectListRule(tree, pageUrl, origin) {
  const anchors = queryAll(tree, 'a').filter((a) => {
    const href = a.attrs.href
    if (!href || /^(javascript:|#|mailto:|tel:)/i.test(href)) return false
    const abs = absUrl(pageUrl, href)
    return sameOrigin(abs, origin)
  })
  const byPattern = new Map()
  for (const a of anchors) {
    const href = absUrl(pageUrl, a.attrs.href)
    const u = new URL(href)
    if (u.pathname === '/' && !u.search) continue
    if (SKIP_HREF.test(u.pathname)) continue
    const text = flatText(a)
    if (!text || text.length < 2 || text.length > 30) continue
    const pat = linkPattern(href)
    if (!pat || pat === '/') continue
    const patDigits = (pat.match(/\{d\}/g) || []).length
    if (patDigits === 0) continue
    if (!byPattern.has(pat)) byPattern.set(pat, [])
    byPattern.get(pat).push({ a, href, text, pat })
  }
  let best = null
  for (const [pat, arr] of byPattern) {
    const uniq = new Set(arr.map((x) => x.href)).size
    const patDigits = (pat.match(/\{d\}/g) || []).length
    let score = uniq
    if (BOOKISH.test(pat)) score += 3
    if (/\/sort\/|\/category\/|\/page\/|\/list\//i.test(pat)) score -= 3
    if (patDigits >= 2) score += 1
    if (!best || score > best.score) best = { pat, score, arr, uniq }
  }
  if (!best || best.uniq < 2 && !BOOKISH.test(best.pat)) return null
  // sample: prefer an anchor whose text looks like a book title
  const sample = best.arr.find((x) => x.text.length >= 3) || best.arr[0]
  const sampleAbs = absUrl(pageUrl, sample.href)
  // Choose an item container: walk up from the sample anchor; the first ancestor whose selector matches >= 2 nodes containing at least one anchor of the same pattern.
  let itemEl = null, itemSel = ''
  let fallbackEl = null, fallbackSel = ''
  for (const anc of ancestors(sample.a, tree)) {
    if (!anc || anc === tree) break
    if (!/^(li|article|div|dl|tr|section)$/i.test(anc.tag)) continue
    const sel = elSelector(anc)
    if (!sel || /^(body|html|main)$/i.test(sel)) continue
    const matches = queryAll(tree, sel)
    if (matches.length < 2) continue
    let good = 0
    for (const m of matches) {
      const links = queryAll(m, 'a').map((a) => absUrl(pageUrl, a.attrs.href || ''))
      if (links.some((h) => sameOrigin(h, origin) && linkPattern(h) === best.pat)) good++
    }
    if (good < 2) continue
    if (!fallbackEl) { fallbackEl = anc; fallbackSel = sel }
    // Prefer a container that also holds the cover image (covers are sometimes siblings of the title block).
    if (queryFirst(anc, 'img')) { itemEl = anc; itemSel = sel; break }
  }
  if (!itemEl && fallbackEl) { itemEl = fallbackEl; itemSel = fallbackSel }
  if (!itemEl) return null
  // title & link: the anchor inside item with the book pattern having the longest text
  const titleStart = queryAll(itemEl, 'a').map((a) => ({ a, text: flatText(a), href: a.attrs.href || '' }))
    .filter((x) => x.href && linkPattern(absUrl(pageUrl, x.href)) === best.pat)
    .sort((x, y) => y.text.length - x.text.length)[0]
  if (!titleStart) return null
  const rel = relativeSelector(itemEl, titleStart.a)
  const list = {
    item: itemSel,
    title: rel || '',
    link: (rel ? rel + '@href' : '@href'),
    author: '', intro: '', category: '', status: '',
    nextPage: '',
  }
  // helper selectors inside the item
  for (const el of queryAll(itemEl, '*')) {
    const cls = ((el.attrs && el.attrs.class) || '') + ' ' + ((el.attrs && el.attrs.id) || '')
    if (!list.author && /author|zuozhe|writer/i.test(cls)) list.author = relativeSelector(itemEl, el)
    if (!list.intro && /intro|desc|summary|jianjie|brief/i.test(cls)) list.intro = relativeSelector(itemEl, el)
  }
  const coverImg = queryFirst(itemEl, 'img')
  if (coverImg) {
    const relImg = relativeSelector(itemEl, coverImg)
    let attrName = 'src'
    const srcVal = (coverImg.attrs && coverImg.attrs.src) || ''
    if (!srcVal || /^data:/.test(srcVal)) {
      if (coverImg.attrs && coverImg.attrs['data-src']) attrName = 'data-src'
      else if (coverImg.attrs && coverImg.attrs['data-original']) attrName = 'data-original'
      else if (coverImg.attrs && coverImg.attrs['data-lazy-src']) attrName = 'data-lazy-src'
    }
    if (relImg) list.cover = relImg + '@' + attrName
  }
  // next page
  const nextA = queryAll(tree, 'a').find((a) => /^(下一页|下页|next|›|»|>)$/i.test(flatText(a)))
  if (nextA) list.nextPage = absSelector(nextA, tree) + '@href'
  if (!list.nextPage) list.nextPage = 'a[title="下一页"]@href'
  return { list, pat: best.pat, sampleBook: sampleAbs }
}

function detectDetailRule(tree, bookUrl, origin) {
  const h1 = queryAll(tree, 'h1').map((n) => flatText(n)).find((t) => t.length >= 1 && t.length <= 80)
  const title = 'h1'
  let author = ''
  for (const el of queryAll(tree, '*')) {
    const cls = ((el.attrs && el.attrs.class) || '') + ' ' + ((el.attrs && el.attrs.id) || '')
    if (/author|zuozhe|writer/i.test(cls) && flatText(el) && flatText(el).length < 60) { author = elSelector(el); break }
  }
  let intro = ''
  let introLen = 0
  for (const el of queryAll(tree, '*')) {
    const cls = ((el.attrs && el.attrs.class) || '') + ' ' + ((el.attrs && el.attrs.id) || '')
    if (!/intro|desc|summary|jianjie|brief|book-info/i.test(cls)) continue
    const t = flatText(el)
    if (t.length > introLen && t.length <= 3000) { introLen = t.length; intro = elSelector(el) }
  }
  let catalog = ''
  let catalogEl = null
  for (const a of queryAll(tree, 'a')) {
    const href = a.attrs.href || ''
    const text = flatText(a)
    if (!href || /^(javascript:|#)/i.test(href)) continue
    const abs = absUrl(bookUrl, href)
    if (!sameOrigin(abs, origin)) continue
    if (/chapter|catalog|mulu|list/i.test(href) || /目录|章节/.test(text)) {
      if (/全部|完整|目录|章节/.test(text) || /chapter|catalog|mulu/i.test(href)) { catalogEl = a; break }
    }
  }
  if (catalogEl) {
    const sel = absSelector(catalogEl, tree)
    if (sel) catalog = sel + '@href'
  }
  let cover = ''
  const og = queryFirst(tree, 'meta[property="og:image"]')
  if (og && og.attrs.content) cover = 'meta[property="og:image"]@content'
  if (!cover) {
    for (const im of queryAll(tree, 'img')) {
      const cls = ((im.attrs && im.attrs.class) || '') + ' ' + ((im.attrs && im.attrs.id) || '') + ' ' + ((im.parent && im.parent.attrs && im.parent.attrs.class) || '')
      if (/cover|hero|book-?img|book-?pic|book-?image/i.test(cls)) {
        const sel = absSelector(im, tree)
        if (sel) {
          const srcVal = (im.attrs && im.attrs.src) || ''
          const attrName = (srcVal && !/^data:/.test(srcVal)) ? 'src' : ((im.attrs && im.attrs['data-src']) ? 'data-src' : 'src')
          cover = sel + '@' + attrName
          break
        }
      }
    }
  }
  return { detail: { title, author, intro, status: '', category: '', catalogLink: catalog, cover }, hasTitle: !!h1 }
}

function detectCatalogRule(tree, pageUrl, origin) {
  const all = queryAll(tree, 'a').filter((a) => {
    const href = a.attrs.href
    if (!href || /^(javascript:|#|mailto:|tel:)/i.test(href)) return false
    const abs = absUrl(pageUrl, href)
    if (!sameOrigin(abs, origin)) return false
    if (SKIP_HREF.test(new URL(abs).pathname)) return false
    const text = flatText(a)
    return text.length >= 1 && text.length <= 60
  })
  if (!all.length) return null
  // Group anchors by their parent element selector; choose the selector matching the most anchors.
  const groups = new Map()
  for (const a of all) {
    const parent = a.parent
    if (!parent || parent === tree) continue
    const sel = elSelector(parent)
    if (!sel || sel === 'body' || sel === 'html') continue
    if (!groups.has(sel)) groups.set(sel, { sel, count: 0, sampleA: a, parent })
    groups.get(sel).count++
  }
  const sorted = [...groups.values()].sort((x, y) => y.count - x.count)
  for (const g of sorted.slice(0, 6)) {
    if (g.count < 2) continue
    const isAList = /^(li|dd|div|p)$/i.test(g.parent.tag)
    if (!isAList && g.parent.tag !== 'a') continue
    const itemSel = g.sel
    const rel = relativeSelector(g.parent, g.sampleA)
    const title = rel || ''
    const link = rel ? rel + '@href' : '@href'
    const nextA = queryAll(tree, 'a').find((a) => /^(下一页|下页|next|›|»|>)$/i.test(flatText(a)))
    const nextPage = nextA ? absSelector(nextA, tree) + '@href' : 'a[title="下一页"]@href'
    return { item: itemSel, title, link, nextPage }
  }
  // fallback: anchor-selector items directly
  const groups2 = new Map()
  for (const a of all) {
    const sel = elSelector(a)
    if (!groups2.has(sel)) groups2.set(sel, { sel, count: 0, sampleA: a })
    groups2.get(sel).count++
  }
  const g2 = [...groups2.values()].filter((x) => x.count >= 2 && x.sel.includes('.')).sort((x, y) => y.count - x.count)[0]
  if (g2) return { item: g2.sel, title: '', link: '@href', nextPage: 'a[title="下一页"]@href' }
  return null
}

function detectChapterRule(tree, chapterUrl) {
  const candidates = queryAll(tree, '*').filter((el) => {
    if (/^(html|head|body|script|style|title|meta|link|nav|header|footer|aside|form|input|button|select|textarea)$/i.test(el.tag)) return false
    return true
  })
  let best = null, bestScore = 0, bestDepth = -1
  const totalText = flatText(tree).length
  const depthOf = (el) => { let d = 0, p = el.parent; while (p) { d++; p = p.parent } return d }
  for (const el of candidates) {
    const t = flatText(el)
    if (t.length < 20) continue
    if (totalText && t.length >= totalText) continue
    const cls = ((el.attrs && el.attrs.class) || '') + ' ' + ((el.attrs && el.attrs.id) || '')
    let score = t.length
    if (/content|chapter|read|txt|article|body|text/i.test(cls)) score *= 1.06
    const depth = depthOf(el)
    // Prefer the outer wrapper only when it has clearly more text; on near-ties take the deeper element.
    if (score > bestScore || (score >= bestScore * 0.97 && depth >= bestDepth)) { best = el; bestScore = score; bestDepth = depth }
  }
  if (!best) return null
  const cls = ((best.attrs && best.attrs.class) || '') + ' ' + ((best.attrs && best.attrs.id) || '')
  const sel = elSelector(best)
  const content = sel && sel !== 'div' && sel !== 'body' ? sel : (/content|chapter|read|txt/i.test(cls) ? '.' + firstClass(best) : sel)
  return { title: 'h1', content: content || 'body' }
}

function metaDesc(tree) {
  const m = queryFirst(tree, 'meta[name="description"]') || queryFirst(tree, 'meta[property="og:description"]')
  return m ? normText(m.attrs.content || '') : ''
}

/**
 * Probe a site and return a rule. Throws Error with a useful message on failure.
 */
export async function probeSource(name, siteUrl) {
  const u = normSiteUrl(siteUrl)
  const origin = u.origin
  const homeUrl = u.toString()
  const home = await fetchText(homeUrl, { timeoutMs: 20000, retries: 1 })
  const homeTree = parseHtml(home.text)
  const search = findSearch(homeTree, home.url || homeUrl, origin)
  const nav = findNavLinks(homeTree, home.url || homeUrl, origin)
  const listInfo = detectListRule(homeTree, home.url || homeUrl, origin)
  if (!listInfo) throw new Error('未能从首页识别书籍列表，站点结构可能不常见，请改用 AI 分析生成规则')

  // Detail page of the sample book
  let detailRes
  try { detailRes = await fetchText(listInfo.sampleBook, { timeoutMs: 20000 }) } catch (e) { throw new Error('无法打开示例书籍页：' + (e && e.message || e)) }
  const detailTree = parseHtml(detailRes.text)
  const detailUrl = detailRes.url || listInfo.sampleBook
  const d = detectDetailRule(detailTree, detailUrl, origin)
  if (!d.hasTitle) throw new Error('未能识别书籍详情结构（缺标题）')
  if (!d.detail.intro) {
    const md = metaDesc(detailTree)
    if (md) d.detail.intro = '' // no selector for meta; intro remains empty
  }

  // Catalog page: prefer the catalog link found on the detail page, else the detail page itself
  let catalogUrl = detailUrl
  if (d.detail.catalogLink) {
    const el = queryFirst(detailTree, d.detail.catalogLink.replace(/@href$/, ''))
    if (el && el.attrs.href) catalogUrl = absUrl(detailUrl, el.attrs.href)
  }
  if (!isHttpUrl(catalogUrl) || !sameOrigin(catalogUrl, origin)) catalogUrl = detailUrl
  let catRes
  try { catRes = await fetchText(catalogUrl, { timeoutMs: 20000 }) } catch (e) { throw new Error('无法打开目录页：' + (e && e.message || e)) }
  const catPageUrl = catRes.url || catalogUrl
  const catTree = parseHtml(catRes.text)
  const catalog = detectCatalogRule(catTree, catPageUrl, origin)
  if (!catalog) throw new Error('未能识别章节目录结构，请改用 AI 分析生成规则')

  // First chapter page for the content selector
  let chapterUrl = ''
  {
    const probeRule = { name: name || u.hostname, baseUrl: origin, list: listInfo.list, detail: d.detail, catalog, chapter: { title: 'h1', content: 'body' } }
    let chapters = []
    try { chapters = await ruleCatalog(probeRule, detailUrl) } catch { chapters = [] }
    if (chapters.length) chapterUrl = chapters[0].url
  }
  if (!chapterUrl) throw new Error('未能从目录中解析出章节链接，请改用 AI 分析生成规则')
  const chRes = await fetchText(chapterUrl, { timeoutMs: 20000 })
  const chTree = parseHtml(chRes.text)
  const chapter = detectChapterRule(chTree, chRes.url || chapterUrl)
  if (!chapter) throw new Error('未能识别章节正文结构，请改用 AI 分析生成规则')

  const rule = {
    name: String(name || u.hostname).trim().slice(0, 30) || u.hostname,
    baseUrl: origin,
    search,
    categories: nav.cats,
    ranks: nav.ranks,
    list: listInfo.list,
    detail: d.detail,
    catalog,
    chapter,
    probedAt: new Date().toISOString(),
  }
  // Final functional verification through the same rule engine the app uses.
  const book = ruleWithId(rule, 'probe-check')
  try {
    await ruleDetail(book, listInfo.sampleBook)
    const cats = await ruleCatalog(book, listInfo.sampleBook)
    if (!cats.length) throw new Error('目录规则未匹配到章节')
    const first = await ruleChapter(book, cats[0].url)
    if (!first.paragraphs.length) throw new Error('正文规则未匹配到内容')
  } catch (e) {
    throw new Error('自动探测结果校验失败：' + (e && e.message || e) + '（可改用 AI 分析生成规则）')
  }
  return rule
}

function ruleWithId(rule, id) {
  return { ...rule, id }
}
