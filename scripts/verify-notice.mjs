/* Drive the panel through a real update action and check the notice bar appears.
 *
 * The bug was that `setNotice` had no render site at all: the title bar removal
 * took the notice bar with it, so the update glyph flashed and then showed
 * nothing. A screenshot of the idle panel cannot catch that, so this clicks the
 * glyph and asserts the DOM contains the message.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'
import { spawn } from 'node:child_process'

const ROOT = 'C:\\Users\\10977\\Documents\\deepseek-harness\\default-workspace\\dsh-branch-flow'
const OUT = `${ROOT}\\scripts\\_shot`
const bundle = readFileSync(`${ROOT}\\client.js`, 'utf8')

const components = new Map()
let hookState = [], hookIndex = 0, dirty = false, pending = []
const reset = () => { hookIndex = 0 }
function useRef(v) { const i = hookIndex++; if (hookState[i] === undefined) hookState[i] = { current: v }; return hookState[i] }
function useState(init) {
  const i = hookIndex++
  if (hookState[i] === undefined) hookState[i] = { value: typeof init === 'function' ? init() : init }
  const s = hookState[i]
  return [s.value, v => { s.value = typeof v === 'function' ? v(s.value) : v; dirty = true }]
}
const changed = (a, b) => !a || !b || a.length !== b.length || a.some((v, i) => v !== b[i])
function useMemo(f, deps) { const i = hookIndex++; const s = hookState[i]; if (s === undefined || changed(s.deps, deps)) hookState[i] = { value: f(), deps }; return hookState[i].value }
function useCallback(fn, deps) { const i = hookIndex++; const s = hookState[i]; if (s === undefined || changed(s.deps, deps)) hookState[i] = { value: fn, deps }; return hookState[i].value }
function useEffect(fn, deps) { const i = hookIndex++; const s = hookState[i]; if (s === undefined || changed(s.deps, deps)) { hookState[i] = { fn, deps, cleanup: s && s.cleanup }; pending.push(hookState[i]) } }
const h = (type, p, ...c) => ({ type, props: { ...(p || {}), children: c.length ? c : (p || {}).children } })
const React = { createElement: h, Fragment: 'Fragment', useState, useRef, useMemo, useCallback, useEffect }

async function render(name, fn, props) {
  let entry = components.get(name)
  if (entry === undefined) { entry = { state: [], cleanups: [] }; components.set(name, entry) }
  hookState = entry.state
  let el
  for (let pass = 0; pass < 12; pass += 1) {
    dirty = false; pending = []; reset()
    el = fn(props)
    const effects = pending; pending = []
    for (const e of effects) { if (e.cleanup) e.cleanup(); e.cleanup = e.fn() }
    for (let i = 0; i < 8; i += 1) await Promise.resolve()
    await new Promise(r => setImmediate(r))
    if (!dirty) break
  }
  return el
}

const ls = new Map()
const win = {
  addEventListener() {}, removeEventListener() {}, confirm: () => false,
  setTimeout: () => 0, clearTimeout() {},
  localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) },
}
const doc = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }
class ES { addEventListener() {} removeEventListener() {} close() {} }

const now = Math.floor(Date.now() / 1000)
const VIEW = {
  root: 'C:/repo', branch: 'feature/current', head: 'abc', detached: false,
  dirtyFiles: 0, untrackedFiles: 0, conflicts: 0, operation: null, operationInProgress: false,
  remotes: ['origin'], remote: 'origin', upstream: 'origin/feature/current', ahead: 0, behind: 0,
  files: [],
  branches: [
    { name: 'feature/current', head: 'a', updated: '1 day ago', committedAt: now - 86400,
      upstream: 'origin/feature/current', ahead: 0, behind: 0, current: true, environment: false, protected: false, prefix: 'feature' },
    { name: 'develop', head: 'b', updated: '2 days ago', committedAt: now - 2 * 86400,
      upstream: 'origin/develop', ahead: 0, behind: 127, current: false, environment: true, protected: true, prefix: '' },
  ],
  remoteBranches: [],
  baselineAvailable: true, baselineCandidates: [],
  stage: { available: true, source: '', target: 'develop' },
  settings: {}, productionBranch: 'production6', targetBranch: 'develop',
}

// The host answers update-branch successfully so the handler reaches its report().
const responses = new Map([
  ['view', { ok: true, value: VIEW }],
  ['update-branch', { ok: true, value: { ok: true, branch: 'develop', upstream: 'origin/develop', fastForwarded: true, ahead: 0, behind: 0 } }],
])
async function fetchStub(url) {
  const verb = String(url).replace(/^branch-flow\//, '')
  return { json: async () => responses.get(verb) ?? { ok: false, error: { code: 'internal', message: 'stub' } } }
}
const sandbox = {
  window: Object.assign(win, { __ModuleLoader__: { load: d => { sandbox.__loaded = d } } }),
  document: doc, fetch: fetchStub, EventSource: ES, console,
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  Set, Map, Object, Array, JSON, Promise, String, Number, Boolean, Math, RegExp, Error,
}
sandbox.globalThis = sandbox
sandbox.window.document = doc
runInContext(bundle, createContext(sandbox), { filename: 'client.js' })

const regs = []
sandbox.__loaded.factory(n => n === 'react' ? React : (() => { throw new Error(n) })()).apply({
  effect: f => { f(); return () => {} },
  inject: (d, f) => {
    f({ slots: { inject: (s, cb) => { cb(); return () => {} }, register: (o, c) => { regs.push({ id: o.id, component: c }); return () => {} } } })
    return { dispose() {} }
  },
  locale: { register: () => () => {} },
})

const ZH = {
  'panel.branch.updating': '更新中…',
  'panel.branch.updated': '{branch} 已更新到 {upstream}',
  'panel.branch.upToDate': '{branch} 已是最新',
  'panel.branch.update': '更新该分支',
  'panel.branch.updateHint': '更新该分支',
  'panel.branch.switch': '切换', 'panel.branch.delete': '删除',
  'panel.branch.current': '当前', 'panel.branch.environment': '环境',
  'panel.branch.search': '搜索分支名', 'panel.branch.groupLocal': '本地分支',
  'panel.branch.groupRemote': '远端分支', 'panel.branch.remoteOnly': '仅远端',
  'panel.branch.lastCommit': '最近提交：{age} 前',
  'panel.branch.localAside': '↑↓ 对比上游', 'panel.branch.remoteAside': '',
}
const fmt = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? `{${k}}`))
const t = (key, vars) => (ZH[key] ? fmt(ZH[key], vars) : key)

const bar = regs.find(r => r.id === 'branch-flow').component
const panel = regs.find(r => r.id === 'branch-flow-panel').component
const barProps = { sessionId: 's1', useSessions: sel => sel({ byId: { s1: { cwd: 'C:/repo' } } }), inputActions: {}, t }
const barEl = await render('bar', bar, barProps)
let chip = null
const walkFind = x => {
  if (chip || x == null || typeof x !== 'object') return
  if (Array.isArray(x)) { x.forEach(walkFind); return }
  if ((x.props || {})['data-dsh-part'] === 'chip') { chip = x; return }
  walkFind((x.props || {}).children)
}
walkFind(barEl)
chip.props.onClick({})
await render('bar', bar, barProps)

let panelEl = await render('panel', panel, { t })

/* ── find the update glyph on the non-current row and click it ─── */
const findButton = (node, predicate) => {
  let found = null
  const walk = x => {
    if (found || x == null || typeof x !== 'object') return
    if (Array.isArray(x)) { x.forEach(walk); return }
    if (typeof x.type === 'function') { walk(x.type(x.props)); return }
    if (x.type === 'button' && predicate(x)) { found = x; return }
    walk((x.props || {}).children)
  }
  walk(node)
  return found
}

const glyph = findButton(panelEl, x => String((x.props || {}).className || '').includes('bf-row-update'))
if (!glyph) { console.log('FAIL: the update glyph is not rendered'); process.exit(1) }
console.log('ok   update glyph found on the outdated row')

glyph.props.onClick({})

/* ── the notice must be rendered, not merely stored ────────────── */
const notice = findButton(panelEl, () => false) ?? null
const findNotice = node => {
  let found = null
  const walk = x => {
    if (found || x == null || typeof x !== 'object') return
    if (Array.isArray(x)) { x.forEach(walk); return }
    if (typeof x.type === 'function') { walk(x.type(x.props)); return }
    if (String((x.props || {}).className || '').startsWith('bf-notice')) { found = x; return }
    walk((x.props || {}).children)
  }
  walk(node)
  return found
}

panelEl = await render('panel', panel, { t })
const bar2 = findNotice(panelEl)
if (!bar2) {
  console.log('FAIL: no notice element after the action -> the click is silent')
  process.exitCode = 1
} else {
  console.log('ok   notice rendered:', JSON.stringify(bar2.props.children))
  console.log('     class:', bar2.props.className)
}
