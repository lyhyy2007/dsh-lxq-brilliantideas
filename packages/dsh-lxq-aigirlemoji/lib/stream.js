/**
 * `llm/stream` 改写：把模型写的独占行表情标记，变成一张表情图片的 Markdown。
 *
 * 只在**最终回答**（没有工具调用、正常 stop 的步骤）结束时发表情：把标记行换成表情图片，
 * 附在最后；模型没写标记时按回复 + 用户最后一条输入的语境关键词兜底选一张。
 * 带工具调用的步骤（无论调用的是哪个工具）只剥离标记，不发表情、不合成文本块；
 * 本插件不识别任何提问工具，改写过程与提问/问答流程无关。
 *
 * 图片目标为本机绝对路径 Markdown（见 lib/assets.js），由 DSH 自带的本地文件映射显示。
 *
 * 实现注意点：
 * - 文字块（text block）的 `block-end` 是权威内容（BlockAssembler 收到它以后会忽略后续 delta），
 *   因此文本块结束时先把 `block-end` 扣住，同时照常把 delta 流式透传给界面；
 * - 直到收到 `finish`，才知道这次模型调用有没有带 tool-call；
 * - 带工具调用的步骤只剥离标记，不发表情；
 * - 没有文本块时（纯工具调用 / 纯思考）保持原样。
 */

import { pickEmoji, resolveMarkers } from './catalog.js'
import {
  appendImageMarkdown, createMarkerLineMachine, emojiMarkdown,
} from './markers.js'

/** 取最后一条用户输入里的纯文本片段，用于兜底选图时补充语境（不参与任何改写）。 */
export function lastUserText(messages) {
  if (!Array.isArray(messages)) return ''
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]
    if (!message || message.role !== 'user') continue
    let text = ''
    if (typeof message.content === 'string') {
      text = message.content
    } else if (Array.isArray(message.content)) {
      text = message.content
        .filter(block => block && block.type === 'text' && typeof block.text === 'string')
        .map(block => block.text)
        .join('\n')
    }
    if (text.trim() !== '') return text.trim().slice(-2000)
  }
  return ''
}

/**
 * 包装一个模型流。
 * @param {AsyncIterable<object>} source - 上游适配器的原始 chunk 流。
 * @param {{
 *   catalog: object,
 *   config: { endOfTurn: boolean, fallback: boolean },
 *   makeUrl: (entry: object) => string | undefined,
 *   contextText?: string,
 *   onChoice?: (info: { entry?: object, reason: string }) => void,
 * }} options
 */
export async function* rewriteEmojiStream(source, options) {
  const { catalog, config, makeUrl, contextText = '' } = options
  const textStates = []
  const byIndex = new Map()
  const heldEnds = []
  let hasToolCall = false
  let finished = false

  const stateFor = (index) => {
    let state = byIndex.get(index)
    if (state === undefined) {
      state = { index, machine: createMarkerLineMachine(), text: '', sawDelta: false, ended: false }
      byIndex.set(index, state)
      textStates.push(state)
    }
    return state
  }

  for await (const chunk of source) {
    if (!chunk || typeof chunk.type !== 'string') {
      yield chunk
      continue
    }
    switch (chunk.type) {
      case 'block-start': {
        if (chunk.blockType === 'text') {
          stateFor(chunk.index)
        } else if (chunk.blockType === 'tool-call') {
          hasToolCall = true
        }
        yield chunk
        break
      }
      case 'text-delta': {
        const state = stateFor(chunk.index)
        state.sawDelta = true
        const out = state.machine.feed(chunk.text)
        if (out !== '') {
          state.text += out
          yield { type: 'text-delta', index: chunk.index, text: out }
        }
        break
      }
      case 'tool-call-delta': {
        hasToolCall = true
        yield chunk
        break
      }
      case 'block-end': {
        const block = chunk.block
        if (block && block.type === 'text') {
          const state = stateFor(chunk.index)
          if (!state.ended) {
            // 少数适配器只在 block-end 给出完整文本、没有 delta：此时把它当作一次 delta 处理。
            if (!state.sawDelta && typeof block.text === 'string' && block.text !== '') {
              state.sawDelta = true
              const out = state.machine.feed(block.text)
              if (out !== '') {
                state.text += out
                yield { type: 'text-delta', index: chunk.index, text: out }
              }
            }
            const tail = state.machine.end()
            state.ended = true
            if (tail !== '') {
              state.text += tail
              yield { type: 'text-delta', index: chunk.index, text: tail }
            }
          }
          state.block = block
          if (!state.held) {
            state.held = true
            heldEnds.push(state)
          }
          // 不立即转发文本 block-end：等 finish 时根据有无 tool-call 决定最终文本。
        } else {
          if (block && block.type === 'tool-call') hasToolCall = true
          yield chunk
        }
        break
      }
      case 'finish': {
        if (finished) {
          yield chunk
          break
        }
        finished = true
        // delta-only 流没有 block-end 时，在这里结束状态机。
        for (const state of textStates) {
          if (state.ended) continue
          const tail = state.machine.end()
          state.ended = true
          if (tail !== '') {
            state.text += tail
            yield { type: 'text-delta', index: state.index, text: tail }
          }
        }

        const reasonKind = chunk.reason && typeof chunk.reason === 'object' ? chunk.reason.kind : undefined
        const textMarkers = textStates.flatMap(state => state.machine.markers)
        const cleanText = textStates.map(state => state.text).join('\n')
        let chosen
        let why = 'none'
        if (config.endOfTurn && reasonKind === 'stop' && !hasToolCall) {
          // 最终回答：只认本步骤文本里的标记。
          const decision = resolveMarkers(textMarkers, catalog)
          if (decision.entry !== undefined) {
            chosen = decision.entry
            why = 'marker'
          } else if (!decision.optOut && config.fallback && cleanText.trim() !== '') {
            chosen = pickEmoji(catalog, `${contextText}\n${cleanText}`)
            why = 'fallback'
          } else if (decision.optOut) {
            why = 'opt-out'
          }
        } else if (hasToolCall) {
          why = 'tool-step'
        } else if (reasonKind !== 'stop') {
          why = 'not-stopped'
        }

        const target = [...textStates].reverse().find(state => state.text.trim() !== '') ?? textStates[textStates.length - 1]
        let appendedDelta = ''
        let attached = false
        if (chosen !== undefined && target !== undefined) {
          const url = makeUrl(chosen)
          if (typeof url === 'string' && url !== '') {
            const markdown = emojiMarkdown(chosen, url)
            const nextText = appendImageMarkdown(target.text, markdown)
            appendedDelta = nextText.slice(target.text.length)
            target.text = nextText
            attached = true
          } else {
            why = 'no-url'
          }
        }

        // 发出被扣住的文本 block-end（按它们在流中出现的顺序），需要时先补上表情 delta。
        for (const state of heldEnds) {
          if (state === target && appendedDelta !== '') {
            yield { type: 'text-delta', index: state.index, text: appendedDelta }
          }
          yield { type: 'block-end', index: state.index, block: { ...state.block, type: 'text', text: state.text } }
        }
        // delta-only 流没有 block-end，直接把追加的表情作为 delta 发出。
        if (appendedDelta !== '' && target !== undefined && !heldEnds.includes(target)) {
          yield { type: 'text-delta', index: target.index, text: appendedDelta }
        }
        if (typeof options.onChoice === 'function') {
          try {
            options.onChoice({ entry: attached ? chosen : undefined, reason: attached ? why : `${why}:not-rendered` })
          } catch { /* 日志回调不能影响回复 */ }
        }
        yield chunk
        break
      }
      default: {
        yield chunk
      }
    }
  }

  if (!finished) {
    // 上游没有给出 finish 就结束了：不补表情，但要把扣住的文本块收尾，保持文本与标记一致。
    for (const state of textStates) {
      if (state.ended) continue
      const tail = state.machine.end()
      state.ended = true
      if (tail !== '') {
        state.text += tail
        yield { type: 'text-delta', index: state.index, text: tail }
      }
    }
    for (const state of heldEnds) {
      yield { type: 'block-end', index: state.index, block: { ...state.block, type: 'text', text: state.text } }
    }
  }
}
