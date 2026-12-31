// Local TXT library: recursive scan of the user-chosen folder, chapter access, rename/delete/reveal.

import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { decodeTxtBuffer, parseTxtBook, chapterParagraphs, safeFileName } from './txt.js'

const fileCache = new Map() // absPath -> { mtimeMs, size, parsed, text }

export function toPosix(p) { return String(p).split(path.sep).join('/') }

function normRoot(root) {
  return path.resolve(String(root || ''))
}

export function isInside(root, abs) {
  const r = normRoot(root)
  const a = path.resolve(abs)
  const rel = path.relative(r, a)
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}

export function resolveRel(root, relPosix) {
  const abs = path.resolve(normRoot(root), String(relPosix || '').replace(/\//g, path.sep))
  if (!isInside(root, abs)) throw new Error('路径超出书库文件夹')
  return abs
}

function loadParsed(absPath) {
  const st = fs.statSync(absPath)
  const hit = fileCache.get(absPath)
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit
  const buffer = fs.readFileSync(absPath)
  const text = decodeTxtBuffer(buffer)
  const parsed = parseTxtBook(text, path.basename(absPath))
  const rec = { mtimeMs: st.mtimeMs, size: st.size, parsed, text }
  fileCache.set(absPath, rec)
  return rec
}

function invalidate(absPath) { fileCache.delete(absPath) }

const LOCAL_COVER_EXTS = ['webp', 'jpg', 'jpeg', 'png', 'gif', 'avif', 'bmp']

/** The per-library folder that holds cached / user-provided local book covers. */
export function coverDir(libraryPath) { return path.join(normRoot(libraryPath), 'image') }

/** Map lowercase base name -> { file, ext } for cover images in <library>/image (priority by extension order). */
export function listLocalCovers(libraryPath) {
  const map = new Map()
  const dir = coverDir(libraryPath)
  let names = []
  try { names = fs.readdirSync(dir) } catch { return map }
  const priority = new Map(LOCAL_COVER_EXTS.map((e, i) => [e, i]))
  for (const name of names) {
    if (!name || name.startsWith('.')) continue
    const ext = path.extname(name).slice(1).toLowerCase()
    if (!priority.has(ext)) continue
    const base = name.slice(0, name.length - ext.length - 1)
    const key = base.toLowerCase()
    const prev = map.get(key)
    if (!prev || priority.get(ext) < priority.get(prev.ext)) map.set(key, { file: name, ext })
  }
  return map
}

export function localCoverRef(libraryPath, baseName, covers) {
  const map = covers || listLocalCovers(libraryPath)
  const c = map.get(String(baseName || '').toLowerCase())
  return c ? ('local:' + c.file) : ''
}

export function findLocalCoverAbs(libraryPath, baseName) {
  const map = listLocalCovers(libraryPath)
  const c = map.get(String(baseName || '').toLowerCase())
  return c ? path.join(coverDir(libraryPath), c.file) : ''
}

/** Delete every cached cover image in <library>/image whose base name matches (case-insensitive). Returns deleted file names. */
export function deleteLocalCovers(libraryPath, baseName) {
  const dir = coverDir(libraryPath)
  const clean = String(baseName || '').trim().toLowerCase()
  const deleted = []
  if (!clean) return deleted
  let names = []
  try { names = fs.readdirSync(dir) } catch { return deleted }
  for (const name of names) {
    const ext = path.extname(name).slice(1).toLowerCase()
    if (!LOCAL_COVER_EXTS.includes(ext)) continue
    if (name.slice(0, name.length - ext.length - 1).toLowerCase() !== clean) continue
    try { fs.unlinkSync(path.join(dir, name)); deleted.push(name) } catch { /* ignore */ }
  }
  return deleted
}

function walkTxt(root, out = [], depth = 0) {
  if (depth > 12) return out
  let ents
  try { ents = fs.readdirSync(root, { withFileTypes: true }) } catch { return out }
  for (const e of ents) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue
    const full = path.join(root, e.name)
    if (e.isDirectory()) {
      // avoid symlink loops: only follow real directories
      if (e.isSymbolicLink()) continue
      walkTxt(full, out, depth + 1)
    } else if (e.isFile() && /\.txt$/i.test(e.name)) {
      out.push(full)
    }
  }
  return out
}

/**
 * Scan the library folder (recursive). Hidden files in the ignored list are skipped.
 * @returns {{ path:string, exists:boolean, books:Array<object> }}
 */
export function scanLibrary(libraryPath, ignored = []) {
  const root = libraryPath ? normRoot(libraryPath) : ''
  if (!root) return { path: '', exists: false, books: [] }
  let exists = false
  try { exists = fs.statSync(root).isDirectory() } catch { exists = false }
  if (!exists) return { path: root, exists: false, books: [] }
  const ignoredSet = new Set((ignored || []).map((x) => String(x)))
  const covers = listLocalCovers(root)
  const books = []
  for (const abs of walkTxt(root)) {
    const rel = toPosix(path.relative(root, abs))
    if (ignoredSet.has(rel)) continue
    if (books.length >= 2000) break
    try {
      const rec = loadParsed(abs)
      const st = fs.statSync(abs)
      const p = rec.parsed
      const base = path.basename(abs).replace(/\.txt$/i, '')
      books.push({
        id: 'local:' + rel, relPath: rel, title: base,
        author: p.author || '', intro: p.intro || '', chapterCount: p.chapters.length,
        chars: p.totalChars, size: st.size, mtimeMs: st.mtimeMs, coverSeed: base,
        cover: localCoverRef(root, base, covers),
      })
    } catch (e) {
      books.push({
        id: 'local:' + rel, relPath: rel, title: path.basename(abs).replace(/\.txt$/i, ''),
        author: '', intro: '', chapterCount: 0, chars: 0, size: 0, mtimeMs: 0,
        coverSeed: path.basename(abs).replace(/\.txt$/i, ''), cover: '', error: String(e && e.message || e),
      })
    }
  }
  books.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
  return { path: root, exists: true, books }
}

export function localToc(libraryPath, relPath) {
  const abs = resolveRel(libraryPath, relPath)
  const rec = loadParsed(abs)
  return {
    title: path.basename(abs).replace(/\.txt$/i, ''),
    author: rec.parsed.author || '',
    intro: rec.parsed.intro || '',
    totalChars: rec.parsed.totalChars,
    cover: localCoverRef(libraryPath, path.basename(abs).replace(/\.txt$/i, '')),
    volumes: (rec.parsed.volumes || []).map((v) => ({ index: v.index, seq: v.seq, name: v.name, title: v.displayTitle, displayTitle: v.displayTitle })),
    chapters: rec.parsed.chapters.map((c, i) => ({
      index: i, seq: c.seq, number: c.volumeSeq, volumeIndex: c.volumeIndex,
      title: c.displayTitle, rawTitle: c.rawTitle, chars: c.chars,
    })),
  }
}

export function localChapter(libraryPath, relPath, index) {
  const abs = resolveRel(libraryPath, relPath)
  const rec = loadParsed(abs)
  const idx = parseInt(index, 10)
  const ch = rec.parsed.chapters[idx]
  if (!ch) throw new Error('章节不存在')
  return {
    index: idx, total: rec.parsed.chapters.length, title: ch.displayTitle,
    paragraphs: chapterParagraphs(rec.text, ch),
    prevIndex: idx > 0 ? idx - 1 : -1, nextIndex: idx < rec.parsed.chapters.length - 1 ? idx + 1 : -1,
  }
}

/** Rename a local book file. Returns { oldRel, newRel, title }. */
export function renameLocalBook(libraryPath, relPath, newName) {
  const root = normRoot(libraryPath)
  const abs = resolveRel(root, relPath)
  if (!fs.existsSync(abs)) throw new Error('文件不存在')
  const clean = safeFileName(String(newName || '').replace(/\.txt$/i, ''))
  if (!clean) throw new Error('书名不能为空')
  const dir = path.dirname(abs)
  const target = path.join(dir, clean + '.txt')
  if (path.resolve(target) === abs) return { oldRel: toPosix(relPath), newRel: toPosix(relPath), title: clean }
  if (!isInside(root, target)) throw new Error('目标路径超出书库文件夹')
  if (fs.existsSync(target)) throw new Error('同目录下已存在同名 TXT')
  fs.renameSync(abs, target)
  invalidate(abs); invalidate(target)
  // Keep the book's cached cover in <library>/image in sync with the renamed TXT (best effort).
  try {
    const cov = findLocalCoverAbs(root, path.basename(abs).replace(/\.txt$/i, ''))
    if (cov) {
      const dstCov = path.join(coverDir(root), clean + path.extname(cov))
      if (path.resolve(dstCov) !== path.resolve(cov)) {
        if (fs.existsSync(dstCov)) fs.unlinkSync(dstCov)
        fs.renameSync(cov, dstCov)
      }
    }
  } catch { /* cover rename is best effort */ }
  return { oldRel: toPosix(relPath), newRel: toPosix(path.relative(root, target)), title: clean }
}

export function deleteLocalBook(libraryPath, relPath) {
  const root = normRoot(libraryPath)
  const abs = resolveRel(root, relPath)
  if (!fs.existsSync(abs)) throw new Error('文件不存在')
  fs.unlinkSync(abs)
  invalidate(abs)
  deleteLocalCovers(root, path.basename(abs).replace(/\.txt$/i, ''))
  return { deleted: true, relPath: toPosix(relPath) }
}

export function revealLocalBook(libraryPath, relPath) {
  const abs = resolveRel(libraryPath, relPath)
  if (!fs.existsSync(abs)) throw new Error('文件不存在')
  const exe = process.platform === 'win32' ? 'explorer.exe' : (process.platform === 'darwin' ? 'open' : 'xdg-open')
  if (process.platform === 'win32') execFile(exe, ['/select,', abs], () => {})
  else if (process.platform === 'darwin') execFile(exe, ['-R', abs], () => {})
  else execFile(exe, [path.dirname(abs)], () => {})
  return { ok: true }
}
