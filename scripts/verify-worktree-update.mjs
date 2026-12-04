/* Prove the fast-forward mechanism used by the per-row update button.
 *
 * The first design used a temporary worktree with `merge --ff-only` inside it.
 * That was measured and REJECTED: a merge in a detached worktree moves the
 * worktree's HEAD, not the branch ref, so the branch stayed behind. This script
 * pins the behaviour of the mechanism that replaced it (`git update-ref`), and
 * doubles as a regression guard: if the mechanism is ever changed back to
 * something that does not move the ref, this fails.
 */

import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = mkdtempSync(join(tmpdir(), 'bf-proof-'))
const remote = join(root, 'remote.git')
const work = join(root, 'work')
const other = join(root, 'other')

const run = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, stdio: 'pipe' }).trim()
const quiet = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, stdio: 'ignore' })

/** `merge-base --is-ancestor` reports through its exit code, so it needs spawnSync. */
const isAncestor = (cwd, a, b) =>
  spawnSync('git', ['merge-base', '--is-ancestor', a, b], { cwd, windowsHide: true, stdio: 'ignore' }).status === 0

let failures = 0
const check = (label, ok, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail === '' ? '' : ` -> ${detail}`}`)
  if (!ok) failures += 1
}

const counts = name => {
  const out = run(work, ['rev-list', '--left-right', '--count', `origin/${name}...refs/heads/${name}`])
  const [behind, ahead] = out.split(/\s+/).map(Number)
  return { behind, ahead }
}

try {
  /* ── a repository with a branch that is not checked out ───────── */
  run(root, ['init', '--bare', '-b', 'main', remote])
  run(root, ['clone', remote, work])
  run(work, ['config', 'user.email', 'proof@example.com'])
  run(work, ['config', 'user.name', 'proof'])

  writeFileSync(join(work, 'a.txt'), 'one\n')
  quiet(work, ['add', '.'])
  quiet(work, ['commit', '-m', 'first'])
  quiet(work, ['push', 'origin', 'main'])

  quiet(work, ['switch', '-c', 'feature/x'])
  writeFileSync(join(work, 'b.txt'), 'x1\n')
  quiet(work, ['add', '.'])
  quiet(work, ['commit', '-m', 'x first'])
  quiet(work, ['push', '-u', 'origin', 'feature/x'])
  quiet(work, ['switch', 'main'])

  /* ── a colleague pushes to feature/x ──────────────────────────── */
  run(root, ['clone', remote, other])
  run(other, ['config', 'user.email', 'other@example.com'])
  run(other, ['config', 'user.name', 'other'])
  quiet(other, ['switch', 'feature/x'])
  writeFileSync(join(other, 'c.txt'), 'from a colleague\n')
  quiet(other, ['add', '.'])
  quiet(other, ['commit', '-m', 'colleague'])
  quiet(other, ['push', 'origin', 'feature/x'])

  quiet(work, ['fetch', '--prune', 'origin'])
  const before = counts('feature/x')
  check('feature/x starts behind its remote', before.behind === 1 && before.ahead === 0, JSON.stringify(before))
  check('the current branch is main', run(work, ['rev-parse', '--abbrev-ref', 'HEAD']) === 'main')

  /* ── the mechanism ────────────────────────────────────────────── */
  const localRef = 'refs/heads/feature/x'
  const local = run(work, ['rev-parse', localRef])
  const target = run(work, ['rev-parse', 'origin/feature/x'])
  check('merge-base --is-ancestor reports a fast-forward is possible', isAncestor(work, localRef, 'origin/feature/x'))
  run(work, ['update-ref', '-m', 'dsh-branch-flow: fast-forward', localRef, target, local])

  const after = counts('feature/x')
  check('feature/x is level with its remote after update-ref', after.behind === 0 && after.ahead === 0, JSON.stringify(after))
  check('the current branch is still main', run(work, ['rev-parse', '--abbrev-ref', 'HEAD']) === 'main')
  check('the working tree was not touched', run(work, ['status', '--porcelain']) === '')
  check('the branch really gained the colleague commit',
    run(work, ['cat-file', '-e', 'refs/heads/feature/x:c.txt']) === '')

  /* ── a diverged branch must be refused ────────────────────────── */
  quiet(work, ['switch', 'feature/x'])
  writeFileSync(join(work, 'local-only.txt'), 'mine\n')
  quiet(work, ['add', '.'])
  quiet(work, ['commit', '-m', 'local work'])
  quiet(work, ['switch', 'main'])

  quiet(other, ['switch', 'feature/x'])
  writeFileSync(join(other, 'theirs.txt'), 'theirs\n')
  quiet(other, ['add', '.'])
  quiet(other, ['commit', '-m', 'their work'])
  quiet(other, ['push', 'origin', 'feature/x'])
  quiet(work, ['fetch', '--prune', 'origin'])

  check('a diverged branch is NOT reported as fast-forwardable',
    isAncestor(work, 'refs/heads/feature/x', 'origin/feature/x') === false,
    JSON.stringify(counts('feature/x')))

  /* ── the rejected mechanism, recorded ─────────────────────────── */
  const wt = join(root, 'wt')
  run(work, ['worktree', 'add', '--detach', wt, 'refs/heads/main'])
  const tip = run(work, ['rev-parse', 'refs/heads/main'])
  run(wt, ['commit', '--allow-empty', '-m', 'detached commit'])
  const tipAfter = run(work, ['rev-parse', 'refs/heads/main'])
  check('a commit in a detached worktree does NOT move the branch ref', tip === tipAfter, `${tip} vs ${tipAfter}`)
  quiet(work, ['worktree', 'remove', '--force', wt])
} finally {
  try { quiet(work, ['worktree', 'prune']) } catch {}
  try { rmSync(root, { recursive: true, force: true }) } catch {}
}

console.log('')
if (failures === 0) console.log('ALL CHECKS PASSED')
else { console.log(`${failures} CHECK(S) FAILED`); process.exitCode = 1 }
