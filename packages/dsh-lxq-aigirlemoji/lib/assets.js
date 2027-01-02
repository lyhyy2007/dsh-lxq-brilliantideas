/**
 * 表情图片的本地引用。
 *
 * 不自己开 HTTP 端口/路由，也不把图片读成 base64 塞进会话文本：
 * 回复里写成 DSH 原生支持的「本地绝对路径」Markdown 图片
 * `![alt](C:/…/表情包/xxx.jpg)`。聊天区（及提供相同文件解析能力的 Markdown 区域）
 * 会通过 DSH 自带的本地文件映射（`api/file?path=…`，Web 端同源鉴权、桌面端走
 * `dsh-app://app/api/file`）把它显示出来；图片直接来自本机目录，不经过模型上下文。
 *
 * 路径按 Markdown 目标语法做必要的百分号编码（空格、括号等），中文保持原样；
 * DSH 的 `localPathMediaUrl` / `parseFileLink` 会解码一次后映射到本机文件。
 */

import { statSync } from 'node:fs'
import { basename, join } from 'node:path'

const MARKDOWN_ESCAPES = Object.freeze({
  '%': '%25',
  ' ': '%20',
  '(': '%28',
  ')': '%29',
  '[': '%5B',
  ']': '%5D',
  '<': '%3C',
  '>': '%3E',
  '#': '%23',
  '?': '%3F',
  '"': '%22',
  "'": '%27',
})

/** 本地表情文件的原生绝对路径（统一正斜杠）；文件不存在时返回 undefined。 */
export function localImagePath(catalog, entry) {
  if (!entry || typeof entry.file !== 'string' || entry.file === '') return undefined
  if (basename(entry.file) !== entry.file) return undefined
  const full = join(catalog.emojiDir, entry.file)
  try {
    if (!statSync(full).isFile()) return undefined
  } catch {
    return undefined
  }
  return full.replace(/\\/g, '/')
}

/** 生成可直接写进 Markdown 图片目标的本地路径（已做必要的百分号编码）。 */
export function markdownPathFor(catalog, entry) {
  const path = localImagePath(catalog, entry)
  if (path === undefined) return undefined
  return path.replace(/[% ()\[\]<>#?"']/g, ch => MARKDOWN_ESCAPES[ch] ?? ch)
}
