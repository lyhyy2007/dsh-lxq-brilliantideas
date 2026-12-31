// dsh-lxq-novelpull · 大肥鱼的小说库（拉取小说）— Client half.
// Registers the sidebar entry (sidebar.panellist) and the full main-area page (main slot).
(function () {
  'use strict'
  window.__ModuleLoader__.load({
    id: 'dsh-lxq-novelpull',
    factory: function (require) {
      var React = require('react')
      var h = React.createElement
      var useState = React.useState, useEffect = React.useEffect, useRef = React.useRef, useCallback = React.useCallback, useMemo = React.useMemo

      var API_BASE = 'api/dsh-lxq-novelpull'
      var TOC_WIDTH = 280

      function api(name, body) {
        var url = new URL(API_BASE + '/' + name, document.baseURI).toString()
        return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })
          .then(function (r) { return r.json().then(function (j) { return j }, function () { return null }) })
          .then(function (j) {
            if (!j) throw new Error('接口无响应')
            if (j.ok === false) throw new Error(j.error || '请求失败')
            return j
          })
      }

      // ── page-session memory: API cache + remembered page state ──────────────
      // Lives only in this page's JS memory: leaving the library (switching the main panel) and
      // coming back keeps the same view and data; a page reload or app restart clears it.
      var PAGE = { appState: null, view: 'store', detail: null, reader: null, storeView: null, shelfView: null, scroll: {}, sources: null }
      var UI_WS = null
      var API_CACHE = new Map()
      function apiCacheKey(name, body) { return name + '|' + JSON.stringify(body || {}) }
      function apiCached(name, body, opts) {
        var key = apiCacheKey(name, body)
        if (opts && opts.force) API_CACHE.delete(key)
        if (API_CACHE.has(key)) return API_CACHE.get(key)
        var p = api(name, body).catch(function (e) { API_CACHE.delete(key); throw e })
        API_CACHE.set(key, p)
        return p
      }
      function clearApiCache(prefix) {
        if (!prefix) { API_CACHE.clear(); return }
        Array.from(API_CACHE.keys()).forEach(function (k) { if (k.indexOf(prefix) === 0) API_CACHE.delete(k) })
      }
      function coverSrc(url) {
        if (!url) return ''
        try {
          var u = new URL(API_BASE + '/cover', document.baseURI)
          if (url.indexOf('local:') === 0) u.searchParams.set('local', url.slice(6))
          else u.searchParams.set('url', url)
          return u.toString()
        } catch (e) { return '' }
      }
      function clearLocalDetailCache() {
        try { Array.from(DETAIL_CACHE.keys()).forEach(function (k) { if (k.indexOf('local:') === 0) DETAIL_CACHE.delete(k) }) } catch (e) { /* ignore */ }
      }
      function clearLocalBookCaches() {
        clearApiCache('library')
        clearLocalDetailCache()
        PAGE.shelfView = null
      }

      function fmtCount(n) {
        n = Number(n) || 0
        if (n >= 100000000) return (n / 100000000).toFixed(2).replace(/\.?0+$/, '') + ' 亿'
        if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万'
        return String(n)
      }
      function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }

      // ═════════════════════════════ styles ═════════════════════════════

      var STYLES = `
.lxq-nv-root{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;flex:1 1 auto;box-sizing:border-box;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:14px;line-height:1.5;background:transparent;overflow:hidden}
.lxq-nv-root *{box-sizing:border-box}
.lxq-nv-head{flex:none;display:flex;align-items:center;gap:10px;padding:12px 22px 8px;position:relative;z-index:5}
.lxq-nv-brand{font-size:15px;font-weight:600;letter-spacing:.04em;white-space:nowrap;margin-right:6px}
.lxq-nv-tabs{display:flex;gap:4px;flex:1;min-width:0}
.lxq-nv-tab{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;height:32px;padding:0 14px;border-radius:10px;cursor:pointer}
.lxq-nv-tab:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}
.lxq-nv-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent);font-weight:600}
.lxq-nv-head-actions{display:flex;gap:8px;align-items:center}
.lxq-nv-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:0 0 48px;scrollbar-gutter:stable}
.lxq-nv-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border:0;border-radius:10px;font:inherit;font-size:13.5px;line-height:20px;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2);cursor:pointer;white-space:nowrap;transition:background .12s}
.lxq-nv-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 84%,transparent)}
.lxq-nv-btn:disabled{opacity:.45;cursor:not-allowed}
.lxq-nv-btn.primary{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,#fff);box-shadow:none;font-weight:600}
.lxq-nv-btn.primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);filter:brightness(1.07)}
.lxq-nv-btn.ghost{background:transparent;box-shadow:none}
.lxq-nv-btn.danger{color:var(--dsw-alias-state-error-primary)}
.lxq-nv-btn.hero{height:40px;padding:0 22px;font-size:14.5px;border-radius:12px}
.lxq-nv-input{height:36px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 42%,transparent);color:var(--dsw-alias-label-primary);padding:0 12px;font:inherit;font-size:14px;outline:none;min-width:0}
.lxq-nv-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.8}
.lxq-nv-input:focus{border-color:var(--dsw-alias-brand-primary)}
.lxq-nv-store-head{padding:8px 26px 0;display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.lxq-nv-searchform{display:flex;gap:8px;flex:1 1 300px;min-width:0;max-width:520px}
.lxq-nv-searchform .lxq-nv-input{flex:1}
.lxq-nv-site{font-size:12.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.lxq-nv-site b{color:var(--dsw-alias-label-primary);font-weight:600}
.lxq-nv-chips{display:flex;flex-wrap:wrap;gap:7px;padding:10px 26px 0}
.lxq-nv-chip{appearance:none;border:0;height:30px;padding:0 13px;border-radius:999px;font:inherit;font-size:13px;cursor:pointer;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 48%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l1)}
.lxq-nv-chip:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent)}
.lxq-nv-chip.small{height:26px;padding:0 11px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.lxq-nv-chipbar-label{font-size:12.5px;color:var(--dsw-alias-label-secondary);align-self:center;margin-right:2px}
.lxq-nv-section{padding:20px 26px 0}
.lxq-nv-sechead{display:flex;align-items:baseline;gap:10px;margin-bottom:10px}
.lxq-nv-sechead h2{margin:0;font-size:15px;font-weight:600;letter-spacing:.03em}
.lxq-nv-sechead .grow{flex:1}
.lxq-nv-hint{font-size:12.5px;color:var(--dsw-alias-label-secondary)}
.lxq-nv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.lxq-nv-bookcard{appearance:none;display:flex;gap:11px;align-items:flex-start;padding:10px;border:0;border-radius:14px;text-align:left;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 40%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l1);transition:background .12s,transform .12s;min-width:0}
.lxq-nv-bookcard:hover{background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 62%,transparent);transform:translateY(-1px)}
.lxq-nv-bcinfo{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.lxq-nv-bctitle{font-size:14px;font-weight:600;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.lxq-nv-bcauthor{font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lxq-nv-bcintro{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);opacity:.9;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.lxq-nv-tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:1px}
.lxq-nv-tag{font-size:11px;line-height:16px;padding:0 6px;border-radius:5px;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}
.lxq-nv-ranklist{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:2px 22px}
.lxq-nv-rankitem{appearance:none;display:flex;align-items:center;gap:10px;width:100%;padding:7px 8px;border:0;border-radius:9px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;text-align:left}
.lxq-nv-rankitem:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}
.lxq-nv-ranknum{flex:none;width:22px;text-align:center;font-size:13px;font-weight:600;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.lxq-nv-ranknum.top{color:var(--dsw-alias-brand-primary)}
.lxq-nv-ranktitle{flex:1;min-width:0;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lxq-nv-rankauthor{flex:none;font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap;max-width:110px;overflow:hidden;text-overflow:ellipsis}
.lxq-nv-loading{padding:36px 26px;color:var(--dsw-alias-label-secondary);font-size:13.5px}
.lxq-nv-error-box{padding:26px;color:var(--dsw-alias-state-error-primary);font-size:13.5px}
.lxq-nv-empty{padding:26px 0;color:var(--dsw-alias-label-secondary);font-size:13.5px}

/* covers */
.lxq-nv-cover{position:relative;flex:none;border-radius:6px;overflow:hidden;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 12px rgba(0,0,0,.2),inset 0 0 0 .5px rgba(0,0,0,.06);user-select:none}
.lxq-nv-cover-img{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
.lxq-nv-cover-sm{width:56px;height:77px}
.lxq-nv-cover-md{width:72px;height:99px}
.lxq-nv-cover-lg{width:140px;height:192px}
.lxq-nv-cover-spine{position:absolute;left:0;top:0;bottom:0;width:7%;background:linear-gradient(to right,rgba(0,0,0,.16),rgba(255,255,255,.02));}
.lxq-nv-cover-text{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"KaiTi","STKaiti","Kaiti SC","楷体","KaiTi_GB2312",serif;font-weight:400;line-height:1.1;z-index:1}
.lxq-nv-cover-sm .lxq-nv-cover-text{font-size:11.5px}
.lxq-nv-cover-md .lxq-nv-cover-text{font-size:14px}
.lxq-nv-cover-lg .lxq-nv-cover-text{font-size:25px}
.lxq-nv-cover-char{display:block;text-align:center}
.lxq-nv-badge{position:absolute;top:5px;right:5px;z-index:2;font-size:10px;line-height:15px;padding:0 6px;border-radius:6px;color:#3a3a3a;background:rgba(255,255,255,.78);font-family:system-ui,sans-serif;letter-spacing:.02em;box-shadow:0 1px 3px rgba(0,0,0,.15)}
.lxq-nv-cover-lg .lxq-nv-badge{font-size:11.5px;line-height:19px;padding:0 8px;top:8px;right:8px}

/* shelf */
.lxq-nv-libbar{padding:8px 26px 0;display:flex;flex-direction:column;gap:7px}
.lxq-nv-librow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.lxq-nv-librow .lxq-nv-input{flex:1;min-width:260px;max-width:620px}
.lxq-nv-libstatus{font-size:12.5px;color:var(--dsw-alias-label-secondary)}
.lxq-nv-libstatus.bad{color:var(--dsw-alias-state-error-primary)}
.lxq-nv-shelfcard{appearance:none;position:relative;display:flex;flex-direction:column;gap:8px;align-items:center;padding:12px 10px 11px;border:0;border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 38%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;text-align:center;min-width:0}
.lxq-nv-shelfcard:hover{background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 60%,transparent)}
.lxq-nv-shelfcard .title{font-size:13.5px;font-weight:600;max-width:100%;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.4}
.lxq-nv-shelfcard .sub{font-size:11.5px;color:var(--dsw-alias-label-secondary);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lxq-nv-shelfcard.pulling{cursor:default;opacity:.88}
.lxq-nv-shelfcard.pulling:hover{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 38%,transparent);transform:none}
.lxq-nv-shelfcard .sub.pullsub{color:var(--dsw-alias-brand-primary);font-weight:600;font-variant-numeric:tabular-nums}
.lxq-nv-coverwrap{position:relative;display:inline-flex;flex:none;line-height:0}
.lxq-nv-ring{position:absolute;left:0;top:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;border-radius:6px;background:rgba(12,14,18,.5);color:#fff;pointer-events:none}
.lxq-nv-ring svg{display:block;transform:rotate(-90deg)}
.lxq-nv-ring .num{position:absolute;font-size:12px;font-weight:700;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;text-shadow:0 1px 3px rgba(0,0,0,.45);font-family:system-ui,sans-serif}
.lxq-nv-ring.spin svg{animation:lxq-nv-ring-spin 1.15s linear infinite}
.lxq-nv-ring.spin .num{font-size:11px;letter-spacing:0}
@keyframes lxq-nv-ring-spin{from{transform:rotate(-90deg)}to{transform:rotate(270deg)}}
.lxq-nv-pullprog{margin:8px 0 10px;padding:10px 12px;border-radius:12px;max-width:440px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 46%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2)}
.lxq-nv-pullprog-line{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12.5px;color:var(--dsw-alias-label-primary);margin-bottom:2px}
.lxq-nv-pullprog-line .n{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
.lxq-nv-pullprog-sub{font-size:11.5px;color:var(--dsw-alias-label-secondary);margin-top:2px}
.lxq-nv-shelf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px}
.lxq-nv-menu{position:absolute;z-index:60;min-width:178px;padding:6px;border-radius:12px;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2));box-shadow:0 12px 34px rgba(0,0,0,.32),inset 0 0 0 .5px var(--dsw-alias-border-l2);display:flex;flex-direction:column;gap:1px}
.lxq-nv-menuitem{appearance:none;border:0;background:transparent;text-align:left;padding:8px 12px;border-radius:8px;font:inherit;font-size:13px;color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}
.lxq-nv-menuitem:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}
.lxq-nv-menuitem.danger{color:var(--dsw-alias-state-error-primary)}
.lxq-nv-menusep{height:1px;margin:4px 6px;background:var(--dsw-alias-border-l1)}

/* detail */
.lxq-nv-detail{padding:4px 28px 30px;max-width:1020px;width:100%;margin:0 auto}
.lxq-nv-backline{margin-bottom:6px}
.lxq-nv-detailcard{display:flex;gap:24px;align-items:flex-start;flex-wrap:wrap}
.lxq-nv-detailinfo{flex:1;min-width:260px}
.lxq-nv-detailinfo h1{margin:0 0 6px;font-size:22px;font-weight:700;line-height:1.3;letter-spacing:.01em}
.lxq-nv-detailmeta{font-size:13px;color:var(--dsw-alias-label-secondary);margin-bottom:12px;display:flex;flex-wrap:wrap;gap:4px 14px}
.lxq-nv-detailmeta b{color:var(--dsw-alias-label-primary);font-weight:600}
.lxq-nv-detailactions{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px}
.lxq-nv-proghint{font-size:12.5px;color:var(--dsw-alias-label-secondary);margin:2px 0 10px}
.lxq-nv-intro h3,.lxq-nv-catalog h3{margin:14px 0 6px;font-size:14px;font-weight:600;letter-spacing:.03em}
.lxq-nv-intro p{margin:0;font-size:13.5px;line-height:1.75;color:var(--dsw-alias-label-secondary);white-space:pre-line;max-width:78ch}
.lxq-nv-catalog{margin-top:10px;border-top:1px solid var(--dsw-alias-border-l1);padding-top:4px}
.lxq-nv-cataloggrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:2px 12px;max-height:46vh;overflow-y:auto;padding:4px 2px}
.lxq-nv-catalog-byvol{max-height:46vh;overflow-y:auto;padding:4px 2px}
.lxq-nv-catalog-byvol .lxq-nv-cataloggrid{max-height:none;overflow:visible;padding:0}
.lxq-nv-volblock{padding:2px 0 6px}
.lxq-nv-voltitle{font-size:13px;font-weight:600;letter-spacing:.02em;padding:8px 8px 4px;color:var(--dsw-alias-label-primary)}
.lxq-nv-volcount{font-weight:400;font-size:11.5px;color:var(--dsw-alias-label-secondary);margin-left:5px}
.lxq-nv-catchap{appearance:none;border:0;background:transparent;text-align:left;font:inherit;font-size:13.5px;line-height:1.5;color:var(--dsw-alias-label-primary);padding:6px 8px;border-radius:8px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lxq-nv-catchap:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}
.lxq-nv-catchap.cur{color:var(--dsw-alias-brand-primary);font-weight:600}

/* sources */
.lxq-nv-sources{padding:4px 26px 30px;max-width:900px}
.lxq-nv-srcrow{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:11px 14px;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 40%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l1);margin-bottom:8px}
.lxq-nv-srcmain{flex:1;min-width:180px}
.lxq-nv-srcname{font-size:14px;font-weight:600;display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.lxq-nv-srcurl{font-size:12px;color:var(--dsw-alias-label-secondary);word-break:break-all}
.lxq-nv-srcactive{font-size:11px;padding:1px 7px;border-radius:6px;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,transparent)}
.lxq-nv-formbox{padding:16px;border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 36%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l1);margin-top:10px}
.lxq-nv-formgrid{display:flex;flex-direction:column;gap:10px}
.lxq-nv-formgrid label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--dsw-alias-label-secondary)}
.lxq-nv-formgrid .lxq-nv-input{width:100%}
.lxq-nv-formactions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}
.lxq-nv-rulebox{margin-top:12px;padding:12px 14px;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 46%,transparent);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2);font-size:13px}
.lxq-nv-rulebox .row{display:flex;gap:8px;margin:3px 0;font-size:12.5px;color:var(--dsw-alias-label-secondary);flex-wrap:wrap}
.lxq-nv-rulebox .row b{color:var(--dsw-alias-label-primary);font-weight:600}
.lxq-nv-rulejson{margin-top:8px;max-height:220px;overflow:auto;padding:10px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 55%,transparent);font-family:ui-monospace,Consolas,monospace;font-size:11.5px;line-height:1.5;white-space:pre-wrap;word-break:break-all;color:var(--dsw-alias-label-secondary)}
.lxq-nv-wait{margin-top:10px;font-size:13px;color:var(--dsw-alias-label-secondary);line-height:1.7}
.lxq-nv-wait b{color:var(--dsw-alias-label-primary)}
.lxq-nv-gaps{margin:8px 0 2px;padding:8px 10px;border-radius:10px;background:rgba(217,138,0,.12);box-shadow:inset 0 0 0 .5px rgba(217,138,0,.32);font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-primary)}
.lxq-nv-gaps.ok{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent);color:var(--dsw-alias-label-secondary)}
.lxq-nv-gaps .t{font-weight:600}
.lxq-nv-gaps .h{color:var(--dsw-alias-label-secondary);margin-top:2px}
.lxq-nv-editrule{margin-top:12px}
.lxq-nv-ruleedit{width:100%;min-height:190px;resize:vertical;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 42%,transparent);color:var(--dsw-alias-label-primary);padding:10px 12px;font:12.5px/1.55 ui-monospace,SFMono-Regular,Consolas,"Courier New",monospace;outline:none;white-space:pre;overflow:auto;tab-size:2;display:block}
.lxq-nv-ruleedit:focus{border-color:var(--dsw-alias-brand-primary)}

/* modal */
.lxq-nv-modalroot{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.42);backdrop-filter:blur(3px)}
.lxq-nv-modal{width:min(540px,100%);max-height:88%;overflow:auto;border-radius:18px;padding:22px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2));box-shadow:0 18px 50px rgba(0,0,0,.35)}
.lxq-nv-modal h2{margin:0 0 4px;font-size:17px;font-weight:600}
.lxq-nv-modal p{margin:6px 0;font-size:13px;line-height:1.7;color:var(--dsw-alias-label-secondary)}
.lxq-nv-modal .opts{display:flex;flex-direction:column;gap:10px;margin:14px 0 4px}
.lxq-nv-opt{appearance:none;display:flex;flex-direction:column;gap:3px;text-align:left;padding:13px 15px;border-radius:13px;border:0;cursor:pointer;font:inherit;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 42%,transparent)}
.lxq-nv-opt:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent)}
.lxq-nv-opt b{font-size:14.5px;font-weight:600}
.lxq-nv-opt span{font-size:12.5px;color:var(--dsw-alias-label-secondary);line-height:1.6}
.lxq-nv-modalactions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
.lxq-nv-progress{height:6px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);overflow:hidden;margin:12px 0 6px}
.lxq-nv-progress i{display:block;height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .25s}

/* notice */
.lxq-nv-notice{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:90;max-width:min(620px,calc(100% - 40px));padding:9px 16px;border-radius:12px;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;box-shadow:0 10px 28px rgba(0,0,0,.3);text-align:center}

/* ───────── reader ───────── */
.lxq-nv-reader{--lxq-width:680px;--lxq-font-scale:1}
.lxq-nv-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-base);pointer-events:none;z-index:0}
.lxq-nv-float{position:absolute;top:10px;z-index:8;appearance:none;border:0;height:34px;padding:0 14px;border-radius:999px;font:inherit;font-size:13px;cursor:pointer;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2)) 72%,transparent);backdrop-filter:blur(10px);box-shadow:0 2px 10px rgba(0,0,0,.16),inset 0 0 0 .5px var(--dsw-alias-border-l2)}
.lxq-nv-float:hover{background:color-mix(in srgb,var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2)) 90%,transparent)}
.lxq-nv-float-left{left:12px}
.lxq-nv-float-right{right:12px}
.lxq-nv-reader-body{position:relative;z-index:1;flex:1;min-height:0;display:flex}
.lxq-nv-reader-main{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}
.lxq-nv-reader-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable}
.lxq-nv-reader-inner{max-width:var(--lxq-width);margin:0 auto;padding:52px 26px 40px;font-family:var(--dsw-font-markdown-base-font-family,var(--dsw-font-family,inherit))}
.lxq-nv-reader-book{font-size:12px;color:var(--dsw-alias-label-secondary);letter-spacing:.06em;margin-bottom:14px;opacity:.85}
.lxq-nv-reader-title{margin:0 0 22px;font-size:calc(22px * var(--lxq-font-scale));line-height:1.4;font-weight:600;letter-spacing:.01em;color:var(--dsw-alias-label-primary)}
.lxq-nv-reader-content{font-size:calc(17.5px * var(--lxq-font-scale));line-height:1.95;color:var(--dsw-alias-label-primary);letter-spacing:.015em}
.lxq-nv-para{margin:0 0 .55em;text-indent:2em;word-break:break-word}
.lxq-nv-reader-msg{font-size:14px;color:var(--dsw-alias-label-secondary);padding:30px 0}
.lxq-nv-reader-msg.bad{color:var(--dsw-alias-state-error-primary)}
.lxq-nv-reader-footer{flex:none;display:flex;justify-content:center;padding:8px 16px 12px}
.lxq-nv-chapnav{width:min(var(--lxq-width),100%);display:flex;align-items:center;justify-content:center;gap:26px}
.lxq-nv-chapbtn{appearance:none;border:0;height:36px;padding:0 22px;border-radius:999px;font:inherit;font-size:13.5px;cursor:pointer;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2)) 62%,transparent);backdrop-filter:blur(8px);box-shadow:0 2px 10px rgba(0,0,0,.14),inset 0 0 0 .5px var(--dsw-alias-border-l2)}
.lxq-nv-chapbtn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent)}
.lxq-nv-chapbtn:disabled{opacity:.4;cursor:not-allowed}
.lxq-nv-chapidx{font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
.lxq-nv-toc{flex:none;width:${TOC_WIDTH}px;max-width:34%;min-height:0;display:flex;flex-direction:column;overflow:hidden;border-left:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 22%,transparent)}
.lxq-nv-toc-title{flex:none;padding:52px 18px 10px;font-size:13px;font-weight:600;letter-spacing:.06em;color:var(--dsw-alias-label-secondary);border-bottom:1px solid var(--dsw-alias-border-l1)}
.lxq-nv-toc-list{flex:1;min-height:0;overflow-y:auto;padding:6px 8px 16px;position:relative}
.lxq-nv-tocitem{appearance:none;display:block;width:100%;border:0;background:transparent;text-align:left;font:inherit;font-size:13px;line-height:1.45;color:var(--dsw-alias-label-secondary);padding:7px 10px;border-radius:8px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lxq-nv-tocitem:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}
.lxq-nv-tocitem.active{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent);font-weight:600}
.lxq-nv-tocitem.volchild{padding-left:18px}
.lxq-nv-tocvol{appearance:none;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;border:0;background:transparent;text-align:left;font:inherit;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);padding:9px 10px 4px;border-radius:8px;cursor:pointer}
.lxq-nv-tocvol:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}
.lxq-nv-tocvolname{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lxq-nv-tocvolcount{flex:none;font-weight:400;font-size:11px;color:var(--dsw-alias-label-secondary)}
.lxq-nv-settings{position:absolute;top:52px;right:12px;z-index:12;width:296px;max-width:calc(100% - 24px);padding:14px 16px 12px;border-radius:15px;background:color-mix(in srgb,var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2)) 92%,transparent);backdrop-filter:blur(16px);box-shadow:0 14px 40px rgba(0,0,0,.32),inset 0 0 0 .5px var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}
.lxq-nv-settings h3{margin:0 0 8px;font-size:13.5px;font-weight:600;display:flex;align-items:center;justify-content:space-between}
.lxq-nv-settings h3 button{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;padding:2px 4px}
.lxq-nv-setrow{display:block;margin:11px 0 0}
.lxq-nv-sethead{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px;color:var(--dsw-alias-label-secondary);margin-bottom:6px}
.lxq-nv-sethead .val{display:inline-flex;align-items:center;gap:3px;color:var(--dsw-alias-label-primary);font-size:12.5px}
.lxq-nv-num{width:58px;height:24px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 55%,transparent);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:right;padding:0 5px;outline:none}
.lxq-nv-num:focus{border-color:var(--dsw-alias-brand-primary)}
.lxq-nv-range{-webkit-appearance:none;appearance:none;display:block;width:100%;height:5px;border-radius:999px;outline:none;background:linear-gradient(to right,var(--dsw-alias-brand-primary) 0%,var(--dsw-alias-brand-primary) var(--fill,50%),color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent) var(--fill,50%),color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent) 100%);cursor:pointer;margin:6px 0 2px}
.lxq-nv-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-brand-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent);cursor:pointer;border:0}
.lxq-nv-range::-moz-range-thumb{width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-brand-primary);border:0}
@media (max-width: 920px){
  .lxq-nv-toc{display:none}
  .lxq-nv-toc-title{padding-top:10px}
  .lxq-nv-reader-inner{padding-left:18px;padding-right:18px}
}
@media (max-width: 640px){
  .lxq-nv-head{padding:10px 14px 6px;gap:6px}
  .lxq-nv-brand{display:none}
  .lxq-nv-store-head,.lxq-nv-chips,.lxq-nv-section,.lxq-nv-libbar,.lxq-nv-detail,.lxq-nv-sources{padding-left:14px;padding-right:14px}
  .lxq-nv-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}
}
`

      // ═════════════════════════════ small components ═════════════════════════════

      var COVER_PALETTE = [
        { a: '#efe9dc', b: '#e4dccb', ink: '#4b4437' },
        { a: '#e6edef', b: '#d5e1e4', ink: '#39474b' },
        { a: '#e7efe5', b: '#d7e4d4', ink: '#3f4a3b' },
        { a: '#f1e9e4', b: '#e7dad3', ink: '#4e423b' },
        { a: '#e9e6f1', b: '#ddd8ea', ink: '#443f52' },
        { a: '#e4ecf2', b: '#d5e2ec', ink: '#3a4650' },
        { a: '#f1eee2', b: '#e9e3d2', ink: '#4d4737' },
        { a: '#e8eae0', b: '#d9dccf', ink: '#42463a' },
        { a: '#f0e6e9', b: '#e7d8dd', ink: '#4d3f44' },
        { a: '#e2ebe8', b: '#d2e0dc', ink: '#394843' },
        { a: '#ede8f1', b: '#e0d9e9', ink: '#443e4d' },
        { a: '#eef0e6', b: '#e3e6d6', ink: '#45483a' },
      ]
      function hashString(s) { var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) } return x >>> 0 }
      function coverPalette(title) { return COVER_PALETTE[hashString(String(title || '未命名')) % COVER_PALETTE.length] }

      function BookCover(props) {
        var title = String(props.title || '未命名').trim() || '未命名'
        var size = props.size || 'md'
        var pal = coverPalette(title)
        var cover = typeof props.cover === 'string' ? props.cover : ''
        var [failed, setFailed] = useState(false)
        useEffect(function () { setFailed(false) }, [cover])
        var src = (cover && !failed) ? coverSrc(cover) : ''
        var inner
        if (src) {
          // Network books show the real site cover; if it fails to load we fall back to the vertical title cover.
          inner = h('img', {
            className: 'lxq-nv-cover-img', src: src, alt: title, loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer',
            onError: function () { setFailed(true) },
          })
        } else {
          var max = size === 'lg' ? 9 : (size === 'sm' ? 5 : 7)
          var chars = Array.from(title)
          var shown = chars.length > max ? chars.slice(0, max - 1).concat(['…']) : chars
          inner = h(React.Fragment, null,
            h('div', { className: 'lxq-nv-cover-spine' }),
            h('div', { className: 'lxq-nv-cover-text', style: { color: pal.ink } }, shown.map(function (c, i) { return h('span', { key: i, className: 'lxq-nv-cover-char' }, c === ' ' ? '\u00a0' : c) }))
          )
        }
        return h('div', { className: 'lxq-nv-cover lxq-nv-cover-' + size, style: { background: 'linear-gradient(155deg,' + pal.a + ' 0%,' + pal.b + ' 100%)' }, title: title },
          inner,
          props.badge ? h('span', { className: 'lxq-nv-badge' }, props.badge) : null
        )
      }

      // 封面中央的拉取进度圆环：已知章节进度时显示百分比圆环，未知时显示旋转圆环（如 AI 拉取）。
      function PullRing(props) {
        var pct = props.pct
        var known = typeof pct === 'number' && isFinite(pct)
        var r = 22, c = 2 * Math.PI * r
        var clamped = known ? clamp(Math.round(pct), 0, 100) : 0
        var off = known ? c * (1 - clamped / 100) : c * 0.34
        return h('div', { className: 'lxq-nv-ring' + (known ? '' : ' spin'), title: props.title || '', 'aria-hidden': 'true' },
          h('svg', { width: 58, height: 58, viewBox: '0 0 58 58' },
            h('circle', { cx: 29, cy: 29, r: r, fill: 'none', stroke: 'rgba(255,255,255,.3)', strokeWidth: 4.5 }),
            h('circle', { cx: 29, cy: 29, r: r, fill: 'none', stroke: '#fff', strokeWidth: 4.5, strokeLinecap: 'round', strokeDasharray: c + ' ' + c, strokeDashoffset: off })
          ),
          h('span', { className: 'num' }, props.label || (known ? clamped + '%' : 'AI'))
        )
      }

      function BookCard(props) {
        var b = props.book
        return h('button', { className: 'lxq-nv-bookcard', type: 'button', onClick: function () { props.onOpen(b) }, title: b.title },
          h(BookCover, { title: b.title, size: 'sm', cover: b.cover || '' }),
          h('div', { className: 'lxq-nv-bcinfo' },
            h('div', { className: 'lxq-nv-bctitle' }, b.title),
            h('div', { className: 'lxq-nv-bcauthor' }, b.author || '作者未知'),
            b.intro ? h('div', { className: 'lxq-nv-bcintro' }, b.intro) : null,
            (b.category || b.status) ? h('div', { className: 'lxq-nv-tags' },
              b.category ? h('span', { className: 'lxq-nv-tag' }, b.category) : null,
              b.status ? h('span', { className: 'lxq-nv-tag' }, b.status) : null) : null
          )
        )
      }

      function RankList(props) {
        return h('ol', { className: 'lxq-nv-ranklist' }, (props.books || []).map(function (b, i) {
          return h('li', { key: (b.url || '') + i },
            h('button', { type: 'button', className: 'lxq-nv-rankitem', onClick: function () { props.onOpen(b) } },
              h('span', { className: 'lxq-nv-ranknum' + (i < 3 ? ' top' : '') }, String(i + 1)),
              h('span', { className: 'lxq-nv-ranktitle' }, b.title),
              h('span', { className: 'lxq-nv-rankauthor' }, b.author || '')
            )
          )
        }))
      }

      // ═════════════════════════════ store view ═════════════════════════════

      function StoreView(props) {
        var appState = props.appState
        var sourceId = appState.activeSourceId || 'wcshuba'
        var saved = (PAGE.storeView && PAGE.storeView.sourceId === sourceId) ? PAGE.storeView : null
        var [home, setHome] = useState(saved ? saved.home : null)
        var [loading, setLoading] = useState(!(saved && saved.home))
        var [err, setErr] = useState('')
        var [result, setResult] = useState(saved ? saved.result : null)
        var [busy, setBusy] = useState(false)
        var [keyword, setKeyword] = useState(saved ? (saved.keyword || '') : '')
        var seqRef = useRef(0)

        var loadHome = useCallback(function () {
          var seq = ++seqRef.current
          setLoading(true); setErr(''); setResult(null); setBusy(false)
          apiCached('bookstore', { sourceId: sourceId }).then(function (r) {
            if (seq !== seqRef.current) return
            setHome(r); setLoading(false)
          }).catch(function (e) {
            if (seq !== seqRef.current) return
            setErr(String(e.message || e)); setLoading(false)
          })
        }, [sourceId])

        useEffect(function () { if (!home) loadHome() }, [])
        useEffect(function () {
          PAGE.storeView = { sourceId: sourceId, home: home, result: result, keyword: keyword }
        }, [sourceId, home, result, keyword])

        function doSearch(ev) {
          ev.preventDefault()
          var kw = keyword.trim()
          if (!kw) return
          var seq = ++seqRef.current
          setBusy(true); setErr('')
          apiCached('search', { sourceId: sourceId, keyword: kw }).then(function (r) {
            if (seq !== seqRef.current) return
            setResult({ kind: 'search', title: '搜索「' + kw + '」：共 ' + (r.total || (r.books || []).length) + ' 部', books: r.books || [], total: r.total || 0 })
            setBusy(false)
          }).catch(function (e) { if (seq === seqRef.current) { props.notify(String(e.message || e)); setBusy(false) } })
        }
        function openCategory(cat) {
          var seq = ++seqRef.current
          setBusy(true)
          apiCached('category', { sourceId: sourceId, catId: cat.id, page: 1 }).then(function (r) {
            if (seq !== seqRef.current) return
            var cn = r.categoryName || cat.name || '分类'
            setResult({ kind: 'category', title: cn, catId: cat.id, catName: cn, page: 1, hasNext: !!r.hasNext, books: r.books || [] })
            setBusy(false)
          }).catch(function (e) { if (seq === seqRef.current) { props.notify(String(e.message || e)); setBusy(false) } })
        }
        function moreCategory() {
          if (!result || result.kind !== 'category' || !result.hasNext || busy) return
          var seq = ++seqRef.current
          var pg = result.page + 1
          setBusy(true)
          apiCached('category', { sourceId: sourceId, catId: result.catId, page: pg }).then(function (r) {
            if (seq !== seqRef.current) return
            setResult(function (prev) {
              if (!prev || prev.kind !== 'category') return prev
              var seen = {}; var merged = []
              ;(prev.books || []).concat(r.books || []).forEach(function (b) { if (b && !seen[b.url]) { seen[b.url] = 1; merged.push(b) } })
              return Object.assign({}, prev, { page: pg, hasNext: !!r.hasNext, books: merged })
            })
            setBusy(false)
          }).catch(function (e) { if (seq === seqRef.current) { props.notify(String(e.message || e)); setBusy(false) } })
        }
        function openRank(rank) {
          var seq = ++seqRef.current
          setBusy(true)
          apiCached('rank', { sourceId: sourceId, rankKey: rank.key }).then(function (r) {
            if (seq !== seqRef.current) return
            setResult({ kind: 'rank', title: rank.name || '排行榜', books: r.books || [] })
            setBusy(false)
          }).catch(function (e) { if (seq === seqRef.current) { props.notify(String(e.message || e)); setBusy(false) } })
        }
        function backHome() { seqRef.current++; setResult(null); setErr(''); setLoading(!home); if (!home) loadHome() }

        var siteName = (home && home.siteName) || (sourceId === 'wcshuba' ? '无错书吧' : '自定义书源')
        var categories = (home && home.categories) || []
        var ranks = (home && home.ranks) || []

        return h(React.Fragment, null,
          h('div', { className: 'lxq-nv-store-head' },
            h('form', { className: 'lxq-nv-searchform', onSubmit: doSearch },
              h('input', { className: 'lxq-nv-input', value: keyword, onChange: function (e) { setKeyword(e.target.value) }, placeholder: '搜书名或作者…', 'aria-label': '搜索书名或作者' }),
              h('button', { className: 'lxq-nv-btn primary', type: 'submit', disabled: busy || !keyword.trim() }, '搜索')
            ),
            h('span', { className: 'lxq-nv-site' }, '当前站点：', h('b', null, siteName))
          ),
          (categories.length > 0) ? h('div', { className: 'lxq-nv-chips' },
            h('span', { className: 'lxq-nv-chipbar-label' }, '分类'),
            categories.map(function (c) { return h('button', { key: c.id || c.url, type: 'button', className: 'lxq-nv-chip', onClick: function () { openCategory(c) } }, c.name) })
          ) : null,
          (ranks.length > 0) ? h('div', { className: 'lxq-nv-chips', style: { paddingTop: '6px' } },
            h('span', { className: 'lxq-nv-chipbar-label' }, '排行'),
            ranks.map(function (r) { return h('button', { key: r.key || r.url, type: 'button', className: 'lxq-nv-chip', onClick: function () { openRank(r) } }, r.name) })
          ) : null,

          (result !== null)
            ? h('div', { className: 'lxq-nv-section' },
                h('div', { className: 'lxq-nv-sechead' },
                  h('button', { className: 'lxq-nv-btn ghost', type: 'button', onClick: backHome }, '‹ 返回书城'),
                  h('h2', null, result.title),
                  h('span', { className: 'lxq-nv-hint' }, (result.books.length ? '共 ' + result.books.length + ' 本' : ''))
                ),
                (result.books && result.books.length)
                  ? h(React.Fragment, null,
                      h('div', { className: 'lxq-nv-grid' }, result.books.map(function (b, i) { return h(BookCard, { key: b.url || (b.title + i), book: b, onOpen: props.onOpen }) })),
                      (result.kind === 'category' && result.hasNext)
                        ? h('div', { className: 'lxq-nv-sechead', style: { marginTop: '16px', justifyContent: 'center' } },
                            h('button', { className: 'lxq-nv-btn', type: 'button', disabled: busy, onClick: moreCategory }, busy ? '加载中…' : '加载更多'))
                        : null
                    )
                  : h('div', { className: 'lxq-nv-empty' }, '没有找到相关书籍。')
              )
            : (loading
                ? h('div', { className: 'lxq-nv-loading' }, '正在加载书城…')
                : (err
                    ? h('div', { className: 'lxq-nv-error-box' }, '书城加载失败：' + err, '  ', h('button', { className: 'lxq-nv-btn', type: 'button', onClick: loadHome }, '重试'))
                    : (home
                        ? h(React.Fragment, null,
                            h('div', { className: 'lxq-nv-section' },
                              h('div', { className: 'lxq-nv-sechead' }, h('h2', null, '推荐书籍'), h('span', { className: 'grow' }), h('span', { className: 'lxq-nv-hint' }, home.recommended.length ? '来自 ' + siteName : '')),
                              home.recommended.length
                                ? h('div', { className: 'lxq-nv-grid' }, home.recommended.map(function (b, i) { return h(BookCard, { key: b.url || (b.title + i), book: b, onOpen: props.onOpen }) }))
                                : h('div', { className: 'lxq-nv-empty' }, '该站点首页没有可识别的推荐列表，可以用上方搜索或分类查找书籍。')
                            ),
                            (home.ranking && home.ranking.length) ? h('div', { className: 'lxq-nv-section' },
                              h('div', { className: 'lxq-nv-sechead' }, h('h2', null, '热门排行')),
                              h(RankList, { books: home.ranking, onOpen: props.onOpen })
                            ) : null,
                            (home.latest && home.latest.length) ? h('div', { className: 'lxq-nv-section' },
                              h('div', { className: 'lxq-nv-sechead' }, h('h2', null, '最新入库')),
                              h('div', { className: 'lxq-nv-grid' }, home.latest.map(function (b, i) { return h(BookCard, { key: b.url || (b.title + i), book: b, onOpen: props.onOpen }) }))
                            ) : null
                          )
                        : null)))
        )
      }

      // ═════════════════════════════ shelf view ═════════════════════════════

      function ShelfView(props) {
        var appState = props.appState
        var saved = PAGE.shelfView
        var [pathInput, setPathInput] = useState(saved ? saved.pathInput : (appState.libraryPath || ''))
        var [localBooks, setLocalBooks] = useState(saved ? (saved.localBooks || []) : [])
        var [info, setInfo] = useState(saved ? saved.info : { loading: true, exists: false, error: '' })
        var [menu, setMenu] = useState(null)
        var [dlg, setDlg] = useState(null)
        var rootRef = useRef(null)
        var inputRef = useRef(null)
        var favorites = appState.favorites || []
        var [pullJobsList, setPullJobsList] = useState([])
        var pullingKey = favorites.filter(function (f) { return !!f.pulling }).map(function (f) { return f.sourceId + '|' + f.url }).join(',')
        var refreshStateRef = useRef(props.refreshState)
        refreshStateRef.current = props.refreshState
        var localBooksRef = useRef(localBooks)
        localBooksRef.current = localBooks

        var scan = useCallback(function (path, force) {
          setInfo(function (p) { return Object.assign({}, p, { loading: true, error: '' }) })
          if (force) clearLocalBookCaches()
          var body = {}
          if (typeof path === 'string') body.path = path
          apiCached('libraryScan', body, { force: !!force }).then(function (r) {
            setLocalBooks(r.books || [])
            setInfo({ loading: false, exists: !!r.exists, error: '' })
            if (r.favoritesChanged && props.refreshState) props.refreshState()
            if (typeof path === 'string') { setPathInput(r.path || ''); if (props.refreshState) props.refreshState() }
          }).catch(function (e) {
            setInfo({ loading: false, exists: false, error: String(e.message || e) })
          })
        }, [props.refreshState])

        useEffect(function () { if (!PAGE.shelfView) scan() }, [])
        // 书架里有正在拉取的书时：轮询任务进度（封面上的进度圆环 + 百分比）并定时刷新书架，完成后自动出现可读的本地书。
        useEffect(function () {
          if (!pullingKey) { setPullJobsList([]); return }
          var stopped = false
          var progressTimer = null
          var lastStatus = {}
          function tickProgress() {
            api('pullJobs', {}).then(function (r) {
              if (stopped) return
              var jobs = (r && r.jobs) || []
              setPullJobsList(jobs)
              // 有任务进入终态（完成/失败/取消）时立刻扫描一次，书架会自动换成可读的本地书。
              var finished = false
              jobs.forEach(function (j) {
                if (lastStatus[j.jobId] !== j.status && (j.status === 'done' || j.status === 'error' || j.status === 'cancelled')) finished = true
                lastStatus[j.jobId] = j.status
              })
              if (finished) tickScan()
              progressTimer = setTimeout(tickProgress, 800)
            }).catch(function () { if (!stopped) progressTimer = setTimeout(tickProgress, 1600) })
          }
          function tickScan() {
            api('libraryScan', {}).then(function (r) {
              if (stopped || !r) return
              var books = r.books || []
              var sig = function (list) { return JSON.stringify((list || []).map(function (b) { return [b.relPath, b.title, b.cover || '', b.chapterCount || 0, b.mtimeMs || 0] })) }
              var booksChanged = sig(localBooksRef.current) !== sig(books)
              if (booksChanged) { localBooksRef.current = books; setLocalBooks(books) }
              if (r.favoritesChanged || booksChanged) {
                clearApiCache('library')
                clearLocalDetailCache()
                if (refreshStateRef.current) refreshStateRef.current()
              }
            }).catch(function () { /* keep polling */ })
          }
          tickProgress()
          tickScan()
          var scanTimer = setInterval(tickScan, 1500)
          return function () { stopped = true; clearTimeout(progressTimer); clearInterval(scanTimer) }
        }, [pullingKey])
        useEffect(function () {
          PAGE.shelfView = { pathInput: pathInput, localBooks: localBooks, info: info }
        }, [pathInput, localBooks, info])

        useEffect(function () {
          if (!menu) return
          function close() { setMenu(null) }
          document.addEventListener('mousedown', close)
          window.addEventListener('blur', close)
          return function () { document.removeEventListener('mousedown', close); window.removeEventListener('blur', close) }
        }, [menu])

        function savePath() {
          var v = (inputRef.current && inputRef.current.value) || pathInput
          scan(String(v || '').trim(), true)
        }
        function clearPath() {
          api('libraryClear', {}).then(function () {
            clearLocalBookCaches()
            setPathInput(''); setLocalBooks([]); setInfo({ loading: false, exists: false, error: '' })
            if (props.refreshState) props.refreshState()
          }).catch(function (e) { props.notify(String(e.message || e)) })
        }
        function openMenu(ev, book) {
          ev.preventDefault()
          var root = rootRef.current
          if (!root) return
          var rect = root.getBoundingClientRect()
          var x = ev.clientX - rect.left, y = ev.clientY - rect.top
          var maxX = rect.width - 190, maxY = rect.height - 190
          setMenu({ x: clamp(x, 6, Math.max(6, maxX)), y: clamp(y, 6, Math.max(6, maxY)), book: book })
        }
        async function act(fn) { setMenu(null); try { await fn() } catch (e) { props.notify(String(e.message || e)) } }

        function removeFromShelf(book) {
          return act(async function () {
            if (book.kind === 'pulling') {
              await api('pullCancel', { sourceId: book.sourceId, url: book.url, relPath: book.localRelPath || '', title: book.title })
              props.notify('已停止拉取并移出书架，已清理封面等缓存')
              clearLocalBookCaches()
              if (props.refreshState) await props.refreshState()
              scan(undefined, true)
            } else if (book.kind === 'local') {
              await api('libraryRemove', { relPath: book.relPath })
              props.notify('已移出书架（本地文件仍保留，之后扫描不再显示）')
              clearLocalBookCaches()
              if (props.refreshState) await props.refreshState()
              scan(undefined, true)
            } else {
              await api('favoriteToggle', { book: { sourceId: book.sourceId, url: book.url, title: book.title } })
              if (props.refreshState) await props.refreshState()
              props.notify('已移出书架（取消收藏）')
            }
          })
        }
        function openRename(book) { setMenu(null); setDlg({ kind: 'rename', book: book, value: book.title }) }
        function openDelete(book) { if (!book || book.kind !== 'local') return; setMenu(null); setDlg({ kind: 'delete', book: book }) }
        async function submitRename() {
          var d = dlg
          if (!d) return
          var v = String(d.value || '').trim()
          if (!v) { props.notify('书名不能为空'); return }
          if (v === d.book.title) { setDlg(null); return }
          setDlg(null)
          try {
            if (d.book.kind === 'local') {
              var r = await api('libraryRename', { relPath: d.book.relPath, newName: v })
              props.notify('已重命名为「' + r.title + '」并同步文件名')
              clearLocalBookCaches()
              if (props.refreshState) await props.refreshState()
              scan(undefined, true)
            } else {
              await api('favoriteRename', { sourceId: d.book.sourceId, url: d.book.url, title: v })
              if (props.refreshState) await props.refreshState()
              props.notify('已重命名书架显示名')
            }
          } catch (e) { props.notify(String(e.message || e)) }
        }
        async function confirmDelete() {
          var d = dlg
          if (!d || d.book.kind !== 'local') return
          setDlg(null)
          try {
            await api('libraryDelete', { relPath: d.book.relPath })
            props.notify('已删除本地文件「' + d.book.title + '.txt」')
            clearLocalBookCaches()
            if (props.refreshState) await props.refreshState()
            scan(undefined, true)
          } catch (e) { props.notify(String(e.message || e)) }
        }
        function reveal(book) {
          return act(async function () {
            await api('libraryReveal', { relPath: book.relPath })
          })
        }

        // A favorite that was auto-created by pulling merges into its local TXT entry (shown once, as 本地).
        var localSet = {}
        localBooks.forEach(function (b) { localSet[b.relPath] = true })
        var placeholderBooks = favorites.filter(function (f) { return !!f.pulling && !(f.localRelPath && localSet[f.localRelPath]) }).map(function (f) { return Object.assign({ kind: 'pulling' }, f) })
        var netBooks = favorites.filter(function (f) { return !f.pulling && !(f.localRelPath && localSet[f.localRelPath]) }).map(function (f) { return Object.assign({ kind: 'net' }, f) })
        var allBooks = localBooks.map(function (b) { return Object.assign({ kind: 'local' }, b) }).concat(placeholderBooks, netBooks)
        var progress = appState.progress || {}
        var pathVal = appState.libraryPath || ''
        function pullInfoOf(b) {
          if (b.kind !== 'pulling') return null
          if (b.pullMode === 'ai') return { pct: null, label: 'AI', text: 'AI 拉取中…', tip: 'AI 正在后台拉取，完成后才能阅读' }
          var j = null
          for (var i = 0; i < pullJobsList.length; i++) {
            var x = pullJobsList[i]
            if (x.bookUrl === b.url && (!x.sourceId || x.sourceId === b.sourceId)) { j = x; break }
          }
          if (!j) return { pct: null, label: '…', text: '正在准备拉取…', tip: '正在准备拉取，完成后才能阅读' }
          if (j.status === 'done') return { pct: 100, label: '100%', text: '拉取完成，正在刷新书架…', tip: '拉取完成，正在刷新书架' }
          if (j.status === 'error') return { pct: null, label: '!', text: '拉取失败', tip: j.error || '拉取失败' }
          if (j.status === 'cancelled') return { pct: null, label: '×', text: '已取消', tip: '已取消拉取' }
          if (!j.total) {
            var phaseText = j.phase === 'catalog' ? '正在获取目录…' : (j.phase === 'detail' ? '正在获取书籍信息…' : '正在准备拉取…')
            return { pct: null, label: '…', text: phaseText, tip: phaseText }
          }
          var pct = clamp(Math.floor((j.current || 0) / j.total * 100), 0, 99)
          return { pct: pct, label: pct + '%', text: '正在拉取 ' + pct + '%（' + (j.current || 0) + '/' + j.total + ' 章）', tip: '正在拉取 ' + pct + '%' }
        }

        return h('div', { ref: rootRef, className: 'lxq-nv-shelfwrap', style: { position: 'relative' } },
          h('div', { className: 'lxq-nv-libbar' },
            h('div', { className: 'lxq-nv-librow' },
              h('input', { ref: inputRef, className: 'lxq-nv-input', value: pathInput, onChange: function (e) { setPathInput(e.target.value) }, placeholder: '填写你创建的书库文件夹绝对路径，例如 D:\\小说书库', 'aria-label': '书库文件夹路径', spellCheck: false }),
              h('button', { className: 'lxq-nv-btn primary', type: 'button', onClick: savePath, disabled: info.loading }, info.loading ? '扫描中…' : '保存并扫描'),
              h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { scan(undefined, true) }, disabled: info.loading }, '刷新'),
              (pathVal || pathInput) ? h('button', { className: 'lxq-nv-btn ghost', type: 'button', onClick: clearPath }, '清除') : null
            ),
            h('div', { className: 'lxq-nv-libstatus' + (info.error ? ' bad' : '') },
              info.error ? ('扫描失败：' + info.error)
                : info.loading ? '正在扫描书库文件夹…'
                  : (!pathVal ? '尚未指定书库文件夹：请先自己创建一个文件夹，把绝对路径填到上面，再点“保存并扫描”。'
                    : (!info.exists ? '书库文件夹不存在：' + pathVal + '（请检查路径）'
                      : '已指定书库文件夹：' + pathVal + ' · 本地 TXT ' + localBooks.length + ' 本' + (favorites.length ? ' · 网络收藏 ' + favorites.length + ' 本' : '')))
            )
          ),
          (allBooks.length > 0)
            ? h('div', { className: 'lxq-nv-section' },
                h('div', { className: 'lxq-nv-sechead' }, h('h2', null, '书架'), h('span', { className: 'lxq-nv-hint' }, '右键书籍可移出书架、删除（仅本地）、重命名等')),
                h('div', { className: 'lxq-nv-shelf-grid' }, allBooks.map(function (b) {
                  var key = b.kind === 'local' ? ('local:' + b.relPath) : ('net:' + b.sourceId + ':' + (b.id || b.url))
                  var pg = progress[key]
                  var pullInfo = pullInfoOf(b)
                  return h('button', {
                    key: b.kind + ':' + (b.relPath || b.url), type: 'button', className: 'lxq-nv-shelfcard' + (b.kind === 'pulling' ? ' pulling' : ''),
                    onClick: function () {
                      if (b.kind === 'pulling') { props.notify('《' + b.title + '》正在后台拉取' + (pullInfo && pullInfo.pct !== null && pullInfo.pct !== undefined ? '（' + pullInfo.label + '）' : '') + '，完成后才能阅读'); return }
                      if (b.kind === 'local') props.onOpenLocal(b); else props.onOpenNet(b)
                    },
                    onContextMenu: function (ev) { openMenu(ev, b) },
                    title: b.title + (b.kind === 'pulling' ? '（' + (pullInfo ? pullInfo.text : '正在拉取') + '，完成后才能阅读）' : '（右键操作）'),
                  },
                    h('div', { className: 'lxq-nv-coverwrap' },
                      h(BookCover, { title: b.title, size: 'md', badge: b.kind === 'net' ? '网络' : '本地', cover: b.cover || '' }),
                      pullInfo ? h(PullRing, { pct: pullInfo.pct, label: pullInfo.label, title: pullInfo.tip }) : null
                    ),
                    h('span', { className: 'title' }, b.title),
                    h('span', { className: 'sub' + (b.kind === 'pulling' ? ' pullsub' : '') }, b.kind === 'pulling' ? (pullInfo ? pullInfo.text : '正在拉取…') : (b.kind === 'local' ? ((b.author || '未知') + ' · ' + b.chapterCount + ' 章') : (pg ? ('读到 ' + (pg.chapterTitle || ('第' + (pg.chapterIndex + 1) + '章'))) : '在线阅读')))
                  )
                }))
              )
            : (pathVal && info.exists && !info.loading
                ? h('div', { className: 'lxq-nv-section' }, h('div', { className: 'lxq-nv-empty' }, '书库里还没有书：把 TXT 放进书库文件夹（含子文件夹）后点“刷新”，或在书城收藏网络书。'))
                : null),
          menu ? h('div', { className: 'lxq-nv-menu', style: { left: menu.x + 'px', top: menu.y + 'px' }, role: 'menu', onMouseDown: function (e) { e.stopPropagation() } },
            h('button', { className: 'lxq-nv-menuitem danger', type: 'button', role: 'menuitem', onClick: function () { removeFromShelf(menu.book) } }, '移出书架'),
            (menu.book.kind === 'local') ? h('button', { className: 'lxq-nv-menuitem danger', type: 'button', role: 'menuitem', onClick: function () { openDelete(menu.book) } }, '删除') : null,
            (menu.book.kind !== 'pulling') ? h('div', { className: 'lxq-nv-menusep' }) : null,
            (menu.book.kind !== 'pulling') ? h('button', { className: 'lxq-nv-menuitem', type: 'button', role: 'menuitem', onClick: function () { openRename(menu.book) } }, '重命名') : null,
            (menu.book.kind === 'local') ? h('button', { className: 'lxq-nv-menuitem', type: 'button', role: 'menuitem', onClick: function () { reveal(menu.book) } }, '打开文件位置') : null
          ) : null,
          dlg ? h('div', { className: 'lxq-nv-modalroot', role: 'dialog', 'aria-modal': 'true', onMouseDown: function (e) { if (e.target === e.currentTarget) setDlg(null) } },
            h('div', { className: 'lxq-nv-modal' },
              (dlg.kind === 'rename')
                ? h(React.Fragment, null,
                    h('h2', null, '重命名'),
                    h('p', null, dlg.book.kind === 'local' ? '将同时修改磁盘上的文件名与书架书名（新文件名 = 新书名.txt）。' : '只修改书架上的显示名，不影响源站。'),
                    h('input', {
                      className: 'lxq-nv-input', style: { width: '100%', marginTop: '10px' }, value: dlg.value, autoFocus: true, maxLength: 80,
                      onChange: function (e) { var val = e.target.value; setDlg(function (p) { return p ? Object.assign({}, p, { value: val }) : p }) },
                      onKeyDown: function (e) { if (e.key === 'Enter') submitRename(); if (e.key === 'Escape') setDlg(null) },
                    }),
                    h('div', { className: 'lxq-nv-modalactions' },
                      h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { setDlg(null) } }, '取消'),
                      h('button', { className: 'lxq-nv-btn primary', type: 'button', onClick: submitRename }, '确定')
                    )
                  )
                : h(React.Fragment, null,
                    h('h2', null, '删除本地文件'),
                    h('p', null, '确定删除本地文件「' + dlg.book.title + '.txt」吗？这会从磁盘删除该 TXT 文件，无法恢复。'),
                    h('div', { className: 'lxq-nv-modalactions' },
                      h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { setDlg(null) } }, '取消'),
                      h('button', { className: 'lxq-nv-btn danger', type: 'button', onClick: confirmDelete }, '确认删除')
                    )
                  )
            )
          ) : null
        )
      }

      // ═════════════════════════════ detail view ═════════════════════════════

      var DETAIL_CACHE = new Map()

      function DetailView(props) {
        var seed = props.detail.seed
        var kind = seed.kind
        var appState = props.appState
        var [dd, setDd] = useState(null)
        var [loading, setLoading] = useState(true)
        var [error, setError] = useState('')
        var [reload, setReload] = useState(0)
        var [pullOpen, setPullOpen] = useState(false)
        var [jobId, setJobId] = useState(null)
        var [jobInfo, setJobInfo] = useState(null)
        var [pullMode, setPullMode] = useState('')
        var [pullMsg, setPullMsg] = useState('')
        var [pullBusy, setPullBusy] = useState(false)
        var doneHandledRef = useRef(false)

        var sourceId = seed.sourceId || 'wcshuba'
        var cacheKey = kind === 'local' ? ('local:' + seed.relPath) : ('net:' + sourceId + ':' + (seed.id || seed.url))

        useEffect(function () {
          var cached = DETAIL_CACHE.get(cacheKey)
          if (cached && cached.data) { setDd(cached.data); setLoading(false) }
          var cancelled = false
          async function load() {
            if (!cached) setLoading(true)
            setError('')
            try {
              var data
              if (kind === 'local') {
                var toc = await apiCached('libraryToc', { relPath: seed.relPath })
                data = { kind: 'local', id: seed.relPath, title: toc.title || seed.title, author: toc.author || '', intro: toc.intro || '', chapters: toc.chapters || [], volumes: toc.volumes || [], totalChars: toc.totalChars || 0, cover: toc.cover || seed.cover || '', category: '', status: '' }
              } else {
                var det = await apiCached('detail', { sourceId: sourceId, url: seed.url })
                var chapters = []
                try { var cat = await apiCached('catalog', { sourceId: sourceId, url: seed.url }); chapters = cat.chapters || [] }
                catch (ce) { props.notify('目录加载失败：' + (ce.message || ce)) }
                data = Object.assign({}, det, { chapters: chapters, volumes: [] })
              }
              if (cancelled) return
              DETAIL_CACHE.set(cacheKey, { data: data, at: Date.now() })
              setDd(data); setLoading(false)
            } catch (e) {
              if (cancelled) return
              if (!cached) { setError(String(e.message || e)); setLoading(false) }
            }
          }
          load()
          return function () { cancelled = true }
        }, [cacheKey, reload])

        useEffect(function () {
          // Re-attach a running background pull for this book when the detail page is opened again.
          var cancelled = false
          api('pullJobs', {}).then(function (r) {
            if (cancelled || !r || !r.jobs) return
            var mine = r.jobs.find(function (j) { return j.bookUrl === seed.url && (j.status === 'running' || j.status === 'queued') })
            if (mine) { doneHandledRef.current = false; setJobId(function (prev) { return prev || mine.jobId }) }
          }).catch(function () {})
          return function () { cancelled = true }
        }, [])

        useEffect(function () {
          if (!jobId) return
          var cancelled = false
          var timer = null
          function tick() {
            api('pullStatus', { jobId: jobId }).then(function (r) {
              if (cancelled) return
              setJobInfo(r)
              if (r.status === 'cancelled') {
                doneHandledRef.current = true
                clearLocalBookCaches()
                if (props.refreshState) props.refreshState()
                return
              }
              if (r.status === 'done' && !doneHandledRef.current) {
                doneHandledRef.current = true
                clearLocalBookCaches()
                if (props.refreshState) props.refreshState()
                if (props.notify) props.notify('《' + ((r.result && r.result.title) || r.title || seed.title) + '》拉取完成，已加入书架，可打开阅读')
              }
              if (r.status === 'done' || r.status === 'error') return
              timer = setTimeout(tick, 800)
            }).catch(function (e) {
              if (cancelled) return
              setPullMsg(String(e.message || e)); timer = setTimeout(tick, 1500)
            })
          }
          tick()
          return function () { cancelled = true; clearTimeout(timer) }
        }, [jobId])

        var chapters = (dd && dd.chapters) || []
        var title = (dd && dd.title) || seed.title || '未命名'
        var author = (dd && dd.author) || ''
        var intro = (dd && dd.intro) || ''
        var bookId = (dd && dd.id) || seed.id || ''
        var progressKey = kind === 'local' ? ('local:' + seed.relPath) : ('net:' + sourceId + ':' + bookId)
        var prog = (appState.progress || {})[progressKey]
        var favorite = kind === 'net' && (appState.favorites || []).some(function (f) { return f.sourceId === sourceId && f.url === seed.url })
        var favoriteLocal = kind === 'local' && (appState.favorites || []).some(function (f) { return f.localRelPath === seed.relPath })
        var cover = (dd && dd.cover) || seed.cover || ''

        function startRead(explicitIndex) {
          if (!chapters.length) { props.notify('目录尚未加载完成，请稍候再试'); return }
          var idx
          if (explicitIndex !== undefined && explicitIndex !== null) idx = explicitIndex
          else idx = prog ? (prog.chapterIndex || 0) : 0
          idx = clamp(idx, 0, chapters.length - 1)
          var restore = (explicitIndex === undefined || explicitIndex === null) && prog ? (prog.scrollRatio || 0) : 0
          props.onRead({
            seed: Object.assign({}, seed, { title: title, author: author }),
            kind: kind, chapters: chapters, volumes: (dd && dd.volumes) || [], key: progressKey, initialIndex: idx, restoreRatio: restore,
            sourceId: sourceId, url: seed.url, relPath: seed.relPath,
          })
        }

        function toggleFav() {
          api('favoriteToggle', { book: { sourceId: sourceId, url: seed.url, id: bookId, title: title, author: author, intro: intro, category: (dd && dd.category) || '', status: (dd && dd.status) || '', cover: cover } })
            .then(function (r) {
              if (props.onFavorites) props.onFavorites(r.favorites)
              clearLocalBookCaches()
              if (props.refreshState) props.refreshState()
              props.notify(r.favorited ? '已加入书架（网络收藏）' : '已取消收藏')
            })
            .catch(function (e) { props.notify(String(e.message || e)) })
        }

        function resetPull() { doneHandledRef.current = false; setPullOpen(false); setJobId(null); setJobInfo(null); setPullMode(''); setPullMsg(''); setPullBusy(false) }

        function openPull() {
          if (kind !== 'net') return
          if (!appState.libraryPath) { props.notify('请先在“书架”页填写书库文件夹的绝对路径并保存，再拉取小说。'); return }
          resetPull(); setPullOpen(true)
        }

        function startAuto() {
          if (pullBusy) return
          doneHandledRef.current = false; setPullBusy(true); setPullMode('auto'); setPullMsg(''); setJobInfo(null)
          api('pullStart', { mode: 'auto', sourceId: sourceId, url: seed.url, id: bookId, title: title, author: author, intro: intro, category: (dd && dd.category) || '', status: (dd && dd.status) || '', cover: cover }).then(function (r) {
            setJobId(r.jobId); setPullBusy(false); clearLocalBookCaches(); if (props.refreshState) props.refreshState()
          }).catch(function (e) { setPullMode('error'); setPullMsg(String(e.message || e)); setPullBusy(false) })
        }
        function startAi() {
          if (pullBusy) return
          setPullBusy(true); setPullMode('ai'); setPullMsg('')
          api('pullStart', { mode: 'ai', sourceId: sourceId, url: seed.url, id: bookId, title: title, author: author, intro: intro, category: (dd && dd.category) || '', status: (dd && dd.status) || '', cover: cover }).then(function () {
            setPullBusy(false)
            clearLocalBookCaches()
            if (props.refreshState) props.refreshState()
            setPullMsg('已在新的任务会话中派发 AI 拉取任务，请到左侧会话列表查看该任务；完成后书架会自动刷新并显示新文件。')
          }).catch(function (e) { setPullMode('error'); setPullMsg(String(e.message || e)); setPullBusy(false) })
        }

        var jobRunning = jobId && (!jobInfo || jobInfo.status === 'running' || jobInfo.status === 'queued')
        var jobDone = jobInfo && jobInfo.status === 'done'
        var jobError = jobInfo && jobInfo.status === 'error'
        var jobCancelled = jobInfo && jobInfo.status === 'cancelled'

        return h('div', { className: 'lxq-nv-detail' },
          h('div', { className: 'lxq-nv-backline' }, h('button', { className: 'lxq-nv-btn ghost', type: 'button', onClick: props.onBack }, '‹ 返回')),
          (!dd && loading)
            ? h('div', { className: 'lxq-nv-loading' }, '正在加载书籍详情…')
            : (!dd && error)
              ? h('div', { className: 'lxq-nv-error-box' }, '加载失败：' + error, '  ', h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { setReload(reload + 1) } }, '重试'))
              : h(React.Fragment, null,
                  h('div', { className: 'lxq-nv-detailcard' },
                    h(BookCover, { title: title, size: 'lg', cover: cover }),
                    h('div', { className: 'lxq-nv-detailinfo' },
                      h('h1', null, title),
                      h('div', { className: 'lxq-nv-detailmeta' },
                        h('span', null, '作者：', h('b', null, author || '未知')),
                        (dd && dd.category) ? h('span', null, '类别：', h('b', null, dd.category)) : null,
                        (dd && dd.status) ? h('span', null, '状态：', h('b', null, dd.status)) : null,
                        kind === 'local' ? h('span', null, '来源：', h('b', null, '本地 TXT')) : h('span', null, '来源：', h('b', null, sourceId === 'wcshuba' ? '无错书吧' : '自定义书源'))
                      ),
                      h('div', { className: 'lxq-nv-detailactions' },
                        h('button', { className: 'lxq-nv-btn primary hero', type: 'button', onClick: function () { startRead() }, disabled: !chapters.length }, chapters.length ? '阅读' : '目录加载中…'),
                        h('button', { className: 'lxq-nv-btn hero', type: 'button', onClick: openPull, disabled: kind !== 'net', title: kind === 'net' ? '选择自动拉取或 AI 拉取' : '本地书已有 TXT，无需拉取' }, '拉取'),
                        (kind === 'net') ? h('button', { className: 'lxq-nv-btn hero', type: 'button', onClick: toggleFav }, favorite ? '已在书架' : '收藏') : (favoriteLocal ? h('button', { className: 'lxq-nv-btn hero', type: 'button', disabled: true, title: '已收藏；本地 TXT 条目已合并显示在书架' }, '已在书架') : null)
                      ),
                      jobRunning ? h('div', { className: 'lxq-nv-pullprog' },
                        h('div', { className: 'lxq-nv-pullprog-line' },
                          h('span', null, (jobInfo && jobInfo.phase === 'catalog') ? '正在获取目录…' : ((jobInfo && jobInfo.phase === 'detail') ? '正在获取书籍信息…' : ((jobInfo && jobInfo.phase === 'cover') ? '正在保存封面…' : '正在后台拉取章节'))),
                          h('span', { className: 'n' }, (jobInfo ? (jobInfo.current || 0) : 0) + ' / ' + (jobInfo ? (jobInfo.total || 0) : 0))
                        ),
                        h('div', { className: 'lxq-nv-progress' }, h('i', { style: { width: Math.max(3, (jobInfo && jobInfo.total ? Math.round((jobInfo.current || 0) / jobInfo.total * 100) : 3)) + '%' } })),
                        h('div', { className: 'lxq-nv-pullprog-sub' }, '后台继续运行；完成后书架中即可打开阅读')
                      ) : null,
                      prog ? h('div', { className: 'lxq-nv-proghint' }, '上次读到：' + (prog.chapterTitle || ('第' + ((prog.chapterIndex || 0) + 1) + '章')) + (kind === 'net' ? '' : ' · 进度 ' + Math.min(chapters.length, (prog.chapterIndex || 0) + 1) + '/' + chapters.length))
                        : (dd && dd.update ? h('div', { className: 'lxq-nv-proghint' }, '最后更新：' + dd.update) : null),
                      h('div', { className: 'lxq-nv-intro' },
                        h('h3', null, '简介'),
                        h('p', null, intro || (kind === 'local'
                          ? ('本地 TXT · ' + chapters.length + ' 章 · ' + fmtCount((dd && dd.totalChars) || 0) + ' 字')
                          : '（暂无简介）'))
                      )
                    )
                  ),
                  h('div', { className: 'lxq-nv-catalog' },
                    h('h3', null, '目录（' + chapters.length + ' 章）'),
                    chapters.length
                      ? (function () {
                          var chapterBtn = function (c, i) {
                            return h('button', {
                              key: i, type: 'button',
                              className: 'lxq-nv-catchap' + (prog && (prog.chapterIndex || 0) === i ? ' cur' : ''),
                              title: c.title, onClick: function () { startRead(i) }
                            }, c.title)
                          }
                          var volList = (dd && dd.volumes) || []
                          if (!volList.length) return h('div', { className: 'lxq-nv-cataloggrid' }, chapters.map(function (c, i) { return chapterBtn(c, i) }))
                          var before = [], byVol = {}
                          chapters.forEach(function (c, i) {
                            var vi = (typeof c.volumeIndex === 'number') ? c.volumeIndex : -1
                            if (vi >= 0) { (byVol[vi] = byVol[vi] || []).push(i) } else before.push(i)
                          })
                          var nodes = []
                          if (before.length) nodes.push(h('div', { key: 'before', className: 'lxq-nv-cataloggrid' }, before.map(function (i) { return chapterBtn(chapters[i], i) })))
                          volList.forEach(function (v) {
                            var idxs = byVol[v.index] || []
                            if (!idxs.length) return
                            nodes.push(h('div', { key: 'vol-' + v.index, className: 'lxq-nv-volblock' },
                              h('div', { className: 'lxq-nv-voltitle' }, v.displayTitle || v.title || ('第' + (v.seq || (v.index + 1)) + '卷'),
                                h('span', { className: 'lxq-nv-volcount' }, '· ' + idxs.length + ' 章')),
                              h('div', { className: 'lxq-nv-cataloggrid' }, idxs.map(function (i) { return chapterBtn(chapters[i], i) }))
                            ))
                          })
                          return h('div', { className: 'lxq-nv-catalog-byvol' }, nodes)
                        })()
                      : h('div', { className: 'lxq-nv-empty' }, loading ? '目录加载中…' : '目录为空或加载失败')
                  )
                ),

          pullOpen ? h('div', { className: 'lxq-nv-modalroot', role: 'dialog', 'aria-modal': 'true', onMouseDown: function (e) { if (e.target === e.currentTarget && !jobRunning) resetPull() } },
            h('div', { className: 'lxq-nv-modal' },
              h('h2', null, '拉取《' + title + '》'),
              (jobCancelled)
                ? h(React.Fragment, null,
                    h('p', null, '拉取已取消：书已从书架移出，拉取任务已停止，相关缓存已清理。'),
                    h('div', { className: 'lxq-nv-modalactions' },
                      h('button', { className: 'lxq-nv-btn', type: 'button', onClick: resetPull }, '关闭')
                    )
                  )
                : (jobDone)
                ? h(React.Fragment, null,
                    h('p', null, '自动拉取完成：已保存《' + (jobInfo.result && jobInfo.result.title || title) + '.txt》到书库文件夹，共 ' + (jobInfo.result && jobInfo.result.chapters || 0) + ' 章' + (jobInfo.skipped ? '（跳过 ' + jobInfo.skipped + ' 个公告/非正文条目）' : '') + '。现在可以直接在书架看到并阅读它。'),
                    h('div', { className: 'lxq-nv-modalactions' },
                      h('button', { className: 'lxq-nv-btn primary', type: 'button', onClick: function () { resetPull(); props.onGoShelf && props.onGoShelf() } }, '前往书架'),
                      h('button', { className: 'lxq-nv-btn', type: 'button', onClick: resetPull }, '关闭')
                    )
                  )
                : (jobRunning)
                  ? h(React.Fragment, null,
                      h('p', null, '正在本地运行自动拉取（不调用 AI）……'),
                      h('div', { className: 'lxq-nv-progress' }, h('i', { style: { width: (jobInfo && jobInfo.total ? Math.round((jobInfo.current || 0) / jobInfo.total * 100) : 4) + '%' } })),
                      h('p', null, (jobInfo && jobInfo.phase === 'catalog') ? '正在获取目录…' : (jobInfo && jobInfo.phase === 'detail' ? '正在获取书籍信息…' : (jobInfo && jobInfo.phase === 'writing' ? '正在写入 TXT…' : '正在抓取章节 ' + ((jobInfo && jobInfo.current) || 0) + ' / ' + ((jobInfo && jobInfo.total) || 0)))),
                      (jobInfo && jobInfo.currentTitle) ? h('p', null, '当前：' + jobInfo.currentTitle) : null,
                      h('div', { className: 'lxq-nv-wait' }, '可以把窗口切走，任务会在后台继续；完成后到书架刷新即可看到新书。'),
                      h('div', { className: 'lxq-nv-modalactions' }, h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { setPullOpen(false) } }, '后台继续并关闭'))
                    )
                  : (jobError || pullMode === 'error')
                    ? h(React.Fragment, null,
                        h('p', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, '拉取失败：' + (jobError ? (jobInfo.error || '未知错误') : pullMsg)),
                        h('div', { className: 'lxq-nv-modalactions' },
                          h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { setJobId(null); setJobInfo(null); setPullMode(''); setPullMsg('') } }, '返回选项'),
                          h('button', { className: 'lxq-nv-btn', type: 'button', onClick: resetPull }, '关闭')
                        )
                      )
                    : (pullMode === 'ai')
                      ? h(React.Fragment, null,
                          h('p', null, pullMsg || '已派发 AI 拉取任务。'),
                          h('p', null, 'AI 任务完成后，回到“书架”点“刷新”即可看到新加入的书。'),
                          h('div', { className: 'lxq-nv-modalactions' },
                            h('button', { className: 'lxq-nv-btn primary', type: 'button', onClick: function () { resetPull(); props.onGoShelf && props.onGoShelf() } }, '前往书架'),
                            h('button', { className: 'lxq-nv-btn', type: 'button', onClick: resetPull }, '关闭')
                          )
                        )
                      : h(React.Fragment, null,
                          h('p', null, '目标书库文件夹：' + appState.libraryPath),
                          h('p', null, '请选择拉取方式：'),
                          h('div', { className: 'opts' },
                            h('button', { className: 'lxq-nv-opt', type: 'button', disabled: pullBusy, onClick: startAuto },
                              h('b', null, '自动拉取'),
                              h('span', null, '在本地运行内置抓取引擎，不调用 AI；抓完整本、按规范生成 TXT 存入书库文件夹并加入书架。')
                            ),
                            h('button', { className: 'lxq-nv-opt', type: 'button', disabled: pullBusy, onClick: startAi },
                              h('b', null, 'AI 拉取'),
                              h('span', null, '自动新建一个任务会话，由 AI 按专属 skill 抓取；适合自动拉取效果不理想时使用。结果同样进书库文件夹和书架。')
                            )
                          ),
                          h('div', { className: 'lxq-nv-modalactions' }, h('button', { className: 'lxq-nv-btn', type: 'button', onClick: resetPull }, '取消')),
                          h('p', { style: { fontSize: '12px', opacity: .8 } }, '提示：自动拉取完成后可直接在书架看到；AI 拉取会在左侧会话列表出现新任务会话。')
                        )
            )
          ) : null
        )
      }

      // ═════════════════════════════ reader ═════════════════════════════

      function SettingsPopover(props) {
        var st = props.settings
        function pctStyle(v) { return { '--fill': clamp(v, 0, 100) + '%' } }
        var maskPct = Math.round((st.maskAlpha || 0) * 100)
        var fontPct = Math.round((st.fontScale || 1) * 100)
        var widthPx = Math.round(st.width || 680)
        function onMask(v) { if (v === '' || v === null || v === undefined) return; var n = Number(v); if (!Number.isFinite(n)) return; n = clamp(Math.round(n), 0, 100); props.onChange({ maskAlpha: n / 100 }) }
        function onFont(v) { if (v === '' || v === null || v === undefined) return; var n = Number(v); if (!Number.isFinite(n)) return; n = clamp(Math.round(n), 75, 200); props.onChange({ fontScale: n / 100 }) }
        function onWidth(v) { if (v === '' || v === null || v === undefined) return; var n = Number(v); if (!Number.isFinite(n)) return; n = clamp(Math.round(n), 420, 1200); props.onChange({ width: n }) }
        return h('div', { className: 'lxq-nv-settings', role: 'dialog', 'aria-label': '阅读设置' },
          h('h3', null, '阅读设置', h('button', { type: 'button', onClick: props.onClose, 'aria-label': '关闭设置' }, '关闭')),
          h('label', { className: 'lxq-nv-setrow' },
            h('div', { className: 'lxq-nv-sethead' }, h('span', null, '遮罩浓度'),
              h('span', { className: 'val' }, h('input', { className: 'lxq-nv-num', type: 'number', min: 0, max: 100, step: 1, value: maskPct, onChange: function (e) { onMask(e.target.value) }, 'aria-label': '遮罩浓度数值' }), '%')),
            h('input', { className: 'lxq-nv-range', type: 'range', min: 0, max: 100, step: 1, value: maskPct, style: pctStyle(maskPct), onChange: function (e) { onMask(e.target.value) }, 'aria-label': '遮罩浓度' })
          ),
          h('label', { className: 'lxq-nv-setrow' },
            h('div', { className: 'lxq-nv-sethead' }, h('span', null, '字体缩放'),
              h('span', { className: 'val' }, h('input', { className: 'lxq-nv-num', type: 'number', min: 75, max: 200, step: 5, value: fontPct, onChange: function (e) { onFont(e.target.value) }, 'aria-label': '字体缩放数值' }), '%')),
            h('input', { className: 'lxq-nv-range', type: 'range', min: 75, max: 200, step: 5, value: fontPct, style: pctStyle((fontPct - 75) / 125 * 100), onChange: function (e) { onFont(e.target.value) }, 'aria-label': '字体缩放' })
          ),
          h('label', { className: 'lxq-nv-setrow' },
            h('div', { className: 'lxq-nv-sethead' }, h('span', null, '正文宽度'),
              h('span', { className: 'val' }, h('input', { className: 'lxq-nv-num', type: 'number', min: 420, max: 1200, step: 10, value: widthPx, onChange: function (e) { onWidth(e.target.value) }, 'aria-label': '正文宽度数值' }), 'px')),
            h('input', { className: 'lxq-nv-range', type: 'range', min: 420, max: 1200, step: 10, value: widthPx, style: pctStyle((widthPx - 420) / 780 * 100), onChange: function (e) { onWidth(e.target.value) }, 'aria-label': '正文宽度' })
          )
        )
      }

      function Reader(props) {
        var ctx = props.ctx
        var chapters = ctx.chapters
        var total = chapters.length
        var [cur, setCur] = useState(clamp(ctx.initialIndex || 0, 0, Math.max(0, total - 1)))
        var [chapter, setChapter] = useState(null)
        var [loading, setLoading] = useState(true)
        var [err, setErr] = useState('')
        var [showSettings, setShowSettings] = useState(false)
        var [reload, setReload] = useState(0)
        var [collapsed, setCollapsed] = useState({})
        var scrollRef = useRef(null)
        var tocRef = useRef(null)
        var curRef = useRef(cur)
        curRef.current = cur
        var chapterRef = useRef(null)
        chapterRef.current = chapter
        var loadSeq = useRef(0)
        var saveTimer = useRef(null)
        var mountedRef = useRef(true)

        useEffect(function () {
          mountedRef.current = true
          return function () {
            mountedRef.current = false
            clearTimeout(saveTimer.current)
            // Leaving the reader (back / tab / main-panel switch): persist the exact reading position now.
            var el = scrollRef.current
            var idx = curRef.current
            var title = (chapters[idx] && chapters[idx].title) || (chapterRef.current && chapterRef.current.title) || ''
            if (el && props.onProgress) {
              var max = el.scrollHeight - el.clientHeight
              var ratio = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0
              props.onProgress(ctx.key, { chapterIndex: idx, chapterTitle: title, scrollRatio: ratio, totalChapters: total })
              if (props.onExit) props.onExit({ index: idx, ratio: ratio })
            }
          }
        }, [])

        var loadChapter = useCallback(function (index, restoreRatio) {
          var seq = ++loadSeq.current
          setLoading(true); setErr('')
          var promise
          if (ctx.kind === 'local') promise = apiCached('libraryChapter', { relPath: ctx.seed.relPath, index: index })
          else promise = apiCached('chapter', { sourceId: ctx.sourceId || ctx.seed.sourceId || 'wcshuba', url: chapters[index].url })
          promise.then(function (d) {
            if (seq !== loadSeq.current || !mountedRef.current) return
            setChapter(d); setLoading(false)
            var title = chapters[index].title || d.title || ''
            var applyScroll = function () {
              var el = scrollRef.current
              if (el) el.scrollTop = (restoreRatio && restoreRatio > 0) ? Math.round(restoreRatio * Math.max(0, el.scrollHeight - el.clientHeight)) : 0
            }
            setTimeout(applyScroll, 40); setTimeout(applyScroll, 180)
            if (props.onProgress) props.onProgress(ctx.key, { chapterIndex: index, chapterTitle: title, scrollRatio: restoreRatio || 0, totalChapters: total })
          }).catch(function (e) {
            if (seq !== loadSeq.current || !mountedRef.current) return
            setErr(String(e.message || e)); setLoading(false)
          })
        }, [ctx, chapters, total])

        useEffect(function () {
          loadChapter(ctx.initialIndex || 0, ctx.restoreRatio || 0)
        }, [])

        useEffect(function () {
          var list = tocRef.current
          if (!list) return
          var active = list.querySelector('[data-cur="true"]')
          if (active) {
            var top = active.offsetTop - list.clientHeight / 2 + active.clientHeight / 2
            list.scrollTop = Math.max(0, top)
          }
        }, [cur, loading, collapsed])

        function goTo(index) {
          if (index < 0 || index >= total) return
          if (index === curRef.current && !err) return
          curRef.current = index
          setCur(index); setShowSettings(false)
          var vi = (chapters[index] && typeof chapters[index].volumeIndex === 'number') ? chapters[index].volumeIndex : -1
          if (vi >= 0) setCollapsed(function (prev) { if (!prev[vi]) return prev; var n = Object.assign({}, prev); delete n[vi]; return n })
          loadChapter(index, 0)
        }

        function onScroll() {
          if (loading || !chapterRef.current) return
          clearTimeout(saveTimer.current)
          saveTimer.current = setTimeout(function () {
            if (!mountedRef.current) return
            var el = scrollRef.current
            if (!el || !props.onProgress) return
            var max = el.scrollHeight - el.clientHeight
            var ratio = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0
            var idx = curRef.current
            props.onProgress(ctx.key, { chapterIndex: idx, chapterTitle: (chapters[idx] && chapters[idx].title) || (chapterRef.current && chapterRef.current.title) || '', scrollRatio: ratio, totalChapters: total })
          }, 350)
        }

        var st = props.settings || {}
        var rootStyle = { '--lxq-width': Math.round(st.width || 680) + 'px', '--lxq-font-scale': String(st.fontScale || 1) }
        var paras = (chapter && chapter.paragraphs) || []
        var curTitle = (chapters[cur] && chapters[cur].title) || (chapter && chapter.title) || ''
        var volumes = ctx.volumes || []
        var tocNodes
        function tocItem(i) {
          return h('button', {
            key: i, type: 'button', 'data-cur': i === cur ? 'true' : 'false',
            className: 'lxq-nv-tocitem' + (i === cur ? ' active' : '') + (volumes.length ? ' volchild' : ''), title: chapters[i].title,
            onClick: function () { goTo(i) }
          }, chapters[i].title)
        }
        if (volumes.length) {
          var beforeIdx = [], byVolIdx = {}
          chapters.forEach(function (c, i) {
            var vi = (typeof c.volumeIndex === 'number') ? c.volumeIndex : -1
            if (vi >= 0) { (byVolIdx[vi] = byVolIdx[vi] || []).push(i) } else beforeIdx.push(i)
          })
          tocNodes = []
          beforeIdx.forEach(function (i) { tocNodes.push(tocItem(i)) })
          volumes.forEach(function (v) {
            var idxs = byVolIdx[v.index] || []
            if (!idxs.length) return
            var isCollapsed = !!collapsed[v.index]
            tocNodes.push(h('button', {
              key: 'vol-' + v.index, type: 'button',
              className: 'lxq-nv-tocvol' + (isCollapsed ? ' collapsed' : ''),
              'aria-expanded': isCollapsed ? 'false' : 'true',
              title: v.displayTitle || v.title,
              onClick: function () {
                setCollapsed(function (prev) { var n = Object.assign({}, prev); if (n[v.index]) delete n[v.index]; else n[v.index] = true; return n })
              }
            },
              h('span', { className: 'lxq-nv-tocvolname' }, v.displayTitle || v.title),
              h('span', { className: 'lxq-nv-tocvolcount' }, (isCollapsed ? '展开 ' : '收起 ') + idxs.length + ' 章')
            ))
            if (!isCollapsed) idxs.forEach(function (i) { tocNodes.push(tocItem(i)) })
          })
        } else {
          tocNodes = chapters.map(function (c, i) { return tocItem(i) })
        }

        return h('div', { className: 'lxq-nv-root lxq-nv-reader', style: rootStyle },
          h('div', { className: 'lxq-nv-mask', style: { opacity: Number.isFinite(st.maskAlpha) ? st.maskAlpha : 0.28 }, 'aria-hidden': true }),
          h('button', { className: 'lxq-nv-float lxq-nv-float-left', type: 'button', onClick: props.onBack, title: '返回详情', 'aria-label': '返回详情' }, '‹ 返回'),
          h('button', { className: 'lxq-nv-float lxq-nv-float-right', type: 'button', onClick: function () { setShowSettings(function (v) { return !v }) }, 'aria-expanded': showSettings ? 'true' : 'false', title: '阅读设置', 'aria-label': '阅读设置' }, '设置'),
          showSettings ? h(SettingsPopover, { settings: st, onChange: props.onSettings, onClose: function () { setShowSettings(false) } }) : null,
          h('div', { className: 'lxq-nv-reader-body' },
            h('div', { className: 'lxq-nv-reader-main' },
              h('div', { className: 'lxq-nv-reader-scroll', ref: scrollRef, onScroll: onScroll },
                h('div', { className: 'lxq-nv-reader-inner' },
                  h('div', { className: 'lxq-nv-reader-book' }, ctx.seed.title || ''),
                  h('h1', { className: 'lxq-nv-reader-title' }, curTitle),
                  err
                    ? h('div', { className: 'lxq-nv-reader-msg bad' }, '章节加载失败：' + err, h('div', { style: { marginTop: '10px' } }, h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { setReload(reload + 1); loadChapter(cur, 0) } }, '重试')))
                    : (loading
                        ? h('div', { className: 'lxq-nv-reader-msg' }, '正在加载章节…')
                        : (paras.length
                            ? h('div', { className: 'lxq-nv-reader-content' }, paras.map(function (p, i) { return h('p', { key: cur + '-' + i, className: 'lxq-nv-para' }, p) }))
                            : h('div', { className: 'lxq-nv-reader-msg' }, '本章没有正文内容。')))
                )
              ),
              h('div', { className: 'lxq-nv-reader-footer' },
                h('div', { className: 'lxq-nv-chapnav' },
                  h('button', { className: 'lxq-nv-chapbtn', type: 'button', disabled: cur <= 0, onClick: function () { goTo(cur - 1) } }, '‹ 上一章'),
                  h('span', { className: 'lxq-nv-chapidx' }, (cur + 1) + ' / ' + total),
                  h('button', { className: 'lxq-nv-chapbtn', type: 'button', disabled: cur >= total - 1, onClick: function () { goTo(cur + 1) } }, '下一章 ›')
                )
              )
            ),
            h('aside', { className: 'lxq-nv-toc', 'aria-label': '目录' },
              h('div', { className: 'lxq-nv-toc-title' }, '目录 · ' + total + ' 章'),
              h('div', { className: 'lxq-nv-toc-list', ref: tocRef }, tocNodes)
            )
          )
        )
      }

      // ═════════════════════════════ sources manager ═════════════════════════════

      // 检查规则还有哪些可选字段为空（并不代表规则不合法，只提示可继续完善的地方）。
      function ruleGaps(rule) {
        var g = []
        if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return g
        if (!(rule.search && rule.search.url)) g.push('搜索（search.url）')
        if (!(Array.isArray(rule.categories) && rule.categories.length)) g.push('分类入口（categories）')
        if (!(Array.isArray(rule.ranks) && rule.ranks.length)) g.push('排行入口（ranks）')
        var l = rule.list || {}
        if (!l.cover) g.push('列表封面（list.cover）')
        if (!l.author) g.push('列表作者（list.author）')
        if (!l.intro) g.push('列表简介（list.intro）')
        if (!l.nextPage) g.push('列表翻页（list.nextPage）')
        var d = rule.detail || {}
        if (!d.author) g.push('详情作者（detail.author）')
        if (!d.intro) g.push('详情简介（detail.intro）')
        if (!d.cover) g.push('详情封面（detail.cover）')
        if (!d.catalogLink) g.push('目录链接（detail.catalogLink）')
        var c = rule.catalog || {}
        if (!c.nextPage) g.push('目录翻页（catalog.nextPage）')
        return g
      }

      function RuleGaps(props) {
        if (!props.rule) return null
        var gaps = props.gaps || ruleGaps(props.rule)
        if (!gaps.length) return h('div', { className: 'lxq-nv-gaps ok' }, '规则字段完整（搜索、分类/排行、封面、分页、详情信息均已填写）。')
        return h('div', { className: 'lxq-nv-gaps' },
          h('div', { className: 't' }, '规则还有待补全的项（站点可能本来就没有其中某些功能）：'),
          h('div', null, gaps.join('、')),
          props.hint ? h('div', { className: 'h' }, props.hint) : null
        )
      }

      function RulePreview(props) {
        var rule = props.rule
        var [open, setOpen] = useState(false)
        if (!rule) return null
        var json = ''
        try { json = JSON.stringify(rule, null, 2) } catch (e) { json = String(rule) }
        var cats = (rule.categories || []).length, ranks = (rule.ranks || []).length
        return h('div', { className: 'lxq-nv-rulebox' },
          h('div', { style: { fontSize: '13.5px', fontWeight: 600, marginBottom: '4px' } }, '规则预览：' + (rule.name || props.name || '未命名站点')),
          h('div', { className: 'row' }, h('span', null, '站点：'), h('b', null, rule.baseUrl || '')),
          h('div', { className: 'row' }, h('span', null, '搜索：'), h('b', null, (rule.search && rule.search.url) || '未配置')),
          h('div', { className: 'row' }, h('span', null, '分类 ' + cats + ' 个 · 榜单 ' + ranks + ' 个'),
            h('span', null, '列表选择器：'), h('b', null, (rule.list && rule.list.item) || ''),
            h('span', null, '正文容器：'), h('b', null, (rule.chapter && rule.chapter.content) || '')),
          h(RuleGaps, { rule: rule, hint: props.gapHint }),
          h('div', { className: 'lxq-nv-formactions' },
            h('button', { className: 'lxq-nv-btn primary', type: 'button', disabled: props.saving, onClick: function () { props.onSave(rule) } }, props.saving ? '保存中…' : (props.saveLabel || '保存书源')),
            h('button', { className: 'lxq-nv-btn', type: 'button', onClick: props.onCancel }, '取消'),
            h('button', { className: 'lxq-nv-btn ghost', type: 'button', onClick: function () { setOpen(!open) } }, open ? '收起 JSON' : '查看 JSON')
          ),
          open ? h('div', { className: 'lxq-nv-rulejson' }, json) : null
        )
      }

      function SourcesView(props) {
        var appState = props.appState
        var savedSrc = PAGE.sources || null
        var [name, setName] = useState(savedSrc ? (savedSrc.name || '') : '')
        var [url, setUrl] = useState(savedSrc ? (savedSrc.url || '') : '')
        var [probing, setProbing] = useState(false)
        var [probeRule, setProbeRule] = useState(savedSrc ? (savedSrc.probeRule || null) : null)
        var [probeError, setProbeError] = useState(savedSrc ? (savedSrc.probeError || '') : '')
        var [aiToken, setAiToken] = useState(savedSrc ? (savedSrc.aiToken || null) : null)
        var [aiStatus, setAiStatus] = useState(savedSrc ? (savedSrc.aiStatus || null) : null)
        var [aiRule, setAiRule] = useState(savedSrc ? (savedSrc.aiRule || null) : null)
        var [aiBusy, setAiBusy] = useState(false)
        var [saving, setSaving] = useState(false)
        var [confirmId, setConfirmId] = useState(null)
        var [editing, setEditing] = useState(savedSrc ? (savedSrc.editing || null) : null)
        var [ruleText, setRuleText] = useState(savedSrc ? (savedSrc.ruleText || '') : '')
        var [editErr, setEditErr] = useState('')

        var editRule = null
        if (editing) {
          try { editRule = JSON.parse(ruleText) } catch (e) { editRule = null }
        }
        var editParseErr = (editing && !editRule && String(ruleText || '').trim()) ? '规则 JSON 格式错误，请修正后再保存' : ''
        var editGaps = editRule ? ruleGaps(editRule) : []
        var aiWaiting = aiBusy || (aiStatus && (aiStatus.status === 'starting' || aiStatus.status === 'waiting')) || !!aiToken

        useEffect(function () {
          if (!aiToken) return
          var cancelled = false
          var timer = null
          function tick() {
            api('sourcePending', { token: aiToken }).then(function (r) {
              if (cancelled) return
              if (r.status === 'waiting') { setAiStatus({ status: 'waiting' }); timer = setTimeout(tick, 1200) }
              else if (r.status === 'imported') {
                // AI 写完规则后服务端已自动导入书源：清空编辑/等待状态并刷新书源列表。
                setAiToken(null); setAiRule(null); setProbeRule(null); setProbeError(''); setEditErr('')
                setEditing(null); setRuleText(''); setName(''); setUrl('')
                setAiStatus({ status: 'imported', name: r.name || '', sourceId: r.sourceId || '', updated: !!r.updated })
                clearApiCache(); DETAIL_CACHE.clear(); PAGE.storeView = null; PAGE.scroll = {}
                if (props.refreshState) props.refreshState()
                if (props.notify) props.notify(r.updated ? ('AI 已自动完善规则并导入书源「' + (r.name || '') + '」') : ('AI 已自动生成规则并导入书源「' + (r.name || '') + '」'))
              }
              else if (r.status === 'ready') { setAiRule(r.rule); setAiStatus({ status: 'ready', sourceId: r.sourceId || '', mode: r.mode || '' }); setAiToken(null) }
              else { setAiStatus({ status: r.status, error: r.error || r.reason || '' }); setAiToken(null) }
            }).catch(function (e) {
              if (cancelled) return
              setAiStatus({ status: 'error', error: String(e.message || e) }); setAiToken(null)
            })
          }
          tick()
          return function () { cancelled = true; clearTimeout(timer) }
        }, [aiToken])

        // 页面记忆：跳去新对话查看 AI 分析时保留书源编辑/等待状态；回到书源管理时自动恢复并继续轮询结果。
        useEffect(function () {
          if (editing || aiToken || aiStatus || aiRule || probeRule || name || url) {
            PAGE.sources = { editing: editing, name: name, url: url, ruleText: ruleText, aiToken: aiToken, aiStatus: aiStatus, aiRule: aiRule, probeRule: probeRule, probeError: probeError }
          } else {
            PAGE.sources = null
          }
        }, [editing, name, url, ruleText, aiToken, aiStatus, aiRule, probeRule, probeError])

        function clearResults() {
          setProbeRule(null); setProbeError(''); setAiRule(null); setAiStatus(null); setAiToken(null); setEditErr('')
        }
        function startProbe() {
          var v = url.trim()
          if (!v) { props.notify('请先填写站点网址'); return }
          setProbing(true); clearResults()
          api('sourceProbe', { name: name.trim(), url: v }).then(function (r) { setProbeRule(r.rule); setProbing(false) })
            .catch(function (e) { setProbeError(String(e.message || e)); setProbing(false) })
        }
        function startAi() {
          var v = url.trim()
          if (!v && !editing) { props.notify('请先填写站点网址'); return }
          var existing = null
          if (editing) {
            // 编辑时把当前规则 JSON（或已得到的探测结果）交给 AI 完善；手动改过的规则以文本框为准。
            if (editParseErr) { props.notify('规则 JSON 格式有误，请先修正后再用 AI 分析'); return }
            if (!editRule || typeof editRule !== 'object' || Array.isArray(editRule)) { props.notify('请先填写有效的规则 JSON，再用 AI 分析完善'); return }
            existing = editRule
          } else if (probeRule) {
            existing = probeRule
          }
          setAiBusy(true); setAiStatus({ status: 'starting' }); setAiRule(null); setProbeError('')
          api('sourceAi', { name: name.trim() || (editing ? editing.name : ''), url: v, sourceId: editing ? editing.id : '', existingRule: existing }).then(function (r) {
            // 先记入页面记忆，再直接打开新对话：AI 在对话里分析/完善规则，完成后回到书源管理即可看到预览并保存。
            PAGE.sources = { editing: editing, name: name, url: url, ruleText: ruleText, aiToken: r.token, aiStatus: { status: 'waiting' }, aiRule: null, probeRule: probeRule, probeError: '' }
            setAiBusy(false); setAiStatus({ status: 'waiting' }); setAiToken(r.token); setAiRule(null)
            if (r.sessionId && UI_WS && typeof UI_WS.openSession === 'function') {
              try {
                UI_WS.openSession(r.sessionId)
                if (props.notify) props.notify('已打开新对话，AI 正在分析站点并生成规则；完成后回到书源管理预览并保存')
              } catch (e) {
                if (props.notify) props.notify('已创建分析任务，但无法自动打开新对话（' + (e.message || e) + '）；请到左侧会话列表查看')
              }
            } else if (props.notify) {
              props.notify('已创建 AI 分析任务会话，请到左侧会话列表查看')
            }
          }).catch(function (e) { setAiBusy(false); setAiStatus({ status: 'error', error: String(e.message || e) }) })
        }
        function saveRule(rule) {
          if (saving) return
          setSaving(true)
          var wasEdit = !!editing
          var payload = { rule: rule, name: name.trim() || rule.name, url: url.trim() || rule.baseUrl }
          if (wasEdit) payload.id = editing.id
          api('sourceSave', payload).then(async function () {
            setSaving(false)
            clearApiCache(); DETAIL_CACHE.clear(); PAGE.storeView = null; PAGE.scroll = {}
            clearResults(); setProbeRule(null); PAGE.sources = null
            if (wasEdit) {
              setEditing(null); setRuleText(''); setName(''); setUrl('')
              props.notify('书源已更新，规则修改已保存')
              if (props.refreshState) await props.refreshState()
            } else {
              setName(''); setUrl('')
              props.notify('书源已保存并切换为当前站点')
              if (props.refreshState) await props.refreshState()
              if (props.onDone) props.onDone()
            }
          }).catch(function (e) { setSaving(false); props.notify('保存失败：' + (e.message || e)) })
        }
        function saveEditedRule() {
          if (!editing) return
          if (editParseErr) { props.notify(editParseErr); return }
          if (!editRule || typeof editRule !== 'object' || Array.isArray(editRule)) { props.notify('规则必须是 JSON 对象'); return }
          if (!name.trim()) { props.notify('站点名称不能为空'); return }
          saveRule(editRule)
        }
        function openEdit(s) {
          clearResults(); setProbeRule(null); setEditErr('')
          setEditing({ id: s.id, name: s.name })
          setName(s.name || '')
          setUrl((s.rule && s.rule.baseUrl) || s.url || '')
          var txt = ''
          try { txt = JSON.stringify(s.rule || {}, null, 2) } catch (e) { txt = '' }
          setRuleText(txt)
          try { if (props.notify) props.notify('正在编辑书源：' + (s.name || s.id)) } catch (e) { /* ignore */ }
        }
        function cancelEdit() {
          clearResults(); setProbeRule(null); PAGE.sources = null
          setEditing(null); setRuleText(''); setName(''); setUrl('')
        }
        function activate(sourceId) {
          api('sourceActivate', { sourceId: sourceId }).then(async function () {
            clearApiCache(); DETAIL_CACHE.clear(); PAGE.storeView = null; PAGE.scroll = {}
            if (props.refreshState) await props.refreshState()
            props.notify(sourceId === 'wcshuba' ? '已切换为无错书吧' : '已切换站点')
            if (props.onDone) props.onDone()
          }).catch(function (e) { props.notify(String(e.message || e)) })
        }
        function removeSource(s) {
          api('sourceDelete', { id: s.id }).then(async function () {
            clearApiCache(); DETAIL_CACHE.clear(); PAGE.storeView = null; PAGE.scroll = {}
            if (editing && editing.id === s.id) cancelEdit()
            if (props.refreshState) await props.refreshState()
            props.notify('已删除书源')
            if (props.onDone) props.onDone()
          }).catch(function (e) { props.notify(String(e.message || e)) })
        }

        var builtin = appState.builtin || { id: 'wcshuba', name: '无错书吧', baseUrl: 'https://www.wcshuba.com/' }
        var sources = appState.sources || []
        var activeId = appState.activeSourceId || 'wcshuba'

        var preview = null
        if (aiRule) {
          preview = h(RulePreview, {
            rule: aiRule, name: name, saving: saving,
            saveLabel: editing ? '保存修改' : '保存书源',
            gapHint: editing ? '对结果不满意可再次点“AI 分析生成规则”，AI 会继续在这份规则基础上完善。' : '对结果不满意可再次点“AI 分析生成规则”，AI 会继续在这份规则基础上完善。',
            onSave: saveRule, onCancel: function () { setAiRule(null) },
          })
        } else if (probeRule && !aiWaiting) {
          preview = h(RulePreview, {
            rule: probeRule, name: name, saving: saving,
            saveLabel: editing ? '保存修改（用探测结果）' : '保存书源',
            gapHint: '规则不完整或有误时，点“AI 分析生成规则”，AI 会带着这份探测规则去补全缺失字段并修正选择器；也可以手动编辑规则 JSON。',
            onSave: saveRule, onCancel: function () { setProbeRule(null) },
          })
        }

        return h('div', { className: 'lxq-nv-sources' },
          h('div', { className: 'lxq-nv-sechead' }, h('h2', null, '书源管理')),
          h('div', { className: 'lxq-nv-hint', style: { marginBottom: '8px' } }, '书城默认使用内置的无错书吧；也可以添加自定义站点（填写站点名和网址）。自定义书源可点“编辑”修改名称、网址与规则，或用 AI 分析完善规则。'),
          h('div', { className: 'lxq-nv-srcrow' },
            h('div', { className: 'lxq-nv-srcmain' },
              h('div', { className: 'lxq-nv-srcname' }, builtin.name, activeId === 'wcshuba' ? h('span', { className: 'lxq-nv-srcactive' }, '当前使用') : null, h('span', { className: 'lxq-nv-tag' }, '内置')),
              h('div', { className: 'lxq-nv-srcurl' }, builtin.baseUrl)
            ),
            activeId !== 'wcshuba' ? h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { activate('wcshuba') } }, '使用') : null
          ),
          sources.map(function (s) {
            return h('div', { key: s.id, className: 'lxq-nv-srcrow' },
              h('div', { className: 'lxq-nv-srcmain' },
                h('div', { className: 'lxq-nv-srcname' }, s.name, activeId === s.id ? h('span', { className: 'lxq-nv-srcactive' }, '当前使用') : null, h('span', { className: 'lxq-nv-tag' }, '自定义')),
                h('div', { className: 'lxq-nv-srcurl' }, (s.rule && s.rule.baseUrl) || s.url || '')
              ),
              activeId !== s.id ? h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { activate(s.id) } }, '使用') : null,
              h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { openEdit(s) }, disabled: saving }, '编辑'),
              confirmId === s.id
                ? h(React.Fragment, null,
                    h('button', { className: 'lxq-nv-btn danger', type: 'button', onClick: function () { setConfirmId(null); removeSource(s) } }, '确认删除'),
                    h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { setConfirmId(null) } }, '取消'))
                : h('button', { className: 'lxq-nv-btn danger', type: 'button', onClick: function () { setConfirmId(s.id) } }, '删除')
            )
          }),
          h('div', { className: 'lxq-nv-formbox' },
            h('div', { style: { fontSize: '14px', fontWeight: 600, marginBottom: '10px' } }, editing ? ('编辑书源：' + (editing.name || '')) : '添加自定义站点'),
            h('div', { className: 'lxq-nv-formgrid' },
              h('label', null, '站点名称（可选）', h('input', { className: 'lxq-nv-input', value: name, onChange: function (e) { setName(e.target.value) }, placeholder: '例如：某某书城', maxLength: 40 })),
              h('label', null, '站点网址', h('input', { className: 'lxq-nv-input', value: url, onChange: function (e) { setUrl(e.target.value) }, placeholder: 'https://www.example.com/', spellCheck: false }))
            ),
            editing ? h('div', { className: 'lxq-nv-editrule' },
              h('div', { className: 'lxq-nv-hint', style: { marginBottom: '4px' } }, '规则 JSON（可直接手动编辑；保存前会校验必需字段）'),
              h('textarea', { className: 'lxq-nv-ruleedit', value: ruleText, onChange: function (e) { setRuleText(e.target.value); setEditErr('') }, spellCheck: false, rows: 12, 'aria-label': '书源规则 JSON' }),
              editParseErr
                ? h('div', { className: 'lxq-nv-error-box', style: { padding: '6px 0 0' } }, editParseErr)
                : (editRule ? h(RuleGaps, { rule: editRule, gaps: editGaps, hint: '可手动修改上面的 JSON，或点“AI 分析生成规则”在现有规则基础上补齐缺失字段、修正选择器。' }) : null)
            ) : null,
            h('div', { className: 'lxq-nv-formactions' },
              h('button', { className: 'lxq-nv-btn primary', type: 'button', disabled: probing || aiBusy, onClick: startProbe }, probing ? '正在自动探测…' : '自动探测'),
              h('button', { className: 'lxq-nv-btn', type: 'button', disabled: probing || aiBusy, onClick: startAi }, aiBusy ? '正在创建任务会话…' : 'AI 分析生成规则'),
              editing ? h('button', { className: 'lxq-nv-btn primary', type: 'button', disabled: saving || probing || aiBusy, onClick: saveEditedRule }, saving ? '保存中…' : '保存修改') : null,
              editing ? h('button', { className: 'lxq-nv-btn', type: 'button', disabled: saving, onClick: cancelEdit }, '取消编辑') : null,
              h('span', { className: 'lxq-nv-hint' }, editing ? '编辑中可点“AI 分析生成规则”：会直接打开新对话，由 AI 参考内置书源「无错书吧」的格式，沿用当前/探测到的规则补全缺失字段并修正选择器；AI 写出规则后会自动导入并覆盖原书源，无需手动保存。' : '自动探测只填网址即可；识别不了或规则不完整时可用“AI 分析生成规则”（会直接打开新对话，由 AI 参考内置无错书吧的格式分析规则，写出后自动导入为书源）。')
            ),
            probeError ? h('div', { className: 'lxq-nv-error-box', style: { padding: '10px 0 0' } }, '自动探测失败：' + probeError) : null,
            aiWaiting ? h('div', { className: 'lxq-nv-wait' }, h('b', null, editing ? 'AI 正在新对话中分析并完善站点规则…' : 'AI 正在新对话中分析站点…'), ' 若新对话未自动打开，可到左侧会话列表查看该任务；AI 写出规则后会自动导入书源（新增时自动新建并设为当前书源，编辑时自动覆盖原书源），无需手动保存。') : null,
            (aiStatus && (aiStatus.status === 'error' || aiStatus.status === 'invalid' || aiStatus.status === 'unsupported')) ? h('div', { className: 'lxq-nv-error-box', style: { padding: '10px 0 0' } }, 'AI 分析未生成可用规则：' + (aiStatus.error || (aiStatus.status === 'unsupported' ? '该站点暂不支持' : '未知错误'))) : null,
            (aiStatus && aiStatus.status === 'imported') ? h('div', { className: 'lxq-nv-wait' }, h('b', null, '✓ AI 规则已自动导入书源：' + (aiStatus.name || '')), aiStatus.updated ? '（已覆盖原书源规则，当前使用书源不变）' : '（已新建并设为当前书源，可在上方列表查看）') : null,
            preview
          )
        )
      }

      // ═════════════════════════════ page shell ═════════════════════════════

      function NovelPullPage() {
        var [appState, setAppState] = useState(PAGE.appState || null)
        var [loadError, setLoadError] = useState('')
        var [view, setView] = useState(PAGE.view || 'store')
        var [detail, setDetail] = useState(PAGE.detail || null)
        var [reader, setReader] = useState(PAGE.reader || null)
        var [notice, setNotice] = useState('')
        var noticeTimer = useRef(null)
        var settingsTimer = useRef(null)
        var settingsRef = useRef(PAGE.appState ? PAGE.appState.settings : null)
        var scrollRef = useRef(null)
        var viewRef = useRef(view); viewRef.current = view
        var restoringScrollRef = useRef(false)

        var notify = useCallback(function (msg) {
          setNotice(String(msg || ''))
          clearTimeout(noticeTimer.current)
          noticeTimer.current = setTimeout(function () { setNotice('') }, 4500)
        }, [])

        var refreshState = useCallback(function () {
          return api('state').then(function (s) {
            setAppState(s); settingsRef.current = s.settings; return s
          }).catch(function (e) { setLoadError(String(e.message || e)); return null })
        }, [])

        useEffect(function () {
          // First mount of this page session (or after a full page reload) loads state.
          // Coming back from another main panel reuses the remembered state instead of refetching.
          if (!PAGE.appState) refreshState()
          else settingsRef.current = PAGE.appState.settings
          return function () { clearTimeout(noticeTimer.current); clearTimeout(settingsTimer.current) }
        }, [refreshState])

        useEffect(function () { PAGE.view = view; PAGE.detail = detail; PAGE.reader = reader }, [view, detail, reader])
        useEffect(function () { if (appState) PAGE.appState = appState }, [appState])

        useEffect(function () {
          if (view === 'reader') return
          var el = scrollRef.current
          if (!el) return
          var target = PAGE.scroll[view] || 0
          restoringScrollRef.current = true
          el.scrollTop = target
          var t1 = setTimeout(function () { var e2 = scrollRef.current; if (e2) e2.scrollTop = target }, 80)
          var t2 = setTimeout(function () { restoringScrollRef.current = false }, 340)
          return function () { clearTimeout(t1); clearTimeout(t2); restoringScrollRef.current = false }
        }, [view])

        function onOuterScroll() {
          if (restoringScrollRef.current) return
          var el = scrollRef.current
          if (el) PAGE.scroll[viewRef.current] = el.scrollTop
        }
        function captureScroll() {
          if (viewRef.current !== 'reader' && scrollRef.current) PAGE.scroll[viewRef.current] = scrollRef.current.scrollTop
          restoringScrollRef.current = true
        }

        function changeSettings(patch) {
          var next = Object.assign({}, settingsRef.current || {}, patch)
          settingsRef.current = next
          setAppState(function (prev) {
            if (!prev) return prev
            var nextState = Object.assign({}, prev, { settings: next })
            PAGE.appState = nextState
            return nextState
          })
          clearTimeout(settingsTimer.current)
          settingsTimer.current = setTimeout(function () {
            api('settingsSave', { settings: settingsRef.current }).then(function (r) {
              if (r && r.settings) {
                settingsRef.current = r.settings
                setAppState(function (prev) {
                  if (!prev) return prev
                  var nextState = Object.assign({}, prev, { settings: r.settings })
                  PAGE.appState = nextState
                  return nextState
                })
              }
            }).catch(function () { /* keep local value */ })
          }, 280)
        }

        var saveProgress = useCallback(function (key, entry) {
          var saved = Object.assign({}, entry, { updatedAt: Date.now() })
          if (PAGE.appState && PAGE.appState.progress) PAGE.appState.progress[key] = saved
          setAppState(function (prev) {
            if (!prev) return prev
            var prog = Object.assign({}, prev.progress)
            prog[key] = saved
            var nextState = Object.assign({}, prev, { progress: prog })
            PAGE.appState = nextState
            return nextState
          })
          api('progressSet', Object.assign({ key: key }, entry)).catch(function () { /* ignore */ })
        }, [])

        function openNet(book) {
          if (!appState) return
          captureScroll()
          var sourceId = book.sourceId || appState.activeSourceId || 'wcshuba'
          var seed = Object.assign({}, book, { kind: 'net', sourceId: sourceId })
          PAGE.scroll.detail = 0
          setDetail({ seed: seed, from: 'store' })
          setView('detail')
        }
        function openShelfNet(fav) {
          captureScroll()
          var seed = Object.assign({}, fav, { kind: 'net', sourceId: fav.sourceId || appState.activeSourceId || 'wcshuba' })
          PAGE.scroll.detail = 0
          setDetail({ seed: seed, from: 'shelf' })
          setView('detail')
        }
        function openLocal(book) {
          captureScroll()
          var seed = { kind: 'local', relPath: book.relPath, title: book.title, author: book.author || '', intro: book.intro || '', cover: book.cover || '' }
          PAGE.scroll.detail = 0
          setDetail({ seed: seed, from: 'shelf' })
          setView('detail')
        }
        function openReader(rctx) {
          captureScroll()
          rctx = Object.assign({}, rctx, { instanceId: Date.now() + '-' + Math.random().toString(36).slice(2, 8) })
          setReader(rctx); setView('reader')
        }
        function goTab(t) {
          captureScroll()
          setDetail(null); setReader(null); setView(t)
        }
        function onFavorites(favs) {
          setAppState(function (prev) {
            if (!prev) return prev
            var nextState = Object.assign({}, prev, { favorites: favs || [] })
            PAGE.appState = nextState
            return nextState
          })
        }

        var currentTab = view === 'shelf' ? 'shelf' : (view === 'detail' && detail && detail.from === 'shelf' ? 'shelf' : 'store')

        var content = null
        if (!appState) {
          content = h('div', { className: 'lxq-nv-loading' }, loadError ? ('插件初始化失败：' + loadError) : '正在加载 大肥鱼的小说库…')
        } else if (view === 'store') {
          content = h(StoreView, { key: 'store:' + (appState.activeSourceId || 'wcshuba'), appState: appState, onOpen: openNet, notify: notify })
        } else if (view === 'shelf') {
          content = h(ShelfView, { key: 'shelf', appState: appState, onOpenLocal: openLocal, onOpenNet: openShelfNet, refreshState: refreshState, notify: notify })
        } else if (view === 'sources') {
          content = h(SourcesView, { key: 'sources', appState: appState, refreshState: refreshState, notify: notify, onDone: function () { PAGE.sources = null; setView('store') } })
        } else if (view === 'detail' && detail) {
          content = h(DetailView, {
            key: 'detail:' + (detail.seed.kind === 'local' ? detail.seed.relPath : (detail.seed.url || '')), detail: detail, appState: appState,
            onBack: function () { captureScroll(); setView(detail.from || 'store'); setDetail(null) },
            onRead: openReader, onFavorites: onFavorites, refreshState: refreshState, notify: notify,
            onGoShelf: function () { goTab('shelf') },
          })
        } else if (view === 'reader' && reader) {
          content = h(Reader, {
            key: reader.instanceId, ctx: reader, settings: appState.settings || {}, progress: appState.progress || {},
            onBack: function () { setView('detail') }, onProgress: saveProgress, onSettings: changeSettings,
            onExit: function (info) { if (PAGE.reader) PAGE.reader = Object.assign({}, PAGE.reader, { initialIndex: info.index, restoreRatio: info.ratio }) },
          })
        }

        if (view === 'reader' && reader && appState) {
          return h('div', { className: 'lxq-nv-root' },
            h('style', null, STYLES),
            content,
            notice ? h('div', { className: 'lxq-nv-notice', role: 'status' }, notice) : null
          )
        }

        return h('div', { className: 'lxq-nv-root' },
          h('style', null, STYLES),
          h('header', { className: 'lxq-nv-head' },
            h('div', { className: 'lxq-nv-brand' }, '大肥鱼的小说库'),
            h('div', { className: 'lxq-nv-tabs', role: 'tablist' },
              h('button', { className: 'lxq-nv-tab', type: 'button', role: 'tab', 'aria-selected': currentTab === 'store' ? 'true' : 'false', onClick: function () { goTab('store') } }, '书城'),
              h('button', { className: 'lxq-nv-tab', type: 'button', role: 'tab', 'aria-selected': currentTab === 'shelf' ? 'true' : 'false', onClick: function () { goTab('shelf') } }, '书架')
            ),
            h('div', { className: 'lxq-nv-head-actions' },
              (view === 'store') ? h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { setView('sources') } }, '书源管理') : null,
              (view === 'sources') ? h('button', { className: 'lxq-nv-btn', type: 'button', onClick: function () { PAGE.sources = null; setView('store') } }, '‹ 返回书城') : null
            )
          ),
          h('div', { className: 'lxq-nv-scroll', ref: scrollRef, onScroll: onOuterScroll }, content),
          notice ? h('div', { className: 'lxq-nv-notice', role: 'status' }, notice) : null
        )
      }

      // sidebar entry icon (16px glyph)
      function NovelPullIcon(props) {
        var size = typeof props === 'number' ? props : ((props && props.size) || 18)
        return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
          h('path', { d: 'M4 5.2c2.7-.5 5.1 0 7.6 1.4 2.5-1.4 4.9-1.9 8.4-1.4v13.2c-3.3-.4-5.8.1-8.4 1.5-2.6-1.4-5.1-1.9-7.6-1.5V5.2Z', stroke: 'currentColor', strokeWidth: '1.6', strokeLinejoin: 'round' }),
          h('path', { d: 'M11.6 6.6v13.3', stroke: 'currentColor', strokeWidth: '1.6', strokeLinecap: 'round' }),
          h('path', { d: 'M6.6 8.6c1.2-.1 2.2.1 3.2.5M6.6 11.2c1.2-.1 2.2.1 3.2.5M13.7 9.1c1-.4 2-.6 3.2-.5M13.7 11.7c1-.4 2-.6 3.2-.5', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round', opacity: '.8' })
        )
      }

      return {
        inject: ['slots'],
        apply: function (ctx) {
          try {
            UI_WS = (typeof ctx.get === 'function' && ctx.get('uiWorkspace')) || ctx.uiWorkspace || null
            if (!UI_WS && typeof ctx.inject === 'function') {
              ctx.inject(['uiWorkspace'], function (wctx) {
                try { UI_WS = (wctx && (wctx.uiWorkspace || (wctx.get && wctx.get('uiWorkspace')))) || UI_WS } catch (e) { /* ignore */ }
              })
            }
          } catch (e) { UI_WS = null }
          ctx.slots.inject('sidebar.panellist', function () {
            return ctx.slots.register({
              name: 'sidebar.panellist',
              id: 'dsh-lxq-novelpull',
              order: 35,
              label: function () { return '大肥鱼的小说库' },
            }, NovelPullIcon)
          })
          ctx.slots.inject('main', function () {
            return ctx.slots.register({ name: 'main', key: 'dsh-lxq-novelpull' }, NovelPullPage)
          })
        },
      }
    },
  })
})()
