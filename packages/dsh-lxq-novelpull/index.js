// dsh-lxq-novelpull · 大肥鱼的小说库（拉取小说）
// Host half: HTTP bridge routes, state, wcshuba / custom source engines, local library ops,
// auto pull jobs, AI task sessions and the two plugin-owned skills.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { loadState, updateState, saveState, dataDir, pendingDir, newId, newToken } from './lib/store.js'
import {
  fetchHome, fetchCategory, fetchRank, fetchSearch, fetchBookDetail, fetchCatalog, fetchChapter,
  WCSHUBA_CATEGORIES, WCSHUBA_RANKS,
} from './lib/wcshuba.js'
import { ruleHome, ruleCategory, ruleRank, ruleSearch, ruleDetail, ruleCatalog, ruleChapter } from './lib/generic.js'
import { probeSource } from './lib/probe.js'
import { fetchBuffer } from './lib/fetch.js'
import { scanLibrary, localToc, localChapter, renameLocalBook, deleteLocalBook, revealLocalBook, coverDir, deleteLocalCovers } from './lib/local.js'
import { buildPulledTxt, isStoryChapterTitle, safeFileName } from './lib/txt.js'

const PLUGIN_ROOT = path.dirname(fileURLToPath(import.meta.url))
const BRIDGE = '/api/dsh-lxq-novelpull'
const jobs = new Map()

const SKILL_DEFS = [
  {
    dir: 'lxq-novelpull-ai-pull', name: 'lxq-novelpull-ai-pull',
    description: '大肥鱼的小说库 · AI 拉取：把任务指定的整本小说抓取为规范 TXT，存入任务指定的书库文件夹，供小说库书架自动扫描显示。',
    whenToUse: '当任务是“大肥鱼的小说库”的 AI 拉取（任务里给了书名、书籍 URL 和书库文件夹）时使用。',
  },
  {
    dir: 'lxq-novelpull-source-analyze', name: 'lxq-novelpull-source-analyze',
    description: '大肥鱼的小说库 · 书源规则分析：分析小说站点结构，生成插件 DSL 书源规则 JSON，写入任务指定的 pending 文件。',
    whenToUse: '当任务是“大肥鱼的小说库”分析自定义站点并给出规则文件路径时使用。',
  },
]

function stripFrontmatter(md) {
  const s = String(md || '')
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(s)
  return m ? s.slice(m[0].length).trim() : s.trim()
}

// ───────────────────────── helpers ─────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function send(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > 4 * 1024 * 1024) { reject(new Error('请求体过大')); req.destroy(); return }
      chunks.push(c)
    })
    req.on('end', () => {
      if (!chunks.length) { resolve({}); return }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch { reject(new Error('请求体不是合法 JSON')) }
    })
    req.on('error', (e) => reject(e))
  })
}

function jsonHandler(fn) {
  return async (req, res) => {
    try {
      let body = {}
      if (req.method === 'POST') body = await readJsonBody(req)
      else if (req.method === 'GET') body = {}
      else { send(res, 405, { ok: false, error: 'method not allowed' }); return }
      const result = await fn(body, req)
      send(res, 200, result)
    } catch (e) {
      send(res, 200, { ok: false, error: String(e && e.message || e) })
    }
  }
}

const IMG_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36'

/** Image proxy for network book covers: GET /api/dsh-lxq-novelpull/cover?url=<encoded image url>. */
async function coverHandler(req, res) {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return }
    const parsed = new URL(req.url || '/', 'http://127.0.0.1')
    const localName = parsed.searchParams.get('local') || ''
    if (localName) {
      // Local covers/cached covers live directly in <library>/image; never allow path traversal.
      const state = loadState()
      if (!state.libraryPath) { res.writeHead(404); res.end(); return }
      if (/[\\/]/.test(localName) || localName.includes('..')) { res.writeHead(400); res.end(); return }
      const ext = path.extname(localName).slice(1).toLowerCase()
      const types = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp' }
      if (!types[ext]) { res.writeHead(404); res.end(); return }
      const file = path.join(coverDir(state.libraryPath), localName)
      if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return }
      const buf = fs.readFileSync(file)
      res.writeHead(200, { 'content-type': types[ext], 'content-length': buf.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      res.end(req.method === 'HEAD' ? undefined : buf)
      return
    }
    const target = parsed.searchParams.get('url') || ''
    const u = new URL(target)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') { res.writeHead(400); res.end(); return }
    const r = await fetch(u.toString(), {
      redirect: 'follow',
      headers: {
        'user-agent': IMG_UA,
        'accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'referer': u.origin + '/',
      },
      signal: AbortSignal.timeout(15000),
    })
    if (!r.ok) { res.writeHead(404); res.end(); return }
    const ct = String(r.headers.get('content-type') || '')
    if (!/^image\//i.test(ct)) { res.writeHead(415); res.end(); return }
    const buf = Buffer.from(await r.arrayBuffer())
    if (!buf.length || buf.length > 8 * 1024 * 1024) { res.writeHead(413); res.end(); return }
    res.writeHead(200, {
      'content-type': ct, 'content-length': buf.length,
      'cache-control': 'public, max-age=604800', 'x-content-type-options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : buf)
  } catch {
    try { res.writeHead(404); res.end() } catch { /* ignore */ }
  }
}

function getSourceDef(state, sourceId) {
  const id = String(sourceId || state.activeSourceId || 'wcshuba')
  if (id === 'wcshuba') return { sourceId: 'wcshuba', kind: 'wcshuba', name: '无错书吧' }
  const s = (state.sources || []).find((x) => x.id === id)
  if (!s) return { sourceId: 'wcshuba', kind: 'wcshuba', name: '无错书吧' }
  return { sourceId: s.id, kind: 'rule', name: s.name, rule: { ...s.rule, id: s.id, name: s.name } }
}

function publicState(state) {
  return {
    ok: true,
    activeSourceId: state.activeSourceId === 'wcshuba' || state.sources.some((s) => s.id === state.activeSourceId) ? state.activeSourceId : 'wcshuba',
    sources: state.sources,
    libraryPath: state.libraryPath,
    favorites: state.favorites,
    progress: state.progress,
    settings: state.settings,
    ignored: state.ignored,
    builtin: { id: 'wcshuba', name: '无错书吧', baseUrl: 'https://www.wcshuba.com/' },
  }
}

/** Wrap a source adapter: unified detail/catalog/chapter/home etc. */
function adapter(src) {
  if (src.kind === 'wcshuba') {
    return {
      home: () => fetchHome(),
      category: (catId, page) => fetchCategory(catId, page),
      rank: (rankKey) => fetchRank(rankKey),
      search: (kw) => fetchSearch(kw),
      detail: (url) => fetchBookDetail(url),
      catalog: (url) => fetchCatalog(url),
      chapter: (url) => fetchChapter(url),
    }
  }
  const rule = src.rule
  return {
    home: () => ruleHome(rule),
    category: (catId, page) => ruleCategory(rule, catId, page),
    rank: (rankKey) => ruleRank(rule, rankKey),
    search: (kw) => ruleSearch(rule, kw),
    detail: (url) => ruleDetail(rule, url),
    catalog: (url) => ruleCatalog(rule, url),
    chapter: (url) => ruleChapter(rule, url),
  }
}

function httpDateToBeijing(gmt) {
  const t = Date.parse(gmt || '')
  if (!Number.isFinite(t)) return ''
  const d = new Date(t + 8 * 3600 * 1000)
  const p = (n) => String(n).padStart(2, '0')
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes())
}

function displayUpdate(detail) {
  const upd = String(detail.update || '').trim()
  if (upd && /(前|刚刚|昨天|今天|小时|分钟|秒)/.test(upd) && detail.lastModified) {
    const bj = httpDateToBeijing(detail.lastModified)
    if (bj) return bj
  }
  return upd || '未知'
}

// ───────────────────────── favorites + local cover cache ─────────────────────────

/**
 * Add/update a favorite record. `localRelPath` marks a pulled local TXT that this favorite merges into on the shelf
 * (the shelf only shows the local entry while that TXT is visible; otherwise the favorite shows as a network entry).
 */
export function addFavoriteRecord(s, data) {
  const url = String(data.url || '')
  const sourceId = String(data.sourceId || 'wcshuba')
  if (!url || !data.title) return null
  let f = s.favorites.find((x) => x.sourceId === sourceId && x.url === url)
  if (!f) {
    f = {
      sourceId, url, id: String(data.id || ''), title: String(data.title), author: String(data.author || ''),
      intro: String(data.intro || ''), category: String(data.category || ''), status: String(data.status || ''),
      cover: String(data.cover || ''), addedAt: Date.now(), localRelPath: '',
      pulling: !!data.pulling, pullMode: String(data.pullMode || ''), pullingSince: Number(data.pullingSince) || 0,
      aiSessionIds: [],
    }
    s.favorites.push(f)
  } else {
    if (data.title) f.title = String(data.title)
    if (data.author) f.author = String(data.author)
    if (data.intro) f.intro = String(data.intro)
    if (data.category) f.category = String(data.category)
    if (data.status) f.status = String(data.status)
    if (data.cover) f.cover = String(data.cover)
    if (data.id && !f.id) f.id = String(data.id)
  }
  if (data.localRelPath) f.localRelPath = String(data.localRelPath)
  if (data.pulling !== undefined) f.pulling = !!data.pulling
  if (data.pullMode !== undefined) f.pullMode = String(data.pullMode || '')
  if (data.pullingSince !== undefined) f.pullingSince = Number(data.pullingSince) || 0
  if (data.aiSessionId && !Array.isArray(f.aiSessionIds)) f.aiSessionIds = []
  if (data.aiSessionId && !f.aiSessionIds.includes(String(data.aiSessionId))) f.aiSessionIds.push(String(data.aiSessionId))
  return f
}

const COVER_EXT_BY_MIME = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
  'image/gif': 'gif', 'image/avif': 'avif', 'image/bmp': 'bmp',
}
const COVER_EXTS = ['webp', 'jpg', 'jpeg', 'png', 'gif', 'avif', 'bmp']

/**
 * Download a network cover into <library>/image/<base>.<ext> (replacing other extensions of the same base).
 * Returns the saved file name, or '' when there is no cover / the download fails (the pull itself still succeeds).
 */
export async function saveLocalCover(libraryPath, baseName, coverUrl, referer) {
  if (!coverUrl || !/^https?:\/\//i.test(String(coverUrl))) return ''
  try {
    const res = await fetchBuffer(String(coverUrl), { timeoutMs: 20000, retries: 1, headers: referer ? { referer } : {} })
    const ct = String(res.contentType || '').split(';')[0].trim().toLowerCase()
    let ext = COVER_EXT_BY_MIME[ct] || ''
    if (!ext) {
      const m = /\.([a-z0-9]{3,4})(?:[?#]|$)/i.exec(String(coverUrl))
      const e = m ? m[1].toLowerCase() : ''
      ext = COVER_EXTS.includes(e) ? e : ''
    }
    if (!ext) ext = 'jpg'
    const buf = res.buffer
    if (!buf || !buf.length || buf.length > 8 * 1024 * 1024) return ''
    const dir = coverDir(libraryPath)
    fs.mkdirSync(dir, { recursive: true })
    const clean = safeFileName(baseName)
    // remove other cached covers with the same base name so only one cover per book remains
    try {
      for (const name of fs.readdirSync(dir)) {
        const e = path.extname(name).slice(1).toLowerCase()
        if (!COVER_EXTS.includes(e)) continue
        if (name.slice(0, name.length - e.length - 1).toLowerCase() !== clean.toLowerCase()) continue
        try { fs.unlinkSync(path.join(dir, name)) } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
    const target = path.join(dir, clean + '.' + ext)
    fs.writeFileSync(target, buf)
    return path.basename(target)
  } catch {
    return ''
  }
}

// ───────────────────────── AI task sessions ─────────────────────────

async function createTaskSession(ctx, promptText) {
  const sc = (() => { try { return ctx.get('sessionController') } catch { return undefined } })()
  if (!sc || typeof sc.create !== 'function' || typeof sc.prompt !== 'function') {
    throw new Error('会话服务不可用：无法创建任务会话')
  }
  const created = await sc.create({})
  const sessionId = created && created.sessionId
  if (!sessionId) throw new Error('创建任务会话失败')
  const requestId = 'novelpull-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
  await sc.prompt({
    requestId, sessionId, mode: 'queue',
    content: [{ type: 'text', text: promptText }],
    clientTimeZone: 'Asia/Shanghai',
  }, new AbortController().signal)
  return sessionId
}

/** Ask the session service to cancel the active agent turn of each given task session (best effort). */
async function stopAiTaskSession(ctx, sessionIds) {
  const sc = (() => { try { return ctx.get('sessionController') } catch { return undefined } })()
  const out = []
  for (const sid of (sessionIds || [])) {
    if (!sid) continue
    try {
      if (sc && typeof sc.cancel === 'function') {
        const r = await sc.cancel({ sessionId: sid })
        out.push({ sessionId: sid, stopped: true, accepted: !!(r && r.accepted) })
      } else {
        out.push({ sessionId: sid, stopped: false, error: '会话服务不支持取消' })
      }
    } catch (e) {
      out.push({ sessionId: sid, stopped: false, error: String(e && e.message || e) })
    }
  }
  return out
}

/**
 * Stop pulling a book and clean up after it: cancel auto job(s), try cancelling AI task sessions, remove its favorite
 * record(s), delete cached cover image(s), and (for an AI pull) hide the predicted TXT so a late AI write never shows up.
 */
async function cancelPullingFor(ctx, opts) {
  const o = opts || {}
  const sourceId = String(o.sourceId || '')
  const url = String(o.url || '')
  const rel = String(o.relPath || '')
  const state = loadState()
  const lib = state.libraryPath || ''
  const matchFav = (f) => {
    if (url && f.url === url && (!sourceId || f.sourceId === sourceId)) return true
    if (rel && f.localRelPath === rel) return true
    return false
  }
  const favs = state.favorites.filter(matchFav)
  const baseNames = new Set()
  const aiSessions = new Set()
  if (o.title) baseNames.add(String(o.title))
  if (o.baseName) baseNames.add(String(o.baseName))
  for (const f of favs) {
    if (f.localRelPath) baseNames.add(String(f.localRelPath).replace(/\.txt$/i, ''))
    if (f.title) baseNames.add(String(f.title))
    for (const sid of (f.aiSessionIds || [])) if (sid) aiSessions.add(String(sid))
  }
  const cancelledJobs = []
  for (const j of jobs.values()) {
    const match = (url && j.bookUrl === url && (!sourceId || j.sourceId === sourceId)) || (rel && j.localRelPath === rel)
    if (!match) continue
    if (j.localRelPath) baseNames.add(String(j.localRelPath).replace(/\.txt$/i, ''))
    if (j.title) baseNames.add(String(j.title))
    if (j.status === 'running' || j.status === 'queued') {
      j.cancelRequested = true
      j.cancelled = true
      j.status = 'cancelled'
      j.phase = 'cancelled'
      j.error = '已取消拉取'
      j.updatedAt = Date.now()
      j.finishedAt = Date.now()
      cancelledJobs.push(j.jobId)
    }
  }
  // An AI pull that is removed from the shelf hides its predicted TXT; pulling again un-hides it.
  const aiHiddenRels = []
  for (const f of favs) {
    if (f.pullMode === 'ai' && f.localRelPath) aiHiddenRels.push(String(f.localRelPath))
  }
  let favoritesRemoved = 0
  try {
    updateState((s) => {
      const before = s.favorites.length
      s.favorites = s.favorites.filter((f) => !matchFav(f))
      favoritesRemoved = before - s.favorites.length
      for (const r of aiHiddenRels) if (!s.ignored.includes(r)) s.ignored.push(r)
      return s
    })
  } catch { /* ignore */ }
  const deletedCovers = []
  if (lib) {
    for (const base of baseNames) {
      try { for (const n of deleteLocalCovers(lib, base)) deletedCovers.push(n) } catch { /* ignore */ }
    }
  }
  const aiSessionsStopped = await stopAiTaskSession(ctx, [...aiSessions])
  // Wait briefly for in-flight cover downloads of cancelled auto jobs, then delete anything they wrote later.
  for (const id of cancelledJobs) {
    const j = jobs.get(id)
    if (!j || !j.coverTask) continue
    try { await Promise.race([Promise.resolve(j.coverTask).catch(() => ''), new Promise((r) => setTimeout(r, 2500))]) } catch { /* ignore */ }
    if (lib) {
      for (const base of baseNames) { try { deleteLocalCovers(lib, base) } catch { /* ignore */ } }
    }
  }
  return { favoritesRemoved, cancelledJobs, aiSessionsStopped, deletedCovers, aiHiddenRels }
}

function ruleSummaryForPrompt(rule) {
  try { return JSON.stringify(rule) } catch { return '（规则无法序列化）' }
}

function aiPullPrompt(src, detail, bookUrl, libraryPath, extra) {
  const lines = [
    '请使用技能 `lxq-novelpull-ai-pull`（大肥鱼的小说库 · AI 拉取）完成这次整本小说拉取任务。',
    '',
    '任务信息：',
    '- 书名：' + (detail.title || extra.title || '未知'),
    '- 作者：' + (detail.author || '未知'),
    '- 来源站点：' + src.name,
    '- 书籍页面：' + bookUrl,
    '- 目标书库文件夹（TXT 保存位置）：' + libraryPath,
    '- 最终文件：' + path.join(libraryPath, safeFileName(detail.title || extra.title || '未命名') + '.txt'),
    '- 封面缓存：若本书有网络封面，请把封面图保存到：' + path.join(libraryPath, 'image', safeFileName(detail.title || extra.title || '未命名') + '.<扩展名>') + '（按图片实际类型用 .webp/.jpg/.png；同名只留一个扩展名）。',
    '',
  ]
  if (src.kind === 'wcshuba') {
    lines.push('站点说明：无错书吧（wcshuba.com），目录与正文由页面内联脚本解密。请优先按已有技能 `lxq-novel-txt-pull` 的 wcshuba 流程抓取整本，再按 `lxq-novelpull-ai-pull` 的规范 TXT 格式生成并保存到目标书库文件夹。')
  } else {
    lines.push('站点说明：自定义书源。书源规则 JSON：')
    lines.push(ruleSummaryForPrompt(src.rule))
  }
  lines.push('', '要求：只把最终的 `<书名>.txt` 写入目标书库文件夹（同名可覆盖），并把封面（如有）存入该文件夹下的 `image` 子文件夹；不改插件状态与其他书籍。完成后报告文件路径、章节数、字数、是否完本、剔除的公告与源站瑕疵。')
  return lines.join('\n')
}

function aiSourcePrompt(name, siteUrl, pendingFile, pendingToken, opts) {
  const o = opts || {}
  const lines = [
    '请使用技能 `lxq-novelpull-source-analyze`（大肥鱼的小说库 · 书源规则分析）分析一个小说站点并生成书源规则。',
    '',
    '- 站点名称：' + (name || '（未填写）'),
    '- 站点网址：' + siteUrl,
    '- 规则文件必须写入：`' + pendingFile + '`（UTF-8、无 BOM 的纯 JSON）',
    '',
  ]
  if (o.existingRule && typeof o.existingRule === 'object') {
    lines.push('这是用户要求完善的现有规则（可能来自自动探测，可能不完整或部分选择器失效）：')
    lines.push('```json')
    lines.push(JSON.stringify(o.existingRule, null, 2))
    lines.push('```')
    lines.push('')
    lines.push('请在真实页面上逐项验证现有规则，并在此基础上生成一份更完整、可靠的新规则（格式与能力参考内置书源「无错书吧」）：')
    lines.push('- 保留经过验证、确实正确的部分；修正失效或抓不到内容的选择器。')
    lines.push('- 内置「无错书吧」具备的能力：书城首页（推荐/分类/排行/最新入库）、搜索书名与作者、书籍详情（书名/作者/简介/分类/状态/封面/最新章节）、完整章节目录、章节正文。自定义书源规则应尽量提供同等能力，按下面的字段格式填写。')
    lines.push('- 补全缺失或为空的字段：search.url（搜索）、categories（分类）、ranks（排行）、list（title/link/cover/author/intro/category/status/nextPage）、detail（title/cover/author/intro/status/category/catalogLink）、catalog（item/title/link/nextPage）、chapter（title/content）。')
    lines.push('- 重点确认：列表卡片、详情页、目录、正文四类页面都能正确解析；封面用 cover 字段；列表/目录有分页时填写 nextPage。')
    lines.push('- 站点确实没有的功能（例如没有搜索、没有分页、没有封面）保持为空/null，并在最终答复里说明，不要编造选择器。')
    lines.push('')
    lines.push('把完善后的完整规则写入上面的规则文件（覆盖原有内容）。完成后简述验证结果与仍无法补全的字段。')
  } else {
    lines.push('请按技能里的 DSL 观察站点（首页/搜索/分类/排行/详情/目录/正文）并生成规则，写入上面的 pending 文件；写入后插件会自动读取并让用户预览确认。不要修改其他文件。若站点结构不支持（JS 渲染、正文加密、验证码等），把 {"unsupported":true,"reason":"..."} 写入该文件并说明原因。')
    lines.push('格式与能力参考内置书源「无错书吧」：书城首页（推荐/分类/排行/最新入库）、搜索书名与作者、书籍详情（书名/作者/简介/分类/状态/封面/最新章节）、完整章节目录、章节正文。生成的规则要尽量完整：search.url（搜索）、categories（分类）、ranks（排行）、list（含 cover/author/intro/category/status/nextPage）、detail（含 cover/author/intro/catalogLink）、catalog（含 nextPage）、chapter 都要尝试填写；站点确实没有的留空并在答复中说明。')
  }
  return lines.join('\n')
}

// ───────────────────────── auto pull job ─────────────────────────

async function runAutoPull(ctx, src, bookUrl, libraryPath, job) {
  const ensureLive = () => {
    if (job.cancelRequested || job.cancelled) {
      const err = new Error('已取消拉取')
      err.cancelled = true
      throw err
    }
  }
  try {
    job.status = 'running'
    job.phase = 'detail'
    job.updatedAt = Date.now()
    ensureLive()
    const a = adapter(src)
    const detail = await a.detail(bookUrl)
    ensureLive()
    job.title = detail.title || ''
    const fileName0 = safeFileName(detail.title || job.title || '未命名') + '.txt'
    job.localRelPath = fileName0
    // Cover download normally starts in pullStart the moment the user clicks pull; fall back here if it was not started.
    if (!job.coverTask) {
      let ref0 = ''
      try { ref0 = new URL(bookUrl).origin + '/' } catch { ref0 = '' }
      job.coverTask = saveLocalCover(libraryPath, fileName0.replace(/\.txt$/i, ''), detail.cover || '', ref0)
    }
    job.phase = 'catalog'
    job.updatedAt = Date.now()
    ensureLive()
    const catalog = await a.catalog(bookUrl)
    ensureLive()
    job.total = catalog.length
    const kept = catalog.filter((c) => isStoryChapterTitle(c.title))
    if (!kept.length) throw new Error('目录中没有可识别的正文章节')
    job.kept = kept.length
    job.skipped = catalog.length - kept.length
    job.phase = 'crawling'
    job.current = 0
    job.updatedAt = Date.now()
    const chapters = []
    for (let i = 0; i < kept.length; i++) {
      ensureLive()
      let lastErr = null, got = null
      for (let attempt = 0; attempt < 4 && !got; attempt++) {
        ensureLive()
        try {
          const raw = await a.chapter(kept[i].url)
          const paras = (raw.paragraphs || []).filter(Boolean)
          if (!paras.length) throw new Error('正文为空')
          got = { title: raw.title || kept[i].title, paragraphs: paras }
        } catch (e) {
          lastErr = e
          if (attempt < 3) await sleep(2500 * (attempt + 1))
        }
      }
      if (!got) throw new Error('第 ' + (i + 1) + ' 章抓取失败（' + kept[i].title + '）：' + (lastErr && lastErr.message || '未知错误'))
      chapters.push(got)
      job.current = i + 1
      job.currentTitle = kept[i].title
      job.updatedAt = Date.now()
      // Gentle pacing: wcshuba starts answering HTTP 429 after a burst; ~1.5-2.4s between chapters is safe.
      if (i < kept.length - 1) ensureLive()
      await sleep(1500 + Math.floor(Math.random() * 900))
      ensureLive()
    }
    job.phase = 'writing'
    job.updatedAt = Date.now()
    ensureLive()
    const latest = detail.latestChapter || (catalog.length ? catalog[catalog.length - 1].title : '')
    const built = buildPulledTxt({
      title: detail.title || job.title || '未命名',
      author: detail.author || '',
      category: detail.category || '',
      status: detail.status || '',
      update: displayUpdate(detail),
      latestChapter: latest,
      sourceUrl: detail.catalogUrl || bookUrl,
      intro: detail.intro || '',
      chapters,
    })
    const fileName = fileName0
    const dir = path.resolve(String(libraryPath))
    const target = path.resolve(dir, fileName)
    if (path.dirname(target) !== dir) throw new Error('文件名不合法')
    const tmp = target + '.tmp-' + job.jobId
    ensureLive()
    job.targetExisted = fs.existsSync(target)
    fs.writeFileSync(tmp, built.buffer)
    try { fs.renameSync(tmp, target) } catch (e) {
      try { fs.unlinkSync(target) } catch { /* ignore */ }
      fs.renameSync(tmp, target)
    }
    job.wroteTarget = true
    ensureLive()
    // Cache the network cover into <library>/image/<书名>.<ext> (best effort; failure leaves the vertical title cover).
    job.phase = 'cover'
    job.updatedAt = Date.now()
    let savedCover = ''
    try { if (job.coverTask) savedCover = await job.coverTask } catch { savedCover = '' }
    if (!savedCover && detail.cover) {
      try {
        let rf = ''
        try { rf = new URL(bookUrl).origin + '/' } catch { rf = '' }
        savedCover = await saveLocalCover(libraryPath, fileName.replace(/\.txt$/i, ''), detail.cover, rf)
      } catch { savedCover = '' }
    }
    // Unhide the file if needed, and auto-favorite the network book merged into this local TXT entry.
    ensureLive()
    try {
      updateState((s) => {
        if (Array.isArray(s.ignored) && s.ignored.includes(fileName)) s.ignored = s.ignored.filter((x) => x !== fileName)
        addFavoriteRecord(s, {
          sourceId: src.sourceId, url: detail.url || bookUrl, id: detail.id || '',
          title: detail.title || job.title || fileName.replace(/\.txt$/i, ''),
          author: detail.author || '', intro: detail.intro || '', category: detail.category || '', status: detail.status || '',
          cover: detail.cover || '', localRelPath: fileName, pulling: false, pullMode: '', pullingSince: 0,
        })
        return s
      })
    } catch { /* ignore */ }
    job.result = {
      fileName, title: detail.title || job.title, chapters: built.chapterCount,
      skipped: job.skipped, bytes: built.buffer.length, author: detail.author || '',
      path: target, cover: savedCover, coverRef: savedCover ? ('local:' + savedCover) : '',
    }
    ensureLive()
    job.status = 'done'
    job.phase = 'done'
    job.updatedAt = Date.now()
    job.finishedAt = Date.now()
  } catch (e) {
    const wasCancelled = !!(job.cancelRequested || job.cancelled || (e && e.cancelled))
    if (wasCancelled) {
      job.status = 'cancelled'
      job.error = '已取消拉取'
    } else {
      job.status = 'error'
      job.error = String(e && e.message || e)
    }
    job.phase = job.status
    job.updatedAt = Date.now()
    job.finishedAt = Date.now()
    if (wasCancelled) {
      // Clean up anything this job already wrote (partial temp file, TXT, cached cover) once background work settles.
      try {
        if (job.localRelPath) {
          const target = path.resolve(String(libraryPath), job.localRelPath)
          try { fs.unlinkSync(target + '.tmp-' + job.jobId) } catch { /* ignore */ }
          if (job.wroteTarget && !job.targetExisted) { try { fs.unlinkSync(target) } catch { /* ignore */ } }
        }
      } catch { /* ignore */ }
      try { if (job.coverTask) await job.coverTask } catch { /* ignore */ }
      try {
        const bases = new Set()
        if (job.localRelPath) bases.add(String(job.localRelPath).replace(/\.txt$/i, ''))
        if (job.title) bases.add(String(job.title))
        for (const base of bases) deleteLocalCovers(libraryPath, base)
      } catch { /* ignore */ }
      // In case the favorite was re-created right as the job finished, make sure the removal sticks.
      try {
        updateState((s) => {
          s.favorites = s.favorites.filter((f) => !(f.sourceId === src.sourceId && f.url === bookUrl))
          return s
        })
      } catch { /* ignore */ }
      return
    }
    try {
      updateState((s) => {
        const f = s.favorites.find((x) => x.sourceId === src.sourceId && x.url === bookUrl)
        if (f && f.pullMode === 'auto') f.pulling = false
        return s
      })
    } catch { /* ignore */ }
  }
}

// ───────────────────────── rule validation ─────────────────────────

function validateRule(rule) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return '规则不是 JSON 对象'
  if (rule.unsupported === true) return String(rule.reason || '该站点暂不支持')
  if (typeof rule.name !== 'string' || !rule.name.trim()) return '缺少 name'
  try { const u = new URL(String(rule.baseUrl || '')); if (!/^https?:$/.test(u.protocol)) return 'baseUrl 必须是 http/https' } catch { return 'baseUrl 不是合法网址' }
  const list = rule.list || {}
  if (!list.item || !list.title || !list.link) return 'list 需要 item / title / link'
  const cat = rule.catalog || {}
  if (!cat.item) return 'catalog 需要 item'
  const ch = rule.chapter || {}
  if (!ch.content) return 'chapter 需要 content'
  if (rule.search && (!rule.search.url || !String(rule.search.url).includes('{{keyword}}'))) return 'search.url 需要包含 {{keyword}}'
  return ''
}

function normalizeRule(rule, fallbackName) {
  const baseUrl = new URL(String(rule.baseUrl)).origin
  const out = {
    name: String(rule.name || fallbackName || new URL(baseUrl).hostname).trim().slice(0, 40),
    baseUrl,
    search: rule.search && rule.search.url ? { url: String(rule.search.url) } : null,
    categories: Array.isArray(rule.categories) ? rule.categories.filter((c) => c && c.name && c.url).slice(0, 12).map((c) => ({ name: String(c.name), url: String(c.url), ...(c.pageUrl ? { pageUrl: String(c.pageUrl) } : {}) })) : [],
    ranks: Array.isArray(rule.ranks) ? rule.ranks.filter((c) => c && c.name && c.url).slice(0, 10).map((c) => ({ name: String(c.name), url: String(c.url) })) : [],
    list: {
      item: String(rule.list.item), title: String(rule.list.title || ''), link: String(rule.list.link || '@href'),
      author: String(rule.list.author || ''), intro: String(rule.list.intro || ''),
      category: String(rule.list.category || ''), status: String(rule.list.status || ''),
      cover: String(rule.list.cover || ''),
      nextPage: String(rule.list.nextPage || ''),
    },
    detail: {
      title: String((rule.detail && rule.detail.title) || 'h1'),
      author: String((rule.detail && rule.detail.author) || ''),
      intro: String((rule.detail && rule.detail.intro) || ''),
      status: String((rule.detail && rule.detail.status) || ''),
      category: String((rule.detail && rule.detail.category) || ''),
      catalogLink: String((rule.detail && rule.detail.catalogLink) || ''),
      cover: String((rule.detail && rule.detail.cover) || ''),
    },
    catalog: {
      item: String(rule.catalog.item), title: rule.catalog.title === undefined ? '' : String(rule.catalog.title),
      link: String(rule.catalog.link || '@href'), nextPage: String(rule.catalog.nextPage || ''),
    },
    chapter: { title: String((rule.chapter && rule.chapter.title) || 'h1'), content: String(rule.chapter.content) },
  }
  return out
}

// ───────────────────────── AI 规则自动导入书源 ─────────────────────────

const SOURCE_IMPORT_TIMEOUT_MS = 30 * 60 * 1000
const SOURCE_IMPORT_INTERVAL_MS = 2000
const sourceImportTimers = new Map()
const sourceImportBadSince = new Map()

function sourceImportTerminal(status) {
  return status === 'imported' || status === 'invalid' || status === 'unsupported' || status === 'expired'
}

function markSourcePending(token, patch) {
  try {
    updateState((s) => {
      const p = s.pending.find((x) => x.token === token)
      if (p && p.status !== 'imported') Object.assign(p, patch)
      return s
    })
  } catch { /* ignore */ }
}

/**
 * Try to import the rule that the AI wrote for a pending source task.
 * A complete, valid rule is imported right away: a new source is created and activated; an edit task updates the
 * existing source in place. Returns { status: 'waiting'|'imported'|'invalid'|'unsupported'|'expired'|'missing', ... }.
 */
export function tryImportSourceTask(token) {
  const tk = String(token || '')
  const state = loadState()
  const item = state.pending.find((p) => p.token === tk)
  if (!item) return { status: 'missing', error: '待确认任务不存在或已过期' }
  if (item.status === 'imported') return { status: 'imported', sourceId: item.sourceId || '', name: item.name || '', updated: !!item.updated }
  if (item.status === 'invalid' || item.status === 'unsupported' || item.status === 'expired') {
    return { status: item.status, error: item.error || '', reason: item.error || '' }
  }
  const age = Date.now() - (Number(item.createdAt) || 0)
  if (age > SOURCE_IMPORT_TIMEOUT_MS) {
    const error = 'AI 分析超时（超过 30 分钟未生成有效规则）'
    markSourcePending(tk, { status: 'expired', error })
    return { status: 'expired', error }
  }
  let raw = ''
  try { if (fs.existsSync(item.file)) raw = fs.readFileSync(item.file, 'utf8').replace(/^\ufeff/, '') } catch { raw = '' }
  if (!raw.trim()) return { status: 'waiting' }
  let rule
  try { rule = JSON.parse(raw) } catch (e) {
    // The AI may still be writing the file: wait a few seconds of stable invalid content before rejecting it.
    const bad = sourceImportBadSince.get(tk)
    if (!bad || bad.raw !== raw) { sourceImportBadSince.set(tk, { raw, since: Date.now() }); return { status: 'waiting' } }
    if (Date.now() - bad.since < 4000) return { status: 'waiting' }
    const error = '规则文件不是合法 JSON'
    markSourcePending(tk, { status: 'invalid', error })
    return { status: 'invalid', error }
  }
  sourceImportBadSince.delete(tk)
  if (rule && rule.unsupported === true) {
    const reason = String(rule.reason || '该站点暂不支持自动规则')
    markSourcePending(tk, { status: 'unsupported', error: reason })
    return { status: 'unsupported', error: reason, reason }
  }
  const verr = validateRule(rule)
  if (verr) {
    const error = '规则不合法：' + verr
    markSourcePending(tk, { status: 'invalid', error })
    return { status: 'invalid', error }
  }
  const normalized = normalizeRule(rule, item.name)
  if (String(item.name || '').trim()) normalized.name = String(item.name).trim().slice(0, 40)
  let result = null
  updateState((s) => {
    const p = s.pending.find((x) => x.token === tk)
    if (p && p.status === 'imported') { result = { status: 'imported', sourceId: p.sourceId || '', name: p.name || '', updated: !!p.updated }; return s }
    const target = p && p.sourceId ? s.sources.find((x) => x.id === p.sourceId) : null
    let updated = false
    let saved
    if (target) {
      target.name = normalized.name
      target.url = String(item.url || normalized.baseUrl || target.url || '').trim() || normalized.baseUrl
      target.rule = normalized
      target.updatedAt = Date.now()
      updated = true
      saved = target
    } else {
      const id = newId('custom')
      saved = { id, name: normalized.name, url: String(item.url || normalized.baseUrl).trim() || normalized.baseUrl, rule: normalized, createdAt: new Date().toISOString() }
      s.sources.push(saved)
      s.activeSourceId = id
    }
    if (p) { p.status = 'imported'; p.sourceId = saved.id; p.name = saved.name; p.updated = updated; p.finishedAt = Date.now(); delete p.error }
    result = { status: 'imported', sourceId: saved.id, name: saved.name, updated }
    return s
  })
  return result || { status: 'waiting' }
}

function ensureSourceImportWatch(token) {
  const tk = String(token || '')
  if (!tk || sourceImportTimers.has(tk)) return
  const timer = setInterval(() => {
    let res = null
    try { res = tryImportSourceTask(tk) } catch (e) { res = null }
    if (res && res.status && res.status !== 'waiting') {
      clearInterval(timer)
      sourceImportTimers.delete(tk)
      sourceImportBadSince.delete(tk)
    }
  }, SOURCE_IMPORT_INTERVAL_MS)
  try { if (timer && typeof timer.unref === 'function') timer.unref() } catch { /* ignore */ }
  sourceImportTimers.set(tk, timer)
}

/** On plugin load: import AI-written rule files that are already complete (e.g. written while the plugin was idle). */
function resumeSourceImports() {
  try {
    const st = loadState()
    for (const p of st.pending || []) {
      if (!p || !p.file) continue
      if (p.status && sourceImportTerminal(p.status)) continue
      let raw = ''
      try { if (fs.existsSync(p.file)) raw = fs.readFileSync(p.file, 'utf8').replace(/^\ufeff/, '').trim() } catch { raw = '' }
      if (!raw) continue
      let res = null
      try { res = tryImportSourceTask(p.token) } catch (e) { res = null }
      if (res && res.status === 'waiting') ensureSourceImportWatch(p.token)
    }
  } catch { /* ignore */ }
}

// ───────────────────────── route handlers ─────────────────────────

function makeHandlers(ctx) {
  return {
    async state() {
      return publicState(loadState())
    },

    async bookstore(body) {
      const state = loadState()
      const src = getSourceDef(state, body.sourceId)
      const data = await adapter(src).home()
      return { ok: true, ...data, sourceId: src.sourceId, siteName: data.siteName || src.name }
    },

    async category(body) {
      const state = loadState()
      const src = getSourceDef(state, body.sourceId)
      const data = await adapter(src).category(body.catId, body.page || 1)
      return { ok: true, ...data, sourceId: src.sourceId }
    },

    async rank(body) {
      const state = loadState()
      const src = getSourceDef(state, body.sourceId)
      const data = await adapter(src).rank(body.rankKey || body.key || 'allvisit')
      return { ok: true, ...data, sourceId: src.sourceId }
    },

    async search(body) {
      const state = loadState()
      const src = getSourceDef(state, body.sourceId)
      const data = await adapter(src).search(body.keyword)
      return { ok: true, ...data, sourceId: src.sourceId }
    },

    async detail(body) {
      const state = loadState()
      const src = getSourceDef(state, body.sourceId)
      const data = await adapter(src).detail(body.url)
      return { ok: true, ...data, sourceId: src.sourceId }
    },

    async catalog(body) {
      const state = loadState()
      const src = getSourceDef(state, body.sourceId)
      const chapters = await adapter(src).catalog(body.url)
      return { ok: true, sourceId: src.sourceId, chapters }
    },

    async chapter(body) {
      const state = loadState()
      const src = getSourceDef(state, body.sourceId)
      const data = await adapter(src).chapter(body.url)
      return { ok: true, ...data, sourceId: src.sourceId }
    },

    async sourceProbe(body) {
      const rule = await probeSource(body.name, body.url)
      return { ok: true, rule }
    },

    async sourceSave(body) {
      const rule = body.rule
      const err = validateRule(rule)
      if (err) return { ok: false, error: '规则不合法：' + err }
      const normalized = normalizeRule(rule, body.name)
      if (String(body.name || '').trim()) normalized.name = String(body.name).trim().slice(0, 40)
      const editId = String(body.id || '').trim()
      if (editId) {
        if (editId === 'wcshuba') return { ok: false, error: '内置书源不可编辑' }
        const st0 = loadState()
        if (!st0.sources.some((x) => x.id === editId)) return { ok: false, error: '书源不存在' }
        let saved = null
        updateState((s) => {
          const cur = s.sources.find((x) => x.id === editId)
          if (!cur) return s
          cur.name = normalized.name
          cur.url = String(body.url || normalized.baseUrl || cur.url || '').trim() || normalized.baseUrl
          cur.rule = normalized
          cur.updatedAt = Date.now()
          saved = cur
          return s
        })
        return { ok: true, source: saved, updated: true, activeSourceId: loadState().activeSourceId }
      }
      const id = newId('custom')
      const saved = {
        id, name: normalized.name, url: String(body.url || normalized.baseUrl), rule: normalized,
        createdAt: new Date().toISOString(),
      }
      updateState((s) => {
        s.sources.push(saved)
        s.activeSourceId = id
        return s
      })
      return { ok: true, source: saved, activeSourceId: id }
    },

    async sourceDelete(body) {
      const id = String(body.id || '')
      if (!id || id === 'wcshuba') return { ok: false, error: '内置书源不可删除' }
      updateState((s) => {
        s.sources = s.sources.filter((x) => x.id !== id)
        if (s.activeSourceId === id) s.activeSourceId = 'wcshuba'
        s.favorites = s.favorites.filter((f) => f.sourceId !== id)
        return s
      })
      return publicState(loadState())
    },

    async sourceActivate(body) {
      const id = String(body.sourceId || '')
      const state = loadState()
      if (id !== 'wcshuba' && !state.sources.some((s) => s.id === id)) return { ok: false, error: '书源不存在' }
      updateState((s) => { s.activeSourceId = id; return s })
      return publicState(loadState())
    },

    async sourceAi(body) {
      const state0 = loadState()
      const sourceId = String(body.sourceId || '').trim()
      let editSrc = null
      if (sourceId) {
        editSrc = state0.sources.find((x) => x.id === sourceId) || null
        if (!editSrc) return { ok: false, error: '要编辑的书源不存在' }
      }
      const name = String(body.name || (editSrc && editSrc.name) || '').trim().slice(0, 40)
      let siteUrl = String(body.url || (editSrc && (editSrc.url || (editSrc.rule && editSrc.rule.baseUrl))) || '').trim()
      if (!siteUrl) return { ok: false, error: '请填写站点网址' }
      if (!/^https?:\/\//i.test(siteUrl)) siteUrl = 'https://' + siteUrl
      try { const u = new URL(siteUrl); if (!/^https?:$/.test(u.protocol)) throw new Error('bad') } catch { return { ok: false, error: '站点网址不合法' } }
      let existingRule = null
      if (body.existingRule && typeof body.existingRule === 'object' && !Array.isArray(body.existingRule)) {
        try { existingRule = JSON.parse(JSON.stringify(body.existingRule)) } catch { existingRule = null }
      }
      if (!existingRule && editSrc && editSrc.rule) existingRule = JSON.parse(JSON.stringify(editSrc.rule))
      const token = newToken()
      const file = path.join(pendingDir(), 'source-' + token + '.json')
      updateState((s) => {
        s.pending = s.pending.filter((p) => !((!p.status || p.status === 'waiting') && Date.now() - (Number(p.createdAt) || 0) > SOURCE_IMPORT_TIMEOUT_MS))
        s.pending.push({ token, name, url: siteUrl, file, sourceId: editSrc ? editSrc.id : '', mode: existingRule ? 'refine' : 'new', status: 'waiting', createdAt: Date.now() })
        if (s.pending.length > 50) s.pending = s.pending.slice(-50)
        return s
      })
      const prompt = aiSourcePrompt(name, siteUrl, file, token, { existingRule })
      let sessionId
      try {
        sessionId = await createTaskSession(ctx, prompt)
      } catch (e) {
        // 会话创建失败：回滚刚写入的待确认项，避免 pending 列表堆积无效记录。
        try { updateState((s) => { s.pending = s.pending.filter((x) => x.token !== token); return s }) } catch { /* ignore */ }
        try { if (fs.existsSync(file)) fs.unlinkSync(file) } catch { /* ignore */ }
        throw e
      }
      ensureSourceImportWatch(token)
      return { ok: true, sessionId, token, pendingFile: file }
    },

    async sourcePending(body) {
      const token = String(body.token || '')
      const state = loadState()
      const item = state.pending.find((p) => p.token === token)
      if (!item) return { ok: false, error: '待确认任务不存在或已过期' }
      const res = tryImportSourceTask(token)
      if (res.status === 'imported') return { ok: true, status: 'imported', token, sourceId: res.sourceId || '', name: res.name || '', updated: !!res.updated }
      if (res.status === 'waiting') return { ok: true, status: 'waiting', token, name: item.name || '', url: item.url || '', sourceId: item.sourceId || '', mode: item.mode || 'new' }
      return { ok: true, status: res.status || 'error', token, error: res.error || res.reason || '未知错误', reason: res.reason || res.error || '' }
    },

    async favoriteToggle(body) {
      const b = body.book || body
      const sourceId = String(b.sourceId || 'wcshuba')
      const url = String(b.url || '')
      if (!url || !b.title) return { ok: false, error: '缺少书籍信息' }
      const st0 = loadState()
      const existing = st0.favorites.find((f) => f.sourceId === sourceId && f.url === url)
      const running = [...jobs.values()].some((j) => j.bookUrl === url && (j.status === 'running' || j.status === 'queued'))
      if ((existing && existing.pulling) || running) {
        // Un-favoriting a book that is being pulled stops the pull and cleans up its cache.
        const cancel = await cancelPullingFor(ctx, { sourceId, url, title: existing && existing.title || b.title })
        const st = loadState()
        return { ok: true, favorited: false, favorites: st.favorites, cancel }
      }
      let favorited = false
      updateState((s) => {
        const idx = s.favorites.findIndex((f) => f.sourceId === sourceId && f.url === url)
        if (idx >= 0) { s.favorites.splice(idx, 1); favorited = false } else {
          s.favorites.push({
            sourceId, url, title: String(b.title), author: String(b.author || ''), intro: String(b.intro || ''),
            category: String(b.category || ''), status: String(b.status || ''), cover: String(b.cover || ''),
            addedAt: Date.now(), id: String(b.id || ''),
          })
          favorited = true
        }
        return s
      })
      const st = loadState()
      return { ok: true, favorited, favorites: st.favorites }
    },

    async favoriteRename(body) {
      const sourceId = String(body.sourceId || 'wcshuba')
      const url = String(body.url || '')
      const title = String(body.title || '').trim()
      if (!title) return { ok: false, error: '书名不能为空' }
      let found = false
      updateState((s) => {
        const f = s.favorites.find((x) => x.sourceId === sourceId && x.url === url)
        if (f) { f.title = title; found = true }
        return s
      })
      if (!found) return { ok: false, error: '收藏不存在' }
      return { ok: true, favorites: loadState().favorites }
    },

    async progressSet(body) {
      const key = String(body.key || '')
      if (!key) return { ok: false, error: '缺少进度键' }
      const entry = {
        chapterIndex: Math.max(0, parseInt(body.chapterIndex, 10) || 0),
        chapterTitle: String(body.chapterTitle || ''),
        scrollRatio: Math.max(0, Math.min(1, Number(body.scrollRatio) || 0)),
        totalChapters: Math.max(0, parseInt(body.totalChapters, 10) || 0),
        updatedAt: Date.now(),
      }
      updateState((s) => { s.progress[key] = entry; return s })
      return { ok: true, progress: entry }
    },

    async settingsSave(body) {
      const inp = body.settings || {}
      let out
      updateState((s) => {
        const next = { ...s.settings }
        if (Number.isFinite(Number(inp.maskAlpha))) next.maskAlpha = Math.max(0, Math.min(1, Number(inp.maskAlpha)))
        if (Number.isFinite(Number(inp.fontScale))) next.fontScale = Math.max(0.75, Math.min(2, Number(inp.fontScale)))
        if (Number.isFinite(Number(inp.width))) next.width = Math.max(420, Math.min(1200, Math.round(Number(inp.width))))
        s.settings = next
        out = next
        return s
      })
      return { ok: true, settings: out }
    },

    async libraryScan(body) {
      let state = loadState()
      if (Object.prototype.hasOwnProperty.call(body, 'path') && typeof body.path === 'string') {
        const p = body.path.trim().replace(/^["']|["']$/g, '')
        updateState((s) => { s.libraryPath = p; return s })
        state = loadState()
      }
      const result = scanLibrary(state.libraryPath, state.ignored)
      // Reconcile pulling placeholders: a favorite stops "pulling" once its local TXT exists;
      // an auto-pull favorite whose job is no longer running (e.g. after a restart) is released too.
      let favoritesChanged = false
      try {
        const present = new Set(result.books.map((b) => b.relPath))
        const activeKeys = new Set([...jobs.values()].filter((j) => j.status === 'running' || j.status === 'queued').map((j) => j.sourceId + '|' + j.bookUrl))
        updateState((s) => {
          for (const f of s.favorites) {
            if (!f.pulling) continue
            if (f.localRelPath && present.has(f.localRelPath)) { f.pulling = false; favoritesChanged = true; continue }
            if (f.pullMode !== 'ai') {
              if (!activeKeys.has(f.sourceId + '|' + f.url)) { f.pulling = false; favoritesChanged = true }
            } else if (f.pullingSince && Date.now() - f.pullingSince > 3 * 3600 * 1000) { f.pulling = false; favoritesChanged = true }
          }
          return s
        })
      } catch { /* ignore */ }
      return { ok: true, path: result.path, exists: result.exists, books: result.books, ignored: state.ignored, favoritesChanged }
    },
    async libraryClear() {
      updateState((s) => { s.libraryPath = ''; return s })
      return { ok: true, path: '', exists: false, books: [] }
    },

    async libraryToc(body) {
      const state = loadState()
      if (!state.libraryPath) return { ok: false, error: '尚未指定书库文件夹' }
      const toc = localToc(state.libraryPath, String(body.relPath || ''))
      return { ok: true, ...toc }
    },

    async libraryChapter(body) {
      const state = loadState()
      if (!state.libraryPath) return { ok: false, error: '尚未指定书库文件夹' }
      const ch = localChapter(state.libraryPath, String(body.relPath || ''), body.index)
      return { ok: true, ...ch }
    },

    async libraryRemove(body) {
      const state = loadState()
      const rel = String(body.relPath || '')
      if (!rel) return { ok: false, error: '缺少文件路径' }
      const base = rel.split('/').pop().replace(/\.txt$/i, '')
      const running = [...jobs.values()].some((j) => j.localRelPath === rel && (j.status === 'running' || j.status === 'queued'))
      const pullingFav = state.favorites.some((f) => f.localRelPath === rel && f.pulling)
      let cancel = null
      if (running || pullingFav) cancel = await cancelPullingFor(ctx, { relPath: rel, baseName: base })
      updateState((s) => {
        if (!s.ignored.includes(rel)) s.ignored.push(rel)
        // Removing a shelf entry also drops the favorite merged into this local TXT (otherwise it would reappear as 网络).
        s.favorites = s.favorites.filter((f) => f.localRelPath !== rel)
        return s
      })
      return { ok: true, ...(cancel || {}) }
    },

    async libraryDelete(body) {
      const state = loadState()
      if (!state.libraryPath) return { ok: false, error: '尚未指定书库文件夹' }
      const rel = String(body.relPath || '')
      const base = rel.split('/').pop().replace(/\.txt$/i, '')
      const running = [...jobs.values()].some((j) => j.localRelPath === rel && (j.status === 'running' || j.status === 'queued'))
      const pullingFav = state.favorites.some((f) => f.localRelPath === rel && f.pulling)
      if (running || pullingFav) await cancelPullingFor(ctx, { relPath: rel, baseName: base })
      const r = deleteLocalBook(state.libraryPath, rel)
      updateState((s) => {
        s.ignored = s.ignored.filter((x) => x !== rel)
        delete s.progress['local:' + rel]
        s.favorites = s.favorites.filter((f) => f.localRelPath !== rel)
        return s
      })
      return { ok: true, ...r }
    },

    async libraryRename(body) {
      const state = loadState()
      if (!state.libraryPath) return { ok: false, error: '尚未指定书库文件夹' }
      const rel = String(body.relPath || '')
      const r = renameLocalBook(state.libraryPath, rel, body.newName)
      updateState((s) => {
        const oldKey = 'local:' + r.oldRel, newKey = 'local:' + r.newRel
        if (s.progress[oldKey] && oldKey !== newKey) { s.progress[newKey] = s.progress[oldKey]; delete s.progress[oldKey] }
        s.ignored = s.ignored.map((x) => x === r.oldRel ? r.newRel : x)
        s.favorites.forEach((f) => { if (f.localRelPath === r.oldRel) { f.localRelPath = r.newRel; f.title = r.title } })
        return s
      })
      return { ok: true, ...r }
    },

    async libraryReveal(body) {
      const state = loadState()
      if (!state.libraryPath) return { ok: false, error: '尚未指定书库文件夹' }
      revealLocalBook(state.libraryPath, String(body.relPath || ''))
      return { ok: true }
    },

    async pullStart(body) {
      const state = loadState()
      const src = getSourceDef(state, body.sourceId)
      const bookUrl = String(body.url || '')
      if (!bookUrl) return { ok: false, error: '缺少书籍链接' }
      const lib = state.libraryPath
      if (!lib) return { ok: false, error: '请先在“书架”页填写书库文件夹的绝对路径并保存，再拉取小说。' }
      let exists = false
      try { exists = fs.statSync(lib).isDirectory() } catch { exists = false }
      if (!exists) return { ok: false, error: '书库文件夹不存在：' + lib + '（请先在“书架”页指定一个已创建好的文件夹）' }
      let referer = ''
      try { referer = new URL(bookUrl).origin + '/' } catch { referer = '' }
      const now = Date.now()
      if (body.mode === 'ai') {
        const predictedName0 = safeFileName(String(body.title || '未命名')) + '.txt'
        // stillWanted: the favorite still exists. Removing it (shelf remove / cancel favorite) aborts the AI pull.
        const stillWanted = () => {
          try { return loadState().favorites.some((f) => f.sourceId === src.sourceId && f.url === bookUrl) } catch { return true }
        }
        const hideRel = (relName) => {
          if (!relName) return
          try { updateState((s) => { if (!s.ignored.includes(relName)) s.ignored.push(relName); return s }) } catch { /* ignore */ }
        }
        // The moment pull is clicked: favorite + pulling placeholder + start cover download.
        try {
          updateState((s) => {
            if (Array.isArray(s.ignored)) s.ignored = s.ignored.filter((x) => x !== predictedName0)
            addFavoriteRecord(s, {
              sourceId: src.sourceId, url: bookUrl, id: body.id || '', title: String(body.title || predictedName0.replace(/\.txt$/i, '')),
              author: body.author || '', intro: body.intro || '', category: body.category || '', status: body.status || '',
              cover: body.cover || '', localRelPath: predictedName0, pulling: true, pullMode: 'ai', pullingSince: now,
            })
            return s
          })
        } catch { /* ignore */ }
        if (body.cover && /^https?:\/\//i.test(String(body.cover))) saveLocalCover(lib, predictedName0.replace(/\.txt$/i, ''), body.cover, referer).catch(() => {})
        let detail = null
        try { detail = await adapter(src).detail(bookUrl) } catch (e) { detail = null }
        if (!stillWanted()) {
          hideRel(predictedName0)
          try { deleteLocalCovers(lib, predictedName0.replace(/\.txt$/i, '')) } catch { /* ignore */ }
          return { ok: false, error: '已取消拉取' }
        }
        const d = detail || {}
        const meta = {
          title: d.title || body.title || '', author: d.author || body.author || '', intro: d.intro || body.intro || '',
          category: d.category || body.category || '', status: d.status || body.status || '',
          cover: d.cover || body.cover || '', id: d.id || body.id || '', url: bookUrl,
        }
        const predictedName = safeFileName(meta.title || '未命名') + '.txt'
        // Update the favorite with full details from the detail page (same source/url key).
        try {
          updateState((s) => {
            if (Array.isArray(s.ignored)) s.ignored = s.ignored.filter((x) => x !== predictedName0 && x !== predictedName)
            addFavoriteRecord(s, {
              sourceId: src.sourceId, url: bookUrl, id: meta.id, title: meta.title || predictedName.replace(/\.txt$/i, ''),
              author: meta.author, intro: meta.intro, category: meta.category, status: meta.status, cover: meta.cover,
              localRelPath: predictedName, pulling: true, pullMode: 'ai', pullingSince: now,
            })
            return s
          })
        } catch { /* ignore */ }
        if (meta.cover && (meta.cover !== body.cover || predictedName !== predictedName0)) saveLocalCover(lib, predictedName.replace(/\.txt$/i, ''), meta.cover, referer).catch(() => {})
        const prompt = aiPullPrompt(src, meta, bookUrl, lib, { title: meta.title || '' })
        let sessionId = ''
        try {
          sessionId = await createTaskSession(ctx, prompt)
        } catch (e) {
          try {
            updateState((s) => {
              const f = s.favorites.find((x) => x.sourceId === src.sourceId && x.url === bookUrl)
              if (f && f.pullMode === 'ai') { f.pulling = false; f.pullMode = ''; f.pullingSince = 0 }
              return s
            })
          } catch { /* ignore */ }
          throw e
        }
        if (!stillWanted()) {
          await stopAiTaskSession(ctx, [sessionId])
          hideRel(predictedName0)
          hideRel(predictedName)
          try { deleteLocalCovers(lib, predictedName0.replace(/\.txt$/i, '')); deleteLocalCovers(lib, predictedName.replace(/\.txt$/i, '')) } catch { /* ignore */ }
          return { ok: false, error: '已取消拉取' }
        }
        if (sessionId) {
          try {
            updateState((s) => {
              const f = s.favorites.find((x) => x.sourceId === src.sourceId && x.url === bookUrl)
              if (f) {
                if (!Array.isArray(f.aiSessionIds)) f.aiSessionIds = []
                if (!f.aiSessionIds.includes(String(sessionId))) f.aiSessionIds.push(String(sessionId))
              }
              return s
            })
          } catch { /* ignore */ }
        }
        return { ok: true, mode: 'ai', sessionId, localRelPath: predictedName }
      }
      // auto mode: avoid launching the same book twice concurrently
      for (const j of jobs.values()) {
        if (j.status === 'running' && j.bookUrl === bookUrl && j.libraryPath === lib) return { ok: true, mode: 'auto', jobId: j.jobId }
      }
      const predictedName = safeFileName(String(body.title || '未命名')) + '.txt'
      // The moment pull is clicked: favorite the book (merged to the predicted local TXT) + start cover download.
      try {
        updateState((s) => {
          if (Array.isArray(s.ignored)) s.ignored = s.ignored.filter((x) => x !== predictedName)
          addFavoriteRecord(s, {
            sourceId: src.sourceId, url: bookUrl, id: body.id || '', title: String(body.title || predictedName.replace(/\.txt$/i, '')),
            author: body.author || '', intro: body.intro || '', category: body.category || '', status: body.status || '',
            cover: body.cover || '', localRelPath: predictedName, pulling: true, pullMode: 'auto', pullingSince: now,
          })
          return s
        })
      } catch { /* ignore */ }
      const jobId = newId('pull')
      const job = {
        jobId, status: 'queued', phase: 'queued', title: body.title || '', sourceId: src.sourceId, bookUrl,
        libraryPath: lib, localRelPath: predictedName, current: 0, total: 0, kept: 0, skipped: 0, currentTitle: '',
        createdAt: Date.now(), updatedAt: Date.now(),
      }
      if (body.cover && /^https?:\/\//i.test(String(body.cover))) {
        job.coverTask = saveLocalCover(lib, predictedName.replace(/\.txt$/i, ''), body.cover, referer)
      }
      jobs.set(jobId, job)
      runAutoPull(ctx, src, bookUrl, lib, job)
      return { ok: true, mode: 'auto', jobId, localRelPath: predictedName }
    },
    async pullStatus(body) {
      const job = jobs.get(String(body.jobId || ''))
      if (!job) return { ok: false, error: '任务不存在或已过期' }
      return {
        ok: true, jobId: job.jobId, status: job.status, phase: job.phase, title: job.title, localRelPath: job.localRelPath || '',
        current: job.current, total: job.total, kept: job.kept, skipped: job.skipped, currentTitle: job.currentTitle,
        error: job.error || '', result: job.result || null,
      }
    },

    async pullCancel(body) {
      const b = body.book || body
      const sourceId = String(b.sourceId || '')
      const url = String(b.url || '')
      const rel = String(b.relPath || '')
      if (!url && !rel) return { ok: false, error: '缺少书籍信息' }
      const cancel = await cancelPullingFor(ctx, { sourceId, url, relPath: rel, title: b.title || '' })
      return { ok: true, ...cancel }
    },

    async pullJobs() {
      return { ok: true, jobs: [...jobs.values()].map((j) => ({ jobId: j.jobId, status: j.status, phase: j.phase, title: j.title, bookUrl: j.bookUrl, sourceId: j.sourceId, localRelPath: j.localRelPath || '', current: j.current, total: j.total, kept: j.kept, skipped: j.skipped, currentTitle: j.currentTitle, error: j.error || '', result: j.result || null })) }
    },
  }
}

const ROUTE_NAMES = [
  'state', 'bookstore', 'category', 'rank', 'search', 'detail', 'catalog', 'chapter', 'cover',
  'sourceProbe', 'sourceSave', 'sourceDelete', 'sourceActivate', 'sourceAi', 'sourcePending',
  'favoriteToggle', 'favoriteRename', 'progressSet', 'settingsSave',
  'libraryScan', 'libraryClear', 'libraryToc', 'libraryChapter', 'libraryRemove', 'libraryDelete',
  'libraryRename', 'libraryReveal', 'pullStart', 'pullStatus', 'pullJobs', 'pullCancel',
]

// ───────────────────────── plugin entry ─────────────────────────

export function apply(ctx, config = {}) {
  // 插件加载时自动导入 AI 已经写好、尚未导入的规则文件（例如在对话中写好、插件尚未取回的规则）。
  try { resumeSourceImports() } catch { /* ignore */ }
  // Register the plugin-owned skills.
  ctx.inject(['skills'], (sctx) => {
    for (const def of SKILL_DEFS) {
      try {
        const md = fs.readFileSync(path.join(PLUGIN_ROOT, 'skills', def.dir, 'SKILL.md'), 'utf8')
        const content = stripFrontmatter(md)
        sctx.effect(() => sctx.get('skills').register({
          name: def.name, description: def.description, whenToUse: def.whenToUse, content,
        }), 'novelpull: skill ' + def.name)
      } catch (e) {
        try { ctx.logger?.warn?.('novelpull: cannot register skill ' + def.name + ': ' + e) } catch { /* ignore */ }
      }
    }
  })

  // Register the HTTP bridge routes.
  ctx.inject(['webServer'], (sctx) => {
    const handlers = makeHandlers(ctx)
    for (const name of ROUTE_NAMES) {
      const route = {
        kind: 'exact',
        path: BRIDGE + '/' + name,
        handler: name === 'cover' ? coverHandler : jsonHandler(handlers[name]),
      }
      sctx.effect(() => sctx.get('webServer').register(route), 'novelpull: ' + name)
    }
  })
}
