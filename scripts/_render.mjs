/* Render the panel with real zh labels and shoot it, to check the row signals.
 *
 * Kept as a repeatable script: every previous round was verified by a different
 * ad-hoc file, and two of those ended up measuring a preview that rendered label
 * keys instead of text.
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
  for (let pass = 0; pass < 10; pass += 1) {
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
  localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) },
}
const doc = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }
class ES { addEventListener() {} removeEventListener() {} close() {} }

const now = Math.floor(Date.now() / 1000)
const mk = (name, days, behind, current = false, env = false) => ({
  name, head: 'abc1234', updated: days === 0 ? '51 minutes ago' : days + ' days ago', committedAt: now - days * 86400,
  upstream: 'origin/' + name, ahead: 0, behind, current, environment: env, protected: env,
  prefix: name.includes('/') ? 'feature' : '',
})
const VIEW = {
  root: 'C:/repo', branch: 'feature/settlement-approval-workflow', head: '0ede162', detached: false,
  dirtyFiles: 0, untrackedFiles: 0, conflicts: 0, operation: null, operationInProgress: false,
  remotes: ['origin'], remote: 'origin', upstream: 'origin/feature/settlement-approval-workflow',
  ahead: 0, behind: 0, files: [],
  branches: [
    mk('develop', 1, 71, false, true),
    mk('production6', 2, 46, false, true),
    mk('feature/offline-course-mini-plan', 2, 2),
    mk('feature/settlement-approval-workflow', 3, 0, true),
    mk('feature/excellence-family-cert-issue', 4, 4),
    mk('feature/customization-v2', 6, 60),
    mk('feature/custom-exclusive-task', 8, 88),
    mk('feature/cockpit-basic-data-sync', 29, 3),
    mk('feature/ahead-only', 2, 0, false, false, { ahead: 5 }),
    mk('feature/no-upstream', 3, 0, false, false, { upstream: '' }),
    mk('feature/diverged', 4, 9, false, false, { ahead: 3 }),
  ],
  remoteBranches: [
    { name: 'feature/settle-approval-sline', head: 'r1', updated: '5 hours ago', committedAt: now - 5 * 3600, remote: 'origin' },
    { name: 'feature/inv-isv', head: 'r2', updated: '3 days ago', committedAt: now - 3 * 86400, remote: 'origin' },
  ],
  baselineAvailable: true, baselineCandidates: [],
  stage: { available: true, source: '', target: 'develop' },
  settings: {}, productionBranch: 'production6', targetBranch: 'develop',
}

const responses = new Map([['view', { ok: true, value: VIEW }]])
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
  'panel.title': '分支流程', 'panel.baselineLabel': '基线', 'panel.targetLabel': '合并目标',
  'panel.refresh': '刷新', 'panel.close': '关闭',
  'panel.hero.current': '当前分支', 'panel.hero.clean': '工作区干净',
  'panel.hero.dirty': '{count} 个改动未提交', 'panel.hero.conflicts': '{count} 个冲突',
  'panel.hero.tracking': '跟踪', 'panel.hero.noUpstream': '尚未关联远端',
  'panel.hero.baseline': '基线', 'panel.hero.gapTo': '距 {target} 尚未合并',
  'panel.hero.commits': '提交', 'panel.hero.commitsUnmerged': '个提交',
  'panel.hero.behindUpstream': '落后远端 {count}', 'panel.hero.upToDate': '与远端一致',
  'panel.strip.worktree': '工作区', 'panel.strip.clean': '干净', 'panel.strip.changes': '{count} 个改动',
  'panel.strip.local': '本地', 'panel.strip.remote': '仅远端', 'panel.strip.files': '改动文件',
  'panel.strip.conflicts': '冲突',
  'panel.section.commit': '提交改动', 'panel.section.merge': '合并到指定分支',
  'panel.section.branches': '分支', 'panel.section.create': '新建分支',
  'panel.noFiles': '没有已跟踪文件的改动', 'panel.message': '提交信息',
  'panel.message.auto': '按改动生成', 'panel.message.ai': 'AI 优化',
  'panel.message.placeholder': 'feat(scope): 说明改动', 'panel.commit': '提交',
  'panel.push': '推送到远端', 'panel.mergeInto': '目标分支', 'panel.oneClick': '一键：提交 → 推送 → 合并',
  'panel.merge': '拉取并合并', 'panel.pull': '拉取并更新本地', 'panel.fetch': '拉取远端',
  'panel.branch.search': '搜索分支名', 'panel.branch.refresh': '刷新分支',
  'panel.branch.groupLocal': '本地分支', 'panel.branch.groupRemote': '远端分支',
  'panel.branch.localAside': '↑↓ 对比上游', 'panel.branch.remoteAside': '展开后切换会创建本地分支',
  'panel.branch.current': '当前', 'panel.branch.environment': '环境',
  'panel.branch.switch': '切换', 'panel.branch.delete': '删除',
  'panel.branch.remoteOnly': '仅远端',
  'panel.branch.lastCommit': '最近提交：{age} 前',
  'panel.create.describe': '需求描述', 'panel.create.ai': 'AI 生成分支名',
  'panel.create.placeholder': 'user-login', 'panel.create.pushAfterCreate': '创建后推送到远端',
  'panel.create.confirm': '从 {baseline} 创建并切换', 'panel.create.describePlaceholder': '用一句话描述需求',
  'panel.create.baseline': '基线（固定）', 'panel.create.hint': '只能从最新 {baseline} 切出',
  'panel.create.fetchesFirst': '创建前会先 fetch 最新基线',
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
const panelEl = await render('panel', panel, { t })
// notice initial state is null; the bar only shows after an action

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const voidTags = new Set(['input', 'br', 'hr', 'img'])
function toHtml(node) {
  if (node === null || node === undefined || node === false || node === true) return ''
  if (Array.isArray(node)) return node.map(toHtml).join('')
  if (typeof node !== 'object') return esc(node)
  if (typeof node.type === 'function') return toHtml(node.type(node.props))
  const { children, ...rest } = node.props || {}
  if (node.type === 'Fragment') return toHtml(children)
  const styleText = rest.style && typeof rest.style === 'object'
    ? Object.entries(rest.style)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => `${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}:${v}`)
        .join(';')
    : ''
  const attrs = Object.entries(rest)
    .filter(([k, v]) => k !== 'style' && !k.startsWith('on') && v !== undefined && v !== null
      && typeof v !== 'function' && typeof v !== 'object')
    .map(([k, v]) => ` ${k === 'className' ? 'class' : k}="${esc(v)}"`).join('')
  const styleAttr = styleText === '' ? '' : ` style="${esc(styleText)}"`
  const inner = voidTags.has(node.type) ? '' : toHtml(children)
  return `<${node.type}${attrs}${styleAttr}>${inner}${voidTags.has(node.type) ? '' : `</${node.type}>`}`
}

const styles = []
const walkStyles = n => {
  if (n == null || typeof n !== 'object') return
  if (Array.isArray(n)) { n.forEach(walkStyles); return }
  if (typeof n.type === 'function') { walkStyles(n.type(n.props)); return }
  if (n.type === 'style') styles.push(String((n.props || {}).children || ''))
  walkStyles((n.props || {}).children)
}
walkStyles(panelEl)

const DSW = `:root{
--dsw-alias-bg-base:#fff;--dsw-alias-bg-layer-1:#fff;--dsw-alias-bg-layer-2:#f5f7fa;
--dsw-alias-bg-overlay:#fff;--dsw-alias-border-l1:#0000000f;--dsw-alias-border-l2:#00000021;
--dsw-alias-border-l3:#0000002e;--dsw-alias-label-primary:#0f1115;
--dsw-alias-label-secondary:#61666b;--dsw-alias-label-tertiary:#81858c;
--dsw-alias-label-caption:#a2a4a6;--dsw-alias-brand-primary:#0f1115;
--dsw-alias-state-success-primary:#22c55e;--dsw-alias-state-warn-primary:#f59e0b;
--dsw-alias-state-error-primary:#ec1313;--dsw-alias-state-business-primary:#4176e6;
--dsw-alias-state-business-tertiary:#e4edfd;
--dsw-radius-xs:6px;--dsw-radius-sm:8px;--dsw-radius-md:12px;--dsw-radius-lg:16px;
--dsw-radius-xl:20px;--dsw-radius-panel:28px;}
body.dark{
--dsw-alias-bg-base:#151517;--dsw-alias-bg-layer-1:#232324;--dsw-alias-bg-layer-2:#2c2c2e;
--dsw-alias-bg-overlay:#232324;--dsw-alias-border-l1:#ffffff14;--dsw-alias-border-l2:#ffffff1f;
--dsw-alias-border-l3:#ffffff2e;--dsw-alias-label-primary:#f9fafb;
--dsw-alias-label-secondary:#cfd3d6;--dsw-alias-label-tertiary:#adb2b8;
--dsw-alias-label-caption:#81858c;--dsw-alias-brand-primary:#f9fafb;
--dsw-alias-state-error-primary:#f25a5a;--dsw-alias-state-business-primary:#7aaaff;
--dsw-alias-state-business-tertiary:#34415b;}
*{box-sizing:border-box}
body{margin:0;padding:26px;background:#eef1f5;color:#0f1115;
font:13px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
body.dark{background:#0b0b0d;color:#f9fafb}
.bf-panel{position:relative!important;top:auto!important;left:auto!important;transform:none!important;
margin:0 auto!important;animation:none!important;max-height:none!important}
.bf-backdrop{display:none!important}
.bf-list{max-height:none!important;overflow:visible!important}
`

mkdirSync(OUT, { recursive: true })
writeFileSync(`${OUT}\\panel.html`, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>panel</title>
<style>${DSW}</style><style>${styles.join('\n')}</style></head><body>${toHtml(panelEl)}
<script>if (new URLSearchParams(location.search).get('theme') === 'dark') document.body.classList.add('dark')</script>

<script>
const rows = [...document.querySelectorAll('.bf-item')]
const out = rows.map(r => {
  const cs = getComputedStyle(r)
  const spark = r.querySelector('.bf-spark')
  const sb = spark ? spark.getBoundingClientRect() : null
  return {
    n: (r.querySelector('.name')||{}).textContent || '?',
    cols: cs.gridTemplateColumns,
    sparkX: sb ? Math.round(sb.left) : null,
  }
})
document.title = JSON.stringify(out, null, 0)
</script></body></html>`)

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
for (const theme of ['', '?theme=dark']) {
  const suffix = theme === '' ? 'light' : 'dark'
  await new Promise(resolve => {
    const p = spawn(CHROME, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars',
      '--force-device-scale-factor=1', '--window-size=1080,1620', '--virtual-time-budget=3000',
      '--user-data-dir=' + process.env.TEMP + '\\s-' + Date.now(),
      '--no-first-run', '--no-default-browser-check',
      `--screenshot=${OUT}\\panel-${suffix}.png`,
      `file:///${OUT.replace(/\\/g, '/')}/panel.html${theme}`,
    ], { stdio: 'ignore' })
    p.on('exit', resolve)
  })
  console.log('shot', suffix)
}
process.exit(0)
