(function () {
  'use strict'

  var STYLES = `
.lxq-sap-toolbarSlot{display:inline-flex;align-items:center;order:-1;min-width:0}
.lxq-sap-toolbarBtn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 12px;border:0;border-radius:var(--dsw-radius-md,10px);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:20px;white-space:nowrap;cursor:pointer;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l2))}
.lxq-sap-toolbarBtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1))}
.lxq-sap-toolbarBtn:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active,var(--dsw-alias-bg-layer-1))}
.lxq-sap-toolbarBtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.lxq-sap-toolbarBtn:disabled{cursor:not-allowed;opacity:.55}
.lxq-sap-toolbarBtn svg{flex:none}
.lxq-sap-modalRoot{box-sizing:border-box;pointer-events:auto;position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px}
.lxq-sap-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.45));backdrop-filter:var(--dsw-mask-blur,blur(2px))}
.lxq-sap-dialog{box-sizing:border-box;position:relative;z-index:1;width:min(440px,100%);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:24px;border-radius:var(--dsw-radius-panel,16px);background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1)));color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent,0 16px 48px rgba(0,0,0,.32));animation:lxq-sap-enter 140ms ease-out}
@keyframes lxq-sap-enter{from{opacity:0;transform:scale(.98)}to{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.lxq-sap-dialog{animation:none}}
.lxq-sap-title{margin:0;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary)}
.lxq-sap-text{margin:0;font-size:14px;line-height:22px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.lxq-sap-count{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-overlay,transparent));color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}
.lxq-sap-count strong{font-size:20px;line-height:24px;font-weight:600;font-variant-numeric:tabular-nums;min-width:1.2em;text-align:center}
.lxq-sap-error{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.lxq-sap-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:6px}
.lxq-sap-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:72px;height:36px;padding:0 16px;border:0;border-radius:var(--dsw-radius-md,10px);font-family:inherit;font-size:14px;line-height:22px;cursor:pointer;color:var(--dsw-alias-label-primary);background:transparent}
.lxq-sap-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.lxq-sap-btn:disabled{cursor:not-allowed;opacity:.5}
.lxq-sap-btnOutline{box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l2)}
.lxq-sap-btnOutline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1))}
.lxq-sap-btnPrimary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));color:var(--dsw-alias-label-primary-foreground,#fff)}
.lxq-sap-btnPrimary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary))}
.lxq-sap-toast{box-sizing:border-box;pointer-events:auto;position:fixed;left:50%;bottom:32px;z-index:1001;transform:translateX(-50%);display:flex;align-items:center;gap:10px;max-width:min(560px,calc(100vw - 48px));padding:10px 12px 10px 14px;border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,.25));font-size:13px;line-height:20px}
.lxq-sap-toastText{min-width:0;overflow-wrap:anywhere}
.lxq-sap-toastClose{flex:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:16px;line-height:1;padding:2px 4px;border-radius:4px}
.lxq-sap-toastClose:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}
`

  var COUNTDOWN_SECONDS = 6
  var ICON = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.2v5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M4.9 4.9a4.8 4.8 0 1 0 6.2 0" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'

  /** 请求宿主路由：按 document.baseURI 解析相对路径，兼容 Web 与桌面端的 dsh-app://app 转发层。 */
  function apiUrl(path) {
    var relative = String(path).replace(/^\/+/, '')
    if (typeof document === 'undefined') return '/' + relative
    var url = new URL(relative, document.baseURI)
    return url.pathname + url.search
  }

  function messageOf(error) {
    return error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error)
  }

  async function postJson(path, body) {
    var response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
      cache: 'no-store',
      credentials: 'same-origin',
    })
    var payload = null
    try {
      payload = await response.json()
    } catch (error) {
      payload = null
    }
    if (!response.ok || !payload || payload.ok !== true) {
      var message = payload && payload.error ? String(payload.error) : 'HTTP ' + response.status
      throw new Error(message)
    }
    return payload
  }

  window.__ModuleLoader__.load({
    id: 'dsh-lxq-stopallplugin',
    meta: function () {
      return { stylesheets: { 'lib/client.css': { text: function () { return STYLES } } } }
    },
    factory: function (require) {
      var React = require('react')
      var h = React.createElement
      var useCallback = React.useCallback
      var useEffect = React.useEffect
      var useRef = React.useRef
      var useState = React.useState

      /**
       * 「停用插件」按钮 + 重启提示弹窗。
       *
       * 按钮由原生 DOM 管理并插到宿主「插件」页工具栏（[data-plugin-toolbar]）内、「刷新」按钮之前；
       * 宿主没有为这个位置提供插槽，所以组件注册在 shell.overlay 上，靠 MutationObserver 跟随工具栏的挂载与重排。
       * 重启提示直接渲染在 shell.overlay 里（fixed 定位、z-index 高于工具栏）。
       */
      function StopAllOverlay() {
        var dialogState = useState(null)
        var dialog = dialogState[0]
        var setDialog = dialogState[1]
        var remainingState = useState(COUNTDOWN_SECONDS)
        var remaining = remainingState[0]
        var setRemaining = remainingState[1]
        var stoppingState = useState(false)
        var stopping = stoppingState[0]
        var setStopping = stoppingState[1]
        var noticeState = useState(null)
        var notice = noticeState[0]
        var setNotice = noticeState[1]

        var openRef = useRef(false)
        var actionRef = useRef('idle')
        var brakingRef = useRef(false)
        var stopAllRef = useRef(null)
        var confirmRef = useRef(null)
        var cancelRef = useRef(null)
        var buttonRef = useRef(null)
        var cancelButtonRef = useRef(null)
        var confirmButtonRef = useRef(null)
        var confirmFnRef = useRef(null)
        var cancelFnRef = useRef(null)

        var stopAll = useCallback(async function () {
          if (brakingRef.current) return
          brakingRef.current = true
          setStopping(true)
          setNotice(null)
          try {
            var result = await postJson('/lxq-stopall/stop', {})
            var stopped = Array.isArray(result.stopped) ? result.stopped : []
            var failed = Array.isArray(result.failed) ? result.failed : []
            var self = result.self && typeof result.self === 'object' ? result.self : {}
            actionRef.current = 'idle'
            openRef.current = true
            var next = {
              phase: 'confirm',
              auto: true,
              stopped: stopped.length,
              failed: failed.length,
              failedNames: failed.map(function (item) { return item && item.name ? String(item.name) : '未知插件' }),
              selfName: typeof self.name === 'string' && self.name ? self.name : 'dsh-lxq-brilliantideas',
              selfEnabled: self.enabled !== false,
              deadline: Date.now() + COUNTDOWN_SECONDS * 1000,
              error: null,
            }
            setRemaining(COUNTDOWN_SECONDS)
            setDialog(next)
          } catch (error) {
            setNotice('停用插件失败：' + messageOf(error))
          } finally {
            brakingRef.current = false
            setStopping(false)
          }
        }, [])

        var confirm = useCallback(async function () {
          if (actionRef.current !== 'idle' || !openRef.current) return
          actionRef.current = 'confirm'
          setDialog(function (prev) {
            return prev ? Object.assign({}, prev, { phase: 'restarting', auto: false, error: null }) : prev
          })
          try {
            await postJson('/lxq-stopall/restart', {})
            // 宿主已安排重启：保持“正在重启…”直到进程退出或页面刷新。
          } catch (error) {
            actionRef.current = 'idle'
            setDialog(function (prev) {
              return prev ? Object.assign({}, prev, { phase: 'confirm', auto: false, error: '重启请求失败：' + messageOf(error) }) : prev
            })
          }
        }, [])

        var cancel = useCallback(async function () {
          if (actionRef.current !== 'idle' || !openRef.current) return
          actionRef.current = 'cancel'
          setDialog(function (prev) {
            return prev ? Object.assign({}, prev, { phase: 'cancelling', auto: false, error: null }) : prev
          })
          try {
            await postJson('/lxq-stopall/stop-self', {})
            actionRef.current = 'idle'
            openRef.current = false
            setDialog(null)
          } catch (error) {
            actionRef.current = 'idle'
            setDialog(function (prev) {
              return prev ? Object.assign({}, prev, { phase: 'confirm', auto: false, error: '取消失败：' + messageOf(error) }) : prev
            })
          }
        }, [])

        // 把回调同步给按钮、倒计时和键盘事件使用的最新闭包。
        stopAllRef.current = stopAll
        confirmRef.current = confirm
        cancelRef.current = cancel
        confirmFnRef.current = confirm
        cancelFnRef.current = cancel

        // 1) 把按钮挂进宿主「插件」页工具栏的最前面（即「刷新」按钮左侧）。
        useEffect(function () {
          var container = null
          var button = null
          var onStopClick = function () {
            if (stopAllRef.current) stopAllRef.current()
          }
          var mount = function () {
            var toolbar = document.querySelector('[data-plugin-toolbar]')
            if (!toolbar) {
              if (container && container.isConnected) container.remove()
              return
            }
            if (!container) {
              container = document.createElement('span')
              container.className = 'lxq-sap-toolbarSlot'
              container.setAttribute('data-lxq-stopall-slot', '')
              button = document.createElement('button')
              button.type = 'button'
              button.className = 'lxq-sap-toolbarBtn'
              button.setAttribute('data-lxq-stopall-button', '')
              button.innerHTML = ICON + '<span class="lxq-sap-toolbarLabel">停用插件</span>'
              button.addEventListener('click', onStopClick)
              container.appendChild(button)
              buttonRef.current = button
            }
            if (container.parentElement !== toolbar || toolbar.firstElementChild !== container) {
              toolbar.insertBefore(container, toolbar.firstElementChild)
            }
          }
          mount()
          var observer = new MutationObserver(mount)
          observer.observe(document.body || document.documentElement, { childList: true, subtree: true })
          return function () {
            observer.disconnect()
            if (container) container.remove()
            if (button) button.removeEventListener('click', onStopClick)
            buttonRef.current = null
          }
        }, [])

        // 2) 按钮文案 / 禁用状态跟随请求进度。
        useEffect(function () {
          var button = buttonRef.current
          if (!button) return
          button.disabled = stopping
          if (stopping) button.setAttribute('aria-busy', 'true')
          else button.removeAttribute('aria-busy')
          var label = button.querySelector('.lxq-sap-toolbarLabel')
          if (label) label.textContent = stopping ? '正在停用…' : '停用插件'
        }, [stopping])

        // 3) 弹窗显示期间每 200ms 按截止时间重算剩余秒数；到 0 触发确认（自动重启）。
        useEffect(function () {
          if (!dialog || dialog.phase !== 'confirm' || dialog.auto === false) return undefined
          var deadline = dialog.deadline
          var tick = function () {
            var left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
            setRemaining(left)
            if (left <= 0 && confirmFnRef.current) confirmFnRef.current()
          }
          tick()
          var timer = setInterval(tick, 200)
          return function () { clearInterval(timer) }
        }, [dialog])

        // 4) 键盘可达性：Escape 等同取消，Tab 限制在弹窗的两个按钮之间，打开时聚焦「取消」。
        var modalVisible = dialog !== null && (dialog.phase === 'confirm' || dialog.phase === 'cancelling')
        useEffect(function () {
          if (!modalVisible) return undefined
          var previous = document.activeElement
          var onKeyDown = function (event) {
            if (event.key === 'Escape') {
              if (typeof event.preventDefault === 'function') event.preventDefault()
              if (cancelFnRef.current) cancelFnRef.current()
              return
            }
            if (event.key !== 'Tab') return
            var cancelBtn = cancelButtonRef.current
            var confirmBtn = confirmButtonRef.current
            if (!cancelBtn || !confirmBtn) return
            event.preventDefault()
            var active = document.activeElement
            var next = event.shiftKey
              ? (active === confirmBtn ? cancelBtn : confirmBtn)
              : (active === cancelBtn ? confirmBtn : cancelBtn)
            if (next.disabled) next = next === cancelBtn ? confirmBtn : cancelBtn
            if (!next.disabled) next.focus()
          }
          document.addEventListener('keydown', onKeyDown, true)
          var focusTimer = setTimeout(function () {
            var btn = cancelButtonRef.current
            if (btn && !btn.disabled) btn.focus()
          }, 30)
          return function () {
            clearTimeout(focusTimer)
            document.removeEventListener('keydown', onKeyDown, true)
            if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus()
          }
        }, [modalVisible])

        var noticeNode = null
        if (notice !== null) {
          noticeNode = h('div', { className: 'lxq-sap-toast', role: 'alert' },
            h('span', { className: 'lxq-sap-toastText' }, notice),
            h('button', {
              type: 'button',
              className: 'lxq-sap-toastClose',
              'aria-label': '关闭提示',
              onClick: function () { setNotice(null) },
            }, '×'))
        }

        var dialogNode = null
        if (dialog !== null) {
          var restarting = dialog.phase === 'restarting'
          var cancelling = dialog.phase === 'cancelling'
          var busy = restarting || cancelling
          var title = restarting
            ? '正在重启 DeepSeek Harness…'
            : cancelling
              ? '正在停用并取消重启…'
              : '重启提示'
          var bodyText
          if (restarting) {
            bodyText = '正在停用本插件所在的插件包并重新启动，请稍候。重启期间进行中的回复与工具调用会中断，应用随后会自动重新打开。'
          } else if (cancelling) {
            bodyText = '正在停用本插件所在的插件包并取消自动重启，请稍候。'
          } else {
            bodyText = '已停用 ' + dialog.stopped + ' 个已安装的插件'
              + (dialog.failed > 0 ? '，' + dialog.failed + ' 个未能停用（' + dialog.failedNames.join('、') + '）' : '')
              + '。确认或倒计时结束时会连同本插件所在的插件包一起停用，并重启 DeepSeek Harness；点「取消」只停用本插件所在的插件包，不会重启。'
          }
          dialogNode = h('div', { className: 'lxq-sap-modalRoot' },
            h('div', { className: 'lxq-sap-mask', 'aria-hidden': 'true' }),
            h('div', {
              className: 'lxq-sap-dialog',
              role: 'alertdialog',
              'aria-modal': 'true',
              'aria-labelledby': 'lxq-stopall-title',
              'aria-describedby': 'lxq-stopall-desc',
              tabIndex: -1,
            },
            h('h2', { id: 'lxq-stopall-title', className: 'lxq-sap-title' }, title),
            h('p', { id: 'lxq-stopall-desc', className: 'lxq-sap-text' }, bodyText),
            !restarting && !cancelling
              ? h('div', { className: 'lxq-sap-count' },
                  h('span', null, '将在'),
                  h('strong', { role: 'timer', 'aria-label': '剩余 ' + remaining + ' 秒' }, String(remaining)),
                  h('span', null, '秒后自动重启'))
              : null,
            dialog.error
              ? h('p', { className: 'lxq-sap-error', role: 'alert' }, dialog.error)
              : null,
            h('div', { className: 'lxq-sap-actions' },
              h('button', {
                type: 'button',
                className: 'lxq-sap-btn lxq-sap-btnOutline',
                ref: cancelButtonRef,
                disabled: busy,
                onClick: function () { cancel() },
              }, cancelling ? '正在停用…' : '取消'),
              h('button', {
                type: 'button',
                className: 'lxq-sap-btn lxq-sap-btnPrimary',
                ref: confirmButtonRef,
                disabled: busy,
                onClick: function () { confirm() },
              }, restarting ? '正在重启…' : '确认'))
          ))
        }

        return h(React.Fragment, null, noticeNode, dialogNode)
      }

      return {
        inject: ['slots'],
        apply: function (ctx) {
          ctx.slots.inject('shell.overlay', function () {
            return ctx.slots.register({
              name: 'shell.overlay',
              id: 'dsh-lxq-stopallplugin',
            }, StopAllOverlay)
          })
        },
      }
    },
  })
})()
