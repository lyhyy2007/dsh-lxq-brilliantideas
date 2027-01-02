import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

import { emojiMarkdown } from '../lib/markers.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')

function loadRegistration() {
  const source = readFileSync(join(ROOT, 'client.js'), 'utf8')
  let registration
  const sandbox = {
    window: { __ModuleLoader__: { load(value) { registration = value } } },
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  return registration
}

test('客户端模块只登记 meta 样式与空的插件入口，不 require 运行时模块', () => {
  const reg = loadRegistration()
  assert.equal(reg.id, 'dsh-lxq-aigirlemoji')
  assert.equal(typeof reg.meta, 'function')
  assert.equal(typeof reg.factory, 'function')
  const meta = reg.meta()
  const sheets = Object.values(meta.stylesheets)
  assert.equal(sheets.length, 1)
  const css = sheets[0].text({ asset: reference => reference })
  assert.equal(typeof css, 'string')
  const plugin = reg.factory(() => { throw new Error('客户端样式模块不应 require 任何运行时模块') })
  assert.equal(plugin.name, 'dsh-lxq-aigirlemoji')
  assert.equal(typeof plugin.apply, 'function')
  assert.equal(plugin.apply({}), undefined)
})

test('样式只限制聊天内联表情的最大宽度 200px、高度按比例；灯箱预览被排除', () => {
  const reg = loadRegistration()
  const css = Object.values(reg.meta().stylesheets)[0].text({ asset: reference => reference })
  // 命中点：emojiMarkdown 生成的 alt 前缀与样式里的属性前缀一致。
  const markdown = emojiMarkdown({ id: 'DeepSeek07', label: '好耶·开心欢呼' }, 'C:/fake/DeepSeek%2007.jpg')
  const alt = /^!\[([^\]]*)\]\(/.exec(markdown)[1]
  assert.ok(alt.startsWith('AI娘表情包·'))
  assert.ok(css.includes('img[alt^="AI娘表情包"]'))
  // 只限定最大宽度 200px，高度自动等比缩放；取消默认的高度上限。
  assert.match(css, /img\[alt\^="AI娘表情包"\]:not\(\[role="dialog"\] img\)\s*\{/)
  assert.match(css, /max-width:\s*200px;/)
  assert.match(css, /max-height:\s*none;/)
  assert.match(css, /width:\s*auto;/)
  assert.match(css, /height:\s*auto;/)
  // 不写死宽高、不放大、不用 !important，也不改动其它图片。
  assert.equal(/\bborder\s*:|padding\s*:|transform\s*:/.test(css), false)
  assert.equal(css.includes('!important'), false)
  assert.equal(css.includes('max-height: 360px'), false)
  assert.equal(/^\s*img\s*\{/m.test(css), false)
})

test('package.json 声明了 web 客户端入口并随包发布 client.js', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  assert.equal(pkg.exports['./client'], './client.js')
  assert.equal(pkg.files.includes('client.js'), true)
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.dsh.client.immediately, true)
})
