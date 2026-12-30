/**
 * dsh-lxq-stopallplugin 的独立重启助手（CommonJS，由宿主 Node 直接运行）。
 *
 * 用法：<node 或 Electron(ELECTRON_RUN_AS_NODE=1)> restart-helper.cjs <restart.json>
 *
 * 流程：
 *   1. 等待宿主写入 gate 文件（最多 gateTimeoutMs），确保「停用本插件」的配置已经落盘。
 *   2. 结束旧的 DSH 进程：
 *        - web 模式：结束配置里记录的宿主进程 pid；
 *        - desktop 模式：结束 Electron 主进程（mainPid）和 dsh-desktop-host 子进程（pid），不连带结束本助手。
 *   3. 等待进程与监听端口释放后，用原来的可执行文件和参数重新启动 DSH。
 *
 * 本脚本不向调用方输出任何内容；诊断信息写入配置里的 log 文件。
 */
'use strict'

const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')

const config = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))

function log(message) {
  try {
    fs.appendFileSync(config.log, `[${new Date().toISOString()}] ${message}\n`)
  } catch {
    /* 日志失败不影响重启 */
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return Boolean(error && error.code === 'EPERM')
  }
}

async function waitGone(pid, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!alive(pid)) return true
    await sleep(150)
  }
  return !alive(pid)
}

/** 温和地请求退出（POSIX 为 SIGTERM；Windows 为 TerminateProcess）。 */
function terminate(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return
  try {
    process.kill(pid)
  } catch (error) {
    log(`terminate ${pid} failed: ${error && error.message}`)
  }
}

/** 最后手段：带 /F 的 taskkill（不带 /T，避免连带杀掉本助手自己）。 */
function forceTerminate(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/PID', String(pid), '/F'], { stdio: 'ignore', windowsHide: true })
    } else {
      process.kill(pid, 'SIGKILL')
    }
  } catch (error) {
    log(`force terminate ${pid} failed: ${error && error.message}`)
  }
}

async function waitGate() {
  const deadline = Date.now() + (Number.isFinite(config.gateTimeoutMs) ? config.gateTimeoutMs : 4000)
  while (Date.now() < deadline) {
    if (fs.existsSync(config.gatePath)) return true
    await sleep(100)
  }
  return false
}

/** 端口仍可连接就说明旧服务还没有退出。 */
function portInUse(port) {
  return new Promise((resolve) => {
    if (!Number.isInteger(port) || port <= 0) {
      resolve(false)
      return
    }
    const socket = net.connect({ host: '127.0.0.1', port })
    let settled = false
    const finish = (inUse) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(inUse)
    }
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
    setTimeout(() => finish(false), 400)
  })
}

async function waitPortFree(port, timeoutMs) {
  if (!Number.isInteger(port) || port <= 0) return
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!(await portInUse(port))) return
    await sleep(150)
  }
}

async function main() {
  const gateSeen = await waitGate()
  log(`start: mode=${config.mode}, gate=${gateSeen ? 'seen' : 'timeout'}, pid=${config.pid}, mainPid=${config.mainPid ?? '-'}`)
  await sleep(200)

  if (config.mode === 'desktop') {
    // 桌面端：先结束 Electron 主进程，让窗口与渲染进程随之退出；再确保 Host 子进程结束。
    terminate(config.mainPid)
    let mainGone = await waitGone(config.mainPid, 4000)
    if (!mainGone) {
      forceTerminate(config.mainPid)
      mainGone = await waitGone(config.mainPid, 2000)
    }
    terminate(config.pid)
    await waitGone(config.pid, 2000)
    if (alive(config.pid)) forceTerminate(config.pid)
    await waitPortFree(config.port, 4000)
    await sleep(900)

    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    delete env.NODE_OPTIONS
    const exeDir = path.dirname(config.exe)
    // desktopArgs 只用于自动化测试时用替身程序代替真正的桌面应用；宿主不会提供它。
    const launchArgs = Array.isArray(config.desktopArgs) ? config.desktopArgs : []
    const child = spawn(config.exe, launchArgs, {
      detached: true,
      stdio: 'ignore',
      cwd: exeDir,
      env,
      windowsHide: false,
    })
    child.unref()
    log(`desktop relaunched pid=${child.pid ?? 'unknown'} (mainGone=${mainGone})`)
    return
  }

  // Web 模式：结束当前 Host 进程，再按原命令行重新启动。
  terminate(config.pid)
  let gone = await waitGone(config.pid, 6000)
  if (!gone) {
    forceTerminate(config.pid)
    gone = await waitGone(config.pid, 3000)
  }
  await waitPortFree(config.port, 4000)
  await sleep(400)
  const child = spawn(config.exe, Array.isArray(config.args) ? config.args : [], {
    detached: true,
    stdio: 'ignore',
    cwd: config.cwd || process.cwd(),
    env: process.env,
    windowsHide: true,
  })
  child.unref()
  log(`web relaunched pid=${child.pid ?? 'unknown'} (gone=${gone})`)
}

main().catch((error) => {
  log(`restart failed: ${error && error.stack ? error.stack : error}`)
})
