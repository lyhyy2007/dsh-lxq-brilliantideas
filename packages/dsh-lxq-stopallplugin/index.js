/**
 * dsh-lxq-stopallplugin —— Host 半部。
 *
 * 在宿主自带的 HTTP 服务上注册三条仅限同源 POST 的 JSON 接口：
 *   POST /lxq-stopall/stop       停用所有已启用、已安装的非官方 bundle（保留本插件所在 bundle，直到用户作出选择）
 *   POST /lxq-stopall/stop-self  停用本插件所在的 bundle（「取消」时调用）
 *   POST /lxq-stopall/restart    安排重启 DSH，并在重启前停用本插件所在的 bundle
 *
 * 客户端半部（client.js）负责工具栏按钮、重启提示与倒计时。
 * 实际的重启动作交给独立的 restart-helper.cjs 进程，这样即使宿主被停用或退出，重启也能完成。
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
/** 本子包的插件模块名，也是它在组合包补丁里的行 id。 */
const SELF_MODULE = 'dsh-lxq-stopallplugin'
/** 找不到所属 bundle 时的兜底：本子包随「奇思妙想」组合包一起安装。 */
const FALLBACK_SELF_BUNDLE = 'dsh-lxq-brilliantideas'
/** 这些 application 结果都表示停用已经被持久化接受。 */
const ACCEPTED = new Set(['applied', 'restart-required', 'overridden'])

const errorText = (error) => (error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error))

/** 官方桌面端由 Electron 主进程 fork 出 dsh-desktop-host，并通过 IPC 连接。 */
function isDesktopHost() {
  const entry = String(process.argv[1] ?? '').replace(/\\/g, '/')
  return typeof process.send === 'function' && entry.includes('dsh-desktop-host')
}

export function apply(ctx) {
  ctx.inject(['webServer', 'pluginManager'], (hostCtx) => {
    const { webServer, pluginManager } = hostCtx
    let restarting = false

    const sendJson = (response, status, payload) => {
      if (response.writableEnded || response.headersSent) return
      response.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      })
      response.end(JSON.stringify(payload))
    }

    /**
     * 只接受同源的 POST：
     * - 浏览器同源 fetch 自带与 Host 一致的 Origin；桌面端经 dsh-app://app 转发时会剥掉 Origin、带上 Host 的登录 cookie。
     * - 认证本身由 webServer 路由默认的 auth: required 负责。
     */
    const refuse = (request, response) => {
      if (request.method !== 'POST') {
        response.setHeader('allow', 'POST')
        sendJson(response, 405, { ok: false, error: '只支持 POST 请求' })
        return true
      }
      const origin = typeof request.headers.origin === 'string' ? request.headers.origin : ''
      if (origin !== '') {
        const host = typeof request.headers.host === 'string' ? request.headers.host : ''
        const sameHost = host !== '' && (origin === `http://${host}` || origin === `https://${host}`)
        if (origin !== 'dsh-app://app' && !sameHost) {
          sendJson(response, 403, { ok: false, error: '拒绝跨站请求' })
          return true
        }
      } else {
        const site = typeof request.headers['sec-fetch-site'] === 'string' ? request.headers['sec-fetch-site'] : ''
        if (site !== '' && site !== 'same-origin' && site !== 'none') {
          sendJson(response, 403, { ok: false, error: '拒绝跨站请求' })
          return true
        }
      }
      return false
    }

    /** 读取当前 bundle 清单，并找出承载本插件的 bundle。 */
    const inspectBundles = async () => {
      const bundles = await pluginManager.listBundles({})
      const list = Array.isArray(bundles) ? bundles : []
      const self = list.find((bundle) => Array.isArray(bundle?.rows)
        && bundle.rows.some((row) => row?.rowId === SELF_MODULE || row?.moduleName === SELF_MODULE))
      return {
        self,
        selfName: typeof self?.name === 'string' && self.name !== '' ? self.name : FALLBACK_SELF_BUNDLE,
        targets: list.filter((bundle) => bundle?.official === false && bundle?.installed === true && bundle?.enabled === true),
      }
    }

    const applyStop = async (bundle) => {
      try {
        const result = await pluginManager.setBundleEnabled(bundle.name, false)
        if (result && ACCEPTED.has(result.application)) return { ok: true, result }
        return { ok: false, result, error: errorText(result?.error?.message ?? result?.error ?? `application: ${String(result?.application)}`) }
      } catch (error) {
        return { ok: false, error: errorText(error) }
      }
    }

    /** 点击「停用插件」：停用除自身所属 bundle 外的所有候选。 */
    const handleStop = async (request, response) => {
      if (refuse(request, response)) return
      try {
        const { targets, self, selfName } = await inspectBundles()
        const stopped = []
        const failed = []
        for (const bundle of targets) {
          if (bundle.name === selfName) continue
          const outcome = await applyStop(bundle)
          if (outcome.ok) stopped.push(bundle.name)
          else failed.push({ name: bundle.name, error: outcome.error })
        }
        sendJson(response, 200, {
          ok: true,
          stopped,
          failed,
          self: { name: selfName, enabled: self?.enabled === true },
        })
      } catch (error) {
        sendJson(response, 500, { ok: false, error: errorText(error) })
      }
    }

    /** 停用本插件所在的 bundle，返回与 /stop 相同风格的失败描述。 */
    const stopSelf = async () => {
      const { self, selfName } = await inspectBundles()
      if (!self || self.enabled !== true) {
        return { ok: true, name: selfName, changed: false, application: 'applied' }
      }
      const outcome = await applyStop(self)
      if (!outcome.ok) return { ok: false, name: selfName, error: outcome.error }
      return { ok: true, name: selfName, changed: outcome.result?.changed === true, application: outcome.result?.application }
    }

    const handleStopSelf = async (request, response) => {
      if (refuse(request, response)) return
      try {
        sendJson(response, 200, await stopSelf())
      } catch (error) {
        sendJson(response, 500, { ok: false, error: errorText(error) })
      }
    }

    /**
     * 启动独立的重启助手。它先等 gate 文件出现（最多 gateTimeoutMs，确保「停用自身」的配置已落盘），
     * 然后结束旧进程并按原方式启动新的 DSH。返回 gate 文件路径。
     */
    const startRestartHelper = (port) => {
      const dir = mkdtempSync(join(tmpdir(), 'dsh-lxq-stopall-'))
      const gatePath = join(dir, 'go')
      const configPath = join(dir, 'restart.json')
      const logPath = join(dir, 'restart.log')
      const desktop = isDesktopHost()
      const config = {
        mode: desktop ? 'desktop' : 'web',
        exe: process.execPath,
        args: process.argv.slice(1),
        cwd: process.cwd(),
        pid: process.pid,
        mainPid: desktop ? process.ppid : undefined,
        port: typeof port === 'number' ? port : undefined,
        gatePath,
        log: logPath,
        gateTimeoutMs: 4000,
      }
      writeFileSync(configPath, JSON.stringify(config), 'utf8')
      const child = spawn(process.execPath, [join(HERE, 'restart-helper.cjs'), configPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        cwd: process.cwd(),
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      })
      if (!child.pid) throw new Error('重启助手进程没有启动')
      child.unref()
      return gatePath
    }

    const handleRestart = async (request, response) => {
      if (refuse(request, response)) return
      if (restarting) {
        sendJson(response, 202, { ok: true, alreadyScheduled: true })
        return
      }
      let gatePath
      try {
        const port = request.socket && typeof request.socket.localPort === 'number' ? request.socket.localPort : undefined
        gatePath = startRestartHelper(port)
      } catch (error) {
        sendJson(response, 500, { ok: false, error: `无法启动重启助手：${errorText(error)}` })
        return
      }
      restarting = true
      sendJson(response, 202, { ok: true, scheduled: true })
      // 响应已经发出；接下来停用自身，并在配置写入后放行重启助手（await 的收尾不会因本插件被卸载而丢失）。
      setImmediate(() => {
        Promise.resolve()
          .then(() => stopSelf())
          .then((result) => {
            if (!result.ok) console.error(`[dsh-lxq-stopallplugin] 重启前停用自身失败：${result.error ?? '未知错误'}`)
          })
          .catch((error) => {
            console.error(`[dsh-lxq-stopallplugin] 重启前停用自身失败：${errorText(error)}`)
          })
          .then(() => {
            try {
              writeFileSync(gatePath, 'go', 'utf8')
            } catch (error) {
              console.error(`[dsh-lxq-stopallplugin] 无法放行重启助手：${errorText(error)}`)
            }
          })
      })
    }

    hostCtx.effect(() => webServer.register({
      kind: 'exact',
      path: '/lxq-stopall/stop',
      handler: handleStop,
    }), 'dsh-lxq-stopallplugin: stop route')

    hostCtx.effect(() => webServer.register({
      kind: 'exact',
      path: '/lxq-stopall/stop-self',
      handler: handleStopSelf,
    }), 'dsh-lxq-stopallplugin: stop-self route')

    hostCtx.effect(() => webServer.register({
      kind: 'exact',
      path: '/lxq-stopall/restart',
      handler: handleRestart,
    }), 'dsh-lxq-stopallplugin: restart route')
  })
}
