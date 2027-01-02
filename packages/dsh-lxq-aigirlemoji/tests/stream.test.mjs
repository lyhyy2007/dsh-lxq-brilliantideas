import assert from 'node:assert/strict'
import test from 'node:test'

import { rewriteEmojiStream } from '../lib/stream.js'
import {
  EMOJI_HAPPY, EMOJI_NIGHT, collect, fakeCatalog, finalText, fromChunks, textBlock, textDeltas,
} from './helpers.mjs'

const catalog = fakeCatalog([EMOJI_HAPPY, EMOJI_NIGHT])
const CONFIG = { endOfTurn: true, fallback: true }
// 测试用假目录：makeUrl 返回本机图片路径（真实运行时由本地表情文件生成）。
const urlFor = entry => `C:/fake/${entry.id}.jpg`
const HAPPY_MD = `![AI娘表情包·好耶·开心欢呼](${urlFor(EMOJI_HAPPY)})`
const NIGHT_MD = `![AI娘表情包·我要睡觉啦·晚安](${urlFor(EMOJI_NIGHT)})`

function run(chunks, options = {}) {
  return collect(rewriteEmojiStream(fromChunks(chunks), {
    catalog,
    config: CONFIG,
    makeUrl: urlFor,
    ...options,
  }))
}

test('最终回答里的标记被替换成图片 Markdown，且不泄露标记行', async () => {
  const chunks = await run([
    ...textBlock('升级完成，好耶！\n\n[表情:DeepSeek07]'),
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  const expected = `升级完成，好耶！\n\n${HAPPY_MD}`
  assert.equal(textDeltas(chunks), expected)
  assert.equal(finalText(chunks), expected)
  assert.equal(chunks.at(-1).type, 'finish')
  assert.equal(textDeltas(chunks).includes('[表情:'), false)
})

test('标记跨 chunk 拆分时也能识别', async () => {
  const full = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '完成啦\n[表情:DeepSeek07]\n' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '完成啦\n[表情:DeepSeek07]\n' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  // 把文本流按两三个字符切开，覆盖标记行中间被截断的所有位置。
  const pieces = []
  const raw = '完成啦\n[表情:DeepSeek07]\n'
  for (let i = 0; i < raw.length; i += 2) pieces.push({ type: 'text-delta', index: 0, text: raw.slice(i, i + 2) })
  const chunks = await run([
    { type: 'block-start', index: 0, blockType: 'text' },
    ...pieces,
    { type: 'block-end', index: 0, block: { type: 'text', text: raw } },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(finalText(chunks), `完成啦\n\n${HAPPY_MD}`)
  assert.equal(textDeltas(chunks), finalText(chunks))
  assert.ok(full.length > 0)
})

test('模型没有写标记时按语境兜底选一张', async () => {
  const chunks = await run([
    ...textBlock('晚安，快去睡觉吧，好好休息。'),
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(finalText(chunks), `晚安，快去睡觉吧，好好休息。\n\n${NIGHT_MD}`)
})

test('兜底会参考用户最后一条输入（回复里没写关键词也能命中）', async () => {
  // 回复正文 "好的，早点休息。" 本身不含任何场景短语；只有把用户最后一句"晚安"拼进语境才命中。
  const chunks = await run([
    ...textBlock('好的，早点休息。'),
    { type: 'finish', reason: { kind: 'stop' } },
  ], { contextText: '晚安，我要睡觉啦' })
  assert.equal(finalText(chunks), `好的，早点休息。\n\n${NIGHT_MD}`)
})

test('[表情:无] 只移除标记，不发表情', async () => {
  const chunks = await run([
    ...textBlock('这是一段严肃说明。\n[表情:无]'),
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(finalText(chunks), '这是一段严肃说明。\n')
  assert.equal(textDeltas(chunks), '这是一段严肃说明。\n')
  assert.equal(finalText(chunks).includes('!['), false)
})

test('无效标记被移除，并走兜底', async () => {
  const chunks = await run([
    ...textBlock('好运来，开心欢呼！\n[表情:NotARealEmoji]'),
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(finalText(chunks), `好运来，开心欢呼！\n\n${HAPPY_MD}`)
})

test('带工具调用的步骤只剥离标记，不发表情', async () => {
  const input = '让我先查一下。\n[表情:DeepSeek07]\n'
  const chunks = await run([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: input },
    { type: 'block-end', index: 0, block: { type: 'text', text: input } },
    { type: 'block-start', index: 1, blockType: 'tool-call' },
    { type: 'tool-call-delta', index: 1, id: 'call1', name: 'bash', argumentsDelta: '{"command":"ls"}' },
    { type: 'block-end', index: 1, block: { type: 'tool-call', id: 'call1', name: 'bash', arguments: '{"command":"ls"}' } },
    { type: 'finish', reason: { kind: 'tool-calls' } },
  ])
  assert.equal(finalText(chunks), '让我先查一下。\n')
  assert.equal(textDeltas(chunks), '让我先查一下。\n')
  assert.equal(JSON.stringify(chunks).includes('!['), false)
  assert.ok(chunks.some(chunk => chunk.type === 'block-end' && chunk.block.type === 'tool-call'))
  assert.equal(chunks.at(-1).reason.kind, 'tool-calls')
})

test('只有 tool-call-delta（没有 block-start）也能识别工具步骤', async () => {
  const chunks = await run([
    ...textBlock('先调用工具。'),
    { type: 'tool-call-delta', index: 1, id: 'c', name: 'x', argumentsDelta: '{}' },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(finalText(chunks), '先调用工具。')
  assert.equal(finalText(chunks).includes('!['), false)
})

test('异常结束（error / aborted / max-tokens）不补表情', async () => {
  for (const reason of [{ kind: 'error', failure: { message: 'x', code: 'x' } }, { kind: 'aborted', failure: { message: 'x', code: 'x' } }, { kind: 'max-tokens' }]) {
    const chunks = await run([
      ...textBlock('未完的输出，好耶'),
      { type: 'finish', reason },
    ])
    assert.equal(finalText(chunks), '未完的输出，好耶')
    assert.equal(finalText(chunks).includes('!['), false)
    assert.equal(chunks.at(-1).reason.kind, reason.kind)
  }
})

test('delta-only 流（没有 block-end）也能在 finish 前补上表情', async () => {
  const raw = '搞定啦\n[表情:DeepSeek07]'
  const chunks = await run([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: raw },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(textDeltas(chunks), `搞定啦\n\n${HAPPY_MD}`)
  assert.equal(chunks.some(chunk => chunk.type === 'block-end'), false)
  assert.equal(chunks.at(-1).type, 'finish')
})

test('只有 block-end 文本、没有 delta 的适配器也能替换与补图', async () => {
  const raw = '直接给出文本，好耶！\n[表情:DeepSeek07]'
  const chunks = await run([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'block-end', index: 0, block: { type: 'text', text: raw } },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(finalText(chunks), `直接给出文本，好耶！\n\n${HAPPY_MD}`)
  assert.equal(textDeltas(chunks), finalText(chunks))
})

test('没有可渲染 URL 时不补图，但仍移除标记', async () => {
  const chunks = await run([
    ...textBlock('完成啦。\n[表情:DeepSeek07]'),
    { type: 'finish', reason: { kind: 'stop' } },
  ], { makeUrl: () => undefined })
  assert.equal(finalText(chunks), '完成啦。\n')
  assert.equal(finalText(chunks).includes('!['), false)
})

test('关闭 endOfTurn 时只清理标记、不再发表情', async () => {
  const chunks = await run([
    ...textBlock('结束啦。\n[表情:DeepSeek07]'),
    { type: 'finish', reason: { kind: 'stop' } },
  ], { config: { endOfTurn: false, fallback: true } })
  assert.equal(finalText(chunks), '结束啦。\n')
  assert.equal(finalText(chunks).includes('!['), false)
})

test('关闭 fallback 时没有标记就不发表情，写了有效标记仍可发', async () => {
  const config = { endOfTurn: true, fallback: false }
  const none = await run([
    ...textBlock('晚安，好梦'),
    { type: 'finish', reason: { kind: 'stop' } },
  ], { config })
  assert.equal(finalText(none), '晚安，好梦')
  const explicit = await run([
    ...textBlock('好耶！\n[表情:DeepSeek07]'),
    { type: 'finish', reason: { kind: 'stop' } },
  ], { config })
  assert.equal(finalText(explicit), `好耶！\n\n${HAPPY_MD}`)
})

test('普通文本与行内示例保持原样；reasoning / usage 原样透传；finish 对象不被篡改', async () => {
  const inline = '写法示例：正文里 [表情:DeepSeek07] 不会被当成标记。'
  const finish = { type: 'finish', reason: { kind: 'stop' } }
  const usage = { type: 'usage', usage: { inputTokens: 1, outputTokens: 2 } }
  const chunks = await run([
    { type: 'block-start', index: 0, blockType: 'reasoning' },
    { type: 'reasoning-delta', index: 0, text: '思考中' },
    { type: 'block-end', index: 0, block: { type: 'reasoning', text: '思考中' } },
    ...textBlock(inline),
    usage,
    finish,
  ], { config: { endOfTurn: true, fallback: true } })
  // inline 行不是独占行，原样保留；没有可识别的标记行，于是按兜底追加一张。
  assert.equal(finalText(chunks), `${inline}\n\n${HAPPY_MD}`)
  assert.ok(chunks.includes(usage))
  assert.equal(chunks.at(-1), finish)
  assert.equal(chunks.find(chunk => chunk.type === 'block-end' && chunk.block.type === 'reasoning').block.text, '思考中')
})

test('没有文本块（只有思考 / 工具调用）时不发任何表情', async () => {
  const chunks = await run([
    { type: 'block-start', index: 0, blockType: 'reasoning' },
    { type: 'reasoning-delta', index: 0, text: '好耶' },
    { type: 'block-end', index: 0, block: { type: 'reasoning', text: '好耶' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(JSON.stringify(chunks).includes('!['), false)
  assert.equal(chunks.length, 4)
})

test('上游未发 finish 就结束时收尾文本块，但不补表情', async () => {
  const chunks = await run([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '说了一半\n[表情:DeepSeek07]' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '说了一半\n[表情:DeepSeek07]' } },
  ])
  assert.ok(chunks.some(chunk => chunk.type === 'block-end' && chunk.block.text === '说了一半\n'))
  assert.equal(JSON.stringify(chunks).includes('!['), false)
})

test('只有 tool-call 块、没有任何文本块且正常 stop：不合成任何表情文本块', async () => {
  const chunks = await run([
    { type: 'block-start', index: 0, blockType: 'tool-call' },
    { type: 'tool-call-delta', index: 0, id: 'c', name: 'any_tool', argumentsDelta: '{}' },
    { type: 'block-end', index: 0, block: { type: 'tool-call', id: 'c', name: 'any_tool', arguments: '{}' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  assert.equal(chunks.filter(chunk => chunk.type === 'block-start' && chunk.blockType === 'text').length, 0)
  assert.equal(JSON.stringify(chunks).includes('!['), false)
  assert.equal(chunks.at(-1).reason.kind, 'stop')
})

test('任何工具调用步骤都只剥离标记：不解析工具参数、不发表情、不合成文本块', async () => {
  const raw = JSON.stringify({ questions: [{ id: 'q', question: '好耶，确认？', detail: '说明\n\n[表情:DeepSeek07]' }] })
  const withText = await run([
    ...textBlock('先确认一下。\n[表情:DeepSeek07]\n'),
    { type: 'block-start', index: 1, blockType: 'tool-call' },
    { type: 'tool-call-delta', index: 1, id: 'call_1', name: 'any_question_like_tool', argumentsDelta: raw },
    { type: 'block-end', index: 1, block: { type: 'tool-call', id: 'call_1', name: 'any_question_like_tool', arguments: raw } },
    { type: 'finish', reason: { kind: 'tool-calls' } },
  ])
  assert.equal(finalText(withText), '先确认一下。\n')
  assert.equal(textDeltas(withText), '先确认一下。\n')
  assert.equal(JSON.stringify(withText).includes('!['), false)
  assert.equal(withText.at(-1).reason.kind, 'tool-calls')
  assert.ok(withText.some(chunk => chunk.type === 'block-end' && chunk.block.type === 'tool-call'))

  const withoutText = await run([
    { type: 'tool-call-delta', index: 0, id: 'call_2', name: 'any_question_like_tool', argumentsDelta: raw },
    { type: 'finish', reason: { kind: 'tool-calls' } },
  ])
  assert.equal(JSON.stringify(withoutText).includes('!['), false)
  assert.equal(withoutText.filter(chunk => chunk.type === 'block-start' && chunk.blockType === 'text').length, 0)
  assert.equal(withoutText.at(-1).reason.kind, 'tool-calls')
})
