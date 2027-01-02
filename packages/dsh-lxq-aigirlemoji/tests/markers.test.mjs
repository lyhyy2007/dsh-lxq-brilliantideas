import assert from 'node:assert/strict'
import test from 'node:test'

import {
  appendImageMarkdown, createMarkerLineMachine, emojiMarkdown, extractMarkersFromText, parseMarkerLine,
} from '../lib/markers.js'

test('parseMarkerLine 只接受独占一行的标记', () => {
  assert.equal(parseMarkerLine('[表情:DeepSeek07]'), 'DeepSeek07')
  assert.equal(parseMarkerLine('  [表情：DeepSeek 07]  '), 'DeepSeek 07')
  assert.equal(parseMarkerLine('【表情:DeepSeek07】\r'), 'DeepSeek07')
  assert.equal(parseMarkerLine('正文 [表情:DeepSeek07]'), undefined)
  assert.equal(parseMarkerLine('`[表情:DeepSeek07]`'), undefined)
  assert.equal(parseMarkerLine('- [表情:DeepSeek07]'), undefined)
  assert.equal(parseMarkerLine('[表情:DeepSeek07] 后面还有字'), undefined)
  assert.equal(parseMarkerLine('[表情:]'), undefined)
  assert.equal(parseMarkerLine('[其他:DeepSeek07]'), undefined)
})

test('extractMarkersFromText 删除标记行并保留其余内容', () => {
  const input = '第一段\n\n[表情:DeepSeek07]\n\n最后一段\n[表情：无]'
  const { text, markers } = extractMarkersFromText(input)
  assert.deepEqual(markers, ['DeepSeek07', '无'])
  assert.equal(text, '第一段\n\n\n最后一段')
  // 行内与代码块里的示例保持原样
  const inline = '格式写作 `[表情:DeepSeek07]`，或者正文里 [表情:DeepSeek06] 这样。'
  assert.deepEqual(extractMarkersFromText(inline), { text: inline, markers: [] })
})

test('createMarkerLineMachine 普通文本立即透传', () => {
  const machine = createMarkerLineMachine()
  assert.equal(machine.feed('你好，'), '你好，')
  assert.equal(machine.feed('这是一段没有换行的普通回复。'), '这是一段没有换行的普通回复。')
  assert.equal(machine.end(), '')
  assert.deepEqual(machine.markers, [])
})

test('createMarkerLineMachine 识别标记行、去掉行首空白与末尾换行', () => {
  const machine = createMarkerLineMachine()
  let out = ''
  for (const piece of ['好的，搞定了。\n\n  [表', '情:Deep', 'Seek07] \n下一行']) out += machine.feed(piece)
  out += machine.end()
  assert.equal(out, '好的，搞定了。\n\n下一行')
  assert.deepEqual(machine.markers, ['DeepSeek07'])
})

test('createMarkerLineMachine 结尾没有换行的标记也能识别', () => {
  const machine = createMarkerLineMachine()
  let out = machine.feed('完成。\n[表情:DeepSeek07]')
  out += machine.end()
  assert.equal(out, '完成。\n')
  assert.deepEqual(machine.markers, ['DeepSeek07'])
})

test('createMarkerLineMachine 只在独占一行时吞掉标记，行内示例原样保留', () => {
  const machine = createMarkerLineMachine()
  const raw = '示例：[表情:DeepSeek07] 这样写；\n`[表情:DeepSeek06]` 也行。'
  let out = machine.feed(raw)
  out += machine.end()
  assert.equal(out, raw)
  assert.deepEqual(machine.markers, [])
})

test('createMarkerLineMachine 不完整的标记行按普通文本输出', () => {
  const machine = createMarkerLineMachine()
  let out = machine.feed('开头\n[表情:DeepSeek')
  out += machine.end()
  assert.equal(out, '开头\n[表情:DeepSeek')
  assert.deepEqual(machine.markers, [])
  const machine2 = createMarkerLineMachine()
  let out2 = machine2.feed('[表情:DeepSeek07] 后面还有字\n下一行')
  out2 += machine2.end()
  assert.equal(out2, '[表情:DeepSeek07] 后面还有字\n下一行')
  assert.deepEqual(machine2.markers, [])
})

test('代码围栏里的标记示例原样保留，不解析、不吞掉；围栏外的标记照常识别', () => {
  const input = '示例：\n```\n[表情:DeepSeek06]\n```\n正文。\n[表情:DeepSeek07]'
  const block = extractMarkersFromText(input)
  assert.deepEqual(block.markers, ['DeepSeek07'])
  assert.ok(block.text.includes('```\n[表情:DeepSeek06]\n```'))
  assert.equal(block.text.includes('DeepSeek07'), false)
  const machine = createMarkerLineMachine()
  let out = ''
  for (const piece of [input.slice(0, 7), input.slice(7, 19), input.slice(19, 42), input.slice(42)]) out += machine.feed(piece)
  out += machine.end()
  assert.deepEqual(machine.markers, ['DeepSeek07'])
  assert.ok(out.includes('```\n[表情:DeepSeek06]\n```'))
  assert.equal(out.includes('[表情:DeepSeek07]'), false)
  // 未闭合的围栏：直到文本结束都按代码原样输出，不把里面的标记当作选图指令。
  const unclosed = createMarkerLineMachine()
  let raw = unclosed.feed('说明\n~~~\n[表情:DeepSeek06]\n')
  raw += unclosed.end()
  assert.ok(raw.includes('[表情:DeepSeek06]'))
  assert.deepEqual(unclosed.markers, [])
})

test('createMarkerLineMachine 逐字符喂入与整块喂入结果一致（含 CRLF）', () => {
  const raw = '第一行\r\n  【表情：DeepSeek07】\r\n\r\n正文 [表情:DeepSeek06]\r\n[表情:无]\r\n'
  const whole = createMarkerLineMachine()
  const a = whole.feed(raw) + whole.end()
  const split = createMarkerLineMachine()
  let b = ''
  for (const ch of raw) b += split.feed(ch)
  b += split.end()
  assert.equal(b, a)
  assert.deepEqual(split.markers, ['DeepSeek07', '无'])
  assert.deepEqual(whole.markers, split.markers)
  assert.equal(a.includes('DeepSeek07'), false)
  assert.equal(a.includes('正文 [表情:DeepSeek06]'), true)
})

test('emojiMarkdown 使用 AI娘表情包 前缀的 alt，并做括号清理', () => {
  const md = emojiMarkdown({ id: 'X', label: '测试(含括号)[方括号]' }, 'http://127.0.0.1:1/a?key=X')
  assert.equal(md, '![AI娘表情包·测试 含括号 方括号](http://127.0.0.1:1/a?key=X)')
})

test('appendImageMarkdown 在正文与图片间只留一个空行', () => {
  const md = '![x](u)'
  assert.equal(appendImageMarkdown('', md), md)
  assert.equal(appendImageMarkdown('正文', md), '正文\n\n' + md)
  assert.equal(appendImageMarkdown('正文\n', md), '正文\n\n' + md)
  assert.equal(appendImageMarkdown('正文\n\n', md), '正文\n\n' + md)
})
