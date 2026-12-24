# Changelog

English · [中文](CHANGELOG.zh-CN.md)

All notable changes are recorded here. This project follows [Semantic Versioning](https://semver.org/).

## 0.4.1 — 2026-12-24

### Changed

- **The default merge target is now `develop`; `stage` is retired.** The
  one-click merge, the merge button and the target picker all follow the
  configured target, so a profile with no override switches on the next restart.
  A profile that pins `target: stage` in `cordis.patch.yml` keeps the old value
  until that override is changed to `develop`.
- **`develop` is now a protected environment branch**, alongside `production6`:
  the naming rules recognise it, it is offered as the merge target, and a branch
  description containing `develop` is refused as environment semantics.
- The baseline-refusal error code is renamed from `error.stage-baseline` to
  `error.target-baseline`; the host and both locale dictionaries changed together.
- The DSH version requirement moved from `dsh.engines.dsh` to the top-level
  `engines.dsh` that DSH's compatibility check reads; it was previously ignored.
  The range (`>=0.2.1-rc.2`) accepts 0.4.0-alpha.1.

### Fixed

- **DSH 0.4 compatibility.** DSH 0.4 replaced `Workspace.path` with a
  workspace-owned environment: a workspace names a `defaultEnvironmentId`, and
  that environment lists its directories as resources. The plugin's workspace
  trust fence still compared `workspace.path`, which no longer exists, so every
  request was refused as "not a registered workspace". The fence now reads both
  shapes (environment resources, with `Workspace.path` as the fallback for
  earlier releases) and canonicalizes both sides. `scripts/verify-workspace-gate.mjs`
  covers both shapes and the refusal cases.

### Notes

- A repository that still has a `stage` branch keeps it. The plugin no longer
  targets or protects it; rename or delete it in git if it is no longer wanted.

## 0.4.0 — 2026-12-04

### Changed

**The panel was rebuilt around one question: what is this branch waiting on.**

The old panel opened with a row of four equal numbers, then three cards of equal
weight, and a branch list whose rows carried five controls each. Everything
competed, so nothing led.

- **A hero block** states the branch you are on at 21px — the largest text in the
  panel — with an overline for its state and a line naming its upstream and
  baseline.
- **One figure** carries the accent colour: how many commits the branch is
  missing from the merge target. Everything else drops to a 36px strip.
- **The title bar is gone.** Refresh and close became two icon buttons in the
  hero's top-right corner; the title itself carried no information, and the
  baseline/target pair it repeated already appears under the branch name.
- **Buttons gained intent.** Each card has one filled primary action,
  top-lit bordered alternatives, and utilities that stay flat until hovered.
- **Branch rows are a fixed five-column grid**: name and tags, a recency meter,
  both counters, the relative date, and the actions. Fixed tracks are what make
  the columns line up down the list; `auto` tracks sized themselves per row and
  shifted every column to their left.
- **The current branch has a rail**: a 2px accent bar, a 5% tint and a bolder
  name, so "you are here" is readable while scanning instead of depending on a
  small tag at the end of the row.
- **Drift is graded.** A branch more than 50 commits behind takes the warning
  colour; ordinary drift stays neutral. Before, `↓1` and `↓4034` looked equally
  urgent.
- **A recency meter** sits after the name: a three-bar mark whose height and
  colour encode how long since the branch last moved (1/3/7/14/30/90 day bands).
- Checkboxes are painted rather than native, so they follow the theme radius and
  palette; the AI buttons carry an animated star.

### Added

- **Per-branch update.** Every local branch that is behind its remote shows a
  small `⤓` glyph; clicking it fast-forwards that branch without switching to it
  and without touching the working tree.

  The mechanism is `git update-ref`, chosen after measuring the obvious
  alternative. A temporary worktree with `merge --ff-only` inside it does NOT
  work: a merge in a detached worktree moves the worktree's HEAD, not the branch
  ref (measured on a throwaway repository — `behind` went 1 → 1). `update-ref`
  moves the ref directly, which is exactly a fast-forward and nothing more.

  A diverged branch is refused rather than merged, and the current branch is
  refused with a pointer to the pull button. `scripts/verify-worktree-update.mjs`
  pins all of this, including a check that records why the worktree approach was
  rejected.

### Fixed

- The stylesheet was split into `CHIP_STYLE` and `PANEL_STYLE`, but the chip half
  lost its `.join('\n')` and was passed to `<style>` as an array. React joins
  array children with commas, so the browser kept the first rule and discarded
  the rest — the composer row and the requirement picker rendered unstyled with
  no error anywhere. Both sheets are now strings, and `verify-css` asserts it.
- The requirement picker mounted only the chip sheet while rendering buttons, a
  search field, group headers and a scrim that lived only in the panel sheet, so
  it rendered bare. The shared control rules are now in the chip sheet.
- The hero's figure read `view.ahead` (distance to the upstream) while its label
  said "not yet in the merge target". It now reads the target branch's own row,
  and shows `—` when the target is not in the local list.
- A date like `51 minutes ago` overflowed to the left and covered the counters:
  the cell carried `justify-self: end`, which sizes a grid item to max-content
  before pinning it. The cell now fills its track and clips its own text.
- The notice bar had no render site at all — `setNotice` was called from nine
  places and read from none, so the update button flashed and said nothing.
- `update-branch` was the only verb that omitted `path`, so every click returned
  `bad-request: missing workspace path`.
- Three hooks were declared after an early `return`, which changes the hook count
  between renders. `verify-hooks` caught it.

### Notes

- The notice is a single line with a state dot and a 2px rail rather than a
  tinted box: a success message should not carry the same weight as an error.
- Every colour still derives from a host theme token through `color-mix`.
- Motion is confined to the update glyph (drift on hover, press, pulse while
  working) and the AI star, and `prefers-reduced-motion` disables all of it.

## 0.4.0 — 2026-12-03

### Changed

**The panel was rebuilt around one question: what is this branch waiting on.**

The old panel opened with a horizontal strip of four equal numbers, then three
cards of equal weight, and a branch list whose rows carried five separate
controls. Everything competed, so nothing led. The rewrite gives the panel a
reading order.

- **A hero block** states the branch you are on at 21px — the largest text in the
  panel — with an overline saying whether it is clean, dirty, or conflicted, and
  a line naming its upstream and baseline.
- **One figure** carries the accent colour: how many commits the branch has that
  the merge target does not. It is the number that decides whether the work can
  land. Everything else — worktree state, branch counts, file count, conflicts —
  drops to a single 36px strip at low volume.
- **Buttons gained intent.** Each card now has exactly one filled primary action;
  alternatives are a top-lit bordered surface; utilities (refresh, close, select
  all/none, pull remote) carry no chrome until hovered. Before, five identical
  grey buttons in a row read as five equal choices.
- **The message field became a stacked block**: label and actions on their own
  line, the input full width beneath it. It used to be a single row where the
  field shrank to nothing between two labels.
- **The merge target moved onto the route line**, beside the source and target
  pills it describes, instead of occupying a full-width row above them.
- **Branch rows** put the name and its tags together on the left, the
  ahead/behind counters with both directions always visible in the middle, and
  the relative time on the right. A branch that is level shows `≡` rather than
  disappearing behind conditional rendering.
- **Card titles** gained a 2px accent tick and a fading rule, so a section starts
  somewhere specific instead of floating in the card.

### Fixed

- The hero's figure was reading `view.ahead`, which is the distance to the
  **upstream**, while its label said "ahead of the merge target". It now reads
  the target branch's own row from the snapshot, and shows `—` when the target is
  not in the local branch list rather than inventing a number.
- A row that was level with its upstream rendered nothing at all; it now shows an
  explicit `≡`.

### Notes

- The stylesheet is split in two: `CHIP_STYLE` (composer row and requirement
  picker) and `PANEL_STYLE` (the panel skin). The panel's stylesheet mounts only
  while the panel is open, so a closed panel costs nothing.
- Every colour still derives from a host theme token through `color-mix`; no
  literal palette was introduced. `verify-css` enforces this and was extended for
  the new structure.

## 0.3.0 — 2026-11-30

### Added

**A requirement chip beside the branch chip: which branch is this conversation about.**

The composer now carries two chips. The existing one answers "where is the worktree" (a git fact). The new one answers "which branch is this conversation working on" (an intention), and it sits immediately to its left, so the row reads requirement · branch · model selector.

- The chip starts with a grey dot and a one-word placeholder; a chosen branch replaces the placeholder and turns the dot brand-coloured. Clicking it opens a compact picker: a search box plus the panel's own two groups — local branches open, remote-only ones collapsed — each ordered by the conversation's own choice, then the current branch, then names that follow the naming convention, then recency. Hundreds of branches stay usable because the search field is right there.
- Picking a branch performs no git operation — it records the conversation's target branch and nothing else. The picker says so in one line.
- Creating a branch in the panel fills the chip automatically: a branch created from this conversation is, by definition, the branch it is about.
- The choice is stored per workspace **and** per conversation (`localStorage`), so two conversations on the same checkout keep their own branches and a reload does not lose the choice. Storage refusal degrades to per-page memory rather than failing.
- The picker can be cleared back to "unset", and it uses its own overlay layer so it works whether or not the panel is open.

### Documentation

- README (both languages): the interface section documents the second chip, its ordering rules, its storage scope, and the fact that picking does not touch the worktree.

## 0.2.0 — 2026-10-29

### Fixed

**The panel no longer gets slower the longer it runs, and no longer stalls the client.**

The cause was neither git nor repository size. Every git call went through the host's `ctx.subprocess.spawn`, which starts an Electron runner process and attaches a Windows Job object for each child. Measured on Windows 11, that costs a **fixed ~1.3 s per call**, while a bare `git status` takes 25–130 ms. A single `view` needs 5 of those calls and a merge needs about 14, and the panel polls every 10 s — so one refresh took 6.7 s and concurrent requests queued behind each other, which is what made the whole client freeze.

- `lib/git.js` — `gitRunner` now starts `git` directly through `node:child_process.spawn`: fixed argv array, no shell, `cwd` still the already-validated workspace root. It keeps the 1 MiB output cap, the 60 s timeout kill and `AbortSignal` support, and sets `GIT_TERMINAL_PROMPT=0` / `GIT_PAGER=cat` so a credential or pager prompt can never block a request.
- `index.js` — `inject` no longer requests `subprocess`; only `webServer` and `workspaceRegistry` remain.
- `view()` — 12 spawns reduced to 5: one `rev-parse` supplies the root and every operation marker at once, branch/head/upstream/ahead/behind all come from a single `status --porcelain=v2 --branch`, and one `for-each-ref` covers local and remote branches.
- Untracked files are read with `--untracked-files=normal` instead of `all`. A directory full of build artifacts or `__pycache__` collapses to one line, so the payload stays around 1 KB instead of growing to 3 MB after a few thousand files.
- `client.js` — polling has an in-flight guard, so a slow request is no longer stacked by the next tick. Results are compared by signature, so an unchanged view skips `setView` entirely and the branch rows are not re-rendered. The merge-target dropdown is capped at 40 entries, with the current / target / stage branch pinned first, instead of rendering every branch in the repository.

### Measured

| Case | Before | After |
| --- | --- | --- |
| Large repo (9 local / 423 remote branches) | 6726 ms | 372–395 ms |
| Medium repo (18 local / 9 remote branches) | 9323 ms | 259–260 ms |
| 8 concurrent `view` calls | 4.85 s each | 0.91–0.97 s each |
| Host subprocess runner processes | one per call | 0 |

The security boundary is unchanged and was re-verified: workspace gate (`workspace-unknown` for unregistered paths), loopback fence, `415` for non-JSON bodies, and `invalid-ref-name` for arguments such as `-D` or `--upload-pack`.

### Added

- `scripts/verify-status-parser.mjs` — 26 assertions over real `git status --porcelain=v2` output: clean, modified, staged rename, collapsed and expanded untracked, ahead/behind, divergence and conflict rows.
- Measurement scripts: `measure-view.mjs`, `soak-view.mjs`, `simulate-poll.mjs`, `measure-branch-cost.mjs`, `measure-untracked-cost.mjs`, `watch-handles.mjs`.

### Documentation

- Split into `README.md` (English, default) and `README.zh-CN.md`, added interface screenshots, a market catalog entry and a 180×180 icon.

## 0.1.0 — 2026-10-22

First tagged release.
