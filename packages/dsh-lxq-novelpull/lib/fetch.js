// Small HTTP helper around the runtime's global fetch (Node/Electron).

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36'

export class FetchError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'FetchError'
    this.status = status || 0
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function makeSignal(timeoutMs, signal) {
  const parts = [AbortSignal.timeout(timeoutMs)]
  if (signal) parts.push(signal)
  if (typeof AbortSignal.any === 'function') return AbortSignal.any(parts)
  return parts[0]
}

function parseRetryAfter(value) {
  if (!value) return null
  const n = Number(value)
  if (Number.isFinite(n) && n >= 0) return Math.min(90000, n * 1000)
  const t = Date.parse(value)
  if (Number.isFinite(t)) return Math.min(90000, Math.max(0, t - Date.now()))
  return null
}

export async function fetchBuffer(url, opts = {}) {
  const { timeoutMs = 25000, retries = 2, headers = {}, signal, maxRateLimitWaitMs = 60000 } = opts
  let lastErr
  let transientErrors = 0
  let rateHits = 0
  for (;;) {
    let res
    try {
      res = await fetch(url, {
        redirect: 'follow',
        headers: {
          'user-agent': UA,
          'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'zh-CN,zh;q=0.9,en;q=0.6',
          ...headers,
        },
        signal: makeSignal(timeoutMs, signal),
      })
    } catch (e) {
      lastErr = e
      if (e && e.name === 'AbortError' && signal && signal.aborted) break
      if (transientErrors >= retries) break
      transientErrors++
      await sleep(400 * transientErrors + Math.random() * 200)
      continue
    }
    if (res.ok) {
      const buffer = Buffer.from(await res.arrayBuffer())
      return {
        buffer,
        status: res.status,
        url: res.url || url,
        contentType: res.headers.get('content-type') || '',
        lastModified: res.headers.get('last-modified') || '',
        etag: res.headers.get('etag') || '',
      }
    }
    const status = res.status
    lastErr = new FetchError('HTTP ' + status, status)
    // Rate limiting (Cloudflare / origin): honour Retry-After, otherwise exponential backoff.
    if (status === 429 || status === 503) {
      if (rateHits >= 5) break
      const ra = parseRetryAfter(res.headers.get('retry-after'))
      let wait = ra != null ? ra : Math.min(maxRateLimitWaitMs, 2500 * Math.pow(2, rateHits))
      wait = Math.min(wait, maxRateLimitWaitMs)
      rateHits++
      await sleep(wait + Math.random() * 400)
      continue
    }
    const retryable = status === 408 || status === 502 || status === 504 || status === 403
    if (!retryable || transientErrors >= retries) break
    transientErrors++
    await sleep(350 * transientErrors + Math.random() * 150)
  }
  throw lastErr || new FetchError('request failed')
}

function sniffCharset(buffer, contentType) {
  let cs = (contentType.match(/charset\s*=\s*["']?([\w-]+)/i) || [])[1]
  if (!cs) {
    const head = buffer.subarray(0, 4096).toString('latin1')
    cs = (head.match(/<meta[^>]+charset\s*=\s*["']?([\w-]+)/i) || [])[1]
  }
  return (cs || 'utf-8').toLowerCase()
}

export function decodeBuffer(buffer, contentType = '') {
  let cs = sniffCharset(buffer, contentType)
  if (/^(gb2312|gbk|gb_2312-80)$/.test(cs)) cs = 'gb18030'
  if (/^utf-?8$/.test(cs)) {
    try { return new TextDecoder('utf-8', { fatal: false }).decode(buffer) } catch { return buffer.toString('utf8') }
  }
  try { return new TextDecoder(cs, { fatal: false }).decode(buffer) } catch { /* fall through */ }
  try { return new TextDecoder('gb18030', { fatal: false }).decode(buffer) } catch { return buffer.toString('utf8') }
}

export async function fetchText(url, opts = {}) {
  const r = await fetchBuffer(url, opts)
  return { ...r, text: decodeBuffer(r.buffer, r.contentType) }
}

export function isHttpUrl(u) {
  try { const x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:' } catch { return false }
}
