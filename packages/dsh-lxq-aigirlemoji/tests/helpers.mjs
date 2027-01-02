import { existsSync } from 'node:fs'

import { normalizeKey } from '../lib/catalog.js'

export const DEFAULT_EMOJI_DIR = 'C:/LxqAppData/Dsh Work/大肥鱼表情包'
export const DEFAULT_SCENES_FILE = 'C:/LxqAppData/Dsh Work/大肥鱼表情包场景说明.md'
export const hasLocalEmoji = existsSync(DEFAULT_EMOJI_DIR) && existsSync(DEFAULT_SCENES_FILE)

/** 测试用的轻量目录，不依赖磁盘。 */
export function fakeCatalog(entries) {
  const byKey = new Map()
  for (const entry of entries) {
    byKey.set(normalizeKey(entry.id), entry)
    byKey.set(normalizeKey(entry.name ?? entry.id), entry)
    byKey.set(normalizeKey(entry.file ?? ''), entry)
  }
  return { entries, usable: entries, byKey }
}

export const EMOJI_HAPPY = {
  id: 'DeepSeek07',
  name: 'DeepSeek 07',
  file: 'DeepSeek 07.jpg',
  group: 'DeepSeek',
  character: '蓝色大肥鱼',
  scenes: '好耶、开心欢呼、庆祝、赞同、兴奋等',
  sceneList: ['好耶', '开心欢呼', '庆祝', '赞同', '兴奋'],
  label: '好耶·开心欢呼',
}

export const EMOJI_NIGHT = {
  id: 'DeepSeek034',
  name: 'DeepSeek034',
  file: 'DeepSeek034.jpg',
  group: 'DeepSeek',
  character: '蓝色大肥鱼',
  scenes: '我要睡觉啦、晚安、抱玩偶入睡、休息告别等',
  sceneList: ['我要睡觉啦', '晚安', '抱玩偶入睡', '休息告别'],
  label: '我要睡觉啦·晚安',
}

export const EMOJI_THANKS = {
  id: 'DeepSeek036',
  name: 'DeepSeek036',
  file: 'DeepSeek036.jpg',
  group: 'DeepSeek',
  character: '蓝色大肥鱼',
  scenes: '爱你、抱红心表白、比心、喜欢、感谢等',
  sceneList: ['爱你', '抱红心表白', '比心', '喜欢', '感谢'],
  label: '爱你·抱红心表白',
}

/** 异步生成器：按给定 chunk 序列产出。 */
export async function* fromChunks(chunks) {
  for (const chunk of chunks) yield chunk
}

export async function collect(iterable) {
  const list = []
  for await (const item of iterable) list.push(item)
  return list
}

export function textDeltas(chunks) {
  return chunks.filter(chunk => chunk.type === 'text-delta').map(chunk => chunk.text).join('')
}

export function finalText(chunks) {
  const end = [...chunks].reverse().find(chunk => chunk.type === 'block-end' && chunk.block?.type === 'text')
  return end?.block.text
}

export const textBlock = (text, index = 0) => [
  { type: 'block-start', index, blockType: 'text' },
  { type: 'text-delta', index, text },
  { type: 'block-end', index, block: { type: 'text', text } },
]
