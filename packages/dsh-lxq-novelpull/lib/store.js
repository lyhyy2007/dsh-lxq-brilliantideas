// Persistent state for the plugin (stored under ~/.dsh/plugin-data/dsh-lxq-novelpull).

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DEFAULT_SETTINGS = { maskAlpha: 0.28, fontScale: 1, width: 680 }

export function dataDir() {
  const dir = path.join(os.homedir(), '.dsh', 'plugin-data', 'dsh-lxq-novelpull')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function pendingDir() {
  const dir = path.join(dataDir(), 'pending')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function statePath() {
  return path.join(dataDir(), 'state.json')
}

function defaults() {
  return {
    version: 1,
    activeSourceId: 'wcshuba',
    sources: [],
    libraryPath: '',
    favorites: [],
    progress: {},
    settings: { ...DEFAULT_SETTINGS },
    ignored: [],
    pending: [],
  }
}

function normalize(s) {
  const d = defaults()
  const out = { ...d, ...(s && typeof s === 'object' ? s : {}) }
  if (!Array.isArray(out.sources)) out.sources = []
  if (!Array.isArray(out.favorites)) out.favorites = []
  if (!Array.isArray(out.ignored)) out.ignored = []
  if (!Array.isArray(out.pending)) out.pending = []
  if (!out.progress || typeof out.progress !== 'object') out.progress = {}
  if (!out.settings || typeof out.settings !== 'object') out.settings = {}
  out.settings = { ...DEFAULT_SETTINGS, ...out.settings }
  if (!Number.isFinite(out.settings.maskAlpha)) out.settings.maskAlpha = DEFAULT_SETTINGS.maskAlpha
  if (!Number.isFinite(out.settings.fontScale)) out.settings.fontScale = DEFAULT_SETTINGS.fontScale
  if (!Number.isFinite(out.settings.width)) out.settings.width = DEFAULT_SETTINGS.width
  out.settings.maskAlpha = Math.max(0, Math.min(1, out.settings.maskAlpha))
  out.settings.fontScale = Math.max(0.75, Math.min(2, out.settings.fontScale))
  out.settings.width = Math.max(420, Math.min(1200, out.settings.width))
  if (typeof out.libraryPath !== 'string') out.libraryPath = ''
  return out
}

export function loadState() {
  try {
    const raw = fs.readFileSync(statePath(), 'utf8')
    return normalize(JSON.parse(raw))
  } catch {
    return defaults()
  }
}

export function saveState(state) {
  const dir = dataDir()
  const target = path.join(dir, 'state.json')
  const tmp = path.join(dir, 'state.' + process.pid + '.' + Date.now() + '.tmp')
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
  fs.renameSync(tmp, target)
}

/** Read-modify-write synchronously. `fn` may mutate and/or return a replacement state. */
export function updateState(fn) {
  const state = loadState()
  const next = fn(state)
  const result = next && typeof next === 'object' ? next : state
  saveState(result)
  return result
}

export function newId(prefix = 'id') {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
}

export function newToken() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

export { DEFAULT_SETTINGS }
