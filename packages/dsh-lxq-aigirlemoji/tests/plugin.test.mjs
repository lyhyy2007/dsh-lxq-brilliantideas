import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { apply } from '../index.js'
import { localImagePath, markdownPathFor } from '../lib/assets.js'
import { loadCatalog } from '../lib/catalog.js'
import {
  DEFAULT_EMOJI_DIR, DEFAULT_SCENES_FILE, collect, fromChunks, hasLocalEmoji, textBlock,
} from './helpers.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const INDEX_FILE = join(HERE, '..', 'lib', 'emoji-index.json')
const LOCAL_EMOJI = 'C:/LxqAppData/Dsh%20Work/大肥鱼表情包/'
const HAPPY_LOCAL = `![AI娘表情包·好耶·开心欢呼](${LOCAL_EMOJI}DeepSeek%2007.jpg)`

function fakeContext({ agents = [], withWeb = false } = {}) {
  const listeners = new Map()
  const sections = []
  const routes = []
  const services = {
    agents: { list: () => agents },
    systemPrompt: {
      section(definition) {
        sections.push(definition)
        return () => {}
      },
    },
  }
  if (withWeb) {
    // 即使宿主有 webServer，本插件也不应往它上面注册任何自建路由。
    services.webServer = {
      port: 9737,
      register(route) {
        routes.push(route)
        return () => {}
      },
    }
  }
  const ctx = {
    get(name) { return services[name] },
    inject(names, callback) { if (names.every(name => services[name] !== undefined)) callback(ctx) },
    effect(fn) { return fn() },
    on(name, callback, options) {
      if (!listeners.has(name)) listeners.set(name, [])
      listeners.get(name).push({ callback, options })
      return () => {}
    },
  }
  for (const [name, service] of Object.entries(services)) ctx[name] = service
  return { ctx, listeners, sections, routes }
}

test('apply 只注册系统提示与模型流，不监听任何提问请求，也不自建 HTTP 路由或尺寸样式', { skip: !hasLocalEmoji }, () => {
  const { ctx, listeners, sections, routes } = fakeContext({ withWeb: true })
  apply(ctx, {})

  assert.equal(routes.length, 0)
  assert.equal(listeners.has('webserver/index-inject'), false)

  assert.equal(sections.length, 1)
  assert.equal(sections[0].name, 'dsh-lxq-aigirlemoji:guidance')
  const guidance = sections[0].text
  assert.equal(typeof guidance, 'string')
  assert.match(guidance, /Clude01=偷偷做功课/)
  assert.match(guidance, /DeepSeek06=收到/)
  assert.match(guidance, /DeepSeek034=我要睡觉啦/)
  assert.match(guidance, /\[表情:DeepSeek07\]/)
  assert.match(guidance, /\[表情:无\]/)
  // 使用规则只剩两条（最终回答标记 + 独占一行），不再引导模型在提问时使用带图提问或写表情标记。
  const rules = guidance.split('使用规则：')[1].split('\n').filter(line => line.startsWith('- '))
  assert.equal(rules.length, 2)
  assert.match(rules[0], /最终回答/)
  assert.equal(guidance.includes('带图提问'), false)
  assert.equal(guidance.includes('问题卡片'), false)

  // 只监听模型流，不再监听任何提问请求事件。
  assert.deepEqual([...listeners.keys()], ['llm/stream'])
  const streamListener = listeners.get('llm/stream')
  assert.equal(streamListener.length, 1)
  assert.equal(streamListener[0].options.global, true)
})

test('表情图片引用：本地绝对路径 + Markdown 百分号编码，可被 DSH 的本地文件映射解码', { skip: !hasLocalEmoji }, () => {
  const catalog = loadCatalog({ indexFile: INDEX_FILE, scenesFile: DEFAULT_SCENES_FILE, emojiDir: DEFAULT_EMOJI_DIR })
  assert.equal(catalog.usable.length, 86)
  const happy = catalog.byKey.get('deepseek07')
  const night = catalog.byKey.get('deepseek034')

  assert.equal(localImagePath(catalog, happy), `${DEFAULT_EMOJI_DIR}/DeepSeek 07.jpg`)
  assert.equal(markdownPathFor(catalog, happy), `${LOCAL_EMOJI}DeepSeek%2007.jpg`)
  assert.equal(markdownPathFor(catalog, night), `${LOCAL_EMOJI}DeepSeek034.jpg`)
  // DSH 客户端解码一次后得到的正是本机原生路径。
  assert.equal(decodeURIComponent(markdownPathFor(catalog, happy)), localImagePath(catalog, happy))
  // 路径本身是绝对 Windows 路径（正斜杠），DSH 的 fileMediaUrl 才接受并映射到 api/file。
  assert.match(markdownPathFor(catalog, happy), /^[a-z]:\//i)
  assert.ok(readFileSync(localImagePath(catalog, happy)).length > 1000)

  // 只允许索引里的文件名：路径分隔符、不存在的文件都拒绝。
  assert.equal(markdownPathFor(catalog, { file: '../package.json' }), undefined)
  assert.equal(markdownPathFor(catalog, { file: '不存在的表情.jpg' }), undefined)
})

test('apply 的模型流：最终回答末尾写入本地路径 Markdown 表情，不依赖自建 URL/端口', { skip: !hasLocalEmoji }, async () => {
  const { ctx, listeners } = fakeContext()
  apply(ctx, { fallback: true })
  const listener = listeners.get('llm/stream')[0].callback
  const chunks = await collect(listener({
    purpose: undefined,
    sessionId: 's1',
    messages: [{ role: 'user', content: '太棒了，好耶！' }],
  }, () => fromChunks([
    ...textBlock('太好了，好耶！\n[表情:DeepSeek07]'),
    { type: 'finish', reason: { kind: 'stop' } },
  ])))
  const end = chunks.find(chunk => chunk.type === 'block-end')
  assert.equal(end.block.text, `太好了，好耶！\n\n${HAPPY_LOCAL}`)
  assert.equal(end.block.text.includes('[表情:'), false)
  assert.equal(end.block.text.includes('http://'), false)
  assert.equal(end.block.text.includes('data:image'), false)
})

test('纯辅助调用（purpose 有值）与子代理会话不经过改写', { skip: !hasLocalEmoji }, () => {
  const subagent = { session: { id: 'sub1', header: { origin: 'subagent' } } }
  const { ctx, listeners } = fakeContext({ agents: [subagent] })
  apply(ctx, {})
  const listener = listeners.get('llm/stream')[0].callback
  const source = fromChunks([...textBlock('好耶'), { type: 'finish', reason: { kind: 'stop' } }])
  const byPurpose = listener({ purpose: 'session-title', sessionId: 's1', messages: [] }, () => source)
  assert.equal(byPurpose, source)
  const bySubagent = listener({ purpose: undefined, sessionId: 'sub1', messages: [] }, () => source)
  assert.equal(bySubagent, source)
})

test('没有 webServer 也能正常使用：最终回答用本地路径 Markdown 表情，工具调用步骤不附带任何表情', { skip: !hasLocalEmoji }, async () => {
  const { ctx, listeners } = fakeContext({ withWeb: false })
  apply(ctx, {})
  assert.deepEqual([...listeners.keys()], ['llm/stream'])
  const stream = listeners.get('llm/stream')[0].callback
  const chunks = await collect(stream({ messages: [], sessionId: 's2' }, () => fromChunks([
    ...textBlock('好耶！'),
    { type: 'finish', reason: { kind: 'stop' } },
  ])))
  assert.equal(chunks.find(chunk => chunk.type === 'block-end').block.text, `好耶！\n\n${HAPPY_LOCAL}`)

  // 工具调用步骤（不论工具名与参数）只剥离标记，不追加、不合成任何询问表情消息。
  const toolChunks = await collect(stream({ messages: [], sessionId: 's3' }, () => fromChunks([
    ...textBlock('先确认一下。\n[表情:DeepSeek07]\n'),
    { type: 'tool-call-delta', index: 1, id: 'call_2', name: 'any_tool', argumentsDelta: '{"questions":[{"id":"q","question":"好耶？"}]}' },
    { type: 'finish', reason: { kind: 'tool-calls' } },
  ])))
  assert.equal(toolChunks.find(chunk => chunk.type === 'block-end' && chunk.block.type === 'text').block.text, '先确认一下。\n')
  assert.equal(JSON.stringify(toolChunks).includes('!['), false)
  assert.equal(toolChunks.filter(chunk => chunk.type === 'block-start' && chunk.blockType === 'text').length, 1)
})

test('关闭 prompt / endOfTurn 时按开关减少注入，且始终不注册任何提问监听', { skip: !hasLocalEmoji }, async () => {
  const a = fakeContext()
  apply(a.ctx, { prompt: false, endOfTurn: false })
  assert.equal(a.sections.length, 0)
  assert.deepEqual([...a.listeners.keys()], ['llm/stream'])
  const cleaned = await collect(a.listeners.get('llm/stream')[0].callback({ messages: [], sessionId: 's' }, () => fromChunks([
    ...textBlock('结束啦。\n[表情:DeepSeek07]'),
    { type: 'finish', reason: { kind: 'stop' } },
  ])))
  assert.equal(cleaned.find(chunk => chunk.type === 'block-end').block.text, '结束啦。\n')

  const b = fakeContext()
  apply(b.ctx, { prompt: false, fallback: false })
  const chunks = await collect(b.listeners.get('llm/stream')[0].callback({ messages: [], sessionId: 's' }, () => fromChunks([
    ...textBlock('好耶！'),
    { type: 'finish', reason: { kind: 'stop' } },
  ])))
  assert.equal(chunks.find(chunk => chunk.type === 'block-end').block.text, '好耶！')
})

test('表情目录为空时插件安全退出并给出提示，不注册任何会改写内容的监听', () => {
  const { ctx, listeners, routes, sections } = fakeContext({ withWeb: true })
  apply(ctx, { emojiDir: 'C:/不存在的表情目录', scenesFile: 'C:/不存在的场景.md' })
  assert.equal(routes.length, 0)
  assert.equal(sections.length, 0)
  assert.equal(listeners.size, 0)
})
