#!/usr/bin/env node
/**
 * 从《大肥鱼表情包场景说明》生成随包内置的 lib/emoji-index.json。
 *
 * 用法：
 *   node tools/build-index.mjs [场景说明.md] [输出文件]
 * 不传参数时使用默认路径。
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildIndexDocument, parseSceneMarkdown } from '../lib/scenes.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const PACKAGE_ROOT = resolve(HERE, '..')
const source = process.argv[2] ?? 'C:/LxqAppData/Dsh Work/大肥鱼表情包场景说明.md'
const target = process.argv[3] ?? resolve(PACKAGE_ROOT, 'lib', 'emoji-index.json')

const entries = parseSceneMarkdown(readFileSync(source, 'utf8'))
if (entries.length === 0) {
  console.error(`没有从 ${source} 解析到任何表情条目`)
  process.exit(1)
}
const ids = new Set()
for (const entry of entries) {
  if (ids.has(entry.id)) {
    console.error(`表情 id 重复：${entry.id}`)
    process.exit(1)
  }
  ids.add(entry.id)
}
mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, `${JSON.stringify(buildIndexDocument(entries), null, 2)}\n`, 'utf8')
console.log(`已生成 ${target}：${entries.length} 条表情索引`)
