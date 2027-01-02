/** 表情索引加载、查找、关键词兜底选择与系统提示文本生成。 */

import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { parseSceneMarkdown, shortLabel } from './scenes.js'

/** 表示「这次不发」的标记值。 */
const OPT_OUT = new Set(['无', '不', '不用', '不发', '不发表情', '跳过', 'none', 'skip', 'no', 'off', '-'])

/** 统一 id：去掉空白、引号、扩展名并转小写；模型写 `DeepSeek 06`、`deepseek06.jpg` 都能命中。 */
export function normalizeKey(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/^[`'"[【(（]+|[`'"\]】)）]+$/g, '')
    .replace(/\.(png|jpe?g|webp|gif)$/i, '')
    .replace(/[\s\u3000]+/g, '')
    .toLowerCase()
}

export function isOptOut(raw) {
  return OPT_OUT.has(normalizeKey(raw))
}

function imageExists(catalog, entry) {
  if (!entry || typeof entry.file !== 'string') return false
  try {
    return statSync(join(catalog.emojiDir, entry.file)).isFile()
  } catch {
    return false
  }
}

/**
 * 加载目录：优先读取用户场景说明（便于持续补充同义词），读不到时回退到随包内置索引；
 * 再按本机表情目录筛出图片实际存在的条目。
 * @param {{ indexFile: string, scenesFile?: string, emojiDir: string }} options
 */
export function loadCatalog({ indexFile, scenesFile, emojiDir }) {
  let entries = []
  let source = 'builtin'
  let problem
  if (scenesFile && existsSync(scenesFile)) {
    try {
      const parsed = parseSceneMarkdown(readFileSync(scenesFile, 'utf8'))
      if (parsed.length > 0) {
        entries = parsed
        source = scenesFile
      }
    } catch (error) {
      problem = `无法读取场景说明 ${scenesFile}: ${error instanceof Error ? error.message : String(error)}`
    }
  }
  if (entries.length === 0) {
    try {
      const built = JSON.parse(readFileSync(indexFile, 'utf8'))
      entries = Array.isArray(built.entries) ? built.entries : []
    } catch (error) {
      problem = `无法读取内置表情索引 ${indexFile}: ${error instanceof Error ? error.message : String(error)}`
      entries = []
    }
  }
  for (const entry of entries) {
    if (!entry.label) entry.label = shortLabel(entry)
  }
  const byKey = new Map()
  const usable = []
  const missing = []
  for (const entry of entries) {
    const full = join(emojiDir, entry.file)
    if (imageExists({ emojiDir }, entry)) {
      usable.push(entry)
      byKey.set(normalizeKey(entry.id), entry)
      byKey.set(normalizeKey(entry.name), entry)
      byKey.set(normalizeKey(entry.file), entry)
    } else {
      missing.push({ entry, full })
    }
  }
  return { entries, usable, missing, byKey, emojiDir, scenesFile, source, problem }
}

/** 按 id / 文件名 / 显示名查找可用表情。 */
export function findEmoji(catalog, rawKey) {
  if (!rawKey) return undefined
  return catalog.byKey.get(normalizeKey(rawKey))
}

/** 解析一组标记：最后一个被识别的标记生效（`无` 会取消表情）。 */
export function resolveMarkers(markers, catalog) {
  let decision
  for (const raw of markers ?? []) {
    if (isOptOut(raw)) {
      decision = { optOut: true }
      continue
    }
    const entry = findEmoji(catalog, raw)
    if (entry !== undefined) decision = { optOut: false, entry }
  }
  return decision ?? { optOut: false, entry: undefined }
}

function tokens(text) {
  return String(text ?? '').toLowerCase()
}

/**
 * 按语境关键词挑一张表情——模型没写标记或写了无效标记时的兜底。
 * 打分来自场景说明里的每个短语：命中越长、越具体的短语得分越高；平分时偏向蓝色大肥鱼。
 * @param {object} catalog
 * @param {string} text - 当前回复正文（可拼上用户最后一条输入）。
 */
export function pickEmoji(catalog, text) {
  const pool = catalog.usable
  if (pool.length === 0) return undefined
  const haystack = tokens(text)
  let best
  let bestScore = 0
  for (const entry of pool) {
    let score = 0
    for (const term of entry.sceneList ?? []) {
      const needle = tokens(term).replace(/[「」“”"'《》]/g, '').trim()
      if (needle.length < 2) continue
      if (haystack.includes(needle)) {
        score += Math.min(needle.length, 8) + 1
      } else if (needle.length > 4) {
        // 长短语里常带空格或斜杠（如「客服/打工人上线」），拆开再试较短的片段。
        for (const piece of needle.split(/[\/／\s]+/)) {
          if (piece.length >= 2 && haystack.includes(piece)) score += 2
        }
      }
    }
    if (score <= 0) continue
    if (entry.id.startsWith('DeepSeek')) score += 0.5
    if (best === undefined || score > bestScore) {
      best = entry
      bestScore = score
    }
  }
  if (best !== undefined) return best
  return findEmoji(catalog, 'DeepSeek045') ?? pool[0]
}

/**
 * 生成注入系统提示的清单与规则。只收录图片实际存在的表情；关闭结束表情功能时不写规则，
 * 这样模型不会把标记写进一个不会被处理的场景里。规则只涉及最终回答，不涉及任何提问场景。
 */
export function buildGuidance(catalog, config) {
  if (catalog.usable.length === 0) return ''
  if (!config.endOfTurn) return ''
  const lines = []
  lines.push('## AI娘表情包')
  lines.push('你可以在聊天里像真人一样发一张合适的「AI娘」表情包，让回复更有活人感。可用表情如下（表情名=适用场景）：')
  const groups = new Map()
  for (const entry of catalog.usable) {
    const key = entry.character || entry.group || '其他'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(`${entry.id}=${String(entry.scenes ?? '').replace(/等$/, '')}`)
  }
  for (const [character, items] of groups) {
    lines.push(`- ${character}：${items.join('；')}`)
  }
  lines.push('使用规则：')
  if (config.endOfTurn) {
    lines.push('- 每次给用户的最终回答（不再调用任何工具的那一步）末尾，另起一行、只写一个表情标记，例如 `[表情:DeepSeek07]`，系统会把它显示成表情图片。每轮最终回答最多一张；如果确实没有贴切的表情，就写 `[表情:无]`，不要硬凑。' + (config.fallback ? '没写标记时系统会按语境自动补一张。' : ''))
  }
  lines.push('- 标记只在独占一行时生效：不要把它放进代码块、行内代码或链接里，也不要在标记前后写解释、图片路径或 Markdown 图片；普通过程说明里不要反复写标记。')
  return lines.join('\n')
}
