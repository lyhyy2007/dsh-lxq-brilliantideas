/**
 * 表情标记 `[表情:DeepSeek06]` 的解析。
 *
 * 只认独占一行的标记：这样回复里教用户写法、代码示例或行内提到标记时不会被误吞。
 * 流式输出时用一个小状态机逐字符判断行首，普通文本可以立刻透传，只有看起来像标记的行首会被短暂扣住。
 */

const MARKER_LINE = /^[ \t]*[[【][ \t]*表情[ \t]*[:：][ \t]*(.+?)[ \t]*[\]】][ \t]*$/
const OPENER_CLOSER = Object.freeze({ '[': ']', '【': '】' })
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/

/** 解析单独一行；不是标记行时返回 undefined。 */
export function parseMarkerLine(line) {
  const text = String(line ?? '').replace(/\r$/, '')
  const match = MARKER_LINE.exec(text)
  if (!match) return undefined
  const raw = match[1].trim()
  return raw === '' ? undefined : raw
}

/**
 * 非流式解析整段文本：删掉所有独占一行的标记，并返回按出现顺序排列的标记值。
 * @returns {{ text: string, markers: string[] }}
 */
export function extractMarkersFromText(text) {
  const markers = []
  const kept = []
  let fence
  for (const line of String(text ?? '').split('\n')) {
    const bare = line.replace(/\r$/, '')
    if (fence !== undefined) {
      kept.push(line)
      if (isFenceClose(bare, fence)) fence = undefined
      continue
    }
    const opening = FENCE_OPEN.exec(bare)
    if (opening !== null) {
      fence = { char: opening[1][0], length: opening[1].length }
      kept.push(line)
      continue
    }
    const raw = parseMarkerLine(line)
    if (raw !== undefined) {
      markers.push(raw)
      continue
    }
    kept.push(line)
  }
  return { text: kept.join('\n'), markers }
}

function isFenceClose(line, fence) {
  const trimmed = line.replace(/^ {0,3}/, '').trimEnd()
  if (trimmed.length < fence.length) return false
  for (const ch of trimmed) if (ch !== fence.char) return false
  return true
}

/**
 * 流式行首状态机。
 * - `feed(chunk)` 返回当前可以安全透传的文本（不含被吞掉的标记行）；
 * - `end()` 在文本块结束时调用，冲刷残留内容；
 * - `markers` 收集已确认的标记值。
 */
export function createMarkerLineMachine() {
  let state = 'leading'
  let pending = ''
  let closer = ']'
  let fence
  const markers = []

  function reset() {
    state = 'leading'
    pending = ''
    closer = ']'
    fence = undefined
  }

  function leaveToBody() {
    state = 'body'
  }

  function feed(chunk) {
    let out = ''
    const text = String(chunk ?? '')
    for (const ch of text) {
      // 代码围栏内部原样透传（按行缓冲以便识别收尾围栏），不解析任何表情标记。
      if (fence !== undefined) {
        pending += ch
        if (ch === '\n') {
          out += pending
          const bare = pending.replace(/\n$/, '').replace(/\r$/, '')
          if (isFenceClose(bare, fence)) fence = undefined
          pending = ''
          state = 'leading'
        }
        continue
      }
      if (state === 'body') {
        out += ch
        if (ch === '\n') state = 'leading'
        continue
      }
      pending += ch
      switch (state) {
        case 'leading': {
          if (ch === ' ' || ch === '\t') break
          if (ch === '`' || ch === '~') {
            state = 'fenceOpen'
            break
          }
          if (ch === '[' || ch === '【') {
            closer = OPENER_CLOSER[ch]
            state = 'afterOpen'
          } else if (ch === '\n' || ch === '\r') {
            out += pending
            pending = ''
            state = 'leading'
          } else {
            out += pending
            pending = ''
            leaveToBody()
          }
          break
        }
        case 'fenceOpen': {
          if (ch !== '\n') break
          const bare = pending.replace(/\n$/, '').replace(/\r$/, '')
          const opening = FENCE_OPEN.exec(bare)
          out += pending
          pending = ''
          state = 'leading'
          if (opening !== null) fence = { char: opening[1][0], length: opening[1].length }
          break
        }
        case 'afterOpen': {
          if (ch === '表') state = 'afterTable'
          else { out += pending; pending = ''; leaveToBody() }
          break
        }
        case 'afterTable': {
          if (ch === '情') state = 'afterEmotion'
          else { out += pending; pending = ''; leaveToBody() }
          break
        }
        case 'afterEmotion': {
          if (ch === ':' || ch === '：') state = 'key'
          else { out += pending; pending = ''; leaveToBody() }
          break
        }
        case 'key': {
          if (ch === '\n' || ch === '\r') {
            out += pending
            pending = ''
            state = 'leading'
          } else if (ch === closer) {
            state = 'afterClose'
          }
          break
        }
        case 'afterClose': {
          if (ch === ' ' || ch === '\t' || ch === '\r') break
          if (ch === '\n') {
            const raw = parseMarkerLine(pending.replace(/\n$/, ''))
            if (raw !== undefined) markers.push(raw)
            pending = ''
            state = 'leading'
          } else {
            // 收尾符后面还有别的字：整行都是普通文本。
            out += pending
            pending = ''
            state = ch === '\n' ? 'leading' : 'body'
          }
          break
        }
        default: {
          out += pending
          pending = ''
          leaveToBody()
        }
      }
    }
    return out
  }

  function end() {
    let out = ''
    if (fence !== undefined || state === 'fenceOpen') {
      // 未闭合的代码围栏/围栏首行：原样输出。
      out += pending
    } else if (state === 'afterClose') {
      const raw = parseMarkerLine(pending)
      if (raw !== undefined) markers.push(raw)
    } else if (pending !== '') {
      out += pending
    }
    reset()
    return out
  }

  return { feed, end, markers }
}

/** 生成聊天里的表情图片 Markdown；alt 以 `AI娘表情包` 开头，便于识别与无障碍朗读。 */
export function emojiMarkdown(entry, url) {
  const alt = `AI娘表情包·${entry.label || entry.id}`.replace(/[\[\]()\r\n]/g, ' ').replace(/\s+/g, ' ').trim()
  return `![${alt}](${url})`
}

/** 在已有文本后追加图片 Markdown；正文与图片之间留一个空行。 */
export function appendImageMarkdown(base, markdown) {
  const text = String(base ?? '')
  if (text === '') return markdown
  if (text.endsWith('\n\n')) return `${text}${markdown}`
  if (text.endsWith('\n')) return `${text}\n${markdown}`
  return `${text}\n\n${markdown}`
}
