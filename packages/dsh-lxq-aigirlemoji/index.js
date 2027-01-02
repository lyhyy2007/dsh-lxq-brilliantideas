/**
 * dsh-lxq-aigirlemoji —— AI娘表情包（Host 半部）。
 *
 * 只在会话结束时「让 AI 发一张合适的表情包」：
 * `llm/stream` 把最终回答末尾的 `[表情:key]` 独占行换成表情图片 Markdown；
 *    模型没写或写了无效标记时，按回复 + 用户最后一条输入的语境用场景说明兜底选一张。
 * 带工具调用的步骤只剥离标记、不发表情。本插件不参与任何提问流程：不监听
 * 提问相关事件，也不识别提问工具调用，与带图提问子插件互不依赖。
 *
 * 图片读取用户本机的大肥鱼表情包目录，写成指向本机绝对路径的 Markdown 图片
 * `![alt](C:/…/表情包/xxx.jpg)`；DSH 聊天区自带本地图片解析，会通过 DSH 自己的
 * 本地文件映射（`api/file?path=…`，Web 同源鉴权 / 桌面端 `dsh-app://app/api/file`）
 * 把它显示出来。因此不需要自建 HTTP 路由或额外端口，也不联网、不上传，
 * 更不会把图片二进制/base64 放进模型上下文。
 */

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { markdownPathFor } from './lib/assets.js'
import { buildGuidance, loadCatalog } from './lib/catalog.js'
import { normalizeConfig } from './lib/config.js'
import { lastUserText, rewriteEmojiStream } from './lib/stream.js'

const HERE = dirname(fileURLToPath(import.meta.url))

export const name = 'dsh-lxq-aigirlemoji'
/** 所有依赖服务都按需查找，缺少 webServer 也能使用（图片显示只依赖客户端本地文件映射）。 */
export const inject = []

const TAG = '[dsh-lxq-aigirlemoji]'

function warn(message) {
  try {
    console.warn(`${TAG} ${message}`)
  } catch { /* 忽略日志失败 */ }
}

/** 子代理的最终报告会回到父代理上下文，不往里面塞表情图片。 */
function isSubagentSession(ctx, sessionId) {
  if (sessionId === undefined || sessionId === null) return false
  try {
    const agents = ctx.get('agents')
    const list = typeof agents?.list === 'function' ? agents.list() : []
    const agent = list.find(candidate => candidate?.session?.id === sessionId || candidate?.sessionId === sessionId)
    return agent?.session?.header?.origin === 'subagent'
  } catch {
    return false
  }
}

export function apply(ctx, rawConfig = {}) {
  const config = normalizeConfig(rawConfig)
  const catalog = loadCatalog({
    indexFile: join(HERE, 'lib', 'emoji-index.json'),
    scenesFile: config.scenesFile,
    emojiDir: config.emojiDir,
  })

  if (catalog.problem) warn(catalog.problem)
  if (catalog.usable.length === 0) {
    warn(`表情目录 ${config.emojiDir} 中找不到索引里的图片，表情包功能暂不可用；请检查 emojiDir 配置。`)
  } else if (catalog.missing.length > 0) {
    warn(`表情目录中缺少 ${catalog.missing.length}/${catalog.entries.length} 张索引图片（已忽略缺失项）。`)
  }
  try {
    console.log(`${TAG} 已加载：可用表情 ${catalog.usable.length}/${catalog.entries.length} 张，目录 ${config.emojiDir}`)
  } catch { /* 忽略日志失败 */ }

  if (catalog.usable.length === 0) return

  /** 表情图片在 Markdown 里的目标：本机绝对路径（已编码空格/括号），由 DSH 本地文件映射显示。 */
  const makeUrl = (entry) => markdownPathFor(catalog, entry)

  // 1. 系统提示：清单 + 使用规则，让模型自己按语境选择表情名。
  if (config.prompt) {
    const guidance = buildGuidance(catalog, config)
    if (guidance !== '') {
      ctx.inject(['systemPrompt'], (scope) => {
        scope.effect(() => scope.systemPrompt.section({
          name: 'dsh-lxq-aigirlemoji:guidance',
          order: 176,
          text: guidance,
        }), 'dsh-lxq-aigirlemoji: guidance')
      })
    }
  }
  // 2. 模型流：最终答复末尾的表情标记替换 / 兜底；带工具调用的步骤只剥离标记。
  ctx.on('llm/stream', (options, next) => {
    const source = next()
    if (options?.purpose !== undefined) return source
    if (isSubagentSession(ctx, options?.sessionId)) return source
    return rewriteEmojiStream(source, {
      catalog,
      config,
      makeUrl,
      contextText: lastUserText(options?.messages),
    })
  }, { global: true })
}
