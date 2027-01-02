/**
 * 解析《大肥鱼表情包场景说明》并生成表情索引条目。
 *
 * 场景说明的格式很简单：每个角色一段，「文件名：xxx.png　场景：a、b、c等」。
 * 这里保持宽容：全角/半角冒号、全角/半角空格都能识别；解析不了的标题行忽略。
 */

import { basename, extname } from 'node:path'

/** 角色 / 厂商的中文称呼，与场景说明里的标题对应。 */
export const CHARACTER_BY_GROUP = Object.freeze({
  Clude: 'Claude 娘',
  DeepSeek: '蓝色大肥鱼',
  GLM: '黑猫耳娘',
  GPT: '白色小龙娘',
  Gemini: '蓝紫猫耳娘',
  Grok: '金色小恶魔娘',
  KIMI: '白发女仆',
  Qwen: '蓝发国风娘',
})

export const GROUP_ORDER = Object.freeze(Object.keys(CHARACTER_BY_GROUP))

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif'])
const ENTRY_PATTERN = /^文件名\s*[：:]\s*(.+?)[\s\u3000]+场景\s*[：:]\s*(.+?)\s*$/
const GROUP_HEADING = /^##\s+(?:\S+?[、.．]\s*)?([A-Za-z]+)\s*[（(]([^）)]*)[）)]/

/** 把单个场景串拆成场景短语，去掉末尾的「等」。 */
export function splitSceneList(scenes) {
  const text = String(scenes ?? '').trim().replace(/等$/, '')
  return text
    .split(/[、，,;；]/)
    .map(part => part.trim())
    .filter(Boolean)
}

/** 取前两个场景短语生成展示用短标签（同时用于图片 alt 文本）。 */
export function shortLabel(entry) {
  const list = Array.isArray(entry.sceneList) ? entry.sceneList : splitSceneList(entry.scenes)
  const picked = (list.length > 0 ? list.slice(0, 2) : [String(entry.scenes ?? entry.name ?? '').trim()])
    .filter(Boolean)
  const raw = picked.join('·') || entry.name || entry.id
  return raw.replace(/[\[\]()（）\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24)
}

/** 文件名去扩展名、去空白后得到的稳定 id，例如 `DeepSeek 06.jpg` → `DeepSeek06`。 */
export function emojiIdForFile(file) {
  return basename(String(file ?? '').trim(), extname(String(file ?? '').trim())).replace(/[\s\u3000]+/g, '')
}

/**
 * 解析场景说明全文。
 * @param {string} markdown - 场景说明 Markdown 文本。
 * @returns {Array<object>} 表情条目，保持文件里的顺序。
 */
export function parseSceneMarkdown(markdown) {
  const entries = []
  const seen = new Set()
  let currentGroup = ''
  let currentCharacter = ''
  for (const rawLine of String(markdown ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.startsWith('## ')) {
      const heading = GROUP_HEADING.exec(line)
      if (heading) {
        currentGroup = heading[1]
        const inside = heading[2].split(/[，,]/)[0]?.trim()
        currentCharacter = inside && inside.length <= 24 ? inside : (CHARACTER_BY_GROUP[currentGroup] ?? currentGroup)
      }
      continue
    }
    if (line.startsWith('### ')) continue
    const parsed = ENTRY_PATTERN.exec(line)
    if (!parsed) continue
    const file = parsed[1].trim()
    const scenes = parsed[2].trim()
    const safe = basename(file)
    if (safe !== file) continue
    if (!ALLOWED_IMAGE_EXTENSIONS.has(extname(file).toLowerCase())) continue
    const id = emojiIdForFile(file)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    const group = currentGroup || id.replace(/[0-9]+$/, '')
    const sceneList = splitSceneList(scenes)
    const entry = {
      id,
      name: basename(file, extname(file)),
      file,
      group,
      character: currentCharacter || CHARACTER_BY_GROUP[group] || group,
      scenes,
      sceneList,
    }
    entry.label = shortLabel(entry)
    entries.push(entry)
  }
  // 角色按文件里的标题出现顺序排列，DeepSeek 的两种编号方式天然归为一组。
  return entries
}

/** 生成可随包发布的 JSON 索引。 */
export function buildIndexDocument(entries) {
  return {
    version: 1,
    source: '大肥鱼表情包场景说明.md',
    count: entries.length,
    entries,
  }
}
