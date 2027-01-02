import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  buildGuidance, findEmoji, loadCatalog, normalizeKey, pickEmoji, resolveMarkers,
} from '../lib/catalog.js'
import { parseSceneMarkdown } from '../lib/scenes.js'
import { DEFAULT_CONFIG, normalizeConfig } from '../lib/config.js'
import { DEFAULT_EMOJI_DIR, DEFAULT_SCENES_FILE, hasLocalEmoji } from './helpers.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const INDEX_FILE = join(HERE, '..', 'lib', 'emoji-index.json')

test('内置索引与场景说明一致：86 条、id 唯一、分组正确', () => {
  const builtin = JSON.parse(readFileSync(INDEX_FILE, 'utf8'))
  assert.equal(builtin.count, 86)
  assert.equal(builtin.entries.length, 86)
  assert.equal(new Set(builtin.entries.map(entry => entry.id)).size, 86)
  const counts = {}
  for (const entry of builtin.entries) counts[entry.character] = (counts[entry.character] ?? 0) + 1
  assert.deepEqual(counts, {
    'Claude 娘': 7,
    '蓝色大肥鱼': 50,
    '黑猫耳娘': 3,
    '白色小龙娘': 11,
    '蓝紫猫耳娘': 8,
    '金色小恶魔娘': 3,
    '白发女仆': 1,
    '蓝发国风娘': 3,
  })
  assert.equal(builtin.entries.find(entry => entry.id === 'DeepSeek06').file, 'DeepSeek 06.jpg')
  assert.equal(builtin.entries.find(entry => entry.id === 'DeepSeek012').file, 'DeepSeek012.jpg')
  assert.equal(builtin.entries.find(entry => entry.id === 'DeepSeek012').scenes.includes('含泪恳求'), true)
})

test('解析场景说明：全角/半角写法与标题都能处理', () => {
  const entries = parseSceneMarkdown([
    '# 测试',
    '## 一、DeepSeek（蓝色大肥鱼）',
    '### 1. 带空格编号',
    '文件名：DeepSeek 01.jpg　场景：自恋撒娇、自夸可爱等',
    '文件名: DeepSeek 02.png  场景: 暗中谋划、取经攻略等',
    '## 二、GPT（白色小龙娘）',
    '文件名：GPT 01.png　场景：被逼产出、创作压力等',
  ].join('\n'))
  assert.equal(entries.length, 3)
  assert.deepEqual(entries.map(entry => entry.id), ['DeepSeek01', 'DeepSeek02', 'GPT01'])
  assert.equal(entries[1].character, '蓝色大肥鱼')
  assert.equal(entries[2].character, '白色小龙娘')
  assert.deepEqual(entries[0].sceneList, ['自恋撒娇', '自夸可爱'])
  assert.equal(entries[1].file, 'DeepSeek 02.png')
  // 路径穿越型文件名不被接受
  assert.equal(parseSceneMarkdown('## 一、GPT（白色小龙娘）\n文件名：../evil.png　场景：x、y等').length, 0)
})

test('loadCatalog 能读到真实表情目录中的 86 张图', { skip: !hasLocalEmoji }, () => {
  const catalog = loadCatalog({ indexFile: INDEX_FILE, scenesFile: DEFAULT_SCENES_FILE, emojiDir: DEFAULT_EMOJI_DIR })
  assert.equal(catalog.entries.length, 86)
  assert.equal(catalog.usable.length, 86)
  assert.equal(catalog.missing.length, 0)
  assert.equal(catalog.problem, undefined)
})

test('loadCatalog 在目录缺失时退回内置索引且无可用表情', () => {
  const catalog = loadCatalog({ indexFile: INDEX_FILE, scenesFile: 'C:/不存在/场景.md', emojiDir: 'C:/不存在/表情包' })
  assert.equal(catalog.entries.length, 86)
  assert.equal(catalog.usable.length, 0)
  assert.equal(catalog.missing.length, 86)
})

test('findEmoji 宽容匹配 id、带空格名与文件名', () => {
  const entries = JSON.parse(readFileSync(INDEX_FILE, 'utf8')).entries
  const byKey = new Map()
  const mapEntry = entry => {
    byKey.set(normalizeKey(entry.id), entry)
    byKey.set(normalizeKey(entry.name), entry)
    byKey.set(normalizeKey(entry.file), entry)
  }
  entries.forEach(mapEntry)
  const catalog = { entries, usable: entries, byKey }
  assert.equal(findEmoji(catalog, 'DeepSeek06').id, 'DeepSeek06')
  assert.equal(findEmoji(catalog, 'deepseek 06').id, 'DeepSeek06')
  assert.equal(findEmoji(catalog, 'DeepSeek 06.jpg').id, 'DeepSeek06')
  assert.equal(findEmoji(catalog, ' `DeepSeek 06` ').id, 'DeepSeek06')
  assert.equal(findEmoji(catalog, 'DeepSeek 012').id, 'DeepSeek012')
  assert.equal(findEmoji(catalog, '不存在'), undefined)
})

test('pickEmoji 按语境关键词兜底，并在无命中时给通用表情', () => {
  const entries = JSON.parse(readFileSync(INDEX_FILE, 'utf8')).entries
  const byKey = new Map(entries.map(entry => [normalizeKey(entry.id), entry]))
  const catalog = { entries, usable: entries, byKey }
  assert.equal(pickEmoji(catalog, '太好了，好耶，任务完成了，庆祝一下！').id.startsWith('DeepSeek'), true)
  assert.ok(['DeepSeek07', 'DeepSeek024', 'DeepSeek12'].includes(pickEmoji(catalog, '好耶！开心欢呼，庆祝成功').id))
  assert.ok(['DeepSeek034', 'DeepSeek014'].includes(pickEmoji(catalog, '晚安，我要睡觉啦').id))
  assert.equal(pickEmoji(catalog, '今天天气不错，随便发一张').id, 'DeepSeek045')
  assert.equal(pickEmoji({ usable: [], byKey: new Map(), entries: [] }, '好耶'), undefined)
})

test('resolveMarkers 取最后一个可识别标记，支持 opt-out', () => {
  const entries = JSON.parse(readFileSync(INDEX_FILE, 'utf8')).entries
  const byKey = new Map(entries.map(entry => [normalizeKey(entry.id), entry]))
  const catalog = { entries, usable: entries, byKey }
  assert.equal(resolveMarkers(['DeepSeek06'], catalog).entry.id, 'DeepSeek06')
  assert.equal(resolveMarkers(['DeepSeek06', 'DeepSeek07'], catalog).entry.id, 'DeepSeek07')
  assert.equal(resolveMarkers(['DeepSeek06', '无'], catalog).optOut, true)
  assert.equal(resolveMarkers(['无', 'DeepSeek06'], catalog).optOut, false)
  assert.equal(resolveMarkers(['不存在'], catalog).entry, undefined)
  assert.equal(resolveMarkers([], catalog).optOut, false)
})

test('buildGuidance 只生成最终回答表情规则，不包含任何提问引导', () => {
  const entries = JSON.parse(readFileSync(INDEX_FILE, 'utf8')).entries.slice(0, 3)
  const catalog = { entries, usable: entries }
  const text = buildGuidance(catalog, { ...DEFAULT_CONFIG, fallback: true })
  assert.match(text, /^## AI娘表情包/)
  assert.match(text, /Clude01=偷偷做功课/)
  assert.match(text, /\[表情:DeepSeek07\]/)
  assert.match(text, /\[表情:无\]/)
  assert.match(text, /最终回答/)
  assert.equal(text.includes('DeepSeek06='), false)
  // 不再引导模型在提问时使用带图提问工具或写表情标记；旧配置字段不产生任何规则。
  const rules = text.split('使用规则：')[1].split('\n').filter(line => line.startsWith('- '))
  assert.equal(rules.length, 2)
  assert.match(rules[0], /最终回答/)
  assert.equal(text.includes('带图提问'), false)
  assert.equal(text.includes('问题卡片'), false)
  assert.equal(text.includes('提问'), false)
  assert.equal(buildGuidance(catalog, { ...DEFAULT_CONFIG, endOfTurn: false }), '')
  assert.equal(buildGuidance(catalog, { ...DEFAULT_CONFIG, endOfTurn: false, obsoleteFlag: true }), '')
  assert.equal(buildGuidance({ entries: [], usable: [] }, DEFAULT_CONFIG), '')
})

test('normalizeConfig 保留默认值并拒绝错误类型', () => {
  assert.deepEqual(normalizeConfig(undefined), DEFAULT_CONFIG)
  assert.deepEqual(normalizeConfig({ endOfTurn: 'yes', fallback: false, emojiDir: '  D:/表情  ', scenesFile: '' }), {
    ...DEFAULT_CONFIG,
    emojiDir: 'D:/表情',
    scenesFile: '',
    fallback: false,
  })
  assert.equal(normalizeConfig({ emojiDir: '   ' }).emojiDir, DEFAULT_CONFIG.emojiDir)
  // 已移除的配置字段与其它未知字段一律忽略，不会被带进归一化结果。
  const legacy = normalizeConfig({ obsoleteFlag: true, anotherUnknown: 'x' })
  assert.deepEqual(legacy, DEFAULT_CONFIG)
  assert.equal('obsoleteFlag' in legacy, false)
})
