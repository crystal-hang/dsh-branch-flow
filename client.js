window.__ModuleLoader__.load({
  id: 'dsh-branch-flow',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    //#region rules (browser copy of lib/rules.js)
    const PREFIXES = ['feature', 'bugfix', 'hotfix', 'release']
    const ENV_BRANCHES = ['production6', 'develop']
    const COMMIT_TYPES = ['feat', 'fix', 'refactor', 'perf', 'docs', 'style', 'test', 'build', 'ci', 'chore', 'revert']
    const MAX_BRANCH_LENGTH = 50
    const MAX_SUBJECT_LENGTH = 72
    const PREFIX_TYPE = { feature: 'feat', bugfix: 'fix', hotfix: 'fix', release: 'chore' }
    const TYPE_SYNONYMS = {
      feature: 'feat', features: 'feat', feat: 'feat', '新增': 'feat', '新功能': 'feat', '功能': 'feat',
      bug: 'fix', bugfix: 'fix', fix: 'fix', hotfix: 'fix', '修复': 'fix', '缺陷': 'fix',
      refactor: 'refactor', '重构': 'refactor',
      perf: 'perf', performance: 'perf', '优化': 'perf', '性能': 'perf', '性能优化': 'perf',
      docs: 'docs', doc: 'docs', '文档': 'docs',
      style: 'style', '格式': 'style', '样式': 'style',
      test: 'test', tests: 'test', '测试': 'test',
      build: 'build', '构建': 'build', '依赖': 'build',
      ci: 'ci', '流水线': 'ci',
      chore: 'chore', '杂项': 'chore',
      revert: 'revert', '回滚': 'revert',
    }
    const MEANINGLESS = new Set(['tmp', 'temp', 'test', 'testing', 'new', 'old', 'aaa', 'aaaa', 'abc', 'abcd', 'foo', 'bar', 'baz', 'asdf', 'demo', 'xx', 'xxx', 'dev', 'work', 'change', 'changes', 'update', 'updates', 'fix', 'fixes', 'code', 'stuff'])
    const ENV_WORDS = /^(prod|production|staging|stage|development|develop|uat|qa|test|testing|dev|release|sandbox)\d*$/

    const issue = (code, level, field) => ({ code, level, field })

    function normalizeBranchName(raw) {
      return String(raw ?? '')
        .trim()
        .replace(/[\s_]+/g, '-')
        .replace(/[（）()[\]{}【】]/g, '')
        .replace(/\/+/g, '/')
        .replace(/-+/g, '-')
        .replace(/^[-/]+/, '')
        .replace(/[-/]+$/, '')
        .toLowerCase()
    }

    function validateBranchName(raw, options) {
      const allowEnv = !options || options.allowEnvBranches !== false
      const original = String(raw ?? '').trim()
      const name = normalizeBranchName(original)
      const issues = []
      if (original !== name && original !== '') issues.push(issue('normalized', 'warn', 'name'))
      if (name === '') {
        issues.push(issue('empty', 'error', 'name'))
        return { ok: false, name: name, issues: issues, prefix: '', description: '', type: 'feat' }
      }
      if (allowEnv && ENV_BRANCHES.indexOf(name) !== -1) {
        return { ok: true, name: name, issues: issues, prefix: '', description: name, type: 'chore' }
      }
      if (name.length > MAX_BRANCH_LENGTH) issues.push(issue('too-long', 'error', 'name'))
      if (!/^[a-z0-9\-/]+$/.test(name)) issues.push(issue('charset', 'error', 'name'))
      const segments = name.split('/').filter(Boolean)
      const prefix = segments[0] || ''
      const description = segments.slice(1).join('/')
      if (segments.length < 2) issues.push(issue('missing-prefix', 'error', 'name'))
      else if (PREFIXES.indexOf(prefix) === -1) issues.push(issue('bad-prefix', 'error', 'name'))
      if (segments.length > 2) issues.push(issue('nested', 'error', 'name'))
      if (description !== '') {
        if (description.length < 3) issues.push(issue('too-short', 'error', 'name'))
        const words = description.split('-').filter(Boolean)
        for (let i = 0; i < words.length; i += 1) {
          const word = words[i]
          if (/^\d+$/.test(word)) issues.push(issue('numeric-word', 'error', 'name'))
          else if (MEANINGLESS.has(word)) issues.push(issue('meaningless', 'error', 'name'))
          else if (ENV_WORDS.test(word)) issues.push(issue('env-semantic', 'error', 'name'))
          else if (word.length < 2) issues.push(issue('short-word', 'error', 'name'))
        }
      }
      const bad = issues.some(function (item) { return item.level === 'error' })
      return {
        ok: !bad,
        name: name,
        issues: issues,
        prefix: PREFIXES.indexOf(prefix) !== -1 ? prefix : '',
        description: description,
        type: PREFIX_TYPE[prefix] || 'feat',
      }
    }

    function toAsciiPunctuation(text) {
      return String(text).replace(/：/g, ':').replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ',').replace(/；/g, ';').replace(/[　\u00a0]/g, ' ')
    }

    function sanitizeScope(scope) {
      return String(scope ?? '').trim().replace(/[^A-Za-z0-9_.-]/g, '')
    }

    function normalizeCommitMessage(raw, hints) {
      const hint = hints || {}
      const hintType = COMMIT_TYPES.indexOf(hint.type) !== -1 ? hint.type : undefined
      const hintScope = sanitizeScope(hint.scope) || 'app'
      const issues = []
      const text = toAsciiPunctuation(String(raw ?? '')).trim()
      if (text !== String(raw ?? '').trim()) issues.push(issue('punctuation', 'warn', 'message'))

      let type = hintType || 'feat'
      let scope = ''
      let subject = ''
      const matched = /^([A-Za-z\u4e00-\u9fa5]+)\s*(?:\(([^)]*)\))?\s*:\s*([\s\S]+)$/.exec(text)
      if (matched !== null) {
        const rawType = matched[1].toLowerCase()
        const mapped = TYPE_SYNONYMS[rawType] || (COMMIT_TYPES.indexOf(rawType) !== -1 ? rawType : undefined)
        if (mapped !== undefined) type = mapped
        else {
          type = hintType || 'chore'
          issues.push(issue('unknown-type', 'warn', 'type'))
        }
        if (matched[1] !== type) issues.push(issue('type-case', 'warn', 'type'))
        scope = sanitizeScope(matched[2])
        if (scope !== String(matched[2] ?? '').trim()) issues.push(issue('scope-charset', 'warn', 'scope'))
        subject = matched[3]
      } else {
        subject = text
        type = hintType || 'feat'
        issues.push(issue('missing-type', 'warn', 'type'))
      }
      if (scope === '') scope = hintScope
      subject = subject.replace(/\s+/g, ' ').replace(/[。.]+$/g, '').trim()
      if (subject === '') {
        issues.push(issue('empty-subject', 'error', 'subject'))
        subject = 'update'
      }
      if (subject.length > MAX_SUBJECT_LENGTH) issues.push(issue('long-subject', 'warn', 'subject'))
      return {
        ok: !issues.some(function (item) { return item.level === 'error' }),
        message: type + '(' + scope + '): ' + subject,
        type: type,
        scope: scope,
        subject: subject,
        issues: issues,
      }
    }

    function deriveScope(paths) {
      const skip = ['src', 'app', 'lib', 'packages', 'source', 'main', 'java', 'com', 'test', 'tests']
      const directories = []
      for (let i = 0; i < paths.length; i += 1) {
        const parts = String(paths[i]).split('/').filter(Boolean)
        if (parts.length === 0) continue
        const slice = parts.length > 1 ? parts.slice(0, parts.length - 1) : parts
        let preferred = null
        for (let j = 0; j < slice.length; j += 1) {
          if (skip.indexOf(slice[j].toLowerCase()) === -1) { preferred = slice[j]; break }
        }
        directories.push(preferred || slice[slice.length - 1] || 'app')
      }
      if (directories.length === 0) return 'app'
      const counts = {}
      for (let i = 0; i < directories.length; i += 1) counts[directories[i]] = (counts[directories[i]] || 0) + 1
      const ranked = Object.keys(counts).sort(function (a, b) {
        return counts[b] - counts[a] || a.localeCompare(b)
      })
      return sanitizeScope(ranked[0] || 'app') || 'app'
    }

    function deriveType(branch) {
      return PREFIX_TYPE[String(branch ?? '').split('/')[0]] || 'feat'
    }

    function composeMessage(view, selectedPaths, visibleFiles) {
      const source = visibleFiles || view.files
      const paths = selectedPaths.length > 0 ? selectedPaths : source.map(function (file) { return file.path })
      const scope = deriveScope(paths)
      const type = deriveType(view.branch)
      const rest = String(view.branch).indexOf('/') !== -1 ? String(view.branch).split('/').slice(1).join(' ') : ''
      const allUntracked = source.length > 0 && source.every(function (file) { return file.untracked })
      const removing = source.some(function (file) { return file.index === 'D' })
      const action = allUntracked ? '新增' : removing ? '删除' : '调整'
      const what = rest !== '' ? rest.replace(/-/g, ' ') : scope
      return type + '(' + scope + '): ' + action + what + '相关改动'
    }
    //#endregion

    //#region copy
    const zh = {
      'bar.branch': '分支',
      'bar.dirty': '{count} 个改动',
      'bar.clean': '工作区干净',
      'bar.ahead': '领先 {count}',
      'bar.behind': '落后 {count}',
      'bar.detached': '分离 HEAD',
      'bar.conflict': '{count} 个冲突',
      'bar.open': '分支流程',
      'bar.refresh': '刷新',
      'bar.notRepo': '不是 Git 仓库',
      'need.label': '需求',
      'need.chipUnset': '还没有指定本会话的需求分支，点击选择',
      'need.chipCurrent': '本会话需求分支：{branch}，点击更换',
      'need.pickTitle': '本会话的需求分支',
      'need.search': '搜索分支名…',
      'need.remoteOnly': '仅远端',
      'need.clear': '不指定',
      'need.cancel': '取消',
      'need.footnote': '只记录这个会话在做哪个分支，不会切换当前分支，也不改动工作区。',
      'panel.baselineLabel': '基线',
      'panel.targetLabel': '合并目标',
      'panel.hero.current': '当前分支',
      'panel.hero.clean': '工作区干净',
      'panel.hero.dirty': '{count} 个改动未提交',
      'panel.hero.conflicts': '{count} 个冲突',
      'panel.hero.tracking': '跟踪',
      'panel.hero.noUpstream': '尚未关联远端',
      'panel.hero.baseline': '基线',
      'panel.hero.gapTo': '距 {target} 尚未合并',
      'panel.hero.commits': '提交',
      'panel.hero.commitsUnmerged': '个提交',
      'panel.hero.behindUpstream': '落后远端 {count}',
      'panel.hero.upToDate': '与远端一致',
      'panel.strip.worktree': '工作区',
      'panel.strip.clean': '干净',
      'panel.strip.changes': '{count} 个改动',
      'panel.strip.local': '本地',
      'panel.strip.remote': '仅远端',
      'panel.strip.files': '改动文件',
      'panel.strip.conflicts': '冲突',
      'panel.title': '分支流程',
      'panel.subtitle': '基线 {baseline} · 合并目标 {target}',
      'panel.close': '关闭',
      'panel.loading': '加载中…',
      'panel.refresh': '刷新',
      'panel.fetch': '拉取远端',
      'panel.fetch.title': '只更新远端跟踪引用，不改动本地代码',
      'panel.pull': '拉取并更新本地',
      'panel.pull.title': '先 fetch，再把本地分支快进到远端最新；已分叉时会拒绝',
      'panel.job.pull': '正在拉取并更新本地…',
      'ok.fetchBehind': '远端有新提交：{branch} 落后 {behind} 个、领先 {ahead} 个，点「拉取并更新本地」把代码更新下来',
      'ok.fetchUpToDate': '{branch} 已是最新',
      'ok.pullFastForward': '{branch} 已快进到 {upstream}',
      'ok.pullUpToDate': '{branch} 已是最新，无需更新',
      'error.diverged': '本地与远端已分叉，需要手动合并',
      'error.no-upstream': '当前分支在远端没有对应分支',
      'error.pull-failed': '拉取失败',
      'panel.section.commit': '提交改动',
      'panel.section.push': '推送分支',
      'panel.section.merge': '合并到指定分支',
      'panel.mergeInto': '目标分支',
      'panel.section.branches': '分支',
      'panel.branch.refresh': '刷新分支',
      'panel.branch.search': '搜索分支名…',
      'panel.branch.searchClear': '清空搜索',
      'panel.branch.noMatch': '没有匹配的分支',
      'panel.branch.refreshLocalOnly': '远端拉取失败，仅刷新了本地视图',
      'panel.branch.refreshed': '分支列表已刷新，共 {count} 个',
      'panel.branch.groupLocal': '本地分支',
      'panel.branch.groupRemote': '远端分支',
      'panel.branch.remoteEmpty': '远端没有其他分支',
      'panel.job.branches': '正在刷新分支…',
      'panel.section.create': '新建分支',
      'panel.section.conflict': '有冲突待处理',
      'panel.files': '改动文件（{count}）',
      'panel.files.all': '全选',
      'panel.files.none': '全不选',
      'panel.files.untracked': '未纳入 Git 的文件 {count} 个',
      'panel.files.untrackedHint': '默认隐藏未纳入 Git 的文件（缓存、产物、草稿等）；需要提交新文件时再展开',
      'panel.file.new': '新文件',
      'panel.onlyUntracked': '只有 {count} 个未纳入 Git 的文件，没有已跟踪文件的改动',
      'panel.noFiles': '没有已跟踪文件的改动',
      'panel.flow.title': '一键流程',
      'panel.message': '提交信息',
      'panel.message.placeholder': 'feat(scope): 说明改动',
      'panel.message.auto': '按改动生成',
      'panel.message.ai': 'AI 优化',
      'panel.message.aiBusy': '生成中…',
      'panel.message.valid': '符合规范',
      'panel.message.fixable': '已自动纠正',
      'panel.message.missingType': '缺少 type(scope): 前缀',
      'panel.message.emptySubject': '说明不能为空',
      'panel.message.longSubject': '说明偏长，建议不超过 72 字',
      'panel.commit': '提交',
      'panel.commitAll': '提交全部改动',
      'panel.push': '推送到远端',
      'panel.pushSetUpstream': '推送并设置上游',
      'panel.merge': '拉取并合并到 {target}',
      'panel.oneClick': '一键：提交 → 推送 → 合并到 {target}',
      'panel.oneClick.needMessage': '先写提交信息，或点「按改动生成」',
      'panel.job.commit': '正在提交…',
      'panel.job.push': '正在推送…',
      'panel.job.merge': '正在拉取并合并…',
      'panel.job.oneClick': '正在执行一键流程…',
      'panel.job.fetch': '正在拉取远端…',
      'panel.job.switch': '正在切换分支…',
      'panel.job.delete': '正在删除分支…',
      'panel.job.create': '正在创建分支…',
      'panel.stageProtected': '{branch} 是基线分支，不能直接合并',
      'panel.stageOnStage': '当前已经在 {target} 上',
      'panel.stageDetached': '分离 HEAD 状态下无法合并',
      'panel.branch.lastCommit': '最近提交：{age} 前',
      'panel.branch.localAside': '↑↓ 对比上游',
      'panel.branch.remoteOnly': '仅远端',
      'panel.branch.remoteOnly': 'Remote only',
      'panel.branch.remoteAside': '点击展开后切换会创建本地分支',
      'panel.branch.current': '当前',
      'panel.branch.environment': '环境',
      'panel.branch.protected': '受保护',
      'panel.branch.update': '更新到远端',
      'panel.branch.updateHint': '更新该分支',
      'panel.branch.updating': '更新中…',
      'panel.branch.updated': '{branch} 已更新到 {upstream}',
      'panel.branch.upToDate': '{branch} 已是最新',
      'panel.branch.updateCurrent': '{branch} 是当前分支，请用「拉取并更新本地」',
      'panel.branch.updateFailed': '更新 {branch} 失败：{detail}',
      'panel.branch.switch': '切换',
      'panel.branch.delete': '删除',
      'panel.branch.deleteConfirm': '删除本地分支 {branch}？',
      'panel.branch.deleteForce': '分支未合并，强制删除？',
      'panel.branch.empty': '没有本地分支',
      'panel.create.prefix': '前缀',
      'panel.create.description': '英文简述',
      'panel.create.placeholder': 'user-login',
      'panel.create.preview': '将创建',
      'panel.create.describe': '需求描述',
      'panel.create.describePlaceholder': '用一句话描述需求，例如：给学员列表加导出功能',
      'panel.create.ai': 'AI 生成分支名',
      'panel.create.aiBusy': '生成中…',
      'panel.create.aiHint': '根据需求描述生成符合规范的分支名，生成后仍可手动修改',
      'panel.create.aiSuggested': '已生成分支名 {branch}，确认后点创建',
      'panel.create.aiRepaired': '前缀已按规范修正',
      'panel.create.aiRaw': '模型返回：{raw}',
      'panel.create.pushAfterCreate': '创建后推送到远端',
      'panel.create.created': '已创建并切换',
      'panel.create.baseline': '基线（固定）',
      'panel.create.confirm': '从 {baseline} 创建并切换',
      'panel.create.hint': '只能从最新 {baseline} 切出，禁止从 {target} 切出',
      'panel.create.missingBaseline': '当前仓库没有 {baseline} 分支',
      'panel.create.pickBaseline': '请选择这个仓库实际使用的基线分支',
      'panel.create.searchBaseline': '搜索分支…',
      'panel.create.baselineCount': '显示 {shown} / {total} 个分支',
      'panel.create.noBaselineMatch': '没有匹配的分支',
      'panel.create.fetchesFirst': '创建前会先 git fetch 拉取该基线的最新代码，再从 origin/{baseline} 切出新分支',
      'panel.conflict.message': '合并 {source} 到 {target} 时发生冲突，共 {count} 个文件',
      'panel.conflict.send': '把修复请求发进输入框',
      'panel.conflict.sendHint': '把冲突文件清单和修复要求写进输入框，回车后由模型修改；修完再回到这里继续合并',
      'panel.conflict.sent': '已写入输入框，回车让模型修复',
      'panel.conflict.continue': '冲突已解决，继续合并并推送',
      'panel.job.finishMerge': '正在完成合并并推送…',
      'ok.continuePushed': '合并已完成 {commit}，并已推送 {branch}',
      'ok.continueNoPush': '合并已完成 {commit}，但推送失败：{error}（可稍后在面板点「推送」重试）',
      'panel.conflict.abort': '放弃合并',
      'panel.conflict.manual': '你也可以手动编辑这些文件：',
      'panel.conflict.resolvedPending': '冲突已全部解决，但 {target} 上的合并还没提交；点下面按钮完成合并并推送。',
      'ok.commit': '已提交 {commit}',
      'ok.push': '已推送 {branch}',
      'ok.merge': '已合并到 {target}',
      'ok.mergeBack': '，并切回 {branch}',
      'ok.continue': '合并完成 {commit}',
      'ok.abort': '已放弃合并',
      'ok.fetch': '已拉取远端',
      'ok.switch': '已切换到 {branch}',
      'ok.delete': '已删除分支 {branch}',
      'ok.create': '已创建 {branch}',
      'error.dirty-worktree': '工作区有未提交改动，请先提交或撤销',
      'error.operation-in-progress': '有未完成的 Git 操作，请先继续或放弃',
      'error.production-protected': '基线分支禁止直接合并或推送',
      'error.target-baseline': '统一基线：只能从 production6 切出，禁止从 develop 切出',
      'error.conflicts-present': '还有未解决的冲突',
      'error.branch-already-exists': '分支已存在',
      'error.base-ref-not-found': '基线分支不存在',
      'error.protected-branch': '环境分支受保护，不能删除',
      'error.current-branch': '不能删除当前所在的分支',
      'error.push-failed': '推送失败',
      'error.merge-failed': '合并失败',
      'error.commit-failed': '提交失败',
      'error.fetch-failed': '拉取远端失败',
      'error.nothing-to-commit': '没有可提交的改动',
      'error.no-paths-selected': '没有选择要提交的文件',
      'error.workspace-unknown': '该目录不是已注册的工作区',
      'error.not-a-repository': '当前目录不是 Git 仓库',
      'error.transport': '无法连接宿主服务',
      'error.internal': '操作失败',
      'error.no-merge-in-progress': '没有可中止的合并',
      'error.invalid-branch-name': '分支名不符合规则',
      'error.delete-failed': '删除分支失败',
      'error.create-failed': '创建分支失败',
      'error.switch-failed': '切换分支失败',
      'error.stage-failed': '暂存改动失败',
      'error.git-failed': 'Git 命令失败',
      'error.no-remote': '仓库没有配置远端',
      'error.detached-head': '当前处于分离 HEAD',
      'error.same-branch': '源分支与目标分支相同',
      'error.missing-source': '缺少源分支',
      'error.target-branch-not-found': '目标分支不存在',
      'error.bad-request': '请求不合法',
      'error.aborted': '操作已取消',
      'error.forbidden': '只允许本机访问',
    }

    const en = {
      'bar.branch': 'Branch',
      'bar.dirty': '{count} changes',
      'bar.clean': 'Clean',
      'bar.ahead': 'ahead {count}',
      'bar.behind': 'behind {count}',
      'bar.detached': 'Detached HEAD',
      'bar.conflict': '{count} conflicts',
      'bar.open': 'Branch flow',
      'bar.refresh': 'Refresh',
      'bar.notRepo': 'Not a Git repository',
      'need.label': 'Task',
      'need.chipUnset': 'No branch picked for this conversation yet — click to choose',
      'need.chipCurrent': 'This conversation works on {branch} — click to change',
      'need.pickTitle': 'Branch for this conversation',
      'need.search': 'Search branches…',
      'need.remoteOnly': 'remote only',
      'need.clear': 'None',
      'need.cancel': 'Cancel',
      'need.footnote': 'This only records which branch the conversation is about. It does not switch the current branch or touch the worktree.',
      'panel.baselineLabel': 'Baseline',
      'panel.targetLabel': 'Merge target',
      'panel.hero.current': 'Current branch',
      'panel.hero.clean': 'Clean worktree',
      'panel.hero.dirty': '{count} uncommitted',
      'panel.hero.conflicts': '{count} conflicts',
      'panel.hero.tracking': 'Tracking',
      'panel.hero.noUpstream': 'No upstream yet',
      'panel.hero.baseline': 'Baseline',
      'panel.hero.gapTo': 'Not yet in {target}',
      'panel.hero.commits': 'commits',
      'panel.hero.commitsUnmerged': 'commits',
      'panel.hero.behindUpstream': '{count} behind remote',
      'panel.hero.upToDate': 'Up to date',
      'panel.strip.worktree': 'Worktree',
      'panel.strip.clean': 'Clean',
      'panel.strip.changes': '{count} changes',
      'panel.strip.local': 'Local',
      'panel.strip.remote': 'Remote only',
      'panel.strip.files': 'Files',
      'panel.strip.conflicts': 'Conflicts',
      'panel.title': 'Branch flow',
      'panel.subtitle': 'Baseline {baseline} · Merge target {target}',
      'panel.close': 'Close',
      'panel.loading': 'Loading…',
      'panel.refresh': 'Refresh',
      'panel.fetch': 'Fetch',
      'panel.fetch.title': 'Updates remote-tracking refs only; local branches stay put',
      'panel.pull': 'Pull',
      'panel.pull.title': 'Fetch, then fast-forward the local branch; refuses when diverged',
      'panel.job.pull': 'Pulling…',
      'ok.fetchBehind': 'Remote has new commits: {branch} is {behind} behind and {ahead} ahead — use "Pull" to update local code',
      'ok.fetchUpToDate': '{branch} is up to date',
      'ok.pullFastForward': '{branch} fast-forwarded to {upstream}',
      'ok.pullUpToDate': '{branch} is already up to date',
      'error.diverged': 'Local and remote have diverged; merge manually',
      'error.no-upstream': 'The current branch has no remote counterpart',
      'error.pull-failed': 'Pull failed',
      'panel.section.commit': 'Commit',
      'panel.section.push': 'Push',
      'panel.section.merge': 'Merge into another branch',
      'panel.mergeInto': 'Target',
      'panel.section.branches': 'Branches',
      'panel.branch.refresh': 'Refresh',
      'panel.branch.search': 'Search branches…',
      'panel.branch.searchClear': 'Clear search',
      'panel.branch.noMatch': 'No matching branch',
      'panel.branch.refreshLocalOnly': 'Fetch failed; only the local view was refreshed',
      'panel.branch.refreshed': 'Branch list refreshed: {count} branches',
      'panel.branch.groupLocal': 'Local',
      'panel.branch.groupRemote': 'Remote',
      'panel.branch.remoteEmpty': 'No other branches on the remote',
      'panel.job.branches': 'Refreshing branches…',
      'panel.section.create': 'New branch',
      'panel.section.conflict': 'Unresolved conflicts',
      'panel.files': 'Changed files ({count})',
      'panel.files.all': 'All',
      'panel.files.none': 'None',
      'panel.files.untracked': '{count} untracked files',
      'panel.files.untrackedHint': 'Untracked files are hidden by default (caches, build output, scratch files); expand to commit a new file',
      'panel.file.new': 'new',
      'panel.onlyUntracked': 'Only {count} untracked files; no tracked changes',
      'panel.noFiles': 'No tracked changes',
      'panel.flow.title': 'One-click flow',
      'panel.message': 'Commit message',
      'panel.message.placeholder': 'feat(scope): what changed',
      'panel.message.auto': 'From changes',
      'panel.message.ai': 'AI polish',
      'panel.message.missingType': 'Missing the type(scope): prefix',
      'panel.message.emptySubject': 'The subject cannot be empty',
      'panel.message.longSubject': 'The subject is long; keep it under 72 characters',
      'panel.message.valid': 'Matches the convention',
      'panel.message.fixable': 'Auto-corrected',
      'panel.commit': 'Commit',
      'panel.commitAll': 'Commit all changes',
      'panel.push': 'Push',
      'panel.pushSetUpstream': 'Push and set upstream',
      'panel.merge': 'Fetch and merge into {target}',
      'panel.oneClick': 'One click: commit → push → merge into {target}',
      'panel.oneClick.needMessage': 'Write a message first, or use "From changes"',
      'panel.job.commit': 'Committing…',
      'panel.job.push': 'Pushing…',
      'panel.job.merge': 'Fetching and merging…',
      'panel.job.oneClick': 'Running the one-click flow…',
      'panel.job.fetch': 'Fetching…',
      'panel.job.switch': 'Switching…',
      'panel.job.delete': 'Deleting…',
      'panel.message.aiBusy': 'Generating…',
      'panel.job.create': 'Creating…',
      'panel.stageProtected': '{branch} is the baseline branch and cannot be merged',
      'panel.stageOnStage': 'Already on {target}',
      'panel.stageDetached': 'Cannot merge from a detached HEAD',
      'panel.branch.current': 'current',
      'panel.branch.environment': 'environment',
      'panel.branch.protected': 'protected',
      'panel.branch.update': 'Update from remote',
      'panel.branch.updateHint': 'Update this branch',
      'panel.branch.updating': 'Updating…',
      'panel.branch.updated': '{branch} updated to {upstream}',
      'panel.branch.upToDate': '{branch} is already up to date',
      'panel.branch.updateCurrent': '{branch} is the current branch — use “Pull and update local”',
      'panel.branch.updateFailed': 'Could not update {branch}: {detail}',
      'panel.branch.switch': 'Switch',
      'panel.branch.delete': 'Delete',
      'panel.branch.deleteConfirm': 'Delete local branch {branch}?',
      'panel.branch.deleteForce': 'The branch is not merged. Force delete?',
      'panel.branch.empty': 'No local branches',
      'panel.create.prefix': 'Prefix',
      'panel.create.description': 'Short description',
      'panel.create.placeholder': 'user-login',
      'panel.create.preview': 'Will create',
      'panel.create.describe': 'Describe the work',
      'panel.create.describePlaceholder': 'Describe the work in one line, e.g. add export to the student list',
      'panel.create.ai': 'AI suggest name',
      'panel.create.aiBusy': 'Generating…',
      'panel.create.aiHint': 'Generate a rule-conforming branch name from the description; you can still edit it',
      'panel.create.aiSuggested': 'Suggested {branch}; confirm and create',
      'panel.create.aiRepaired': 'prefix corrected to the convention',
      'panel.create.aiRaw': 'model replied: {raw}',
      'panel.create.pushAfterCreate': 'Push to remote after creating',
      'panel.create.created': 'Created and switched',
      'panel.create.baseline': 'Baseline (fixed)',
      'panel.create.confirm': 'Create from {baseline} and switch',
      'panel.create.hint': 'Always from the latest {baseline}; creating from {target} is refused',
      'panel.create.missingBaseline': 'This repository has no {baseline} branch',
      'panel.create.pickBaseline': 'Pick the baseline this repository actually uses',
      'panel.create.searchBaseline': 'Search branches…',
      'panel.create.baselineCount': '{shown} of {total} branches',
      'panel.create.noBaselineMatch': 'No matching branch',
      'panel.create.fetchesFirst': 'The baseline is fetched before branching, so the new branch starts from the latest origin/{baseline}',
      'panel.conflict.message': 'Merging {source} into {target} conflicted in {count} files',
      'panel.conflict.send': 'Send the fix request to the composer',
      'panel.conflict.sent': 'Written to the composer — press Enter to let the model fix it',
      'panel.conflict.continue': 'Conflicts resolved, finish and push',
      'panel.job.finishMerge': 'Finishing the merge and pushing…',
      'ok.continuePushed': 'Merge completed at {commit} and pushed to {branch}',
      'ok.continueNoPush': 'Merge completed at {commit}, but the push failed: {error} (retry with Push in the panel)',
      'panel.conflict.abort': 'Abort merge',
      'panel.conflict.sendHint': 'Writes the conflict file list and fix instructions into the composer; press Enter to let the model edit, then come back and continue the merge',
      'panel.conflict.manual': 'You can also edit these files by hand:',
      'panel.conflict.resolvedPending': 'Every conflict is resolved, but the merge on {target} is not committed yet. Finish and push with the button below.',
      'ok.commit': 'Committed {commit}',
      'ok.push': 'Pushed {branch}',
      'ok.merge': 'Merged into {target}',
      'ok.mergeBack': ', switched back to {branch}',
      'ok.continue': 'Merge completed at {commit}',
      'ok.abort': 'Merge aborted',
      'ok.fetch': 'Fetched',
      'ok.switch': 'Switched to {branch}',
      'ok.delete': 'Deleted {branch}',
      'ok.create': 'Created {branch}',
      'error.dirty-worktree': 'The worktree has uncommitted changes',
      'error.operation-in-progress': 'A Git operation is still in progress',
      'error.production-protected': 'The baseline branch cannot be merged or pushed',
      'error.target-baseline': 'Always branch from production6, never from develop',
      'error.conflicts-present': 'Unresolved conflicts remain',
      'error.branch-already-exists': 'The branch already exists',
      'error.base-ref-not-found': 'The baseline branch does not exist',
      'error.protected-branch': 'Environment branches are protected',
      'error.current-branch': 'The current branch cannot be deleted',
      'error.push-failed': 'Push failed',
      'error.merge-failed': 'Merge failed',
      'error.commit-failed': 'Commit failed',
      'error.fetch-failed': 'Fetch failed',
      'error.nothing-to-commit': 'Nothing to commit',
      'error.no-paths-selected': 'No files selected',
      'error.workspace-unknown': 'Not a registered workspace',
      'error.not-a-repository': 'Not a Git repository',
      'error.transport': 'Cannot reach the host service',
      'error.internal': 'The operation failed',
      'error.no-merge-in-progress': 'No merge to abort',
      'error.invalid-branch-name': 'The branch name does not match the rules',
      'error.delete-failed': 'Deleting the branch failed',
      'error.create-failed': 'Creating the branch failed',
      'error.switch-failed': 'Switching branches failed',
      'error.stage-failed': 'Staging the changes failed',
      'error.git-failed': 'The Git command failed',
      'error.no-remote': 'The repository has no remote',
      'error.detached-head': 'HEAD is detached',
      'error.same-branch': 'Source and target are the same branch',
      'error.missing-source': 'The source branch is missing',
      'error.target-branch-not-found': 'The target branch does not exist',
      'error.bad-request': 'Malformed request',
      'error.aborted': 'The operation was cancelled',
      'error.forbidden': 'Loopback access only',
    }

    const NS = 'branch-flow'

    function interpolate(text, vars) {
      if (!vars) return text
      return text.replace(/\{(\w+)\}/g, function (match, key) {
        return vars[key] === undefined ? match : String(vars[key])
      })
    }

    function makeT(dict) {
      return function (key, vars) {
        return interpolate(dict[key] || key, vars)
      }
    }
    //#endregion

    //#region styles
    // One visual grammar, ported from the preview set.
    //
    // The panel is built from a single light model: surfaces are lighter at the
    // top, shadows offset down, and exactly one figure in the hero carries the
    // accent colour. Buttons have three intents (primary filled / soft top-lit /
    // quiet until hovered) so a row never reads as five equal choices.
    //
    // Every colour derives from a host theme token through color-mix, which is
    // what keeps light and dark correct without a second palette. verify-css
    // enforces that rule.
    //#endregion
    //#region styles: chip and requirement picker (composer row)

    const CHIP_STYLE = [
      // ── Chip (composer tool row) ────────────────────────────────────
      '.bf-chip{display:inline-flex;align-items:center;gap:6px;height:28px;min-width:0;flex:0 1 auto;max-width:min(45vw,420px);padding:0 9px;margin:0 2px 0 0;border:1px solid transparent;border-radius:999px;background:var(--dsw-alias-state-business-tertiary,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;font-family:inherit;cursor:pointer;white-space:nowrap;box-sizing:border-box;transition:background .16s ease,box-shadow .16s ease,border-color .16s ease,transform .16s ease}',
      '.bf-chip:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-tertiary,var(--dsw-alias-bg-layer-2)) 72%,var(--dsw-alias-brand-primary));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,transparent);box-shadow:0 1px 2px rgba(0,0,0,.06),0 2px 8px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);color:var(--dsw-alias-label-primary)}',
      '.bf-chip:active{transform:translateY(.5px)}',
      '.bf-chip:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.bf-chip-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary);flex:none;box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-success-primary) 18%,transparent)}',
      '.bf-chip-dot.is-warn{background:var(--dsw-alias-state-warn-primary);box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-warn-primary) 18%,transparent)}',
      '.bf-chip-dot.is-error{background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,transparent)}',
      '.bf-chip-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-weight:600;letter-spacing:.005em}',
      '.bf-chip-badge{flex:none;min-width:17px;height:17px;padding:0 5px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);color:var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));font-size:10px;font-weight:600;line-height:17px;text-align:center;box-sizing:border-box}',
      '.bf-chip-badge.is-error{background:var(--dsw-alias-state-error-primary);color:#fff}',
      '.bf-chip-track{flex:none;font-size:11px;font-weight:500;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}',

      // ── Requirement chip (left of the branch chip) ──────────────────
      '.bf-need{display:inline-flex;align-items:center;gap:6px;height:28px;min-width:0;flex:0 1 auto;max-width:min(38vw,340px);padding:0 9px;margin:0 2px 0 0;border:1px solid transparent;border-radius:999px;background:var(--dsw-alias-state-business-tertiary,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;font-family:inherit;cursor:pointer;white-space:nowrap;box-sizing:border-box;transition:background .16s ease,box-shadow .16s ease,border-color .16s ease,transform .16s ease}',
      '.bf-need:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-tertiary,var(--dsw-alias-bg-layer-2)) 72%,var(--dsw-alias-brand-primary));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,transparent);box-shadow:0 1px 2px rgba(0,0,0,.06),0 2px 8px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);color:var(--dsw-alias-label-primary)}',
      '.bf-need:active{transform:translateY(.5px)}',
      '.bf-need:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.bf-need-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-label-secondary) 16%,transparent);transition:background .16s ease,box-shadow .16s ease}',
      '.bf-need.is-set .bf-need-dot{background:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 18%,transparent)}',
      '.bf-need-label{flex:none;font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}',
      '.bf-need-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-weight:600;letter-spacing:.005em}',

      // ── Requirement picker (frame overlay) ──────────────────────────
      '.bf-picker{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(520px,92vw);max-height:min(78vh,640px);display:flex;flex-direction:column;background:var(--dsw-alias-bg-overlay);border:none;border-radius:var(--dsw-radius-panel,20px);box-shadow:0 32px 80px rgba(0,0,0,.32),0 4px 16px rgba(0,0,0,.14),inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);pointer-events:auto;z-index:61;overflow:hidden;color:var(--dsw-alias-label-primary);font-size:13px;font-family:inherit;animation:bf-rise .2s cubic-bezier(.2,.8,.3,1)}',
      '.bf-picker-head{display:flex;align-items:center;gap:10px;padding:14px 16px 13px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.bf-picker-title{font-size:15px;font-weight:650;letter-spacing:.01em;flex:none}',
      '.bf-picker-body{display:flex;flex-direction:column;gap:10px;padding:14px 16px;min-height:0;overflow:hidden}',
      '.bf-picker-list{display:flex;flex-direction:column;gap:1px;min-height:0;max-height:min(46vh,340px);overflow:auto;border-radius:9px;padding:4px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-layer-2));box-shadow:0 0 0 1px var(--dsw-alias-border-l1)}',
      '.bf-picker-item{display:flex;align-items:center;gap:8px;padding:5px 8px;border:none;border-radius:6px;background:none;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:20px;text-align:left;cursor:pointer;transition:background .12s ease}',
      '.bf-picker-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}',
      '.bf-picker-item.is-active{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 10%,transparent)}',
      '.bf-picker-item .name{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}',
      '.bf-picker-item .meta{flex:none;margin-left:auto;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary));font-size:11px}',
      '.bf-picker-foot{display:flex;align-items:center;gap:8px;padding:0 16px 14px;min-width:0}',
      // ── Shared control surface (the picker renders buttons, a search field
      // and group headers, and it mounts only this sheet) ──────────────
      '.bf-spacer{flex:1;min-width:8px}',
      '.bf-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px 1px;border:none;border-radius:8px;font:inherit;font-size:12.5px;font-weight:500;letter-spacing:0;line-height:1;cursor:pointer;white-space:nowrap;box-sizing:border-box;background:linear-gradient(180deg,var(--dsw-alias-bg-overlay) 0%,color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-overlay)) 100%);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--dsw-alias-border-l2),0 1px 0 color-mix(in srgb,#fff 90%,transparent) inset,0 1px 2px color-mix(in srgb,#000 4%,transparent);transition:background .14s ease,box-shadow .14s ease,transform .1s ease}',
      '.bf-btn:hover:not(:disabled){background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-label-primary) 2%,var(--dsw-alias-bg-overlay)) 0%,color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-overlay)) 100%);box-shadow:0 0 0 1px var(--dsw-alias-border-l3),0 1px 0 color-mix(in srgb,#fff 90%,transparent) inset,0 2px 5px color-mix(in srgb,#000 7%,transparent)}',
      '.bf-btn:active:not(:disabled){transform:translateY(.5px)}',
      '.bf-btn:disabled{opacity:.45;cursor:not-allowed}',
      // A disabled primary keeps its shape and its label: fading a filled button
      // to 45% reads as a rendering bug, not as "not available yet".
      '.bf-btn.primary:disabled{opacity:1;background:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,var(--dsw-alias-bg-overlay));color:color-mix(in srgb,var(--dsw-alias-bg-overlay) 88%,var(--dsw-alias-label-primary));box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent) inset;cursor:not-allowed}',
      '.bf-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 70%,transparent);outline-offset:1.5px}',
      '.bf-btn.primary{font-weight:500;background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-label-primary) 92%,#fff) 0%,var(--dsw-alias-label-primary) 62%,color-mix(in srgb,var(--dsw-alias-label-primary) 96%,#000) 100%);color:var(--dsw-alias-bg-base);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 88%,#000) inset,0 1px 0 color-mix(in srgb,#fff 22%,transparent) inset,0 1px 2px color-mix(in srgb,#000 20%,transparent)}',
      '.bf-btn.quiet{background:none;color:var(--dsw-alias-label-secondary);box-shadow:none;font-weight:450;padding:0 10px 1px}',
      '.bf-btn.quiet:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--dsw-alias-border-l1)}',
      '.bf-btn.danger{background:none;color:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-error-primary) 18%,transparent)}',
      '.bf-search{display:flex;align-items:center;gap:8px;height:32px;padding:0 10px;border-radius:8px;background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-label-primary) 2%,var(--dsw-alias-bg-overlay)) 0%,var(--dsw-alias-bg-overlay) 100%);box-shadow:0 0 0 1px var(--dsw-alias-border-l2),0 1px 2px color-mix(in srgb,#000 5%,transparent) inset;transition:box-shadow .15s ease}',
      '.bf-search:focus-within{box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 55%,transparent),0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 13%,transparent)}',
      '.bf-search-glyph{flex:none;font-size:12px;line-height:1;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-search-input{flex:1;min-width:0;height:100%;border:none;outline:none;background:none;color:var(--dsw-alias-label-primary);font-size:12.5px;font-family:inherit;padding:0}',
      '.bf-search-input::placeholder{color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-search-clear{flex:none;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:none;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);color:var(--dsw-alias-bg-overlay);font-size:9px;line-height:1;font-family:inherit;cursor:pointer}',
      '.bf-search-clear:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}',
      '.bf-list{display:flex;flex-direction:column;max-height:220px;overflow:auto;gap:1px}',
      '.bf-group{display:flex;flex-direction:column}',
      '.bf-group+.bf-group{margin-top:12px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1)}',
      '.bf-group-head{display:flex;align-items:center;gap:8px;padding:5px 8px;margin:0 -8px 3px;border:none;background:none;border-radius:7px;font:inherit;font-size:12px;font-weight:650;color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;transition:background .12s ease}',
      '.bf-group-head:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}',
      '.bf-group-caret{flex:none;font-size:9px;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary));width:9px;transition:transform .14s ease}',
      '.bf-group-caret.is-open{transform:rotate(90deg)}',
      '.bf-group-name{flex:none}',
      '.bf-group-count{flex:none;min-width:18px;height:16px;padding:0 5px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 10%,transparent);color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));font:600 9.5px/16px var(--font-sans,-apple-system,sans-serif);text-align:center;box-sizing:border-box;font-variant-numeric:tabular-nums}',
      '.bf-group-aside{font-size:10px;font-weight:500;letter-spacing:0;text-transform:none;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-tag{flex:none;font:500 9px/15px var(--font-sans,-apple-system,sans-serif);padding:0 5px;height:15px;border-radius:4px;box-shadow:0 0 0 1px var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));white-space:nowrap;text-transform:uppercase;letter-spacing:.05em;box-sizing:border-box}',
      '.bf-tag.env{box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-warn-primary) 34%,transparent);color:var(--dsw-alias-state-warn-primary)}',
      '.bf-hint{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary));letter-spacing:-.004em}',
      '.bf-hint b{color:var(--dsw-alias-label-secondary);font-weight:550}',
      // The picker is a modal too: it needs its own scrim.
      '.bf-backdrop{position:fixed;inset:0;background:color-mix(in srgb,#000 34%,transparent);backdrop-filter:blur(2px);pointer-events:auto;z-index:60;animation:bf-fade .16s ease}',
      '@keyframes bf-fade{from{opacity:0}to{opacity:1}}',
    ].join('\n')

    // The panel is skinned separately: it is a different surface from the
    // composer row, and its styles are only needed while it is open.
    const PANEL_STYLE = [
      // ── shell ──────────────────────────────────────────────────────
      '@keyframes bf-fade{from{opacity:0}to{opacity:1}}',
      '@keyframes bf-rise{from{opacity:0;transform:translate(-50%,calc(-50% + 8px))}to{opacity:1;transform:translate(-50%,-50%)}}',
      '.bf-backdrop{position:fixed;inset:0;background:color-mix(in srgb,#000 34%,transparent);backdrop-filter:blur(2px);pointer-events:auto;z-index:60;animation:bf-fade .16s ease}',
      '.bf-panel{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(1000px,94vw);max-height:86vh;display:flex;flex-direction:column;background:var(--dsw-alias-bg-overlay);border:none;border-radius:var(--dsw-radius-panel,28px);box-shadow:0 1px 2px color-mix(in srgb,#000 8%,transparent),0 24px 64px -16px color-mix(in srgb,#000 34%,transparent),inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);pointer-events:auto;z-index:61;overflow:hidden;color:var(--dsw-alias-label-primary);font-size:13px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI Variable Text","Segoe UI",ui-sans-serif,system-ui,var(--ds-font-family-sans,sans-serif);animation:bf-rise .2s cubic-bezier(.2,.8,.3,1)}',

      // ── header ─────────────────────────────────────────────────────

      // ── hero ───────────────────────────────────────────────────────
      // The hero is the panel's first block now, so it owns the top rounding.
      '.bf-hero{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:flex-end;gap:20px;padding:20px 22px 17px;border-bottom:1px solid var(--dsw-alias-border-l2);background:linear-gradient(102deg,color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 5%,transparent) 0%,transparent 58%);border-radius:var(--dsw-radius-panel,28px) var(--dsw-radius-panel,28px) 0 0;flex:none}',
      // Icon buttons: the only chrome in the panel that is not a labelled control.
      '.bf-tools{position:absolute;top:9px;right:12px;display:flex;align-items:center;gap:2px;z-index:2}',
      '.bf-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:none;border-radius:7px;background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:15px;line-height:1;cursor:pointer;transition:background .14s ease,color .14s ease,transform .18s ease}',
      '.bf-icon-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}',
      // A quarter turn on the refresh glyph: the cheapest possible signal that the
      // click did something, and it costs one transform.
      '.bf-icon-btn:first-child:hover:not(:disabled){transform:rotate(45deg)}',
      '.bf-icon-btn:active:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}',
      '.bf-icon-btn:disabled{opacity:.4;cursor:not-allowed}',
      '.bf-icon-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 70%,transparent);outline-offset:1px}',
      // Close turns red only when reached for, matching the old behaviour.
      '.bf-icon-btn.bf-close:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-state-error-primary)}',
      '.bf-hero-main{display:flex;flex-direction:column;gap:7px;min-width:0}',
      '.bf-hero-overline{display:flex;align-items:center;gap:7px;font-size:9.5px;font-weight:650;letter-spacing:.1em;text-transform:uppercase;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-hero-overline .live{display:inline-flex;align-items:center;gap:5px;letter-spacing:.06em;color:var(--dsw-alias-state-success-primary)}',
      '.bf-hero-overline .live::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-success-primary) 20%,transparent)}',
      '.bf-hero-overline .live.is-warn{color:var(--dsw-alias-state-error-primary)}',
      '.bf-hero-overline .live.is-warn::before{background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,transparent)}',
      '.bf-hero-name{display:flex;align-items:center;gap:9px;min-width:0;font:620 21px/1.3 ui-monospace,SFMono-Regular,"Cascadia Mono",Menlo,monospace;letter-spacing:-.03em;color:var(--dsw-alias-label-primary)}',
      '.bf-hero-name .txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.bf-hero-name .detached{color:var(--dsw-alias-state-warn-primary)}',
      '.bf-hero-base{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));flex-wrap:wrap}',
      '.bf-hero-base code{font:500 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-label-secondary);background:none;padding:0}',
      '.bf-hero-base .mid{color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      // Reserved corner for the two icon buttons, so the figure never runs under them.
      '.bf-hero-figure{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex:none;padding-right:66px}',
      '.bf-hero-figure .k{font-size:9.5px;font-weight:650;letter-spacing:.1em;text-transform:uppercase;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary));white-space:nowrap}',
      '.bf-hero-figure .n{display:flex;align-items:baseline;gap:4px;font:640 30px/1.05 var(--font-sans,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif);letter-spacing:-.04em;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}',
      '.bf-hero-figure .n small{font-size:11px;font-weight:500;letter-spacing:0;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}',
      '.bf-hero-figure .n.is-warn{color:var(--dsw-alias-state-warn-primary)}',
      '.bf-hero-figure .n.is-ok{color:var(--dsw-alias-state-success-primary)}',
      '.bf-hero-figure .delta{font:500 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',

      // ── quiet strip ────────────────────────────────────────────────
      '.bf-strip{display:flex;align-items:center;gap:0;padding:0 22px;height:36px;border-bottom:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 1.5%,var(--dsw-alias-bg-overlay));flex:none;overflow:hidden}',
      '.bf-strip .kv{display:flex;align-items:baseline;gap:5px;white-space:nowrap;min-width:0}',
      '.bf-strip .kv+.kv{margin-left:16px;padding-left:16px;border-left:1px solid var(--dsw-alias-border-l1)}',
      '.bf-strip .k{font-size:9.5px;font-weight:650;letter-spacing:.08em;text-transform:uppercase;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-strip .v{font:600 12px/1 var(--font-sans,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif);font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}',
      '.bf-strip .v.is-ok{color:var(--dsw-alias-state-success-primary)}',
      '.bf-strip .v.is-warn{color:var(--dsw-alias-state-warn-primary)}',
      '.bf-strip .v.is-err{color:var(--dsw-alias-state-error-primary)}',

      // ── body + cards ───────────────────────────────────────────────
      '.bf-body{padding:16px;overflow:auto;display:flex;flex-direction:column;gap:10px;min-height:0}',
      '.bf-card{display:flex;flex-direction:column;gap:11px;padding:14px 15px 15px;border-radius:var(--dsw-radius-lg,16px);background:var(--dsw-alias-bg-overlay);box-shadow:0 1px 0 color-mix(in srgb,#fff 90%,transparent) inset,0 1px 2px color-mix(in srgb,#000 4%,transparent),0 3px 8px -3px color-mix(in srgb,#000 7%,transparent),0 0 0 1px var(--dsw-alias-border-l1)}',
      '.bf-card-title{display:flex;align-items:center;gap:10px;font-size:10px;font-weight:650;letter-spacing:.09em;text-transform:uppercase;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-card-title .tick{flex:none;width:2px;height:8px;border-radius:1px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 45%,transparent)}',
      '.bf-card-title .rule{flex:1;height:1px;background:linear-gradient(90deg,var(--dsw-alias-border-l2),transparent 85%)}',
      '.bf-card-conflict{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,var(--dsw-alias-bg-overlay));box-shadow:0 1px 0 color-mix(in srgb,#fff 60%,transparent) inset,0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,transparent)}',
      '.bf-conflict-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-error-primary) 18%,transparent)}',
      '.bf-spacer{flex:1;min-width:8px}',
      '.bf-row{display:flex;align-items:center;gap:7px;flex-wrap:wrap}',

      // ── buttons ────────────────────────────────────────────────────
      '.bf-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px 1px;border:none;border-radius:8px;font:inherit;font-size:12.5px;font-weight:500;letter-spacing:0;line-height:1;cursor:pointer;white-space:nowrap;box-sizing:border-box;background:linear-gradient(180deg,var(--dsw-alias-bg-overlay) 0%,color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-overlay)) 100%);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--dsw-alias-border-l2),0 1px 0 color-mix(in srgb,#fff 90%,transparent) inset,0 1px 2px color-mix(in srgb,#000 4%,transparent);transition:background .14s ease,box-shadow .14s ease,transform .1s ease}',
      '.bf-btn:hover:not(:disabled){background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-label-primary) 2%,var(--dsw-alias-bg-overlay)) 0%,color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-overlay)) 100%);box-shadow:0 0 0 1px var(--dsw-alias-border-l3),0 1px 0 color-mix(in srgb,#fff 90%,transparent) inset,0 2px 5px color-mix(in srgb,#000 7%,transparent)}',
      '.bf-btn:active:not(:disabled){transform:translateY(.5px);box-shadow:0 0 0 1px var(--dsw-alias-border-l3),0 1px 2px color-mix(in srgb,#000 10%,transparent) inset}',
      '.bf-btn:disabled{opacity:.45;cursor:not-allowed}',
      '.bf-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 70%,transparent);outline-offset:1.5px}',
      '.bf-btn.primary{font-weight:500;background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-label-primary) 92%,#fff) 0%,var(--dsw-alias-label-primary) 62%,color-mix(in srgb,var(--dsw-alias-label-primary) 96%,#000) 100%);color:var(--dsw-alias-bg-base);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 88%,#000) inset,0 1px 0 color-mix(in srgb,#fff 22%,transparent) inset,0 1px 2px color-mix(in srgb,#000 20%,transparent),0 3px 8px -2px color-mix(in srgb,var(--dsw-alias-label-primary) 40%,transparent)}',
      '.bf-btn.primary:hover:not(:disabled){background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-label-primary) 86%,#fff) 0%,color-mix(in srgb,var(--dsw-alias-label-primary) 96%,#fff) 62%,var(--dsw-alias-label-primary) 100%);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 88%,#000) inset,0 1px 0 color-mix(in srgb,#fff 26%,transparent) inset,0 2px 4px color-mix(in srgb,#000 22%,transparent),0 6px 16px -3px color-mix(in srgb,var(--dsw-alias-label-primary) 46%,transparent)}',
      '.bf-btn.primary:active:not(:disabled){box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 88%,#000) inset,0 1px 3px color-mix(in srgb,#000 30%,transparent) inset}',
      '.bf-btn.quiet{background:none;color:var(--dsw-alias-label-secondary);box-shadow:none;font-weight:450;padding:0 10px 1px}',
      '.bf-btn.quiet:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--dsw-alias-border-l1)}',
      '.bf-close:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-error-primary) 26%,transparent)}',
      '.bf-btn.danger{background:none;color:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-error-primary) 18%,transparent)}',
      '.bf-btn.danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-error-primary) 38%,transparent)}',

      // ── fields ─────────────────────────────────────────────────────
      '.bf-input,.bf-select{appearance:none;-webkit-appearance:none;height:32px;border-radius:8px;border:none;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4.5%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);padding:0 11px;font-size:12.5px;line-height:20px;font-family:inherit;box-sizing:border-box;box-shadow:0 1px 2px color-mix(in srgb,#000 7%,transparent) inset,0 0 0 1px var(--dsw-alias-border-l1);transition:box-shadow .15s ease,background .15s ease}',
      '.bf-input::placeholder{color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-input:focus,.bf-select:focus{outline:none;background:var(--dsw-alias-bg-overlay);box-shadow:0 1px 2px color-mix(in srgb,#000 4%,transparent) inset,0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 52%,transparent),0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 12%,transparent)}',
      '.bf-input:disabled,.bf-select:disabled{opacity:.5;cursor:not-allowed}',
      '.bf-input.msg{width:100%;height:34px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}',
      '.bf-select{padding-right:30px;background-image:linear-gradient(45deg,transparent 50%,var(--dsw-alias-label-secondary) 50%),linear-gradient(135deg,var(--dsw-alias-label-secondary) 50%,transparent 50%);background-position:calc(100% - 15px) calc(50% + 1px),calc(100% - 10px) calc(50% + 1px);background-size:5px 5px,5px 5px;background-repeat:no-repeat;cursor:pointer}',
      '.bf-select option{background-color:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary)}',
      '.bf-select-grow{flex:1;min-width:0;max-width:100%;text-overflow:ellipsis}',
      '.bf-search{display:flex;align-items:center;gap:8px;height:32px;padding:0 10px;border-radius:8px;background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-label-primary) 2%,var(--dsw-alias-bg-overlay)) 0%,var(--dsw-alias-bg-overlay) 100%);box-shadow:0 0 0 1px var(--dsw-alias-border-l2),0 1px 2px color-mix(in srgb,#000 5%,transparent) inset;transition:box-shadow .15s ease}',
      '.bf-search:focus-within{box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 55%,transparent),0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 13%,transparent)}',
      '.bf-search-glyph{flex:none;font-size:12px;line-height:1;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-search-input{flex:1;min-width:0;height:100%;border:none;outline:none;background:none;color:var(--dsw-alias-label-primary);font-size:12.5px;font-family:inherit;padding:0}',
      '.bf-search-input::placeholder{color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-search-clear{flex:none;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:none;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);color:var(--dsw-alias-bg-overlay);font-size:9px;line-height:1;font-family:inherit;cursor:pointer}',
      '.bf-search-clear:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}',

      // ── lists, notes, groups ───────────────────────────────────────
      '.bf-hint{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary));letter-spacing:-.004em}',
      '.bf-hint b{color:var(--dsw-alias-label-secondary);font-weight:550}',
      '.bf-hint.ok{color:var(--dsw-alias-state-success-primary)}',
      '.bf-hint.err{color:var(--dsw-alias-state-error-primary)}',
      // One line, one accent, no ring. The state is carried by a dot and a 2px
      // rail; the text stays the normal label colour so a success message does
      // not shout like an error.
      '.bf-notice{display:flex;align-items:flex-start;gap:8px;padding:9px 22px 9px 20px;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-overlay));box-shadow:inset 2px 0 0 var(--dsw-alias-border-l2),inset 0 -1px 0 var(--dsw-alias-border-l1);flex:none;animation:bf-notice-in .18s ease-out}',
      '.bf-notice::before{content:"";flex:none;width:5px;height:5px;margin-top:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}',
      '.bf-notice.ok{box-shadow:inset 2px 0 0 color-mix(in srgb,var(--dsw-alias-state-success-primary) 70%,transparent),inset 0 -1px 0 var(--dsw-alias-border-l1)}',
      '.bf-notice.ok::before{background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-success-primary) 16%,transparent)}',
      '.bf-notice.err{color:var(--dsw-alias-label-primary);box-shadow:inset 2px 0 0 color-mix(in srgb,var(--dsw-alias-state-error-primary) 75%,transparent),inset 0 -1px 0 var(--dsw-alias-border-l1)}',
      '.bf-notice.err::before{background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-error-primary) 16%,transparent)}',
      '.bf-notice.warn{color:var(--dsw-alias-label-primary);box-shadow:inset 2px 0 0 color-mix(in srgb,var(--dsw-alias-state-warn-primary) 85%,transparent),inset 0 -1px 0 var(--dsw-alias-border-l1)}',
      '.bf-notice.warn::before{background:var(--dsw-alias-state-warn-primary);box-shadow:0 0 0 2.5px color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,transparent)}',
      '@keyframes bf-notice-in{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}',
      '.bf-list{display:flex;flex-direction:column;max-height:220px;overflow:auto;gap:1px}',
      '.bf-group{display:flex;flex-direction:column}',
      '.bf-group+.bf-group{margin-top:12px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1)}',
      '.bf-group-head{display:flex;align-items:center;gap:8px;padding:5px 8px;margin:0 -8px 3px;border:none;background:none;border-radius:7px;font:inherit;font-size:12px;font-weight:650;color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left;transition:background .12s ease}',
      '.bf-group-head:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}',
      '.bf-group-caret{flex:none;font-size:9px;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary));width:9px;transition:transform .14s ease}',
      '.bf-group-caret.is-open{transform:rotate(90deg)}',
      '.bf-group-name{flex:none}',
      '.bf-group-count{flex:none;min-width:18px;height:16px;padding:0 5px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 10%,transparent);color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));font:600 9.5px/16px var(--font-sans,-apple-system,sans-serif);text-align:center;box-sizing:border-box;font-variant-numeric:tabular-nums}',
      '.bf-group-aside{font-size:10px;font-weight:500;letter-spacing:0;text-transform:none;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',

      // ── branch rows ────────────────────────────────────────────────
      // Fixed columns, not flex: the counters and the date must line up down the
      // list, and a content-sized flex row cannot do that.
      // Every track is clamped: a long name, a wide counter and a long date all
      // truncate inside their own cell instead of pushing a neighbour out of the
      // panel. This is what keeps the row stable on any branch name.
      '.bf-item{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 30px 62px 76px 112px;align-items:center;column-gap:8px;height:34px;padding:0 8px;border-radius:7px;font-size:12px;box-sizing:border-box;transition:background .12s ease}',
      // The rail is drawn by a pseudo-element so it costs nothing when absent and
      // can animate its height in without shifting the row.
      '.bf-item::before{content:"";position:absolute;left:0;top:50%;width:2px;height:0;margin-top:0;border-radius:0 2px 2px 0;background:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));transition:height .18s cubic-bezier(.2,.8,.3,1),margin-top .18s cubic-bezier(.2,.8,.3,1)}',
      '.bf-item.is-current{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 5%,transparent)}',
      '.bf-item.is-current::before{height:18px;margin-top:-9px}',
      '.bf-item.is-current .name{color:var(--dsw-alias-label-primary);font-weight:600}',
      // Hover on a non-current row grows a neutral rail, so the same affordance
      // says "this is where you are" and "this is where you could go".
      '.bf-item:not(.is-current):hover::before{height:14px;margin-top:-7px;background:color-mix(in srgb,var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary)) 55%,transparent)}',
      '.bf-item>*{min-width:0}',
      // One track holds both actions, laid out as a flex row: an `auto` track per
      // button lets a single-button row stretch its control across the free space.
      '.bf-item .bf-actions{display:flex;align-items:center;justify-content:flex-end;gap:5px;min-width:0}',
      // The per-row update glyph: quiet until the row is hovered, so the list
      // stays a list and not a toolbar. It is the only control that appears on
      // hover, which is what keeps the action column from looking crowded.
      // A bordered chip rather than a bare glyph: the arrow alone disappeared into
      // the row. It now reads as a control you can press, tinted with the accent
      // colour because it is the only row action that changes repository state.
      '.bf-icon-btn.bf-row-update{width:20px;height:20px;font-size:12px;font-weight:600;border-radius:5px;background:none;color:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 62%,var(--dsw-alias-label-secondary));box-shadow:none;transition:color .18s ease,background .18s ease,box-shadow .18s ease,transform .18s cubic-bezier(.2,.8,.3,1)}',
      '.bf-icon-btn.bf-row-update:hover:not(:disabled){color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 10%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 22%,transparent);transform:translateY(1px)}',
      '.bf-icon-btn.bf-row-update:active:not(:disabled){transform:translateY(2px) scale(.94);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 18%,transparent)}',
      // While the host is fetching, the glyph pulses rather than spinning: a spin
      // at this size reads as noise, a slow opacity breath reads as "working".
      '.bf-icon-btn.bf-row-update.is-working{animation:bf-pulse 1.1s ease-in-out infinite}',
      '@keyframes bf-pulse{0%,100%{opacity:.35}50%{opacity:1}}',
      // The row itself eases its background so a hover does not snap.
      '.bf-item{transition:background .16s ease}',
      // A freshly updated row flashes its rail once, so the click has a visible
      // result even when the panel is scrolled away from the notice.
      '.bf-item.is-just-updated::before{height:18px;margin-top:-9px;background:var(--dsw-alias-state-success-primary);animation:bf-flash .9s ease-out}',
      '@keyframes bf-flash{0%{opacity:1}100%{opacity:.35}}',


      // A branch that is level with its remote has nothing to pull: keep the
      // glyph visible on hover but visibly inert.
      '.bf-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}',
      '.bf-item-head{min-width:0;display:flex;align-items:center;gap:8px}',
      '.bf-item .name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:500 11.5px/1.4 ui-monospace,SFMono-Regular,"Cascadia Mono",Menlo,monospace;letter-spacing:-.01em;color:var(--dsw-alias-label-secondary)}',
      '.bf-item .meta{width:100%;min-width:0;font-size:10.5px;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary));text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}',
      '.bf-item .track{width:100%;min-width:0;display:inline-flex;align-items:center;justify-content:flex-end;gap:4px;font:500 10.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden}',
      // 12 weekly bars: the branch's recent life, readable without parsing a date.
      // A single bar whose height and colour encode recency. A per-week histogram
      // was measured at 501 ms for 8 branches (one `git log` each) and grows
      // linearly, so this uses `committerdate`, which `for-each-ref` already
      // returns in the same call.
      '.bf-spark{display:flex;align-items:flex-end;justify-content:center;gap:2px;height:20px;flex:none;padding:0 1px}',
      '.bf-spark i{width:6px;min-height:4px;border-radius:2px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent)}',
      '.bf-spark i.warm{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 55%,transparent)}',
      '.bf-spark i.hot{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 85%,transparent)}',
      '.bf-item .track .up{color:var(--dsw-alias-state-success-primary)}',
      '.bf-item .track .down{color:var(--dsw-alias-label-secondary)}',
      // Past the threshold the drift is the thing to act on: the counter takes the
      // warning colour and a tinted pill, so it is visible while scanning.
      '.bf-item .track .down.is-stale{color:var(--dsw-alias-state-warn-primary);font-weight:600}',
      '.bf-item .track .flat{color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-item .track b{font-weight:600}',
      '.bf-tag{flex:none;font:500 9px/15px var(--font-sans,-apple-system,sans-serif);padding:0 5px;height:15px;border-radius:4px;box-shadow:0 0 0 1px var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));white-space:nowrap;text-transform:uppercase;letter-spacing:.05em;box-sizing:border-box}',
      '.bf-tag.env{box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-warn-primary) 34%,transparent);color:var(--dsw-alias-state-warn-primary)}',
      '.bf-tag.conflict{box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent)}',
      '.bf-toggle{height:22px;display:inline-flex;align-items:center;gap:4px;padding:0 9px;box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 22%,var(--dsw-alias-border-l1));border:none;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 5%,transparent);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500;font-family:inherit;cursor:pointer;white-space:nowrap}',
      '.bf-toggle:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 12%,transparent)}',

      // ── files ──────────────────────────────────────────────────────
      '.bf-files{max-height:170px;overflow:auto;border-radius:9px;padding:4px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--dsw-alias-bg-layer-2));box-shadow:0 0 0 1px var(--dsw-alias-border-l1)}',
      '.bf-file{display:flex;align-items:center;gap:8px;padding:4px 8px;border-radius:6px;font-size:12px;cursor:pointer;transition:background .12s ease}',
      '.bf-file:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}',
      '.bf-file.bf-file-active{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 9%,transparent)}',
      '.bf-file input[type=checkbox],.bf-file input[type=radio]{accent-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));cursor:pointer;margin:0;flex:none}',
      '.bf-file span.path{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:rtl;text-align:left;font:500 11.5px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-label-secondary)}',
      '.bf-files-conflict{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 5%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,transparent)}',

      // ── route ──────────────────────────────────────────────────────
      '.bf-route{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:nowrap}',
      '.bf-route-pill{min-width:0;max-width:min(48vw,360px);height:26px;padding:0 10px;border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-secondary);font:500 11px/26px ui-monospace,SFMono-Regular,Menlo,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-sizing:border-box;box-shadow:0 1px 2px color-mix(in srgb,#000 5%,transparent) inset,0 0 0 1px var(--dsw-alias-border-l1)}',
      '.bf-route-pill.is-target{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 10%,transparent);color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));font-weight:600;box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 22%,transparent)}',
      '.bf-route-arrow{flex:none;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary));font-size:11px;line-height:1}',

      // ── stacked field (message + its actions) ─────────────────────
      '.bf-field-block{display:flex;flex-direction:column;gap:6px;min-width:0}',
      // When there are no tracked changes the card contains one line of text and
      // the message block; padding should not make that look like an empty form.
      '.bf-card.is-empty{padding-top:12px;padding-bottom:12px;gap:8px}',
      '.bf-field-head{display:flex;align-items:center;gap:6px;min-width:0}',
      '.bf-field-head .bf-btn{height:24px;padding:0 9px 1px;font-size:11.5px;border-radius:6px}',
      // The AI glyph: the only mark in the panel that animates on hover. It
      // stays a quiet accent so the two model-backed buttons are identifiable
      // without competing with the primary action.
      '.bf-btn-ai{padding-left:9px}',
      '.bf-btn-ai .glyph{flex:none;display:inline-block;font-size:10px;line-height:1;color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));opacity:.8;transition:transform .34s cubic-bezier(.2,.8,.3,1),opacity .2s ease}',
      '.bf-btn-ai:hover:not(:disabled) .glyph{transform:scale(1.2) rotate(14deg);opacity:1}',
      '.bf-btn-ai:disabled .glyph{opacity:.4}',
      // In a list row the buttons are compact: a 30px control would set the row
      // height and make a 34px row impossible.
      '.bf-item .bf-btn{height:24px;padding:0 7px 1px;font-size:11px;border-radius:6px;flex:none;white-space:nowrap;max-width:48px;overflow:hidden;text-overflow:ellipsis}',
      '.bf-item .bf-btn.danger{height:24px;padding:0 7px 1px;font-size:11px;border-radius:6px;flex:none;white-space:nowrap;max-width:48px;overflow:hidden;text-overflow:ellipsis}',
      // ── merge route row: pills, then the target picker ────────────
      // The pills carry the two branch names the card is about; they get priority
      // over the selector, which can drop to its own line.
      '.bf-route-row{display:flex;align-items:center;gap:8px 10px;min-width:0;flex-wrap:wrap}',
      '.bf-route-row .bf-route{flex:0 1 auto;min-width:0;order:1}',
      '.bf-route-row .bf-spacer{order:2;min-width:0}',
      '.bf-route-row>.bf-hint{order:3}',
      '.bf-route-row .bf-select{order:4}',
      '.bf-route-row .bf-select{flex:0 1 auto;width:auto;min-width:120px;max-width:220px;height:28px;font-size:12px}',
      // ── misc ───────────────────────────────────────────────────────
      '.bf-steps{display:flex;flex-direction:column;gap:3px;font-size:11px;line-height:1.55;color:var(--dsw-alias-label-caption,var(--dsw-alias-label-tertiary))}',
      '.bf-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}',
      // A painted checkbox: the native control is the one piece of browser chrome
      // left in the panel, and it does not follow the theme radius or colours.
      // The real input stays in the DOM for keyboard and a11y, visually hidden.
      '.bf-check{position:relative;display:inline-flex;align-items:center;gap:8px;font-size:11.5px;color:var(--dsw-alias-label-secondary);cursor:pointer;user-select:none}',
      '.bf-check input{position:absolute;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none}',
      '.bf-check-box{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--dsw-alias-bg-layer-2));box-shadow:0 0 0 1px var(--dsw-alias-border-l2),0 1px 2px color-mix(in srgb,#000 6%,transparent) inset;color:transparent;font-size:10px;font-weight:700;line-height:1;transition:background .14s ease,box-shadow .14s ease,color .14s ease}',
      // checked state is expressed by the sibling selector, so no JS is involved
      '.bf-check input:checked+.bf-check-box{background:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 80%,#000),0 1px 2px color-mix(in srgb,#000 18%,transparent);color:var(--dsw-alias-bg-base)}',
      '.bf-check:hover .bf-check-box{box-shadow:0 0 0 1px var(--dsw-alias-border-l3),0 1px 2px color-mix(in srgb,#000 6%,transparent) inset}',
      '.bf-check:hover input:checked+.bf-check-box{box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 80%,#000),0 2px 6px color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 34%,transparent)}',
      '.bf-check input:focus-visible+.bf-check-box{outline:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 70%,transparent);outline-offset:2px}',
      '.bf-check input:disabled+.bf-check-box{opacity:.45}',
      '.bf-check input:disabled~.bf-check-text{opacity:.55;cursor:not-allowed}',
      '.bf-check-text{line-height:1.4}',
      // the busy spinner for the branch-refresh icon
      '.bf-card-title .bf-icon-btn{margin-left:2px}',
      '.bf-icon-btn.is-busy{color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));animation:bf-spin 1s linear infinite}',
      '@keyframes bf-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}',

      // ── responsive + motion ────────────────────────────────────────
      '@media (max-width:760px){.bf-hero{grid-template-columns:1fr;gap:12px}.bf-hero-figure{align-items:flex-start}.bf-strip{height:auto;padding:9px 22px;flex-wrap:wrap;gap:6px 0}.bf-strip .kv+.kv{margin-left:12px;padding-left:12px}}',
      '@media (prefers-reduced-motion:reduce){.bf-backdrop,.bf-panel,.bf-picker{animation:none}.bf-icon-btn,.bf-icon-btn.is-busy{animation:none}.bf-icon-btn:hover:not(:disabled){transform:none}.bf-row-update{transition:none;animation:none}.bf-icon-btn.bf-row-update:hover:not(:disabled),.bf-icon-btn.bf-row-update:active:not(:disabled){transform:none}.bf-item.is-just-updated::before{animation:none}.bf-notice{animation:none}.bf-btn,.bf-toggle,.bf-input,.bf-select,.bf-search,.bf-group-caret,.bf-chip,.bf-need{transition:none}.bf-btn:active:not(:disabled){transform:none}}',
    ].join('\n')

    // The composer row and the frame overlay use the light set; the panel pulls
    // in its own skin only while it is mounted, so a closed panel costs nothing.
    function Styles() {
      return h('style', { 'data-dsh-plugin': 'branch-flow' }, CHIP_STYLE)
    }

    function PanelStyles() {
      return h('style', { 'data-dsh-plugin': 'branch-flow' }, PANEL_STYLE)
    }
    //#endregion

    //#region api
    async function post(verb, payload) {
      let response
      try {
        response = await fetch('branch-flow/' + verb, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload || {}),
        })
      } catch (error) {
        return { ok: false, error: { code: 'transport', message: String(error) } }
      }
      let body
      try {
        body = await response.json()
      } catch {
        return { ok: false, error: { code: 'transport', message: 'bad response' } }
      }
      if (body && body.ok === true) return { ok: true, value: body.value }
      return { ok: false, error: (body && body.error) || { code: 'internal', message: 'request failed' } }
    }

    /**
     * Turn one host error into readable text.
     *
     * A generic translation alone hides the useful half: "合并失败" without the
     * git reason leaves the user with nothing to act on. When the host supplied a
     * detail message that adds information beyond the generic label, it is
     * appended rather than discarded.
     */
    function errorText(t, error) {
      if (!error) return t('error.internal')
      const key = 'error.' + error.code
      const copy = t(key)
      const detail = typeof error.message === 'string' ? error.message.trim() : ''
      if (copy === key) return detail || t('error.internal')
      if (detail === '' || detail === copy) return copy
      return copy + '：' + detail
    }

    /** The blocking paths a merge/switch refusal reported, if any. */
    function errorPaths(error) {
      return Array.isArray(error?.paths) ? error.paths.filter(path => typeof path === 'string' && path !== '') : []
    }

    /**
     * Refresh the bar on a bounded, visibility-aware cadence. A hidden tab and
     * an idle window cost nothing; the panel and focus events cover the rest.
     * @param {() => void} onChange - called when the page is visible on a tick.
     * @returns {() => void} the disposer.
     */
    function pollWhileVisible(onChange, intervalMs) {
      let timer = null
      const stop = function () {
        if (timer !== null) { clearInterval(timer); timer = null }
      }
      const start = function () {
        if (timer !== null) return
        timer = setInterval(function () {
          const visibility = typeof document === 'undefined' ? undefined : document.visibilityState
          if (visibility !== undefined && visibility !== 'visible') return
          onChange()
        }, intervalMs)
      }
      const onVisibility = function () {
        if (typeof document === 'undefined') return
        if (document.visibilityState === 'visible') { onChange(); start() }
        else stop()
      }
      start()
      if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', onVisibility)
      return function () {
        stop()
        if (typeof document !== 'undefined') document.removeEventListener?.('visibilitychange', onVisibility)
      }
    }
    //#endregion

    //#region view signature
    /**
     * A cheap fingerprint of the parts of a `view` snapshot the panel renders.
     * Two polls that produce the same string describe the same repository, so
     * the second one can be dropped instead of handed to `setView`.
     *
     * This exists because the remote half of the branch list is large in an
     * active repository (hundreds of entries) and every poll builds it afresh
     * from JSON. Replacing the state object forces React to diff every row,
     * which is wasted work when nothing changed — and it is exactly the case
     * that repeats on a 10s tick.
     *
     * @param {any} value - a `/branch-flow/view` payload.
     * @returns {string}
     */
    function viewSignature(value) {
      if (!value || typeof value !== 'object') return ''
      const parts = [
        value.root, value.branch, value.head, value.upstream, value.ahead, value.behind,
        value.dirtyFiles, value.untrackedFiles, value.conflicts,
        value.operation, value.operationInProgress, value.merging,
        value.baselineAvailable, value.remote,
      ]
      parts.push((value.files || []).map(function (file) {
        return (file.untracked ? '?' : '') + file.index + file.worktree + ':' + file.path
      }).join('\n'))
      parts.push((value.unresolvedPaths || []).join('\n'))
      parts.push((value.branches || []).map(function (item) {
        return item.name + ',' + item.head + ',' + item.updated + ',' + item.upstream
          + ',' + item.ahead + ',' + item.behind + ',' + (item.current ? '1' : '0')
      }).join('\n'))
      parts.push((value.remoteBranches || []).map(function (item) {
        return item.name + ',' + item.head + ',' + item.updated
      }).join('\n'))
      parts.push((value.baselineCandidates || []).join('\n'))
      return parts.join('\u0001')
    }
    //#endregion

    //#region requirement (per-conversation branch)

    /**
     * Where the chosen requirement branch for one conversation is stored.
     *
     * The choice describes an intention about this conversation, not a property
     * of the repository: two conversations on the same checkout routinely chase
     * two different branches. So the key carries both the workspace and the
     * session, and the value survives a page reload because losing it would mean
     * re-picking from a list of hundreds of branches.
     *
     * @param {string} path - the workspace root the chip resolved.
     * @param {string} sessionId - the conversation the chip is rendered for.
     * @returns {string} the localStorage key, or '' when either half is unknown.
     */
    function requirementKey(path, sessionId) {
      if (!path) return ''
      return 'dsh-branch-flow:requirement:' + path + ':' + (sessionId === undefined || sessionId === null ? '' : String(sessionId))
    }

    /** Read the stored requirement branch, or '' when none is set. */
    function readRequirement(key) {
      if (key === '') return ''
      try {
        const value = window.localStorage?.getItem(key)
        return typeof value === 'string' ? value : ''
      } catch {
        return ''
      }
    }

    /**
     * Persist (or clear) the requirement branch. Storage refusal is not an error
     * here: the choice still applies for the life of the page.
     * @param {string} key
     * @param {string} value - '' removes the entry.
     */
    function writeRequirement(key, value) {
      if (key === '') return
      try {
        if (value === '') window.localStorage?.removeItem(key)
        else window.localStorage?.setItem(key, value)
      } catch {
        // Private-mode refusal: the in-memory state is the fallback.
      }
    }

    /**
     * The one wire between the bar chip and the panel.
     *
     * The chip owns the stored value (it is the surface that shows it), but the
     * panel is where a branch gets created, and a branch created there is this
     * conversation's requirement branch. They are separate slot registrations
     * with no shared React tree, so the bar parks its setter here and the panel
     * calls it after a successful create; `null` means no bar is mounted.
     */
    const requirementBridge = { adopt: null }
    //#endregion

    //#region store
    const store = {
      state: {
        open: false, path: '', send: null,
        // The requirement picker lives in `shell.overlay`, a sibling slot with no
        // shared React tree. It needs the repository snapshot (to list branches)
        // and the conversation's current choice (to mark the active row), so the
        // bar publishes those two facts here and the overlay reads them.
        // The search query is NOT here: it belongs to the picker, and keeping it
        // local means a keystroke re-renders one small dialog instead of the
        // composer row.
        picking: false, view: null, pickRequirement: '',
      },
      listeners: new Set(),
      set(patch) {
        store.state = Object.assign({}, store.state, patch)
        store.listeners.forEach(function (listener) { listener() })
      },
      subscribe(listener) {
        store.listeners.add(listener)
        return function () { store.listeners.delete(listener) }
      },
    }

    /**
     * Subscribe to one slice of the store.
     *
     * The bar renders on every conversation and lives next to a poll, so it must
     * not re-render because the panel changed something it does not show. The
     * selector is held in a ref so a fresh closure per render does not resubscribe
     * or serve a stale value; `Object.is` on the result decides whether React is
     * asked to render at all.
     *
     * @param {(state: any) => any} select
     */
    function useStoreSelect(select) {
      const selectRef = useRef(select)
      selectRef.current = select
      const [value, setValue] = useState(function () { return selectRef.current(store.state) })
      useEffect(function () {
        const off = store.subscribe(function () {
          const next = selectRef.current(store.state)
          setValue(function (prev) { return Object.is(prev, next) ? prev : next })
        })
        return off
      }, [])
      return value
    }
    //#endregion

    //#region row signals
    /**
     * How much drift before a branch reads as "needs attention".
     *
     * The number is a judgement, not a rule from git: a branch 20 commits behind
     * is normal on an active repository, 60 is a merge waiting to happen. Kept
     * next to the meter so the two thresholds agree.
     */
    const STALE_BEHIND = 50

    /**
     * Whether a branch has anything to fast-forward to.
     *
     * True when the branch has an upstream and is behind it. A branch that is
     * level (behind === 0) is done; one with no upstream has no target. A diverged
     * branch stays true so the click still explains why it cannot be updated —
     * hiding the control would leave the staleness invisible.
     */
    function canUpdate(branch) {
      if (!branch || typeof branch !== 'object') return false
      if (!branch.upstream) return false
      return typeof branch.behind === 'number' && branch.behind > 0
    }

    /** The class for a behind-count, or '' when it is ordinary drift. */
    function behindTone(count) {
      return typeof count === 'number' && count >= STALE_BEHIND ? ' is-stale' : ''
    }
    //#endregion

    //#region recency meter
    /**
     * How recently a branch last moved, as a single bar.
     *
     * The bar height follows a curve rather than a linear day count: linear makes
     * everything older than a month identical, which is exactly the information a
     * long-lived branch list needs to show. Measured against a real repository so
     * the steps land where branches actually sit.
     *
     * @param {number} committedAt - seconds since the epoch, 0 when unknown.
     * @returns {{ heightPct: number, level: string, label: string } | null}
     */
    function recencyOf(committedAt) {
      if (!committedAt || committedAt <= 0) return null
      const days = Math.floor((Date.now() / 1000 - committedAt) / 86400)
      const steps = [
        [1, 1, 'hot'],
        [3, 0.85, 'hot'],
        [7, 0.68, 'warm'],
        [14, 0.5, 'warm'],
        [30, 0.33, ''],
        [90, 0.18, ''],
      ]
      const TRACK = 16
      for (const [limit, ratio, level] of steps) {
        if (days <= limit) return { px: Math.max(3, Math.round(ratio * TRACK)), level, label: days + 'd' }
      }
      return { px: 3, level: '', label: days + 'd' }
    }
    //#endregion

    //#region branch list for the picker
    /**
     * Turn a `view` snapshot into the picker's candidate rows, split the same way
     * the panel splits them: local branches first, remote-only ones second.
     *
     * The two groups answer different questions — a local branch is something you
     * can work on right now, a remote-only one is a colleague's branch you have
     * not created yet — so they are kept apart instead of merged into one list
     * with a tag. Within a group, order is what makes a 400-branch list usable:
     * the branch this conversation already points at, then the current branch,
     * then names that follow the naming convention (they are the ones a
     * requirement branch is supposed to look like), then recency.
     *
     * @param {any} view - a `/branch-flow/view` payload.
     * @param {{ requirement?: string, ruleOk?: (name: string) => boolean }} [options]
     * @returns {{ local: any[], remote: any[] }}
     */
    function pickerCandidates(view, options = {}) {
      if (!view) return { local: [], remote: [] }
      const requirement = options.requirement || ''
      const ruleOk = options.ruleOk || function () { return false }
      const rank = row => {
        if (requirement !== '' && row.name === requirement) return 0
        if (row.current) return 1
        if (ruleOk(row.name)) return 2
        return 3
      }
      // `Array.prototype.sort` is stable, so equal ranks keep the recency order
      // the host already sorted by (`for-each-ref --sort=-committerdate`).
      const order = rows => {
        rows.sort(function (a, b) { return rank(a) - rank(b) })
        return rows
      }
      const local = []
      const localNames = new Set()
      for (const item of view.branches || []) {
        if (localNames.has(item.name)) continue
        localNames.add(item.name)
        local.push({ name: item.name, current: item.current === true, updated: item.updated || '' })
      }
      const remote = []
      for (const item of view.remoteBranches || []) {
        // A remote-tracking ref that already has a local branch is the same
        // branch twice; the local row is the actionable one.
        if (localNames.has(item.name)) continue
        remote.push({ name: item.name, current: false, updated: item.updated || '' })
      }
      return { local: order(local), remote: order(remote) }
    }
    //#endregion

    //#region composer insertion
    const CONFLICT_PROMPT = [
      '合并 {source} 到 {target} 时产生冲突，请按以下步骤处理：',
      '1. 读取下面这些文件里的冲突标记（<<<<<<< / ======= / >>>>>>>），理解两边的意图后合并成一份正确代码；',
      '2. 删除所有冲突标记，不要保留任何一侧的整段代码；',
      '3. 改完后只告诉我每个文件最终保留了哪些逻辑，不要自行 commit、push 或切换分支。',
      '',
      '冲突文件：',
      '{files}',
    ].join('\n')

    function buildConflictPrompt(source, target, files) {
      return CONFLICT_PROMPT
        .replace('{source}', source)
        .replace('{target}', target)
        .replace('{files}', files.map(function (file) { return '- ' + file }).join('\n'))
    }

    /** Insert text into the composer draft; returns whether it landed. */
    function insertIntoComposer(actions, text) {
      if (!actions) return false
      try {
        if (typeof actions.insertText === 'function' && typeof actions.captureInsertion === 'function') {
          return actions.insertText(text, actions.captureInsertion()) === true
        }
        if (typeof actions.setDraft === 'function') {
          actions.setDraft(text)
          return true
        }
      } catch {
        return false
      }
      return false
    }
    //#endregion

    //#region bar
    function BranchBar(props) {
      const t = props.t || makeT(zh)
      const sessionId = props.sessionId
      const cwd = props.useSessions(function (state) {
        if (sessionId === undefined) return undefined
        const sessions = state || {}
        const row = sessions.byId ? sessions.byId[sessionId] : undefined
        return row ? row.cwd : undefined
      })
      const [view, setView] = useState(undefined)
      const [error, setError] = useState(null)
      // Only the panel's open flag: publishing picker rows into the store must
      // not re-render the chip row, which is the component doing the publishing.
      const open = useStoreSelect(function (state) { return state.open })
      // The chip is present on every conversation, so its poll is the most
      // frequent thing this plugin does. Two guards keep it cheap: one read in
      // flight at a time, and no state replacement when the answer is unchanged
      // (a new object identity would re-render the chip and every sibling).
      const inFlight = useRef(false)
      const viewKey = useRef('')
      const refresh = useCallback(function () {
        if (!cwd) { setView(null); return }
        if (inFlight.current) return undefined
        let live = true
        inFlight.current = true
        post('view', { path: cwd }).then(function (result) {
          inFlight.current = false
          if (!live) return
          if (result.ok) {
            const key = viewSignature(result.value)
            if (key === viewKey.current) return
            viewKey.current = key
            setView(result.value)
            setError(null)
          } else { setView(null); setError(result.error) }
        }, function () {
          inFlight.current = false
        })
        return function () { live = false }
      }, [cwd])

      useEffect(function () {
        // A new workspace means the stored signature describes another
        // repository, so it must not suppress the first read for this one.
        viewKey.current = ''
        inFlight.current = false
        if (!cwd) { setView(null); return undefined }
        return refresh()
      }, [cwd, refresh])

      useEffect(function () {
        if (!cwd) return undefined
        // The bar refreshes on focus and on a 30s visible-tab tick: each tick
        // spawns several git processes, so a hidden tab must cost nothing.
        const stopPolling = pollWhileVisible(function () { refresh() }, 30_000)
        const onFocus = function () { refresh() }
        window.addEventListener('focus', onFocus)
        return function () {
          stopPolling()
          window.removeEventListener('focus', onFocus)
        }
      }, [cwd, refresh])

      // Re-read after the panel closes: it may have moved HEAD.
      useEffect(function () {
        if (!open) refresh()
      }, [open, refresh])

      const actions = props.inputActions
      const send = useCallback(function (text) {
        return insertIntoComposer(actions, text)
      }, [actions])

      const openPanel = function () {
        // The panel is a modal; leaving the picker behind it would stack two
        // overlays and two backdrops.
        store.set({ open: true, picking: false, path: cwd, send: send })
      }

      // ── requirement branch (this conversation's target) ──────────────
      // Set by the create-branch form, or picked from the existing branches.
      // It is an intention, not a git fact: nothing here checks the branch out.
      const reqKey = requirementKey(cwd, sessionId)
      const [requirement, setRequirement] = useState('')
      // The key is the identity of the stored slot; a new conversation or a new
      // workspace must reload rather than keep showing the previous choice.
      const reqKeyRef = useRef('')
      useEffect(function () {
        if (reqKeyRef.current === reqKey) return
        reqKeyRef.current = reqKey
        setRequirement(readRequirement(reqKey))
      }, [reqKey])

      const adoptRequirement = useCallback(function (name) {
        const next = typeof name === 'string' ? name : ''
        setRequirement(next)
        writeRequirement(reqKey, next)
      }, [reqKey])

      // The panel creates branches too, and a branch created there is this
      // conversation's requirement branch by definition. The two components do
      // not share a React tree, so the bar publishes its setter here and the
      // panel calls it after a successful create.
      useEffect(function () {
        requirementBridge.adopt = adoptRequirement
        return function () {
          if (requirementBridge.adopt === adoptRequirement) requirementBridge.adopt = null
        }
      }, [adoptRequirement])

      // The picker is a separate registration in `shell.overlay`: the composer
      // is a docked, transformed container, so a `position:fixed` child of it
      // would be positioned against the dock instead of the viewport. It needs
      // the snapshot and the current choice; both are published below, and only
      // these flags are selected here so publishing does not re-render the row.
      const picking = useStoreSelect(function (state) { return state.picking })

      // Publish the snapshot and the current choice while the picker is open.
      // The snapshot is the same object identity the poll produced, so a poll
      // that changed nothing (the signature guard upstream already dropped it)
      // cannot cause a publish at all.
      const pickSnapshot = picking ? view : null
      useEffect(function () {
        store.set({ view: pickSnapshot, pickRequirement: requirement })
      }, [pickSnapshot, requirement])

      // Opening the picker re-reads the repository first: the 30 s tick may be
      // up to half a minute stale, and the branch someone is looking for is
      // often the one a colleague pushed a moment ago.
      useEffect(function () {
        if (!picking) return undefined
        refresh()
        return undefined
      }, [picking, refresh])

      if (!cwd) return null
      if (view === undefined) return null
      if (view === null) {
        if (error && error.code === 'workspace-unknown') return null
        return null
      }

      const dirty = view.dirtyFiles + view.untrackedFiles
      const requirementShown = requirement !== ''

      const needChip = h('button', {
        type: 'button',
        className: 'bf-need' + (requirementShown ? ' is-set' : ''),
        'data-dsh-plugin': 'branch-flow',
        'data-dsh-part': 'requirement',
        onClick: function () {
          store.set({ picking: !picking })
        },
        title: requirementShown
          ? t('need.chipCurrent', { branch: requirement })
          : t('need.chipUnset'),
        'aria-label': requirementShown
          ? t('need.chipCurrent', { branch: requirement })
          : t('need.chipUnset'),
        'aria-expanded': picking ? 'true' : 'false',
      },
        h('span', { className: 'bf-need-dot' }),
        // The label is a placeholder, not a caption: it only explains the chip
        // while the chip is empty. Once a branch is chosen the pill carries the
        // name alone, which is what makes the row read as two branch chips.
        requirementShown
          ? h('span', { className: 'bf-need-name' }, requirement)
          : h('span', { className: 'bf-need-label' }, t('need.label')),
      )

      // Two chips, one row: the requirement (intention) then the branch (fact).
      return h(React.Fragment, null,
        h(Styles),
        needChip,
        h('button', {
          type: 'button',
          className: 'bf-chip',
          'data-dsh-plugin': 'branch-flow',
          'data-dsh-part': 'chip',
          onClick: openPanel,
          title: t('bar.open') + ' · ' + (view.detached ? t('bar.detached') : view.branch),
          'aria-label': t('bar.open'),
        },
          h('span', {
            className: 'bf-chip-dot'
              + (view.conflicts > 0 ? ' is-error' : dirty > 0 ? ' is-warn' : ''),
          }),
          h('span', { className: 'bf-chip-name' }, view.detached ? t('bar.detached') : view.branch),
          view.conflicts > 0
            ? h('span', { className: 'bf-chip-badge is-error' }, t('bar.conflict', { count: view.conflicts }))
            : dirty > 0
              ? h('span', { className: 'bf-chip-badge' }, dirty)
              : null,
          view.ahead > 0 ? h('span', { className: 'bf-chip-track' }, '↑' + view.ahead) : null,
          view.behind > 0 ? h('span', { className: 'bf-chip-track' }, '↓' + view.behind) : null,
        ),
      )
    }
    //#endregion

    //#region requirement picker (frame overlay)
    /**
     * The requirement picker, mounted in `shell.overlay`.
     *
     * It is its own registration rather than a child of the chip because the
     * composer is a docked container that establishes a containing block: a
     * `position:fixed` descendant would be centred on the dock, not the window.
     * The rows arrive through the store, produced by the chip that owns the
     * `view`; the choice goes back through `requirementBridge` because the
     * stored value belongs to the chip.
     */
    function RequirementPicker(props) {
      const t = props.t || makeT(zh)
      const open = useStoreSelect(function (state) { return state.picking })
      const view = useStoreSelect(function (state) { return state.view })
      const requirement = useStoreSelect(function (state) { return state.pickRequirement })
      // The search query is local to the dialog: a keystroke re-renders this
      // component and nothing else, and the list is derived from the same
      // snapshot without another read.
      const [query, setQuery] = useState('')
      // Same collapse defaults as the panel: local branches are what you work
      // on, so they start open; the remote group is usually the long one and
      // starts collapsed.
      const [showLocal, setShowLocal] = useState(true)
      const [showRemote, setShowRemote] = useState(false)

      useEffect(function () {
        if (!open) return undefined
        const onKey = function (event) {
          if (event.key === 'Escape') store.set({ picking: false })
        }
        window.addEventListener('keydown', onKey)
        return function () { window.removeEventListener('keydown', onKey) }
      }, [open])

      // A fresh open starts from an empty search box; reopening is a new intent.
      useEffect(function () {
        if (open) setQuery('')
      }, [open])

      // Candidates are derived only while the dialog is on screen, and only when
      // the query or the snapshot actually differs. It sits above the early
      // return so every hook runs on every render.
      const needle = query.trim().toLowerCase()
      const groups = useMemo(function () {
        if (!open) return { local: [], remote: [] }
        const split = pickerCandidates(view, {
          requirement: requirement,
          ruleOk: function (name) { return validateBranchName(name, { allowEnvBranches: true }).ok },
        })
        if (needle === '') return split
        const match = row => row.name.toLowerCase().includes(needle)
        return { local: split.local.filter(match), remote: split.remote.filter(match) }
      }, [open, view, requirement, needle])
      const empty = groups.local.length === 0 && groups.remote.length === 0

      if (!open) return null

      const close = function () { store.set({ picking: false }) }
      const choose = function (name) {
        if (requirementBridge.adopt !== null) requirementBridge.adopt(name)
        store.set({ picking: false })
      }

      /** One branch row; `remoteOnly` only decides which tag it earns. */
      const rowNode = function (row, remoteOnly) {
        return h('button', {
          key: (remoteOnly ? 'r:' : 'l:') + row.name,
          type: 'button',
          className: 'bf-picker-item' + (row.name === requirement ? ' is-active' : ''),
          onClick: function () { choose(row.name) },
          title: row.name,
        },
          h('span', { className: 'name' }, row.name),
          row.current ? h('span', { className: 'bf-tag' }, t('panel.branch.current')) : null,
          remoteOnly ? h('span', { className: 'bf-tag' }, t('need.remoteOnly')) : null,
          h('span', { className: 'meta' }, row.updated),
        )
      }

      return h(React.Fragment, null,
        h(Styles),
        h('div', {
          className: 'bf-backdrop',
          'data-dsh-plugin': 'branch-flow',
          onClick: close,
        }),
        h('div', {
          className: 'bf-picker',
          role: 'dialog',
          'aria-label': t('need.pickTitle'),
          'data-dsh-plugin': 'branch-flow',
          'data-dsh-part': 'picker',
        },
          h('div', { className: 'bf-picker-head' },
            h('span', { className: 'bf-picker-title' }, t('need.pickTitle')),
            h('span', { className: 'bf-spacer' }),
            requirement !== ''
              ? h('button', {
                  type: 'button',
                  className: 'bf-btn',
                  onClick: function () { choose('') },
                }, t('need.clear'))
              : null,
            h('button', {
              type: 'button',
              className: 'bf-btn',
              onClick: close,
            }, t('need.cancel')),
          ),
          h('div', { className: 'bf-picker-body' },
            h('div', { className: 'bf-search' },
              h('span', { className: 'bf-search-glyph' }, '⌕'),
              h('input', {
                className: 'bf-search-input',
                value: query,
                placeholder: t('need.search'),
                onChange: function (event) { setQuery(event.target.value) },
                spellCheck: false,
                'aria-label': t('need.search'),
              }),
              query !== ''
                ? h('button', {
                    type: 'button',
                    className: 'bf-search-clear',
                    onClick: function () { setQuery('') },
                    title: t('panel.branch.searchClear'),
                    'aria-label': t('panel.branch.searchClear'),
                  }, '✕')
                : null,
            ),
            // Two groups, exactly like the panel's own branch list: local
            // branches are the ones you can work on now, remote-only ones are a
            // colleague's branches you have not created locally yet. Collapsed
            // group still shows its count, so a search hit inside it is visible.
            h('div', { className: 'bf-picker-list' }, empty
              ? h('div', { className: 'bf-hint' }, query !== '' ? t('panel.branch.noMatch') : t('panel.branch.empty'))
              : [
                  h('div', { key: 'local', className: 'bf-group' },
                    h('button', {
                      type: 'button',
                      className: 'bf-group-head',
                      onClick: function () { setShowLocal(function (value) { return !value }) },
                      'aria-expanded': showLocal ? 'true' : 'false',
                    },
                      h('span', { className: 'bf-group-caret' + (showLocal ? ' is-open' : '') }, '▸'),
                      h('span', { className: 'bf-group-name' }, t('panel.branch.groupLocal')),
                      h('span', { className: 'bf-group-count' }, groups.local.length),
                    ),
                    showLocal
                      ? h('div', { className: 'bf-list' }, groups.local.length === 0
                          ? h('div', { className: 'bf-hint' }, t('panel.branch.empty'))
                          : groups.local.map(row => rowNode(row, false)))
                      : null,
                  ),
                  h('div', { key: 'remote', className: 'bf-group' },
                    h('button', {
                      type: 'button',
                      className: 'bf-group-head',
                      onClick: function () { setShowRemote(function (value) { return !value }) },
                      'aria-expanded': showRemote ? 'true' : 'false',
                    },
                      h('span', { className: 'bf-group-caret' + (showRemote ? ' is-open' : '') }, '▸'),
                      h('span', { className: 'bf-group-name' }, t('panel.branch.groupRemote')),
                      h('span', { className: 'bf-group-count' }, groups.remote.length),
                    ),
                    showRemote
                      ? h('div', { className: 'bf-list' }, groups.remote.length === 0
                          ? h('div', { className: 'bf-hint' }, t('panel.branch.remoteEmpty'))
                          : groups.remote.map(row => rowNode(row, true)))
                      : null,
                  ),
                ]),
          ),
          h('div', { className: 'bf-picker-foot' },
            h('span', { className: 'bf-hint' }, t('need.footnote')),
          ),
        ),
      )
    }
    //#endregion

    //#region panel
    function BranchPanel(props) {
      const t = props.t || makeT(zh)
      // The translate function is re-created by the locale seat; keeping it in
      // a ref keeps every callback below referentially stable, so the data
      // effects do not re-run (and re-fetch) on every render.
      const tRef = useRef(t)
      tRef.current = t
      // Selected fields only: the picker publishes its snapshot through the same
      // store, and the panel must not re-render because of it.
      const open = useStoreSelect(function (state) { return state.open })
      const path = useStoreSelect(function (state) { return state.path })
      const send = useStoreSelect(function (state) { return state.send })

      const [view, setView] = useState(null)
      const [loading, setLoading] = useState(false)
      const [busy, setBusy] = useState('')
      const [notice, setNotice] = useState(null)
      const [steps, setSteps] = useState([])
      const [selected, setSelected] = useState(null)
      const [message, setMessage] = useState('')
      const [messageTouched, setMessageTouched] = useState(false)
      const [aiBusy, setAiBusy] = useState(false)
      const [newPrefix, setNewPrefix] = useState('feature')
      const [newName, setNewName] = useState('')
      const [newDescription, setNewDescription] = useState('')
      const [nameBusy, setNameBusy] = useState(false)
      const [pushOnCreate, setPushOnCreate] = useState(true)
      const [createdBranch, setCreatedBranch] = useState('')
      const [showUntracked, setShowUntracked] = useState(false)
      const [showLocal, setShowLocal] = useState(true)
      // The remote list is usually the long one (hundreds of branches in an
      // active repository), so it starts collapsed and expands on demand.
      const [showRemote, setShowRemote] = useState(false)
      const [branchQuery, setBranchQuery] = useState('')
      const [mergeTarget, setMergeTarget] = useState('develop')
      const [baselineOverride, setBaselineOverride] = useState('')
      const [baselineQuery, setBaselineQuery] = useState('')
      const [conflict, setConflict] = useState(null)

      // A repository that lacks production6 keeps its chosen baseline across
      // panel openings: the convention is a default, not a hard requirement.
      useEffect(function () {
        if (!path) return
        try {
          const stored = window.localStorage?.getItem('dsh-branch-flow:baseline:' + path)
          if (typeof stored === 'string' && stored !== '') setBaselineOverride(stored)
        } catch {
          // Private-mode storage refusal: the picker still works per session.
        }
      }, [path])
      const requestSeq = useRef(0)
      // One poll in flight at a time. `requestSeq` only decides which response to
      // apply; without this guard a slow read (a cold checkout, a network drive,
      // a repository with hundreds of branches) lets every tick start another
      // POST, so requests pile up and each one spawns git processes in the host.
      const inFlight = useRef(false)
      // The last applied snapshot's signature. A poll that returns the same
      // repository state must not replace `view`: a fresh object identity
      // re-renders every branch row, and with hundreds of remote branches that
      // is the difference between an idle panel and a visible stall.
      const viewKey = useRef('')

      const refresh = useCallback(function () {
        if (!path) return Promise.resolve(null)
        const seq = requestSeq.current + 1
        requestSeq.current = seq
        inFlight.current = true
        setLoading(true)
        return post('view', { path: path }).then(function (result) {
          if (requestSeq.current === seq) inFlight.current = false
          if (requestSeq.current !== seq) return null
          setLoading(false)
          if (result.ok) {
            const key = viewSignature(result.value)
            if (key === viewKey.current) return result.value
            viewKey.current = key
            setView(result.value)
            return result.value
          }
          setNotice({ kind: 'err', text: errorText(tRef.current, result.error) })
          return null
        }, function () {
          if (requestSeq.current === seq) inFlight.current = false
          if (requestSeq.current !== seq) return null
          setLoading(false)
          return null
        })
      }, [path])

      // Only the poll defers to a read already in flight. An explicit read after
      // a mutation must always go through, or the panel would keep showing the
      // state from before the action it just performed.
      const pollRefresh = useCallback(function () {
        if (inFlight.current) return Promise.resolve(null)
        return refresh()
      }, [refresh])

      useEffect(function () {
        if (!open) {
          setView(null)
          setNotice(null)
          setSteps([])
          setConflict(null)
          // The signature belongs to the snapshot being displayed. Clearing the
          // view without clearing it would make a reopen skip `setView` — the
          // state is identical, so the panel would stay empty.
          viewKey.current = ''
          return
        }
        setNotice(null)
        setSteps([])
        setMessageTouched(false)
        refresh().then(function (value) {
          if (value === null) return
          setSelected(new Set(value.files.map(function (file) { return file.path })))
          setMessage('')
          setMergeTarget(value.targetBranch || 'develop')
          // Reopening the panel after a conflict must NOT lose the "finish the
          // merge" entry point. The host reports whether a merge is still open
          // (MERGE_HEAD), which survives the model staging the resolved files —
          // so restore the conflict card from that fact, not from local state.
          if (value.operationInProgress === true && value.operation === 'merge') {
            setConflict({
              source: value.upstream ? value.upstream.replace(/^[^/]+\//, '') : value.branch,
              target: value.branch,
              files: Array.isArray(value.unresolvedPaths) ? value.unresolvedPaths : [],
              resumed: true,
            })
          }
        })
      }, [open, refresh])

      // Keep the merge target valid while the branch list settles: the chosen
      // target must still exist and must not be the source branch.
      useEffect(function () {

        if (view === null) return
        const names = view.branches.map(function (item) { return item.name })
        if (names.indexOf(mergeTarget) === -1 || mergeTarget === view.branch) {
          setMergeTarget(view.targetBranch || 'develop')
        }
      }, [view, mergeTarget])

      // The row that is being fast-forwarded, and the row that just finished.
      // Two separate values on purpose: the pulse belongs to the wait, the flash
      // to the result, and one must not overwrite the other.
      const [updatingBranch, setUpdatingBranch] = useState('')
      const [updatedBranch, setUpdatedBranch] = useState('')
      // Handle for the "just updated" flash, cleared on unmount so a closed panel
      // cannot receive a late setState.
      const flashTimer = useRef(0)
      useEffect(function () {
        return function () { if (flashTimer.current) window.clearTimeout(flashTimer.current) }
      }, [])

      // While the panel is open, re-read the repository on a short visible-tab
      // tick so an external commit or switch shows up; a running job owns the
      // screen and suppresses the tick instead of racing it.
      useEffect(function () {
        if (!open || !path) return undefined
        return pollWhileVisible(function () {
          if (busy !== '') return
          pollRefresh().then(function () {})
        }, 10_000)
      }, [open, path, busy, pollRefresh])

      useEffect(function () {
        if (!open) return undefined
        const onKey = function (event) {
          if (event.key === 'Escape') store.set({ open: false })
        }
        window.addEventListener('keydown', onKey)
        return function () { window.removeEventListener('keydown', onKey) }
      }, [open])

      // The commit list shows files git already tracks (modified/added/deleted/
      // renamed). Untracked files are hidden by default because a workspace
      // routinely carries scratch files, caches and build output; the toggle
      // brings them back for the cases where a new file really is the change.
      const allFiles = view ? view.files : []
      const files = showUntracked ? allFiles : allFiles.filter(function (file) { return !file.untracked })
      const hiddenUntracked = allFiles.length - files.length
      const chosen = selected === null ? [] : files.filter(function (file) { return selected.has(file.path) })
      const chosenPaths = chosen.map(function (file) { return file.path })

      const autoMessage = useMemo(function () {
        if (!view) return ''
        if (files.length === 0) return ''
        const paths = chosenPaths.length > 0 ? chosenPaths : files.map(function (file) { return file.path })
        return composeMessage(view, paths, files)
      }, [view, files, chosenPaths.join('\u0000')])

      // A touched field is authoritative even when empty: clearing it disables
      // commit instead of silently falling back to the composed draft.
      const effectiveMessage = messageTouched ? message : (message !== '' ? message : autoMessage)
      const validation = useMemo(function () {
        if (effectiveMessage === '') return null
        return normalizeCommitMessage(effectiveMessage, {
          type: view ? deriveType(view.branch) : 'feat',
          scope: deriveScope(chosenPaths.length > 0 ? chosenPaths : files.map(function (file) { return file.path })),
        })
      }, [effectiveMessage, view, chosenPaths.join('\u0000')])

      // Every hook above this line and none below it: an early return before a
      // hook changes the hook count between renders, which React rejects (the
      // panel then unmounts and the dock entry goes inactive).
      const baselineCandidates = view ? (view.baselineCandidates || []) : []
      const filteredBaselines = useMemo(function () {
        const needle = baselineQuery.trim().toLowerCase()
        if (needle === '') return baselineCandidates
        return baselineCandidates.filter(function (name) { return name.toLowerCase().includes(needle) })
      }, [baselineCandidates.join('\u0000'), baselineQuery])

      // The branch search filters both groups at once. A query is matched as a
      // case-insensitive substring, and each group keeps its own filtered count
      // so a match in the collapsed group is still visible.
      const localBranches = view ? (view.branches || []) : []
      const remoteBranches = view ? (view.remoteBranches || []) : []
      const searchBranches = function (items) {
        const needle = branchQuery.trim().toLowerCase()
        if (needle === '') return items
        return items.filter(function (item) { return item.name.toLowerCase().includes(needle) })
      }
      const filteredLocal = searchBranches(localBranches)
      const filteredRemote = searchBranches(remoteBranches)

      if (!open) return null

      const run = function (label, job) {
        setBusy(label)
        setNotice(null)
        setSteps([])
        return job().finally(function () { setBusy('') })
      }

      const report = function (kind, text) {
        setNotice({ kind: kind, text: text })
      }

      const doCommit = function () {
        if (validation === null || !validation.ok) {
          report('err', t('panel.oneClick.needMessage'))
          return Promise.resolve(null)
        }
        return run(t('panel.job.commit'), function () {
          const all = selected === null || chosen.length === files.length
          return post('commit', {
            path: path,
            message: validation.message,
            all: all,
            paths: chosenPaths,
            // Untracked files enter the commit only when the user expanded the
            // list and left them checked; the default path stages tracked edits.
            includeUntracked: showUntracked,
          }).then(function (result) {
            if (!result.ok) { report('err', errorText(t, result.error)); return null }
            report('ok', t('ok.commit', { commit: result.value.commit }) + ' · ' + result.value.subject)
            setMessage('')
            setMessageTouched(false)
            return result.value
          })
        }).then(function (value) {
          return refresh().then(function () { return value })
        })
      }

      const doPush = function () {
        const branch = view ? view.branch : ''
        if (!branch) { report('err', t('panel.stageDetached')); return Promise.resolve(null) }
        return run(t('panel.job.push'), function () {
          return post('push', {
            path: path,
            branch: branch,
            setUpstream: !view || view.upstream === '',
          }).then(function (result) {
            if (!result.ok) { report('err', errorText(t, result.error)); return null }
            report('ok', t('ok.push', { branch: branch }))
            return result.value
          })
        }).then(function (value) {
          return refresh().then(function () { return value })
        })
      }

      const doMerge = function (source) {
        const wanted = mergeTarget
        return run(t('panel.job.merge'), function () {
          return post('merge', { path: path, source: source, target: wanted, push: true, fetch: true }).then(function (result) {
            if (!result.ok) {
              // A transport/route rejection still may carry blocking paths.
              const paths = errorPaths(result.error)
              if (paths.length > 0) {
                setConflict({ source: source, target: wanted, files: paths })
              }
              report('err', errorText(t, result.error))
              return null
            }
            const value = result.value
            setSteps(value.steps || [])
            if (value.ok === true) {
              report('ok', t('ok.merge', { target: value.target }) + (value.restored ? t('ok.mergeBack', { branch: source }) : ''))
              setConflict(null)
              return value
            }
            if (value.stage === 'conflict') {
              const files = value.conflicts || []
              setConflict({ source: value.source, target: value.target, files: files })
              // State the outcome plainly, then let the card list the files.
              report('err', t('panel.conflict.message', { source: value.source, target: value.target, count: files.length }))
              return null
            }
            // A non-conflict failure keeps its git detail (merge refused, push
            // rejected, dirty tree) so the notice is actionable rather than a
            // bare "合并失败".
            report('err', value.message || t('error.merge-failed'))
            return null
          })
        }).then(function (value) {
          return refresh().then(function () { return value })
        })
      }

      const doOneClick = function () {
        const branch = view ? view.branch : ''
        const wanted = mergeTarget
        return run(t('panel.job.oneClick'), function () {
          const all = selected === null || chosen.length === files.length
          // A clean worktree skips the commit instead of failing on an empty
          // message: the flow is "commit if there is anything to commit".
          const commitStep = files.length === 0
            ? Promise.resolve({ ok: true, skipped: true })
            : post('commit', {
                path: path,
                message: validation ? validation.message : autoMessage,
                all: all,
                paths: chosenPaths,
                // Never sweep untracked files into a one-click commit unless the
                // user explicitly expanded the list; scratch notes and caches
                // must not ride along with a merge.
                includeUntracked: showUntracked,
              })
          return commitStep.then(function (commitResult) {
            if (commitResult.skipped === true) {
              setSteps(function (previous) { return previous.concat(['commit 跳过（工作区干净）']) })
              return { ok: true }
            }
            if (!commitResult.ok && commitResult.error.code !== 'nothing-to-commit') {
              report('err', errorText(t, commitResult.error))
              return null
            }
            setSteps(function (previous) {
              return previous.concat([commitResult.ok ? 'commit ' + commitResult.value.commit : 'commit 跳过（无改动）'])
            })
            if (commitResult.ok) report('ok', t('ok.commit', { commit: commitResult.value.commit }))
            return post('push', { path: path, branch: branch, setUpstream: !view || view.upstream === '' })
          }).then(function (pushResult) {
            if (pushResult === null) return null
            if (!pushResult.ok) { report('err', errorText(t, pushResult.error)); return null }
            setSteps(function (previous) { return previous.concat(['push ' + branch]) })
            return post('merge', { path: path, source: branch, target: wanted, push: true, fetch: true })
          }).then(function (mergeResult) {
            if (mergeResult === null) return null
            if (!mergeResult.ok) {
              const paths = errorPaths(mergeResult.error)
              if (paths.length > 0) setConflict({ source: branch, target: wanted, files: paths })
              report('err', errorText(t, mergeResult.error))
              return null
            }
            const value = mergeResult.value
            setSteps(value.steps || [])
            if (value.ok === true) {
              report('ok', t('ok.merge', { target: value.target }) + (value.restored ? t('ok.mergeBack', { branch: branch }) : ''))
              setConflict(null)
              return value
            }
            if (value.stage === 'conflict') {
              const files = value.conflicts || []
              setConflict({ source: value.source, target: value.target, files: files })
              // Commit and push already happened, so say what did land and what
              // is blocked: a bare "合并失败" would hide both.
              report('err', t('panel.conflict.message', { source: value.source, target: value.target, count: files.length }))
              return null
            }
            // A non-conflict failure keeps its git detail (merge refused, push
            // rejected, dirty tree) so the notice is actionable rather than a
            // bare "合并失败".
            report('err', value.message || t('error.merge-failed'))
            return null
          })
        }).then(function (value) {
          return refresh().then(function () { return value })
        })
      }

      /**
       * Ask the model for a branch name from the plain-language description.
       *
       * The suggestion fills the two editable fields (prefix + description) so the
       * user still confirms the exact name before anything is created — the model
       * proposes, the user decides.
       */
      const doSuggestName = function () {
        const description = newDescription.trim()
        if (description === '') return
        setNameBusy(true)
        setNotice(null)
        post('suggest-branch-name', {
          description: description,
          prefix: newPrefix,
        }).then(function (result) {
          setNameBusy(false)
          if (!result.ok) { report('err', errorText(t, result.error)); return }
          const value = result.value
          if (!value.ok) {
            report('warn', (value.error || t('error.internal')) + (value.raw ? ' · ' + t('panel.create.aiRaw', { raw: value.raw }) : ''))
            return
          }
          const parts = String(value.branch).split('/')
          if (parts.length === 2 && PREFIXES.indexOf(parts[0]) !== -1) {
            setNewPrefix(parts[0])
            setNewName(parts[1])
          } else {
            setNewName(String(value.branch))
          }
          setCreatedBranch('')
          const repaired = (value.issues || []).some(function (item) { return item.code === 'prefix-repaired' })
          report(repaired ? 'warn' : 'ok', t('panel.create.aiSuggested', { branch: value.branch })
            + (repaired ? ' · ' + t('panel.create.aiRepaired') : ''))
        })
      }

      const doAi = function () {
        setAiBusy(true)
        setNotice(null)
        post('draft-message', {
          path: path,
          subject: effectiveMessage,
        }).then(function (result) {
          setAiBusy(false)
          if (!result.ok) { report('err', errorText(t, result.error)); return }
          const value = result.value
          if (!value.ok) {
            report('warn', value.error || t('error.internal'))
            return
          }
          setMessage(value.message)
          setMessageTouched(true)
          const fixable = (value.issues || []).filter(function (item) { return item.level === 'warn' })
          report(fixable.length > 0 ? 'warn' : 'ok', value.message + (fixable.length > 0 ? ' · ' + t('panel.message.fixable') : ' · ' + t('panel.message.valid')))
        })
      }

      const doFetch = function () {
        return run(t('panel.job.fetch'), function () {
          return post('fetch', { path: path }).then(function (result) {
            if (!result.ok) { report('err', errorText(t, result.error)); return null }
            const value = result.value
            // fetch moves remote-tracking refs only; say what the distance is
            // now, otherwise an unchanged screen reads as "the button did nothing".
            if (value.behind > 0) {
              report('warn', t('ok.fetchBehind', { behind: value.behind, ahead: value.ahead, branch: value.branch }))
            } else {
              report('ok', t('ok.fetch') + ' · ' + t('ok.fetchUpToDate', { branch: value.branch }))
            }
            return value
          })
        }).then(function (value) { return refresh().then(function () { return value }) })
      }

      const doPull = function () {
        return run(t('panel.job.pull'), function () {
          return post('pull', { path: path }).then(function (result) {
            if (!result.ok) { report('err', errorText(t, result.error)); return null }
            const value = result.value
            report('ok', value.fastForwarded
              ? t('ok.pullFastForward', { branch: value.branch, upstream: value.upstream })
              : t('ok.pullUpToDate', { branch: value.branch }))
            return value
          })
        }).then(function (value) { return refresh().then(function () { return value }) })
      }

      // Refresh the branch list from the remote: colleagues push new branches,
      // and a plain re-read would only show local refs. Fetch first, then
      // re-read, so a newly pushed branch actually appears.
      const doRefreshBranches = function () {
        return run(t('panel.job.branches'), function () {
          return post('fetch', { path: path })
            .then(function (result) {
              // A network failure must not stop the local re-read: the list the
              // user asked for is still worth showing.
              if (!result.ok) {
                report('warn', t('error.fetch-failed') + ' · ' + t('panel.branch.refreshLocalOnly'))
              }
              return null
            })
        }).then(function () {
          return refresh().then(function (value) {
            if (value !== null && view !== null) {
              report('ok', t('panel.branch.refreshed', { count: (value.branches || []).length }))
            }
            return value
          })
        })
      }

      const doSwitch = function (branch) {
        if (!view || branch === view.branch) return
        // No client-side "clean worktree" gate: git decides whether the switch
        // is safe (it carries untracked files and non-conflicting edits across)
        // and the host reports the exact blocking paths when it refuses.
        run(t('panel.job.switch'), function () {
          return post('switch', { path: path, branch: branch }).then(function (result) {
            if (!result.ok) { report('err', errorText(t, result.error)); return null }
            report('ok', t('ok.switch', { branch: branch }))
            return result.value
          })
        }).then(function (value) { return refresh().then(function () { return value }) })
      }

      const doDelete = function (branch, force) {
        run(t('panel.job.delete') || 'delete', function () {
          return post('delete-branch', { path: path, branch: branch, force: force === true }).then(function (result) {
            if (!result.ok) {
              if (result.error.code === 'delete-failed' && force !== true) {
                if (window.confirm(t('panel.branch.deleteForce'))) return doDelete(branch, true)
                return null
              }
              report('err', errorText(t, result.error))
              return null
            }
            report('ok', t('ok.delete', { branch: branch }))
            return result.value
          })
        }).then(function (value) { return refresh().then(function () { return value }) })
      }

      const doCreate = function () {
        const candidate = (newPrefix + '/' + newName).replace(/\/+$/, '')
        const check = validateBranchName(candidate, { allowEnvBranches: false })
        if (!check.ok) { report('err', t('error.invalid-branch-name')); return }
        run(t('panel.job.create'), function () {
          return post('create-branch', {
            path: path,
            name: check.name,
            baseline: createBaseline,
            // Creating a branch is only half the job: the team also needs it on
            // the remote, so push straight away unless the user unticked it.
            push: pushOnCreate,
          }).then(function (result) {
            if (!result.ok) { report('err', errorText(t, result.error)); return null }
            const value = result.value
            setCreatedBranch(check.name)
            if (pushOnCreate) {
              if (value.pushed === true) {
                report('ok', t('ok.createPushed', { branch: value.branch }))
              } else if (typeof value.pushError === 'string' && value.pushError !== '') {
                report('warn', t('ok.createNoPush', { branch: value.branch, error: value.pushError }))
              } else {
                report('ok', t('ok.create', { branch: value.branch }))
              }
            } else {
              report('ok', t('ok.create', { branch: value.branch }))
            }
            setNewName('')
            setNewDescription('')
            // A branch created from this panel is, by definition, the branch
            // this conversation is about — record it without a second click.
            if (requirementBridge.adopt !== null) requirementBridge.adopt(check.name)
            return value
          })
        }).then(function (value) { return refresh().then(function () { return value }) })
      }

      const doContinueMerge = function () {
        run(t('panel.job.finishMerge'), function () {
          // The host stages the resolved files, commits the merge, and pushes the
          // target branch in one step: "model fixed it" should end with the
          // remote updated, not with a second manual click.
          return post('merge-continue', { path: path, push: true }).then(function (result) {
            if (!result.ok) { report('err', errorText(t, result.error)); return null }
            const value = result.value
            setConflict(null)
            if (value.pushed === true) {
              report('ok', t('ok.continuePushed', { commit: value.commit, branch: value.branch }))
            } else if (typeof value.pushError === 'string' && value.pushError !== '') {
              report('warn', t('ok.continueNoPush', { commit: value.commit, error: value.pushError }))
            } else {
              report('ok', t('ok.continue', { commit: value.commit }))
            }
            return value
          })
        }).then(function (value) { return refresh().then(function () { return value }) })
      }

      const doAbortMerge = function () {
        run(t('panel.job.merge'), function () {
          return post('merge-abort', { path: path }).then(function (result) {
            if (!result.ok) { report('err', errorText(t, result.error)); return null }
            setConflict(null)
            report('ok', t('ok.abort'))
            return result.value
          })
        }).then(function (value) { return refresh().then(function () { return value }) })
      }

      const doSendConflict = function () {
        if (!conflict) return
        const text = buildConflictPrompt(conflict.source, conflict.target, conflict.files)
        const landed = typeof send === 'function' ? send(text) : false
        report(landed ? 'ok' : 'warn', landed ? t('panel.conflict.sent') : t('error.transport'))
      }

      // Fast-forward one branch to its remote without leaving the current one.
      // The host does this with `update-ref`, so the worktree and the checked-out
      // branch are untouched; a diverged branch is refused rather than merged.
      const doUpdateBranch = function (name) {
        if (busyNow) return
        setUpdatingBranch(name)
        setBusy(t('panel.branch.updating'))
        setNotice(null)
        post('update-branch', { path: path, name: name }).then(function (result) {
          setBusy('')
          setUpdatingBranch('')
          if (!result.ok) {
            if (result.error && result.error.code === 'is-current') {
              report('warn', t('panel.branch.updateCurrent', { branch: name }))
              return
            }
            if (result.error && result.error.code === 'diverged') {
              report('warn', errorText(t, result.error))
              return
            }
            report('err', t('panel.branch.updateFailed', { branch: name, detail: errorText(t, result.error) }))
            return
          }
          const value = result.value
          report('ok', value.fastForwarded
            ? t('panel.branch.updated', { branch: name, upstream: value.upstream })
            : t('panel.branch.upToDate', { branch: name }))
          if (value.fastForwarded) {
            setUpdatedBranch(name)
            // Cleared on a timer so the rail settles instead of staying lit.
            if (flashTimer.current) window.clearTimeout(flashTimer.current)
            flashTimer.current = window.setTimeout(function () { setUpdatedBranch('') }, 1200)
          }
          return refresh()
        })
      }

      const toggleFile = function (filePath) {
        setSelected(function (previous) {
          const next = new Set(previous || [])
          if (next.has(filePath)) next.delete(filePath)
          else next.add(filePath)
          return next
        })
      }

      const busyNow = busy !== ''
      const branch = view ? view.branch : ''
      const target = view ? (view.targetBranch || 'develop') : 'develop'
      const baseline = view ? (view.productionBranch || 'production6') : 'production6'
      // The repository may not carry the configured baseline (production6 is a
      // convention, not a fact in every checkout). When it is missing the panel
      // asks once for an ASCII baseline instead of failing every create.
      const baselineAvailable = view === null ? true : view.baselineAvailable !== false
      const createBaseline = baselineAvailable ? baseline : (baselineOverride || '')
      // Every local branch except the current one is a legal merge target; the
      // protected baseline is refused by the host even if it were listed.
      // Merge targets are offered from the local list, but a long-lived checkout
      // can hold hundreds of branches and every one of them becomes an <option>.
      // Building that list on each render is real work in the browser, so the
      // select is capped: the configured target, the branches that look like an
      // integration branch, and then whatever fits. The branch card below still
      // lists every branch, so nothing becomes unreachable.
      const MERGE_TARGET_LIMIT = 40
      const mergeTargets = (function () {
        if (view === null) return [target]
        const names = view.branches
          .map(function (item) { return item.name })
          .filter(function (name) { return name !== branch })
        if (names.length <= MERGE_TARGET_LIMIT) return names
        const keep = []
        const push = function (name) {
          if (name && name !== branch && names.indexOf(name) !== -1 && keep.indexOf(name) === -1) keep.push(name)
        }
        push(mergeTarget)
        push(target)
        push('master')
        push('main')
        push('develop')
        for (const name of names) {
          if (keep.length >= MERGE_TARGET_LIMIT) break
          push(name)
        }
        return keep
      })()
      const mergeBlocked = view === null
        ? 'detached'
        : branch === ''
          ? 'detached'
          : branch === baseline
            ? 'baseline'
            : mergeTargets.length === 0
              ? 'no-target'
              : ''
      const canMerge = mergeBlocked === '' && mergeTarget !== '' && mergeTarget !== branch
      // Full baseline list with a search box: a repository may carry dozens of
      // branches, and the picker must reach every one of them. The filtering
      // hook lives with the other hooks above the early return.

      const chooseBaseline = function (name) {
        setBaselineOverride(name)
        try {
          if (path) window.localStorage?.setItem('dsh-branch-flow:baseline:' + path, name)
        } catch {
          // Storage refusal is not a reason to block the picker.
        }
      }
      const newCheck = validateBranchName(newPrefix + '/' + newName, { allowEnvBranches: false })

      // ── the one figure that matters ────────────────────────────────
      // How far ahead of the merge target you are is the number that decides
      // whether the work can land; how far behind the baseline is a repository
      // fact and lives in the strip. Exactly one of them gets the accent colour.
      const behindUpstream = view && typeof view.behind === 'number' ? view.behind : 0
      // How far this branch is from the merge target. The snapshot carries
      // per-branch ahead/behind against the upstream, not against an arbitrary
      // other branch, so the only honest source is the target's own row: it
      // records how far IT is behind, which is this branch's lead over it.
      // Falling back to 0 when the target is not in the local list keeps the
      // hero from inventing a number.
      const targetRow = view && Array.isArray(view.branches)
        ? view.branches.find(function (item) { return item.name === target })
        : null
      const heroValue = targetRow && typeof targetRow.behind === 'number' ? targetRow.behind : 0
      const heroKnown = targetRow !== null && targetRow !== undefined
      const heroTone = branch === '' || !heroKnown ? '' : (heroValue > 0 ? 'is-warn' : 'is-ok')
      const branchLabel = view === null ? '' : (view.detached ? t('bar.detached') : branch)
      const upstreamLabel = view === null || !view.upstream ? '' : view.upstream

      // Window controls live in the hero's top-right corner: the title bar is
      // gone, so these are the only two icon buttons in the panel.
      const heroTools = h('div', { className: 'bf-tools' },
        h('button', {
          type: 'button', className: 'bf-icon-btn',
          onClick: function () { refresh() },
          disabled: busyNow,
          title: t('panel.refresh'),
          'aria-label': t('panel.refresh'),
        }, '⟳'),
        h('button', {
          type: 'button', className: 'bf-icon-btn bf-close',
          onClick: function () { store.set({ open: false }) },
          title: t('panel.close'),
          'aria-label': t('panel.close'),
        }, '✕'),
      )

      const heroBlock = view === null ? null : h('div', { className: 'bf-hero' },
        heroTools,
        h('div', { className: 'bf-hero-main' },
          h('div', { className: 'bf-hero-overline' },
            h('span', { className: 'live' + (view.conflicts > 0 ? ' is-warn' : '') }, t('panel.hero.current')),
            h('span', null, '·'),
            h('span', null, view.conflicts > 0
              ? t('panel.hero.conflicts', { count: view.conflicts })
              : (view.dirtyFiles + view.untrackedFiles > 0
                  ? t('panel.hero.dirty', { count: view.dirtyFiles + view.untrackedFiles })
                  : t('panel.hero.clean'))),
          ),
          h('div', { className: 'bf-hero-name' },
            h('span', { className: 'txt' + (view.detached ? ' detached' : '') }, branchLabel),
          ),
          h('div', { className: 'bf-hero-base' },
            upstreamLabel === ''
              ? h('span', null, t('panel.hero.noUpstream'))
              : h(React.Fragment, null,
                  h('span', null, t('panel.hero.tracking')),
                  h('code', null, upstreamLabel),
                ),
            h('span', { className: 'mid' }, '·'),
            h('span', null, t('panel.hero.baseline')),
            h('code', null, baseline),
          ),
        ),
        h('div', { className: 'bf-hero-figure' },
          h('span', { className: 'k' }, t('panel.hero.gapTo', { target: target })),
          h('span', { className: 'n ' + heroTone },
            heroKnown ? String(heroValue) : '—',
            heroKnown ? h('small', null, t('panel.hero.commitsUnmerged')) : null,
          ),
          h('span', { className: 'delta' }, behindUpstream > 0
            ? t('panel.hero.behindUpstream', { count: behindUpstream })
            : t('panel.hero.upToDate')),
        ),
      )

      const stripBlock = view === null ? null : h('div', { className: 'bf-strip' },
        h('span', { className: 'kv' },
          h('span', { className: 'k' }, t('panel.strip.worktree')),
          h('span', { className: 'v ' + (view.dirtyFiles + view.untrackedFiles > 0 ? 'is-warn' : 'is-ok') },
            view.dirtyFiles + view.untrackedFiles > 0
              ? t('panel.strip.changes', { count: view.dirtyFiles + view.untrackedFiles })
              : t('panel.strip.clean')),
        ),
        h('span', { className: 'kv' },
          h('span', { className: 'k' }, t('panel.strip.local')),
          h('span', { className: 'v' }, String((view.branches || []).length)),
        ),
        h('span', { className: 'kv' },
          h('span', { className: 'k' }, t('panel.strip.remote')),
          h('span', { className: 'v' }, String((view.remoteBranches || []).length)),
        ),
        h('span', { className: 'kv' },
          h('span', { className: 'k' }, t('panel.strip.files')),
          h('span', { className: 'v' }, String((view.files || []).length)),
        ),
        h('span', { className: 'kv' },
          h('span', { className: 'k' }, t('panel.strip.conflicts')),
          h('span', { className: 'v ' + (view.conflicts > 0 ? 'is-err' : '') }, String(view.conflicts)),
        ),
      )

      const body = view === null
        ? h('div', { className: 'bf-card' }, h('span', { className: 'bf-hint' }, loading ? t('panel.loading') : t('bar.notRepo')))
        : h(React.Fragment, null,
            conflict !== null
              ? h('div', { className: 'bf-card bf-card-conflict' },
                  h('div', { className: 'bf-card-title' },
                    h('span', { className: 'bf-conflict-dot' }),
                    t('panel.section.conflict'),
                    conflict.files.length > 0
                      ? h('span', { className: 'bf-group-count' }, conflict.files.length)
                      : null,
                  ),
                  conflict.files.length > 0
                    ? h('div', { className: 'bf-hint' }, t('panel.conflict.message', { source: conflict.source, target: conflict.target, count: conflict.files.length }))
                    // Restored from the host: the merge is still open but nothing
                    // is in conflict any more, so only the commit remains.
                    : h('div', { className: 'bf-hint' }, t('panel.conflict.resolvedPending', { target: conflict.target })),
                  conflict.files.length > 0
                    ? h(React.Fragment, null,
                        h('div', { className: 'bf-hint' }, t('panel.conflict.manual')),
                        h('div', { className: 'bf-files bf-files-conflict' }, conflict.files.map(function (file) {
                          return h('div', { key: file, className: 'bf-file' }, h('span', { className: 'path', title: file }, file))
                        })),
                      )
                    : null,
                  h('div', { className: 'bf-row' },
                    conflict.files.length > 0
                      ? h('button', { type: 'button', className: 'bf-btn primary', onClick: doSendConflict, disabled: busyNow, title: t('panel.conflict.sendHint') }, t('panel.conflict.send'))
                      : null,
                    h('button', { type: 'button', className: 'bf-btn primary', onClick: doContinueMerge, disabled: busyNow }, t('panel.conflict.continue')),
                    h('button', { type: 'button', className: 'bf-btn danger', onClick: doAbortMerge, disabled: busyNow }, t('panel.conflict.abort')),
                  ),
                )
              : null,

            h('div', { className: 'bf-card' + (allFiles.length === 0 ? ' is-empty' : '') },
              h('div', { className: 'bf-card-title' },
                h('span', { className: 'tick' }),
                t('panel.section.commit'),
                h('span', { className: 'bf-spacer' }),
                hiddenUntracked > 0
                  ? h('button', {
                      type: 'button',
                      className: 'bf-toggle',
                      onClick: function () { setShowUntracked(function (value) { return !value }) },
                      disabled: busyNow,
                      title: t('panel.files.untrackedHint', { count: hiddenUntracked }),
                    }, (showUntracked ? '✓ ' : '') + t('panel.files.untracked', { count: hiddenUntracked }))
                  : null,
              ),
              allFiles.length === 0
                ? h('div', { className: 'bf-hint' }, t('panel.noFiles'))
                : files.length === 0
                  ? h('div', { className: 'bf-hint' }, t('panel.onlyUntracked', { count: hiddenUntracked }))
                  : h(React.Fragment, null,
                      h('div', { className: 'bf-row' },
                        h('span', { className: 'bf-hint' }, t('panel.files', { count: files.length })),
                        h('span', { className: 'bf-spacer' }),
                        h('button', {
                          type: 'button', className: 'bf-btn quiet',
                          onClick: function () { setSelected(new Set(files.map(function (file) { return file.path }))) },
                        }, t('panel.files.all')),
                        h('button', {
                          type: 'button', className: 'bf-btn quiet',
                          onClick: function () { setSelected(new Set()) },
                        }, t('panel.files.none')),
                      ),
                      h('div', { className: 'bf-files' }, files.map(function (file) {
                        const checked = selected !== null && selected.has(file.path)
                        return h('label', { key: file.path, className: 'bf-file' },
                          h('input', {
                            type: 'checkbox',
                            checked: checked,
                            onChange: function () { toggleFile(file.path) },
                          }),
                          h('span', { className: 'path', title: file.path }, file.path),
                          file.conflict ? h('span', { className: 'bf-tag conflict' }, 'conflict') : null,
                          file.untracked ? h('span', { className: 'bf-tag' }, t('panel.file.new')) : h('span', { className: 'bf-tag' }, (file.index || '').trim() || 'M'),
                        )
                      })),
                    ),
              h('div', { className: 'bf-field-block' },
                h('div', { className: 'bf-field-head' },
                  h('span', { className: 'bf-hint' }, t('panel.message')),
                  h('span', { className: 'bf-spacer' }),
                  h('button', {
                    type: 'button', className: 'bf-btn quiet',
                    onClick: function () { setMessage(autoMessage); setMessageTouched(true) },
                    disabled: busyNow || autoMessage === '',
                  }, t('panel.message.auto')),
                  h('button', {
                    type: 'button', className: 'bf-btn bf-btn-ai',
                    onClick: doAi,
                    disabled: busyNow || aiBusy,
                  }, aiBusy
                    ? t('panel.message.aiBusy')
                    : h(React.Fragment, null, h('span', { className: 'glyph' }, '✦'), t('panel.message.ai'))),
                ),
                h('input', {
                  className: 'bf-input msg',
                  value: messageTouched ? message : autoMessage,
                  placeholder: t('panel.message.placeholder'),
                  onChange: function (event) { setMessage(event.target.value); setMessageTouched(true) },
                  spellCheck: false,
                  disabled: busyNow,
                }),
              ),
              validation === null
                ? null
                : h('div', {
                    className: 'bf-hint ' + (validation.ok ? (validation.issues.length > 0 ? 'ok' : 'ok') : 'err'),
                  },
                    validation.ok
                      ? (validation.issues.length > 0 ? t('panel.message.fixable') : t('panel.message.valid')) + ' · ' + validation.message
                      : validation.issues.filter(function (item) { return item.level === 'error' })
                          .map(function (item) { return t('panel.message.' + item.code) !== 'panel.message.' + item.code ? t('panel.message.' + item.code) : item.code })
                          .join('、'),
                  ),
              h('div', { className: 'bf-row' },
                h('button', {
                  type: 'button', className: 'bf-btn primary',
                  onClick: doCommit,
                  disabled: busyNow || files.length === 0 || validation === null || !validation.ok,
                }, t('panel.commit')),
                h('button', {
                  type: 'button', className: 'bf-btn',
                  onClick: doPush,
                  disabled: busyNow || branch === '',
                }, view && view.upstream === '' ? t('panel.pushSetUpstream') : t('panel.push')),
              ),
            ),

            h('div', { className: 'bf-card' },
              h('div', { className: 'bf-card-title' },
                h('span', { className: 'tick' }),
                t('panel.section.merge', { target: mergeTarget }),
                h('span', { className: 'rule' }),
              ),
              h('div', { className: 'bf-route-row' },
                h('div', { className: 'bf-route' },
                  h('span', { className: 'bf-route-pill', title: branch || t('bar.detached') }, branch || t('bar.detached')),
                  h('span', { className: 'bf-route-arrow' }, '→'),
                  h('span', { className: 'bf-route-pill is-target', title: mergeTarget }, mergeTarget),
                ),
                h('span', { className: 'bf-spacer' }),
                h('span', { className: 'bf-hint' }, t('panel.mergeInto')),
                h('select', {
                  className: 'bf-select',
                  value: mergeTarget,
                  onChange: function (event) { setMergeTarget(event.target.value) },
                  disabled: busyNow,
                  title: mergeTarget,
                }, mergeTargets.map(function (item) {
                  return h('option', { key: item, value: item }, item)
                })),
              ),
              h('div', { className: 'bf-hint' },
                mergeBlocked === 'baseline'
                  ? t('panel.stageProtected', { branch: branch })
                  : mergeBlocked === 'detached'
                    ? t('panel.stageDetached')
                    : mergeBlocked === 'no-target'
                      ? t('panel.stageOnStage', { target: target })
                      : ''),
              h('div', { className: 'bf-row' },
                h('button', {
                  type: 'button', className: 'bf-btn primary',
                  onClick: doOneClick,
                  disabled: busyNow || !canMerge,
                  title: t('panel.oneClick.title', { target: mergeTarget }),
                }, t('panel.oneClick', { target: mergeTarget })),
                h('button', {
                  type: 'button', className: 'bf-btn',
                  onClick: function () { doMerge(branch) },
                  disabled: busyNow || !canMerge,
                }, t('panel.merge', { target: mergeTarget })),
                h('button', {
                  type: 'button', className: 'bf-btn',
                  onClick: doPull,
                  disabled: busyNow || branch === '',
                  title: t('panel.pull.title'),
                }, t('panel.pull')),
                h('button', {
                  type: 'button', className: 'bf-btn',
                  onClick: doFetch,
                  disabled: busyNow,
                  title: t('panel.fetch.title'),
                }, t('panel.fetch')),
              ),
              steps.length > 0 ? h('div', { className: 'bf-steps' }, steps.map(function (step, index) {
                return h('div', { key: String(index) }, '· ' + step)
              })) : null,
            ),

            h('div', { className: 'bf-card' },
              h('div', { className: 'bf-card-title' },
                h('span', { className: 'tick' }),
                t('panel.section.branches'),
                h('span', { className: 'rule' }),
                h('button', {
                  type: 'button',
                  className: 'bf-icon-btn' + (busy === t('panel.job.branches') ? ' is-busy' : ''),
                  onClick: doRefreshBranches,
                  disabled: busyNow,
                  'aria-label': t('panel.branch.refresh'),
                }, '⟳'),
              ),

              // One search box for both groups: a repository can carry hundreds
              // of branches, and scrolling two lists to find one is the slow
              // path this exists to remove.
              h('div', { className: 'bf-search' },
                h('span', { className: 'bf-search-icon' }, '⌕'),
                h('input', {
                  className: 'bf-search-input',
                  value: branchQuery,
                  placeholder: t('panel.branch.search'),
                  onChange: function (event) { setBranchQuery(event.target.value) },
                  spellCheck: false,
                  'aria-label': t('panel.branch.search'),
                }),
                branchQuery !== ''
                  ? h('button', {
                      type: 'button',
                      className: 'bf-search-clear',
                      onClick: function () { setBranchQuery('') },
                      title: t('panel.branch.searchClear'),
                      'aria-label': t('panel.branch.searchClear'),
                    }, '✕')
                  : null,
              ),

              // Two explicit groups instead of one list with a caption: local
              // branches are what you work on, remote-only ones are what a
              // colleague pushed and you have not created locally yet.
              h('div', { className: 'bf-group' },
                h('button', {
                  type: 'button',
                  className: 'bf-group-head',
                  onClick: function () { setShowLocal(function (value) { return !value }) },
                  'aria-expanded': showLocal ? 'true' : 'false',
                },
                  h('span', { className: 'bf-group-caret' + (showLocal ? ' is-open' : '') }, '▸'),
                  h('span', { className: 'bf-group-name' }, t('panel.branch.groupLocal')),
                  h('span', { className: 'bf-group-count' }, filteredLocal.length),
                  h('span', { className: 'bf-spacer' }),
                  h('span', { className: 'bf-group-aside' }, t('panel.branch.localAside')),
                ),
                showLocal
                  ? h('div', { className: 'bf-list' }, filteredLocal.length === 0
                      ? h('div', { className: 'bf-hint' }, branchQuery !== '' ? t('panel.branch.noMatch') : t('panel.branch.empty'))
                      : filteredLocal.map(function (item) {
                          return h('div', {
                            key: item.name,
                            className: 'bf-item'
                              + (item.current ? ' is-current' : '')
                              + (updatedBranch === item.name ? ' is-just-updated' : ''),
                          },
                            h('div', { className: 'bf-item-head' },
                              h('span', { className: 'name', title: item.name }, item.name),
                              item.current ? h('span', { className: 'bf-tag' }, t('panel.branch.current')) : null,
                              item.environment ? h('span', { className: 'bf-tag env' }, t('panel.branch.environment')) : null,
                            ),
                            // A single recency bar: how recently this branch moved.
                            (function () {
                              const rec = recencyOf(item.committedAt)
                              if (rec === null) return h('span', { className: 'bf-spark' })
                              // Three bars: the tall middle one is the recency, the two
                              // shorter ones give the mark a shape so it reads as a meter
                              // rather than a stray pixel.
                              return h('span', { className: 'bf-spark', title: t('panel.branch.lastCommit', { age: rec.label }) },
                                h('i', { style: { height: Math.max(4, Math.round(rec.px * 0.45)) + 'px' } }),
                                h('i', { className: rec.level, style: { height: rec.px + 'px' } }),
                                h('i', { style: { height: Math.max(4, Math.round(rec.px * 0.7)) + 'px' } }),
                              )
                            })(),
                            // Both directions, always: a branch can carry its own
                            // commits and still be missing the target's.
                            h('span', { className: 'track' },
                              item.ahead > 0 ? h('span', { className: 'up' }, '↑', h('b', null, item.ahead)) : null,
                              item.behind > 0 ? h('span', { className: 'down' + behindTone(item.behind) }, '↓', h('b', null, item.behind)) : null,
                              item.ahead === 0 && item.behind === 0 ? h('span', { className: 'flat' }, '≡') : null,
                            ),
                            h('span', { className: 'meta' }, item.updated),
                            h('span', { className: 'bf-actions' },
                              // The current branch is updated by the pull button; every
                              // other row shows the glyph while it actually has something
                              // to catch up on, and hides it once it is level.
                              item.current || !canUpdate(item)
                                ? null
                                : h('button', {
                                    type: 'button',
                                    className: 'bf-icon-btn bf-row-update' + (updatingBranch === item.name ? ' is-working' : ''),
                                    onClick: function () { doUpdateBranch(item.name) },
                                    disabled: busyNow,
                                    title: t('panel.branch.updateHint'),
                                    'aria-label': t('panel.branch.update'),
                                  }, '⤓'),
                              item.current
                                ? null
                                : h('button', {
                                    type: 'button', className: 'bf-btn quiet',
                                    onClick: function () { doSwitch(item.name) },
                                    disabled: busyNow,
                                  }, t('panel.branch.switch')),
                              !item.current && !item.protected
                                ? h('button', {
                                    type: 'button', className: 'bf-btn danger',
                                    onClick: function () {
                                      if (!window.confirm(t('panel.branch.deleteConfirm', { branch: item.name }))) return
                                      doDelete(item.name, false)
                                    },
                                    disabled: busyNow,
                                  }, t('panel.branch.delete'))
                                : null,
                            ),
                          )
                        }),
                    )
                  : null,
              ),

              h('div', { className: 'bf-group' },
                h('button', {
                  type: 'button',
                  className: 'bf-group-head',
                  onClick: function () { setShowRemote(function (value) { return !value }) },
                  'aria-expanded': showRemote ? 'true' : 'false',
                },
                  h('span', { className: 'bf-group-caret' + (showRemote ? ' is-open' : '') }, '▸'),
                  h('span', { className: 'bf-group-name' }, t('panel.branch.groupRemote')),
                  h('span', { className: 'bf-group-count' }, filteredRemote.length),
                  h('span', { className: 'bf-spacer' }),
                  h('span', { className: 'bf-group-aside' }, t('panel.branch.remoteAside')),
                ),
                showRemote
                  ? h('div', { className: 'bf-list' }, filteredRemote.length === 0
                      ? h('div', { className: 'bf-hint' }, branchQuery !== '' ? t('panel.branch.noMatch') : t('panel.branch.remoteEmpty'))
                      : filteredRemote.map(function (item) {
                          return h('div', { key: 'remote:' + item.name, className: 'bf-item' },
                            h('div', { className: 'bf-item-head' },
                              h('span', { className: 'name', title: item.name }, item.name),
                              h('span', { className: 'bf-tag' }, t('panel.branch.remoteOnly')),
                            ),
                            (function () {
                              const rec = recencyOf(item.committedAt)
                              if (rec === null) return h('span', { className: 'bf-spark' })
                              // Three bars: the tall middle one is the recency, the two
                              // shorter ones give the mark a shape so it reads as a meter
                              // rather than a stray pixel.
                              return h('span', { className: 'bf-spark', title: t('panel.branch.lastCommit', { age: rec.label }) },
                                h('i', { style: { height: Math.max(4, Math.round(rec.px * 0.45)) + 'px' } }),
                                h('i', { className: rec.level, style: { height: rec.px + 'px' } }),
                                h('i', { style: { height: Math.max(4, Math.round(rec.px * 0.7)) + 'px' } }),
                              )
                            })(),
                            h('span', { className: 'track' },
                              h('span', { className: 'flat' }, '·'),
                            ),
                            h('span', { className: 'meta' }, item.updated),
                            h('span', { className: 'bf-actions' },
                              h('button', {
                                type: 'button', className: 'bf-btn quiet',
                                onClick: function () { doSwitch(item.name) },
                                disabled: busyNow,
                              }, t('panel.branch.switch')),
                            ),
                          )
                        }),
                    )
                  : null,
              ),
            ),

            h('div', { className: 'bf-card' },
              h('div', { className: 'bf-card-title' },
                h('span', { className: 'tick' }),
                t('panel.section.create'),
                h('span', { className: 'rule' }),
              ),

              // Describe the requirement in plain language; the model proposes a
              // rule-conforming name that the user then confirms and creates.
              // Stacked rather than inline: in a flex row the field only gets the
              // width left over after the button, which reads as cramped.
              h('div', { className: 'bf-field-block' },
                h('div', { className: 'bf-field-head' },
                  h('span', { className: 'bf-hint' }, t('panel.create.describe')),
                  h('span', { className: 'bf-spacer' }),
                  h('button', {
                    type: 'button', className: 'bf-btn bf-btn-ai',
                    onClick: doSuggestName,
                    disabled: busyNow || nameBusy || newDescription.trim() === '',
                  }, nameBusy
                    ? t('panel.create.aiBusy')
                    : h(React.Fragment, null, h('span', { className: 'glyph' }, '✦'), t('panel.create.ai'))),
                ),
                h('input', {
                  className: 'bf-input',
                  value: newDescription,
                  placeholder: t('panel.create.describePlaceholder'),
                  onChange: function (event) { setNewDescription(event.target.value) },
                  onKeyDown: function (event) {
                    if (event.key === 'Enter' && !busyNow && !nameBusy) {
                      event.preventDefault()
                      doSuggestName()
                    }
                  },
                  spellCheck: false,
                  disabled: busyNow || nameBusy,
                }),
              ),

              h('div', { className: 'bf-row' },
                h('select', {
                  className: 'bf-select',
                  value: newPrefix,
                  onChange: function (event) { setNewPrefix(event.target.value) },
                  disabled: busyNow || nameBusy,
                }, PREFIXES.map(function (prefix) { return h('option', { key: prefix, value: prefix }, prefix + '/') })),
                h('input', {
                  className: 'bf-input',
                  style: { flex: '1', minWidth: '180px' },
                  value: newName,
                  placeholder: t('panel.create.placeholder'),
                  onChange: function (event) { setNewName(event.target.value) },
                  spellCheck: false,
                  disabled: busyNow || nameBusy,
                }),
              ),

              // Confirm row: create from the baseline, switch to it, and push it
              // so the branch exists on the remote immediately.
              h('div', { className: 'bf-row' },
                h('label', { className: 'bf-check' },
                  h('input', {
                    type: 'checkbox',
                    checked: pushOnCreate,
                    onChange: function (event) { setPushOnCreate(event.target.checked) },
                    disabled: busyNow || nameBusy,
                  }),
                  h('span', { className: 'bf-check-box', 'aria-hidden': 'true' }, '✓'),
                  h('span', { className: 'bf-check-text' }, t('panel.create.pushAfterCreate')),
                ),
                h('span', { className: 'bf-spacer' }),
                h('button', {
                  type: 'button', className: 'bf-btn primary',
                  onClick: doCreate,
                  disabled: busyNow || nameBusy || newName.trim() === '' || !newCheck.ok || createBaseline === '' || createdBranch !== '',
                }, createdBranch !== ''
                  ? t('panel.create.created')
                  : t('panel.create.confirm', { baseline: createBaseline || baseline })),
              ),
              baselineAvailable
                ? h('div', { className: 'bf-row' },
                    h('span', { className: 'bf-hint' }, t('panel.create.baseline') + '：'),
                    h('span', { className: 'bf-mono' }, baseline),
                    h('span', { className: 'bf-spacer' }),
                      h('span', { className: 'bf-hint' }, t('panel.create.hint', { baseline: baseline, target: target })),
                    )
                  : h('div', { className: 'bf-row' },
                      h('span', { className: 'bf-hint err' }, t('panel.create.missingBaseline', { baseline: baseline })),
                    ),
              h('div', { className: 'bf-hint' }, t('panel.create.fetchesFirst', { baseline: createBaseline || baseline })),
              !baselineAvailable
                ? h(React.Fragment, null,
                    h('div', { className: 'bf-row' },
                      h('span', { className: 'bf-hint' }, t('panel.create.pickBaseline')),
                      h('input', {
                        className: 'bf-input',
                        style: { flex: '1', minWidth: '160px' },
                        value: baselineQuery,
                        placeholder: t('panel.create.searchBaseline'),
                        onChange: function (event) { setBaselineQuery(event.target.value) },
                        spellCheck: false,
                        disabled: busyNow,
                      }),
                      h('span', { className: 'bf-hint' }, t('panel.create.baselineCount', { shown: filteredBaselines.length, total: (view.baselineCandidates || []).length })),
                    ),
                    h('div', { className: 'bf-files' }, filteredBaselines.length === 0
                      ? h('div', { className: 'bf-hint' }, t('panel.create.noBaselineMatch'))
                      : filteredBaselines.map(function (name) {
                          return h('label', {
                            key: name,
                            className: 'bf-file' + (name === baselineOverride ? ' bf-file-active' : ''),
                          },
                            h('input', {
                              type: 'radio',
                              name: 'bf-baseline',
                              checked: name === baselineOverride,
                              onChange: function () { chooseBaseline(name) },
                              disabled: busyNow,
                            }),
                            h('span', { className: 'path', title: name }, name),
                          )
                        })),
                  )
                : null,
              newName.trim() === ''
                ? null
                : h('div', { className: 'bf-hint ' + (newCheck.ok ? 'ok' : 'err') },
                    (newCheck.ok ? '✓ ' : '✕ ') + newCheck.name
                    + (newCheck.ok ? '' : ' · ' + describeIssues(t, newCheck.issues))),
            ),
          )

      return h(React.Fragment, null,
        h(Styles),
        h(PanelStyles),
        h('div', { className: 'bf-backdrop', onClick: function () { if (!busyNow) store.set({ open: false }) } }),
        h('div', { className: 'bf-panel', role: 'dialog', 'aria-label': t('panel.title'), 'data-dsh-plugin': 'branch-flow', 'data-dsh-part': 'panel' },
          heroBlock,
          // Action feedback sits under the hero: it is the panel's status line, and
          // without it every verb that reports through `notice` is silent.
          notice === null || notice.text === ''
            ? null
            : h('div', { className: 'bf-notice ' + (notice.kind || '') }, notice.text),
          stripBlock,
          h('div', { className: 'bf-body' }, body),
        ),
      )
    }

    function describeIssues(t, issues) {
      const labels = {
        'empty': '分支名不能为空',
        'too-long': '超过 50 个字符',
        'charset': '只允许英文、数字、- 和 /',
        'missing-prefix': '缺少 feature/ 等前缀',
        'bad-prefix': '前缀必须是 feature/、bugfix/、hotfix/、release/',
        'nested': '前缀后只接一段简述',
        'too-short': '简述至少 3 个字符',
        'numeric-word': '不能有纯数字单词',
        'meaningless': '不能是 tmp/aaa/new 之类无意义名称',
        'env-semantic': '禁止自造环境语义（prod/test/uat）',
        'short-word': '单词太短',
      }
      return issues
        .filter(function (item) { return item.level === 'error' })
        .map(function (item) { return labels[item.code] || item.code })
        .filter(function (value, index, all) { return all.indexOf(value) === index })
        .join('、')
    }
    //#endregion

    //#region apply
    function apply(ctx) {
      ctx.effect(function () {
        try {
          return ctx.locale.register(NS, { zh: zh, en: en })
        } catch {
          return function () {}
        }
      }, 'dsh-branch-flow: dictionaries')

      ctx.inject(['slots', 'sessions'], function (scope) {
        // The chip seats in the composer tool row, immediately left of the model
        // selector (`conversation.input.right` renders just before
        // `conversation.input.model`). The dock above the composer stays free.
        try {
          scope.slots.inject('conversation.input.right', function () {
            try {
              return scope.slots.register({
                name: 'conversation.input.right',
                id: 'branch-flow',
                order: 90,
                locale: NS,
              }, BranchBar)
            } catch {
              return function () {}
            }
          })
        } catch {
          // The slot is undeclared in this shell; the chip stays unavailable.
        }

        try {
          scope.slots.inject('shell.overlay', function () {
            try {
              return scope.slots.register({
                name: 'shell.overlay',
                id: 'branch-flow-panel',
                order: 120,
                locale: NS,
              }, BranchPanel)
            } catch {
              return function () {}
            }
          })
        } catch {
          // No frame-wide overlay declared; nothing to render.
        }

        // The requirement picker is a frame overlay too, not a child of the
        // chip: the composer docks into a transformed container, which would
        // make a `position:fixed` child centre on the dock rather than the
        // window. It registers just before the panel so the panel wins when
        // both are somehow open.
        try {
          scope.slots.inject('shell.overlay', function () {
            try {
              return scope.slots.register({
                name: 'shell.overlay',
                id: 'branch-flow-requirement',
                order: 110,
                locale: NS,
              }, RequirementPicker)
            } catch {
              return function () {}
            }
          })
        } catch {
          // Same as above: the chip still records the choice, it just cannot
          // show the list in this shell.
        }
      })
    }
    //#endregion

    return {
      inject: ['slots', 'locale'],
      apply: apply,
    }
  },
})
