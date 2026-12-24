/**
 * The workspace trust fence, across the DSH 0.4 workspace shape change.
 *
 * DSH 0.4 replaced `Workspace.path` with a workspace-owned environment
 * (`defaultEnvironmentId` + `environments` resources). The plugin's gate read
 * `workspace.path`, so on 0.4 every request was refused as an unregistered
 * workspace. This pins both shapes so the fence keeps working on either.
 *
 *   node scripts/verify-workspace-gate.mjs
 */
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isRegisteredDirectory } from '../lib/routes.js'

let failures = 0
const check = (label, ok, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail === '' ? '' : ` -> ${detail}`}`)
  if (!ok) failures += 1
}

const root = await mkdtemp(join(tmpdir(), 'bf-gate-'))
const other = await mkdtemp(join(tmpdir(), 'bf-gate-other-'))
try {
  const canonical = await realpath(root)
  const otherCanonical = await realpath(other)

  // DSH 0.3 and earlier: the directory lives on the workspace itself.
  const oldRegistry = { list: () => [{ id: 'w1', path: canonical }] }
  check('DSH 0.3 shape: the workspace path matches', await isRegisteredDirectory(oldRegistry, canonical))
  check('DSH 0.3 shape: another directory is refused', !(await isRegisteredDirectory(oldRegistry, otherCanonical)))

  // DSH 0.4: a workspace names its default environment, the environment lists
  // its directories, and `Workspace.path` no longer exists.
  const newRegistry = {
    list: () => [{ id: 'w1', defaultEnvironmentId: 'e1' }],
    environments: {
      get: id => (id === 'e1' ? { id, resources: [{ kind: 'dir', path: canonical }] } : undefined),
    },
  }
  check('DSH 0.4 shape: the environment directory matches', await isRegisteredDirectory(newRegistry, canonical))
  check('DSH 0.4 shape: another directory is refused', !(await isRegisteredDirectory(newRegistry, otherCanonical)))

  // An environment may list more than its main directory.
  const multiRegistry = {
    list: () => [{ id: 'w1', defaultEnvironmentId: 'e1' }],
    environments: {
      get: () => ({ id: 'e1', resources: [{ kind: 'dir', path: canonical }, { kind: 'dir', path: otherCanonical }] }),
    },
  }
  check('a secondary environment directory matches', await isRegisteredDirectory(multiRegistry, otherCanonical))

  // A stored spelling that is not already canonical must still resolve.
  const dotted = join(root, '.')
  check('a non-canonical stored path resolves', await isRegisteredDirectory(
    { list: () => [{ id: 'w1', path: dotted }] }, canonical))

  // Missing/older services must refuse rather than throw.
  check('no registry refuses', !(await isRegisteredDirectory(undefined, canonical)))
  check('an environment that is not found refuses', !(await isRegisteredDirectory(
    { list: () => [{ id: 'w1', defaultEnvironmentId: 'missing' }], environments: { get: () => undefined } }, canonical)))
  check('a registry without environments refuses the new shape', !(await isRegisteredDirectory(
    { list: () => [{ id: 'w1', defaultEnvironmentId: 'e1' }] }, canonical)))

  // A workspace with an environment whose resources are empty must not throw.
  check('empty resources refuse', !(await isRegisteredDirectory({
    list: () => [{ id: 'w1', defaultEnvironmentId: 'e1' }],
    environments: { get: () => ({ id: 'e1', resources: [] }) },
  }, canonical)))
} finally {
  await rm(root, { recursive: true, force: true })
  await rm(other, { recursive: true, force: true })
}

console.log('')
if (failures === 0) console.log('ALL WORKSPACE-GATE CHECKS PASSED')
else {
  console.log(`${failures} WORKSPACE-GATE CHECK(S) FAILED`)
  process.exitCode = 1
}
