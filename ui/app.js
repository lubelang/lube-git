// app.js - Complete 1:1 GitHub Desktop v4.0.1 Frontend Application (Lube Git)
(function () {
  'use strict';

  const state = {
    prefs: {
      theme: 'dark',
      diffMode: 'unified',
      hideWhitespace: false,
      sidebarWidth: 290,
      externalEditor: 'Lube Code',
      externalShell: 'Terminal',
      confirmDiscardChanges: true,
      confirmRepositoryRemoval: true,
      confirmForcePush: true,
      defaultBranch: 'main',
      zoomFactor: 1.0,
      repoAliases: {}
    },
    repos: [],
    activeRepo: '',
    activeTab: 'changes',

    // Changes & Diff state
    fileFilter: '',
    fileFilterMode: 'all', // 'all' | 'included' | 'excluded' | 'new' | 'modified' | 'deleted' | 'conflicted'
    showFilterOpts: false,
    selectedFiles: new Set(),
    partialLines: {},
    activeFilePath: '',
    activeDiff: null,
    diffContextLines: 3,
    showDiffGear: false,
    diffSearchOpen: false,
    diffSearchQuery: '',
    diffSearchHitIdx: 0,
    diffSearchTotal: 0,
    imageDiffMode: '2up',
    imageSliderPct: 50,

    // Stash state
    viewingStash: false,
    stashDetail: null,
    activeStashFile: '',
    activeStashDiff: null,

    // History & Compare state
    historyQuery: '',
    historyCompareBranch: '',
    historyCompareStats: null,
    historyCommits: [],
    historyLoadedRepo: '',
    activeCommitSha: '',
    selectedCommitShas: [],
    activeCommitDetail: null,
    activeRangeInfo: null,
    activeCommitFile: '',
    activeCommitDiff: null,

    // Commit composer state
    commitSummary: '',
    commitDesc: '',
    showCoAuthors: false,
    coAuthorsText: '',
    amendCommit: false,
    commitBusy: false,
    aiBusy: false,

    // Popups, Foldouts & Modals
    popupMenu: null,
    openFoldout: null,
    showAddRepoMenu: false,
    repoFilter: '',
    branchFoldoutTab: 'branches',
    branchFilter: '',
    modal: null,
    toast: null,

    // Live Git & GitHub data
    git: {
      isRepo: true,
      name: 'lube-code',
      branch: 'main',
      defaultBranch: 'main',
      upstream: 'origin/main',
      ahead: 0,
      behind: 0,
      hasRemote: true,
      isGitHub: true,
      inMerge: false,
      inRebase: false,
      files: [],
      stashes: [],
      lastCommit: { exists: false },
      user: { name: '', email: '' }
    },
    account: { loggedIn: false, login: '', avatarUrl: '' },
    branches: { current: 'main', defaultBranch: 'main', local: [], remote: [] },
    pullRequests: [],
    prsLoadedRepo: '',
    lastFetchedText: 'just now',
    syncBusy: false
  };

  let ws = null;
  let rpcSeq = 1;
  const pendingRpc = new Map();

  function rpc(method, params) {
    return new Promise((resolve) => {
      if (!ws || ws.readyState !== 1) {
        resolve({ ok: false, error: 'Disconnected' });
        return;
      }
      const id = rpcSeq++;
      pendingRpc.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  window.__lgitRpc = rpc;
  window.__lgitState = state;
  window.__lgitRender = render;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function postNative(msg) {
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.lgit) {
        window.webkit.messageHandlers.lgit.postMessage(msg);
      }
    } catch (_) {}
  }

  function applyThemeAndZoom() {
    const th = (state.prefs && state.prefs.theme) || 'dark';
    document.body.className = `platform-darwin theme-${th}`;
    const zf = Number(state.prefs && state.prefs.zoomFactor) || 1.0;
    document.body.style.zoom = zf === 1.0 ? '' : String(zf);
  }

  function showToast(text, isError) {
    state.toast = { text, isError: !!isError };
    render();
    setTimeout(() => {
      if (state.toast && state.toast.text === text) {
        state.toast = null;
        render();
      }
    }, 3600);
  }

  function displayRepoName(repoOrGit) {
    if (!repoOrGit) return 'Select a Repository';
    const p = repoOrGit.path || state.activeRepo;
    const aliases = (state.prefs && state.prefs.repoAliases) || {};
    if (p && aliases[p]) return aliases[p];
    if (repoOrGit.alias) return repoOrGit.alias;
    return repoOrGit.name || 'Select a Repository';
  }

  function repoIconName(g) {
    if (!g) return 'deviceDesktop';
    if (g.missing) return 'alert';
    if (g.isPrivate) return 'lock';
    if (g.isFork) return 'repoForked';
    return g.isGitHub ? 'repo' : 'deviceDesktop';
  }

  function statusOcticon(kind) {
    if (kind === 'new' || kind === 'copied') return window.octicon('diffAdded', '', 14);
    if (kind === 'deleted') return window.octicon('diffRemoved', '', 14);
    if (kind === 'renamed') return window.octicon('diffRenamed', '', 14);
    if (kind === 'conflicted') return window.octicon('alert', '', 14);
    return window.octicon('diffModified', '', 14);
  }

  function formatSplitPath(p) {
    if (!p) return '';
    const idx = p.lastIndexOf('/');
    if (idx < 0) return esc(p);
    return `<span class="dir-prefix">${esc(p.slice(0, idx + 1))}</span>${esc(p.slice(idx + 1))}`;
  }

  function computeSyncButton(g) {
    if (!g || !g.isRepo) return { icon: 'repoPush', title: 'Publish repository', desc: 'Publish this repository to GitHub', ahead: 0, behind: 0, action: 'publish' };
    if (!g.hasRemote) return { icon: 'repoPush', title: 'Publish repository', desc: 'Publish this repository to GitHub', ahead: 0, behind: 0, action: 'publish' };
    if (!g.upstream) return { icon: 'arrowUp', title: 'Publish branch', desc: 'Publish this branch to origin', ahead: 0, behind: 0, action: 'push' };
    if (g.behind > 0 && g.ahead > 0) return { icon: 'syncClockwise', title: 'Pull origin', desc: `Pull ${g.behind} and push ${g.ahead} commits`, ahead: g.ahead, behind: g.behind, action: 'pull' };
    if (g.behind > 0) return { icon: 'arrowDown', title: 'Pull origin', desc: `Pull ${g.behind} commit${g.behind === 1 ? '' : 's'} from origin`, ahead: 0, behind: g.behind, action: 'pull' };
    if (g.ahead > 0) return { icon: 'arrowUp', title: 'Push origin', desc: `Push ${g.ahead} commit${g.ahead === 1 ? '' : 's'} to origin`, ahead: g.ahead, behind: 0, action: 'push' };
    return { icon: 'syncClockwise', title: 'Fetch origin', desc: `Last fetched ${state.lastFetchedText}`, ahead: 0, behind: 0, action: 'fetch' };
  }

  async function openModal(kind, extra) {
    state.openFoldout = null;
    state.showAddRepoMenu = false;
    state.popupMenu = null;
    state.modal = Object.assign({ kind }, extra || {});

    if (kind === 'cloneRepo') {
      state.modal.tab = state.modal.tab || 'github';
      state.modal.localPath = state.modal.localPath || '/Volumes/1tb_External/dev/';
      state.modal.loading = true;
      render();
      const r = await rpc('gh.repos', {});
      if (state.modal && state.modal.kind === 'cloneRepo') {
        state.modal.loading = false;
        state.modal.ghRepos = (r && r.repos) || [];
        if (state.modal.ghRepos.length > 0 && !state.modal.selectedUrl) {
          state.modal.selectedUrl = state.modal.ghRepos[0].url;
          state.modal.localPath = `/Volumes/1tb_External/dev/${state.modal.ghRepos[0].name}`;
        }
        render();
      }
      return;
    }
    if (kind === 'preferences') {
      const idCfg = await rpc('git.getIdentityConfig', {});
      state.modal.draft = {
        externalEditor: state.prefs.externalEditor || 'Lube Code',
        externalShell: state.prefs.externalShell || 'Terminal',
        defaultBranch: state.prefs.defaultBranch || 'main',
        confirmDiscardChanges: state.prefs.confirmDiscardChanges !== false,
        confirmRepositoryRemoval: state.prefs.confirmRepositoryRemoval !== false,
        confirmForcePush: state.prefs.confirmForcePush !== false,
        gitName: (idCfg && idCfg.globalName) || (state.git.user && state.git.user.name) || '',
        gitEmail: (idCfg && idCfg.globalEmail) || (state.git.user && state.git.user.email) || ''
      };
    }
    if (kind === 'repoSettings') {
      const [gi, idCfg] = await Promise.all([rpc('repo.getGitignore', {}), rpc('git.getIdentityConfig', {})]);
      state.modal.remoteUrl = state.git.remoteUrl || '';
      state.modal.gitignoreContent = (gi && gi.content) || '';
      state.modal.globalName = (idCfg && idCfg.globalName) || '';
      state.modal.globalEmail = (idCfg && idCfg.globalEmail) || '';
      state.modal.localName = (idCfg && idCfg.localName) || state.modal.globalName;
      state.modal.localEmail = (idCfg && idCfg.localEmail) || state.modal.globalEmail;
      state.modal.useLocalGitConfig = !!(idCfg && idCfg.hasLocal);
    }
    if (kind === 'prChecks') {
      state.modal.loading = true;
      render();
      const r = await rpc('gh.prChecks', { number: state.modal.number });
      if (state.modal && state.modal.kind === 'prChecks') {
        state.modal.loading = false;
        state.modal.checks = (r && r.checks) || [];
        render();
      }
      return;
    }
    if (kind === 'mergeBranch' || kind === 'rebaseBranch') {
      state.branches = await rpc('branch.list', {});
    }
    if (kind === 'worktrees') {
      const r = await rpc('worktree.list', {});
      state.modal.worktrees = (r && r.worktrees) || [];
    }
    render();
  }
  window.__lgitOpenModal = openModal;

  async function requestDiscardFiles(paths, isAll) {
    if (state.prefs.confirmDiscardChanges !== false) {
      return openModal('confirmDiscard', { mode: isAll ? 'all' : 'files', paths });
    }
    const r = isAll ? await rpc('git.discardAll', {}) : await rpc('git.discardFiles', { paths });
    if (r && r.git) {
      state.git = r.git;
      syncSelectionWithFiles(state.git.files || []);
      render();
    }
  }

  async function requestDiscardLines(filePath, kind, lineKeys) {
    if (!lineKeys || lineKeys.length === 0) return;
    if (state.prefs.confirmDiscardChanges !== false) {
      return openModal('confirmDiscard', { mode: 'lines', path: filePath, fileKind: kind, lineKeys });
    }
    const r = await rpc('git.discardLines', { path: filePath, kind, lineKeys });
    if (r && r.ok && r.git) {
      delete state.partialLines[filePath];
      state.git = r.git;
      syncSelectionWithFiles(state.git.files || []);
      await loadActiveWorkingDiff(state.activeFilePath);
    } else if (r && r.error) {
      showToast(r.error, true);
    }
  }

  async function requestRemoveRepo(repoPath, repoName) {
    if (state.prefs.confirmRepositoryRemoval !== false) {
      return openModal('confirmRemoveRepo', { path: repoPath, name: repoName });
    }
    const r = await rpc('repo.remove', { path: repoPath, moveToTrash: false });
    if (r && r.init) applyInit(r.init);
  }

  async function requestForcePush() {
    if (state.prefs.confirmForcePush !== false) {
      return openModal('confirmForcePush', {});
    }
    state.syncBusy = true; render();
    const r = await rpc('sync.push', { force: true });
    state.syncBusy = false;
    if (r && r.git) state.git = r.git;
    if (r && r.error) showToast(r.error, true);
    render();
  }

  async function executeMenuCommand(cmd) {
    if (cmd === 'app.about') return openModal('about');
    if (cmd === 'app.preferences') return openModal('preferences', { section: 'appearance' });
    if (cmd === 'app.installCli') {
      const r = await rpc('cli.install', {});
      if (r && r.ok) showToast(`Installed command line tool: ${r.path}`);
      else showToast('Failed to install lgit CLI symlink', true);
      return;
    }
    if (cmd === 'file.newRepo') return openModal('newRepo', { initReadme: true, gitignore: 'Lube', license: 'MIT' });
    if (cmd === 'file.cloneRepo') return openModal('cloneRepo');
    if (cmd === 'file.addLocalRepo') {
      const r = await rpc('repo.addLocal', {});
      if (r && r.init) applyInit(r.init);
      else if (r && r.error) showToast(r.error, true);
      return;
    }
    if (cmd === 'edit.find') {
      state.diffSearchOpen = true;
      render();
      const s = document.getElementById('diff-search-input');
      if (s) { s.focus(); s.select(); }
      return;
    }
    if (cmd === 'view.changes') { state.activeTab = 'changes'; return render(); }
    if (cmd === 'view.history') { state.activeTab = 'history'; ensureHistoryLoaded(false); return render(); }
    if (cmd === 'view.repoList') { state.openFoldout = state.openFoldout === 'repo' ? null : 'repo'; return render(); }
    if (cmd === 'view.branchList') {
      state.openFoldout = state.openFoldout === 'branch' ? null : 'branch';
      if (state.openFoldout === 'branch') state.branches = await rpc('branch.list', {});
      return render();
    }
    if (cmd === 'view.goToSummary') {
      state.activeTab = 'changes'; render();
      const s = document.getElementById('commit-summary-input'); if (s) s.focus();
      return;
    }
    if (cmd === 'view.toggleFileFilter') {
      const f = document.getElementById('file-filter-input') || document.getElementById('history-search-input');
      if (f) { f.focus(); f.select(); }
      return;
    }
    if (cmd === 'view.toggleStash') {
      if ((state.git.stashes || []).length > 0) {
        const b = document.getElementById('btn-stash-row'); if (b) b.click();
      }
      return;
    }
    if (cmd === 'view.unifiedDiff') { state.prefs.diffMode = 'unified'; await rpc('prefs.save', { diffMode: 'unified' }); return render(); }
    if (cmd === 'view.splitDiff') { state.prefs.diffMode = 'split'; await rpc('prefs.save', { diffMode: 'split' }); return render(); }
    if (cmd === 'view.toggleWhitespace') {
      state.prefs.hideWhitespace = !state.prefs.hideWhitespace;
      await rpc('prefs.save', { hideWhitespace: state.prefs.hideWhitespace });
      return loadActiveWorkingDiff(state.activeFilePath);
    }
    if (cmd === 'view.zoomIn') {
      state.prefs.zoomFactor = Math.min(1.6, Math.round(((state.prefs.zoomFactor || 1.0) + 0.1) * 10) / 10);
      applyThemeAndZoom();
      return rpc('prefs.save', { zoomFactor: state.prefs.zoomFactor });
    }
    if (cmd === 'view.zoomOut') {
      state.prefs.zoomFactor = Math.max(0.7, Math.round(((state.prefs.zoomFactor || 1.0) - 0.1) * 10) / 10);
      applyThemeAndZoom();
      return rpc('prefs.save', { zoomFactor: state.prefs.zoomFactor });
    }
    if (cmd === 'view.zoomReset') {
      state.prefs.zoomFactor = 1.0;
      applyThemeAndZoom();
      return rpc('prefs.save', { zoomFactor: 1.0 });
    }
    if (cmd === 'repo.push') {
      if (!state.git.hasRemote) return openModal('publishRepo', {});
      state.syncBusy = true; render();
      const r = await rpc('sync.push', {});
      state.syncBusy = false;
      if (r && r.git) state.git = r.git;
      if (r && r.error) showToast(r.error, true);
      return render();
    }
    if (cmd === 'repo.pull') {
      state.syncBusy = true; render();
      const r = await rpc('sync.pull', {});
      state.syncBusy = false;
      if (r && r.git) state.git = r.git;
      if (r && r.error) showToast(r.error, true);
      return render();
    }
    if (cmd === 'repo.fetch') {
      state.syncBusy = true; render();
      const r = await rpc('sync.fetch', {});
      state.syncBusy = false;
      if (r && r.git) { state.git = r.git; state.lastFetchedText = 'just now'; }
      return render();
    }
    if (cmd === 'repo.remove') return requestRemoveRepo(state.activeRepo, state.git.name);
    if (cmd === 'repo.viewOnGitHub' && state.git.webUrl) return rpc('shell.openUrl', { url: state.git.webUrl });
    if (cmd === 'repo.createIssue' && state.git.webUrl) return rpc('shell.openUrl', { url: `${state.git.webUrl}/issues/new` });
    if (cmd === 'repo.openInShell') return rpc('shell.openTerminal', {});
    if (cmd === 'repo.showInFinder') return rpc('shell.revealFinder', {});
    if (cmd === 'repo.openInEditor') return rpc('shell.openEditor', {});
    if (cmd === 'repo.settings') return openModal('repoSettings', { section: 'remote' });
    if (cmd === 'branch.new') return openModal('newBranch');
    if (cmd === 'branch.rename') return openModal('renameBranch');
    if (cmd === 'branch.delete') return openModal('deleteBranch');
    if (cmd === 'branch.discardAll') return requestDiscardFiles([], true);
    if (cmd === 'branch.stashAll') {
      const r = await rpc('stash.create', {});
      if (r && r.git) { state.git = r.git; syncSelectionWithFiles([]); render(); }
      return;
    }
    if (cmd === 'branch.updateFromDefault') {
      const r = await rpc('branch.merge', { source: state.git.defaultBranch || 'main', squash: false });
      if (r && r.git) { state.git = r.git; render(); }
      return;
    }
    if (cmd === 'branch.compare') {
      state.activeTab = 'history';
      state.branches = await rpc('branch.list', {});
      await ensureHistoryLoaded(false);
      render();
      const sel = document.getElementById('history-compare-select');
      if (sel) sel.focus();
      return;
    }
    if (cmd === 'branch.merge') return openModal('mergeBranch', { squash: false });
    if (cmd === 'branch.squashMerge') return openModal('mergeBranch', { squash: true });
    if (cmd === 'branch.rebase') return openModal('rebaseBranch');
    if (cmd === 'branch.worktrees') return openModal('worktrees');
    if (cmd === 'branch.createPR') return openModal('createPr');
    if (cmd === 'branch.compareOnGitHub' && state.git.webUrl) return rpc('shell.openUrl', { url: `${state.git.webUrl}/compare/${state.git.branch}` });
    if (cmd === 'branch.viewOnGitHub' && state.git.webUrl) return rpc('shell.openUrl', { url: `${state.git.webUrl}/tree/${state.git.branch}` });
    if (cmd === 'help.shortcuts') return openModal('shortcuts');
    if (cmd === 'help.showLogs') return rpc('help.openLogs', {});
    if (cmd === 'help.guides') return rpc('shell.openUrl', { url: 'https://docs.github.com/en/desktop' });
  }
  window.__lgitExecCmd = executeMenuCommand;

  function allChangeKeysInDiff(diff) {
    const keys = [];
    if (!diff || !Array.isArray(diff.hunks)) return keys;
    for (const h of diff.hunks) {
      for (const ln of (h.lines || [])) {
        if (ln.type === 'add' || ln.type === 'del') keys.push(ln.key);
      }
    }
    return keys;
  }

  function isLineIncluded(filePath, lineKey) {
    if (!state.selectedFiles.has(filePath)) return false;
    const partial = state.partialLines[filePath];
    if (!partial) return true;
    return partial.has(lineKey);
  }

  function toggleDiffLine(filePath, diff, lineKey) {
    const allKeys = allChangeKeysInDiff(diff);
    if (allKeys.length === 0) return;
    let curSet;
    if (!state.selectedFiles.has(filePath)) curSet = new Set();
    else if (state.partialLines[filePath]) curSet = new Set(state.partialLines[filePath]);
    else curSet = new Set(allKeys);

    if (curSet.has(lineKey)) curSet.delete(lineKey);
    else curSet.add(lineKey);

    if (curSet.size === 0) {
      state.selectedFiles.delete(filePath);
      delete state.partialLines[filePath];
    } else if (curSet.size === allKeys.length) {
      state.selectedFiles.add(filePath);
      delete state.partialLines[filePath];
    } else {
      state.selectedFiles.add(filePath);
      state.partialLines[filePath] = curSet;
    }
    render();
  }

  function toggleDiffHunk(filePath, diff, hunk) {
    const hunkKeys = (hunk.lines || []).filter((l) => l.type === 'add' || l.type === 'del').map((l) => l.key);
    if (hunkKeys.length === 0) return;
    const allKeys = allChangeKeysInDiff(diff);
    let curSet;
    if (!state.selectedFiles.has(filePath)) curSet = new Set();
    else if (state.partialLines[filePath]) curSet = new Set(state.partialLines[filePath]);
    else curSet = new Set(allKeys);

    const everyInHunk = hunkKeys.every((k) => curSet.has(k));
    if (everyInHunk) hunkKeys.forEach((k) => curSet.delete(k));
    else hunkKeys.forEach((k) => curSet.add(k));

    if (curSet.size === 0) {
      state.selectedFiles.delete(filePath);
      delete state.partialLines[filePath];
    } else if (curSet.size === allKeys.length) {
      state.selectedFiles.add(filePath);
      delete state.partialLines[filePath];
    } else {
      state.selectedFiles.add(filePath);
      state.partialLines[filePath] = curSet;
    }
    render();
  }

  async function loadActiveWorkingDiff(forcePath) {
    const files = Array.isArray(state.git.files) ? state.git.files : [];
    const targetPath = forcePath !== undefined ? forcePath : state.activeFilePath;
    if (!targetPath) {
      state.activeDiff = null;
      render();
      return;
    }
    const fobj = files.find((f) => f.path === targetPath);
    const kind = fobj ? fobj.kind : 'modified';
    const d = await rpc('git.fileDiff', { path: targetPath, kind, contextLines: state.diffContextLines });
    if (d && d.path === state.activeFilePath) {
      state.activeDiff = d;
      render();
    }
  }

  function syncSelectionWithFiles(files) {
    const valid = new Set(files.map((f) => f.path));
    if (state.selectedFiles.size === 0 && files.length > 0) {
      files.forEach((f) => state.selectedFiles.add(f.path));
    } else {
      for (const p of Array.from(state.selectedFiles)) {
        if (!valid.has(p)) state.selectedFiles.delete(p);
      }
    }
    const prevActive = state.activeFilePath;
    if (!state.activeFilePath || !valid.has(state.activeFilePath)) {
      state.activeFilePath = files.length > 0 ? files[0].path : '';
    }
    if (state.activeFilePath && (!state.activeDiff || state.activeDiff.path !== state.activeFilePath || prevActive !== state.activeFilePath)) {
      loadActiveWorkingDiff(state.activeFilePath);
    } else if (!state.activeFilePath) {
      state.activeDiff = null;
    }
  }

  function renderAvatar() {
    if (state.account && state.account.avatarUrl) {
      return `<span class="author-avatar" title="${esc(state.account.login)}"><img src="${esc(state.account.avatarUrl)}" alt="" /></span>`;
    }
    const uname = (state.git.user && state.git.user.name) || (state.account && state.account.login) || 'LG';
    return `<span class="author-avatar" title="${esc(uname)}">${esc(uname.slice(0, 2).toUpperCase())}</span>`;
  }

  function defaultSummaryPlaceholder() {
    const sel = Array.from(state.selectedFiles);
    if (sel.length === 1) {
      const f = (state.git.files || []).find((x) => x.path === sel[0]);
      const base = sel[0].split('/').pop();
      if (f && f.kind === 'new') return `Create ${base}`;
      if (f && f.kind === 'deleted') return `Delete ${base}`;
      return `Update ${base}`;
    }
    return 'Summary (required)';
  }

  function serializePartialLines() {
    const out = {};
    for (const [fp, setObj] of Object.entries(state.partialLines)) {
      if (setObj && setObj.size > 0) out[fp] = Array.from(setObj);
    }
    return out;
  }

  function renderDiffStatSquares(adds, dels) {
    const total = adds + dels;
    let addSq = 0, delSq = 0;
    if (total > 0) {
      addSq = Math.round((adds / total) * 5);
      if (adds > 0 && addSq === 0) addSq = 1;
      delSq = Math.min(5 - addSq, Math.round((dels / total) * 5));
      if (dels > 0 && delSq === 0 && addSq < 5) delSq = 1;
    }
    let sq = '';
    for (let i = 0; i < 5; i++) {
      if (i < addSq) sq += '<span class="diff-sq add"></span>';
      else if (i < addSq + delSq) sq += '<span class="diff-sq del"></span>';
      else sq += '<span class="diff-sq"></span>';
    }
    return `
      <span class="diff-stat-pill">
        <span class="diff-stat-add">+${adds}</span>
        <span class="diff-stat-del">-${dels}</span>
        <span class="diff-stat-squares">${sq}</span>
      </span>
    `;
  }

  function renderDiffRowsHtml(diff, fp, allowSelection) {
    const DH = window.LGitDiffHelpers;
    const spanMap = DH ? DH.computeInnerSpans(diff.hunks || []) : new Map();
    const sq = state.diffSearchOpen ? state.diffSearchQuery.trim() : '';
    const hitCounter = { count: 0 };

    let html = '';
    if (state.prefs.diffMode === 'split') {
      let sRows = '';
      for (const h of (diff.hunks || [])) {
        const hKeys = (h.lines || []).filter((l) => l.type === 'add' || l.type === 'del').map((l) => l.key);
        const hChecked = allowSelection && hKeys.length > 0 && hKeys.every((k) => isLineIncluded(fp, k));
        sRows += `
          <tr class="diff-hunk-tr" data-hunkidx="${h.index}">
            <td class="diff-hunk-gutter">
              <span class="hunk-action-wrap">
                ${allowSelection ? `<input type="checkbox" class="lgit-checkbox hunk-chk" data-hunk="${h.index}" ${hChecked ? 'checked' : ''} />` : ''}
                ${allowSelection ? `<button type="button" class="hunk-expand-btn" title="Expand context">${window.octicon('unfold', '', 13)}</button>` : ''}
              </span>
            </td>
            <td class="diff-hunk-code" colspan="3">${esc(h.header)}</td>
          </tr>
        `;
        const lines = (h.lines || []).filter((l) => l.type !== 'meta');
        let i = 0;
        while (i < lines.length) {
          const ln = lines[i];
          if (ln.type === 'ctx') {
            const cHtml = DH ? DH.renderCodeLine(ln.text || '', null, sq, hitCounter, state.diffSearchHitIdx, fp) : esc(ln.text || '');
            sRows += `
              <tr class="diff-line-tr line-ctx">
                <td class="split-side-gutter">${ln.oldLine > 0 ? ln.oldLine : ''}</td>
                <td class="split-side-code split-side-left"><span class="diff-prefix"> </span>${cHtml}</td>
                <td class="split-side-gutter">${ln.newLine > 0 ? ln.newLine : ''}</td>
                <td class="split-side-code"><span class="diff-prefix"> </span>${cHtml}</td>
              </tr>
            `;
            i++;
          } else {
            const dels = [];
            while (i < lines.length && lines[i].type === 'del') { dels.push(lines[i]); i++; }
            const adds = [];
            while (i < lines.length && lines[i].type === 'add') { adds.push(lines[i]); i++; }
            const maxN = Math.max(dels.length, adds.length);
            for (let k = 0; k < maxN; k++) {
              const dl = dels[k] || null;
              const al = adds[k] || null;
              const dlInc = dl && allowSelection ? isLineIncluded(fp, dl.key) : false;
              const alInc = al && allowSelection ? isLineIncluded(fp, al.key) : false;
              const dlGutterCls = dl ? `split-gutter-del ${allowSelection ? 'diff-gutter-selectable ' + (dlInc ? 'included' : '') : ''}` : 'split-cell-empty';
              const alGutterCls = al ? `split-gutter-add ${allowSelection ? 'diff-gutter-selectable ' + (alInc ? 'included' : '') : ''}` : 'split-cell-empty';
              const dlCode = dl ? (DH ? DH.renderCodeLine(dl.text || '', spanMap.get(dl.key), sq, hitCounter, state.diffSearchHitIdx, fp) : esc(dl.text || '')) : '';
              const alCode = al ? (DH ? DH.renderCodeLine(al.text || '', spanMap.get(al.key), sq, hitCounter, state.diffSearchHitIdx, fp) : esc(al.text || '')) : '';
              sRows += `
                <tr class="diff-line-tr" data-lkey="${esc((al || dl || {}).key || '')}" data-hunkidx="${h.index}">
                  <td class="split-side-gutter ${dlGutterCls}" data-lkey="${dl && allowSelection ? esc(dl.key) : ''}">${dl ? dl.oldLine : ''}</td>
                  <td class="split-side-code split-side-left ${dl ? 'split-cell-del' : 'split-cell-empty'}" style="${dl && allowSelection && !dlInc ? 'opacity:0.55' : ''}">${dl ? '<span class="diff-prefix">-</span>' + dlCode : ''}</td>
                  <td class="split-side-gutter ${alGutterCls}" data-lkey="${al && allowSelection ? esc(al.key) : ''}">${al ? al.newLine : ''}</td>
                  <td class="split-side-code ${al ? 'split-cell-add' : 'split-cell-empty'}" style="${al && allowSelection && !alInc ? 'opacity:0.55' : ''}">${al ? '<span class="diff-prefix">+</span>' + alCode : ''}</td>
                </tr>
              `;
            }
          }
        }
      }
      html = `<table class="split-diff-table"><tbody>${sRows}</tbody></table>`;
    } else {
      let rowsHtml = '';
      for (const h of (diff.hunks || [])) {
        const hKeys = (h.lines || []).filter((l) => l.type === 'add' || l.type === 'del').map((l) => l.key);
        const hChecked = allowSelection && hKeys.length > 0 && hKeys.every((k) => isLineIncluded(fp, k));
        rowsHtml += `
          <tr class="diff-hunk-tr" data-hunkidx="${h.index}">
            <td class="diff-hunk-gutter" colspan="2">
              <span class="hunk-action-wrap">
                ${allowSelection ? `<input type="checkbox" class="lgit-checkbox hunk-chk" data-hunk="${h.index}" title="Include or exclude entire hunk" ${hChecked ? 'checked' : ''} />` : ''}
                ${allowSelection ? `<button type="button" class="hunk-expand-btn" title="Expand context lines">${window.octicon('unfold', '', 13)}</button>` : ''}
              </span>
            </td>
            <td class="diff-hunk-code">${esc(h.header)}</td>
          </tr>
        `;
        for (const ln of (h.lines || [])) {
          if (ln.type === 'meta') continue;
          const isChange = ln.type === 'add' || ln.type === 'del';
          const inc = (allowSelection && isChange) ? isLineIncluded(fp, ln.key) : false;
          const trCls = ln.type === 'add' ? 'line-add' : (ln.type === 'del' ? 'line-del' : 'line-ctx');
          const exclCls = (allowSelection && isChange && !inc) ? 'excluded-change' : '';
          const gSel = (allowSelection && isChange) ? `diff-gutter-selectable ${inc ? 'included' : ''}` : '';
          const prefix = ln.type === 'add' ? '+' : (ln.type === 'del' ? '-' : ' ');
          const codeHtml = DH ? DH.renderCodeLine(ln.text || '', spanMap.get(ln.key), sq, hitCounter, state.diffSearchHitIdx, fp) : esc(ln.text || '');
          rowsHtml += `
            <tr class="diff-line-tr ${trCls} ${exclCls}" data-lkey="${isChange ? esc(ln.key) : ''}" data-hunkidx="${h.index}" data-rawtext="${esc(ln.text || '')}">
              <td class="diff-gutter-num ${gSel}" data-lkey="${allowSelection && isChange ? esc(ln.key) : ''}">${ln.oldLine > 0 ? ln.oldLine : ''}</td>
              <td class="diff-gutter-num ${gSel}" data-lkey="${allowSelection && isChange ? esc(ln.key) : ''}">${ln.newLine > 0 ? ln.newLine : ''}</td>
              <td class="diff-code-cell"><span class="diff-prefix">${prefix}</span>${codeHtml}</td>
            </tr>
          `;
        }
      }
      html = `<table class="diff-table"><tbody>${rowsHtml}</tbody></table>`;
    }
    state.diffSearchTotal = hitCounter.count;
    return html;
  }

  function renderDiffSearchToolbar() {
    if (!state.diffSearchOpen) return '';
    const tot = state.diffSearchTotal || 0;
    const cur = tot > 0 ? (Math.min(state.diffSearchHitIdx, tot - 1) + 1) : 0;
    return `
      <div class="diff-search-bar">
        ${window.octicon('search', '', 13)}
        <input id="diff-search-input" class="primer-input" style="max-width:260px;padding-left:8px;" type="text" placeholder="Find in diff…" value="${esc(state.diffSearchQuery)}" />
        <span style="font-size:11px;color:var(--text-secondary-color);min-width:56px;">${state.diffSearchQuery ? `${cur} of ${tot}` : ''}</span>
        <button type="button" class="icon-ghost-btn" id="btn-diff-find-prev" title="Previous match (⇧↩)">${window.octicon('arrowUp', '', 13)}</button>
        <button type="button" class="icon-ghost-btn" id="btn-diff-find-next" title="Next match (↩)">${window.octicon('arrowDown', '', 13)}</button>
        <button type="button" class="icon-ghost-btn" id="btn-diff-find-close" title="Close Find (Esc)">${window.octicon('x', '', 13)}</button>
      </div>
    `;
  }

  function renderDiffBodyContent(diff, fp, allowSelection) {
    if (diff.isImage && window.LGitDiffHelpers) {
      return window.LGitDiffHelpers.renderImageDiff(diff, state);
    }
    if (diff.isBinary) {
      return `
        <div class="diff-scroll-container" style="display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;">
          <div style="color:var(--text-secondary-color);">Binary file has changed.</div>
          <button type="button" class="primer-btn" id="btn-open-bin-external">Open in External Program</button>
        </div>
      `;
    }
    const tableHtml = renderDiffRowsHtml(diff, fp, allowSelection);
    return `${renderDiffSearchToolbar()}<div class="diff-scroll-container">${tableHtml}</div>`;
  }

  function renderNoLocalChangesView() {
    const g = state.git || {};
    const ed = state.prefs.externalEditor || 'Lube Code';
    const hasPush = !g.hasRemote || g.ahead > 0 || !g.upstream;
    return `
      <div class="no-changes-canvas">
        <div class="no-changes-inner">
          <div class="no-changes-hero">
            <h2>No local changes</h2>
            <p>There are no uncommitted changes in this repository. Here are some friendly suggestions for what to do next.</p>
          </div>
          <div class="suggestion-cards">
            ${hasPush ? `
              <div class="suggestion-card primary-suggestion">
                <span class="suggestion-icon">${window.octicon(!g.hasRemote ? 'repoPush' : 'arrowUp', '', 16)}</span>
                <div class="suggestion-text">
                  <div class="suggestion-title">${!g.hasRemote ? 'Publish your repository to GitHub' : (g.upstream ? `Push ${g.ahead} commit${g.ahead === 1 ? '' : 's'} to the origin remote` : 'Publish your branch')}</div>
                  <div class="suggestion-sub">${!g.hasRemote ? 'This repository is currently only available on your local machine.' : `You have local commits on <strong>${esc(g.branch)}</strong> waiting to be pushed.`}</div>
                </div>
                <button type="button" class="primer-btn primary" data-suggest="${!g.hasRemote ? 'publish' : 'push'}">${!g.hasRemote ? 'Publish repository' : (g.upstream ? 'Push origin' : 'Publish branch')}</button>
              </div>
            ` : ''}
            <div class="suggestion-card">
              <span class="suggestion-icon">${window.octicon('code', '', 16)}</span>
              <div class="suggestion-text">
                <div class="suggestion-title">Open the repository in your external editor</div>
                <div class="suggestion-sub">Select your editor in Settings (${esc(ed)}) • ⇧⌘A</div>
              </div>
              <button type="button" class="primer-btn" data-suggest="editor">Open in ${esc(ed)}</button>
            </div>
            <div class="suggestion-card">
              <span class="suggestion-icon">${window.octicon('fileDirectory', '', 16)}</span>
              <div class="suggestion-text">
                <div class="suggestion-title">View the files of your repository in Finder</div>
                <div class="suggestion-sub">${esc(state.activeRepo)} • ⇧⌘F</div>
              </div>
              <button type="button" class="primer-btn" data-suggest="finder">Show in Finder</button>
            </div>
            ${g.webUrl ? `
              <div class="suggestion-card">
                <span class="suggestion-icon">${window.octicon('markGithub', '', 16)}</span>
                <div class="suggestion-text">
                  <div class="suggestion-title">Open the repository page on GitHub in your browser</div>
                  <div class="suggestion-sub">${esc(g.slug || g.webUrl)} • ⇧⌘G</div>
                </div>
                <button type="button" class="primer-btn" data-suggest="github">View on GitHub</button>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function renderStashPane() {
    const stashes = Array.isArray(state.git.stashes) ? state.git.stashes : [];
    const st0 = stashes[0];
    if (!st0) {
      state.viewingStash = false;
      return renderNoLocalChangesView();
    }
    const files = (state.stashDetail && state.stashDetail.files) || [];
    let fRows = '';
    for (const f of files) {
      const act = state.activeStashFile === f.path ? 'selected' : '';
      fRows += `
        <div class="change-file-row stash-file-item ${act}" data-spath="${esc(f.path)}">
          <span class="change-file-path" title="${esc(f.path)}">${formatSplitPath(f.path)}</span>
          <span class="status-icon status-${esc(f.kind)}">${statusOcticon(f.kind)}</span>
        </div>
      `;
    }
    return `
      <div class="stash-header-banner">
        <div>
          <div style="font-size:14px;font-weight:600;">Stashed changes</div>
          <div style="font-size:11px;color:var(--text-secondary-color);margin-top:2px;">${esc(st0.message)} (${esc(st0.relativeDate)})</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="primer-btn primary" id="btn-stash-restore">Restore</button>
          <button type="button" class="primer-btn danger" id="btn-stash-discard">Discard</button>
        </div>
      </div>
      <div class="stash-split-body">
        <div class="stash-files-col">${fRows}</div>
        <div class="stash-diff-col">
          ${state.activeStashDiff ? renderDiffBodyContent(state.activeStashDiff, state.activeStashFile, false) : '<div style="padding:24px;color:var(--text-secondary-color);">Select a stashed file to view changes</div>'}
        </div>
      </div>
    `;
  }

  function renderConflictBanner() {
    const g = state.git || {};
    const conflicted = (g.files || []).filter((f) => f.kind === 'conflicted');
    if (!g.inMerge && !g.inRebase && conflicted.length === 0) return '';
    const opName = g.inRebase ? 'Rebase' : 'Merge';
    return `
      <div class="operation-conflict-banner">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="color:var(--color-conflicted);display:flex;">${window.octicon('alert', '', 15)}</span>
          <span><strong>${opName} in progress</strong> — ${conflicted.length > 0 ? `${conflicted.length} conflicted file${conflicted.length === 1 ? '' : 's'} remaining` : 'All conflicts resolved! Ready to continue.'}</span>
        </div>
        <div style="display:flex;gap:8px;">
          ${conflicted.length === 0 ? `<button type="button" class="primer-btn primary" id="btn-op-continue">Continue ${opName}</button>` : ''}
          <button type="button" class="primer-btn danger" id="btn-op-abort">Abort ${opName}</button>
        </div>
      </div>
    `;
  }

  function renderWorkingDiffPane() {
    if (state.viewingStash) return renderStashPane();
    const files = Array.isArray(state.git.files) ? state.git.files : [];
    if (files.length === 0 && !state.git.inMerge && !state.git.inRebase) {
      return renderNoLocalChangesView();
    }
    const diff = state.activeDiff;
    if (!diff || !state.activeFilePath) {
      return `${renderConflictBanner()}<div style="padding:32px;color:var(--text-secondary-color);">Select a file to view changes.</div>`;
    }
    const fp = diff.path;
    const fObj = files.find((f) => f.path === fp);
    const isConflicted = fObj && fObj.kind === 'conflicted';
    const partialSet = state.partialLines[fp];
    const allChangeKeys = allChangeKeysInDiff(diff);
    const partialBadge = partialSet ? `<span class="partial-pill">${partialSet.size}/${allChangeKeys.length} lines staged</span>` : '';

    const gearPopover = state.showDiffGear ? `
      <div class="diff-gear-popover" id="diff-gear-popover">
        <div>
          <div class="popover-section-title">Whitespace</div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="chk-hide-ws" ${state.prefs.hideWhitespace ? 'checked' : ''} />
            <span>Hide whitespace changes</span>
          </label>
        </div>
        <div>
          <div class="popover-section-title">Diff display</div>
          <label class="popover-option">
            <input type="radio" name="diff-mode" value="unified" ${state.prefs.diffMode !== 'split' ? 'checked' : ''} />
            <span>Unified</span>
          </label>
          <label class="popover-option">
            <input type="radio" name="diff-mode" value="split" ${state.prefs.diffMode === 'split' ? 'checked' : ''} />
            <span>Split (Side-by-Side)</span>
          </label>
        </div>
      </div>
    ` : '';

    const conflictButtons = isConflicted ? `
      <button type="button" class="primer-btn" data-resolve="ours">Use Ours</button>
      <button type="button" class="primer-btn" data-resolve="theirs">Use Theirs</button>
      <button type="button" class="primer-btn primary" data-resolve="mark">Mark Resolved</button>
    ` : '';

    const headerHtml = `
      ${renderConflictBanner()}
      <div class="diff-header-bar">
        <div class="diff-header-left">
          <span class="diff-file-title">${formatSplitPath(fp)}</span>
          <button type="button" class="icon-ghost-btn" id="btn-copy-diff-path" title="Copy relative path">${window.octicon('copy', '', 13)}</button>
          ${partialBadge}
        </div>
        <div class="diff-header-right">
          ${conflictButtons}
          ${renderDiffStatSquares(diff.additions || 0, diff.deletions || 0)}
          <button type="button" class="icon-ghost-btn ${state.diffSearchOpen ? 'active' : ''}" id="btn-diff-search-toggle" title="Find in diff (⌘F)">
            ${window.octicon('search', '', 13)}
          </button>
          <button type="button" class="icon-ghost-btn" id="btn-open-in-lcode" title="Open file in ${esc(state.prefs.externalEditor || 'Lube Code')}">
            ${window.octicon('code', '', 13)}
            <span>Open in ${esc(state.prefs.externalEditor || 'Lube Code')}</span>
          </button>
          <button type="button" class="icon-ghost-btn ${state.showDiffGear ? 'active' : ''}" id="btn-diff-gear" title="Diff settings">
            ${window.octicon('gear', '', 14)}
          </button>
          <span class="status-icon status-${esc(diff.kind || 'modified')}">${statusOcticon(diff.kind || 'modified')}</span>
          ${gearPopover}
        </div>
      </div>
    `;

    return headerHtml + renderDiffBodyContent(diff, fp, true);
  }

  function filterChangedFiles(allFiles) {
    const q = state.fileFilter.trim().toLowerCase();
    const mode = state.fileFilterMode || 'all';
    return allFiles.filter((f) => {
      if (q && !f.path.toLowerCase().includes(q)) return false;
      if (mode === 'included') return state.selectedFiles.has(f.path);
      if (mode === 'excluded') return !state.selectedFiles.has(f.path);
      if (mode === 'new') return f.kind === 'new' || f.kind === 'copied';
      if (mode === 'modified') return f.kind === 'modified' || f.kind === 'renamed';
      if (mode === 'deleted') return f.kind === 'deleted';
      if (mode === 'conflicted') return f.kind === 'conflicted';
      return true;
    });
  }

  function renderChangesSidebar() {
    const g = state.git || {};
    const allFiles = Array.isArray(g.files) ? g.files : [];
    const stashes = Array.isArray(g.stashes) ? g.stashes : [];
    const visible = filterChangedFiles(allFiles);
    const allChecked = visible.length > 0 && visible.every((f) => state.selectedFiles.has(f.path));

    let rowsHtml = '';
    for (const f of visible) {
      const checked = state.selectedFiles.has(f.path) ? 'checked' : '';
      const active = (!state.viewingStash && state.activeFilePath === f.path) ? 'selected' : '';
      const label = f.oldPath ? `${esc(f.oldPath)} → ${formatSplitPath(f.path)}` : formatSplitPath(f.path);
      rowsHtml += `
        <div class="change-file-row ${active}" data-path="${esc(f.path)}" data-kind="${esc(f.kind)}">
          <input type="checkbox" class="lgit-checkbox file-chk" data-path="${esc(f.path)}" ${checked} />
          <span class="change-file-path" title="${esc(f.path)}">${label}</span>
          <span class="status-icon status-${esc(f.kind)}">${statusOcticon(f.kind)}</span>
        </div>
      `;
    }

    const filterOptsHtml = state.showFilterOpts ? `
      <div class="filter-opts-popover">
        ${[
          ['all', 'All changed files'],
          ['included', 'Included in commit'],
          ['excluded', 'Excluded from commit'],
          ['new', 'New / untracked files'],
          ['modified', 'Modified files'],
          ['deleted', 'Deleted files'],
          ['conflicted', 'Conflicted files']
        ].map(([k, lbl]) => `
          <button type="button" class="ctx-item" data-fmode="${k}">
            <span>${lbl}</span>
            ${state.fileFilterMode === k ? window.octicon('check', '', 12) : ''}
          </button>
        `).join('')}
      </div>
    ` : '';

    const stashHtml = stashes.length > 0 ? `
      <div class="stashed-changes-row ${state.viewingStash ? 'selected' : ''}" id="btn-stash-row">
        ${window.octicon('archive', '', 14)}
        <span>Stashed Changes (${stashes.length})</span>
        <span class="chevron">${window.octicon('chevronRight', '', 14)}</span>
      </div>
    ` : '';

    const sumVal = state.commitSummary;
    const sumLen = sumVal.length;
    const canCommit = !state.commitBusy && ((state.selectedFiles.size > 0 && (sumVal.trim().length > 0 || state.selectedFiles.size === 1)) || state.amendCommit);
    const branchLabel = g.branch || 'main';
    const lastC = g.lastCommit || {};
    const showUndo = lastC.exists && !lastC.isPushed;

    const undoHtml = showUndo ? `
      <div class="undo-commit-banner">
        <div class="undo-commit-info">
          <div class="undo-commit-when">Committed ${esc(lastC.relativeDate || 'just now')}</div>
          <div class="undo-commit-title" title="${esc(lastC.summary)}">${esc(lastC.summary)}</div>
        </div>
        <button type="button" class="primer-btn" id="btn-undo-commit">Undo</button>
      </div>
    ` : '';

    return `
      <div class="changes-filter-row" style="position:relative;">
        <div class="filter-input-wrap">
          <span class="filter-icon">${window.octicon('filter', '', 13)}</span>
          <input id="file-filter-input" class="primer-input" style="padding-right:44px;" type="text" placeholder="Filter (${state.fileFilterMode})" value="${esc(state.fileFilter)}" />
          ${(state.fileFilter || state.fileFilterMode !== 'all') ? `<button type="button" class="filter-clear-btn" style="right:24px;" id="btn-clear-filter" title="Clear filter">${window.octicon('x', '', 12)}</button>` : ''}
          <button type="button" class="filter-opts-btn ${state.fileFilterMode !== 'all' || state.showFilterOpts ? 'active' : ''}" id="btn-filter-opts" title="Filter options">${window.octicon('sliders', '', 12)}</button>
        </div>
        ${filterOptsHtml}
      </div>
      <div class="changes-list-header">
        <input type="checkbox" id="chk-select-all" class="lgit-checkbox" ${allChecked ? 'checked' : ''} />
        <span>${visible.length} changed file${visible.length === 1 ? '' : 's'}</span>
      </div>
      <div class="changes-file-list">
        ${rowsHtml}
      </div>
      ${stashHtml}
      <div class="commit-composer">
        <div class="commit-summary-row">
          ${renderAvatar()}
          <div class="commit-input-box" style="flex:1">
            <div class="commit-summary-line">
              <input id="commit-summary-input" class="commit-summary-input" type="text" placeholder="${esc(defaultSummaryPlaceholder())}" value="${esc(sumVal)}" />
              ${sumLen > 45 ? `<span class="commit-len-counter ${sumLen > 72 ? 'warn' : ''}">${72 - sumLen}</span>` : ''}
              <button type="button" class="ai-commit-btn" id="btn-ai-commit" title="Generate commit message with Copilot AI">
                ${window.octicon('sparkleFill', '', 13)}
              </button>
            </div>
            <textarea id="commit-desc-input" class="commit-desc-textarea" placeholder="Description (⌘↩ to commit)">${esc(state.commitDesc)}</textarea>
            ${state.showCoAuthors ? `
              <div class="coauthors-input-row">
                ${window.octicon('personAdd', '', 13)}
                <input id="coauthors-input" type="text" placeholder="Name <email@example.com> (comma-separated)" value="${esc(state.coAuthorsText)}" />
              </div>
            ` : ''}
            <div class="commit-composer-toolbar">
              <button type="button" class="composer-icon-toggle ${state.showCoAuthors ? 'active' : ''}" id="btn-toggle-coauthors">
                ${window.octicon('personAdd', '', 13)}
                <span>Co-authors</span>
              </button>
              <button type="button" class="composer-icon-toggle ${state.amendCommit ? 'active' : ''}" id="btn-toggle-amend">
                ${window.octicon('history', '', 13)}
                <span>Amend</span>
              </button>
            </div>
          </div>
        </div>
        <button type="button" class="primer-btn primary commit-submit-btn" id="btn-commit-submit" ${canCommit ? '' : 'disabled'}>
          ${state.amendCommit ? `Amend last commit on <strong>${esc(branchLabel)}</strong>` : `Commit ${state.selectedFiles.size > 0 ? state.selectedFiles.size + ' ' + (state.selectedFiles.size === 1 ? 'file' : 'files') + ' ' : ''}to <strong>${esc(branchLabel)}</strong>`}
        </button>
      </div>
      ${undoHtml}
    `;
  }

  async function ensureHistoryLoaded(force) {
    if (!force && state.historyLoadedRepo === state.activeRepo && state.historyCommits.length > 0) return;
    state.historyLoadedRepo = state.activeRepo;
    if (state.historyCompareBranch) {
      const cmp = await rpc('branch.compare', { base: state.git.branch || 'main', target: state.historyCompareBranch });
      state.historyCompareStats = cmp;
      state.historyCommits = (cmp && cmp.commits) || [];
    } else {
      state.historyCompareStats = null;
      const r = await rpc('history.log', { limit: 120, query: state.historyQuery });
      state.historyCommits = (r && r.commits) || [];
    }
    if (state.historyCommits.length > 0) {
      state.selectedCommitShas = [state.historyCommits[0].sha];
      await selectHistoryCommit(state.historyCommits[0].sha);
    } else {
      state.activeCommitSha = '';
      state.selectedCommitShas = [];
      state.activeCommitDetail = null;
      state.activeRangeInfo = null;
      state.activeCommitDiff = null;
      render();
    }
  }

  async function selectHistoryCommit(sha) {
    state.activeCommitSha = sha;
    state.activeRangeInfo = null;
    const det = await rpc('history.commitDetail', { sha });
    if (det && det.ok) {
      state.activeCommitDetail = det;
      const cfiles = det.files || [];
      if (cfiles.length > 0) {
        state.activeCommitFile = cfiles[0].path;
        state.activeCommitDiff = await rpc('history.commitFileDiff', { sha, path: state.activeCommitFile });
      } else {
        state.activeCommitFile = '';
        state.activeCommitDiff = null;
      }
    }
    render();
  }

  async function selectHistoryRange(shasOrderedNewestToOldest) {
    state.selectedCommitShas = shasOrderedNewestToOldest;
    const newest = shasOrderedNewestToOldest[0];
    const oldest = shasOrderedNewestToOldest[shasOrderedNewestToOldest.length - 1];
    state.activeCommitSha = newest;
    const rdet = await rpc('history.rangeDetail', { oldest, newest });
    if (rdet && rdet.ok) {
      state.activeRangeInfo = rdet;
      const files = rdet.files || [];
      if (files.length > 0) {
        state.activeCommitFile = files[0].path;
        state.activeCommitDiff = await rpc('history.rangeFileDiff', { baseRef: rdet.baseRef, newest, path: state.activeCommitFile });
      } else {
        state.activeCommitFile = '';
        state.activeCommitDiff = null;
      }
    }
    render();
  }

  function renderHistorySidebar() {
    const locals = ((state.branches && state.branches.local) || []).filter((b) => b.name !== state.git.branch);
    let itemsHtml = '';
    for (const c of state.historyCommits) {
      const sel = state.selectedCommitShas.includes(c.sha) || c.sha === state.activeCommitSha ? 'selected' : '';
      let pills = '';
      for (const tg of (c.tags || [])) {
        pills += `<span class="history-ref-pill tag-pill">${window.octicon('tag', '', 10)} ${esc(tg)}</span>`;
      }
      for (const br of (c.branches || []).slice(0, 2)) {
        pills += `<span class="history-ref-pill">${window.octicon('gitBranch', '', 10)} ${esc(br)}</span>`;
      }
      const initials = (c.author || 'G').slice(0, 2).toUpperCase();
      const av = (state.account && state.account.avatarUrl && (c.author === state.account.login || c.author === state.account.name))
        ? `<span class="tiny-avatar"><img src="${esc(state.account.avatarUrl)}" alt="" /></span>`
        : `<span class="tiny-avatar">${esc(initials)}</span>`;
      itemsHtml += `
        <div class="history-commit-item ${sel}" data-sha="${esc(c.sha)}">
          <div class="history-commit-summary">${pills}<span>${esc(c.summary)}</span></div>
          <div class="history-commit-meta">
            ${av}
            <span>${esc(c.author)}</span>
            <span>•</span>
            <span>${esc(c.relativeDate)}</span>
            <span style="margin-left:auto;font-family:var(--font-family-monospace);font-size:10px;">${esc(c.shortSha)}</span>
          </div>
        </div>
      `;
    }

    const cmpStats = state.historyCompareStats;
    return `
      <div class="history-compare-bar">
        <div style="display:flex;gap:6px;align-items:center;">
          ${window.octicon('gitCompare', '', 13)}
          <select id="history-compare-select" class="form-select" style="height:24px;font-size:11px;flex:1;">
            <option value="">History of ${esc(state.git.branch || 'current branch')}</option>
            ${locals.map((b) => `<option value="${esc(b.name)}" ${state.historyCompareBranch === b.name ? 'selected' : ''}>Compare to ${esc(b.name)}</option>`).join('')}
          </select>
        </div>
        ${state.historyCompareBranch && cmpStats ? `
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;">
            <span><strong>${cmpStats.ahead || 0}</strong> commits ahead, <strong>${cmpStats.behind || 0}</strong> behind</span>
            ${cmpStats.ahead > 0 ? `<button type="button" class="primer-btn primary" style="height:22px;font-size:11px;padding:0 8px;" id="btn-compare-merge">Merge into ${esc(state.git.branch)}</button>` : ''}
          </div>
        ` : ''}
      </div>
      <div class="changes-filter-row">
        <div class="filter-input-wrap">
          <span class="filter-icon">${window.octicon('search', '', 13)}</span>
          <input id="history-search-input" class="primer-input" type="text" placeholder="Search commits, authors, SHAs…" value="${esc(state.historyQuery)}" />
          ${state.historyQuery ? `<button type="button" class="filter-clear-btn" id="btn-clear-hist-search">${window.octicon('x', '', 12)}</button>` : ''}
        </div>
      </div>
      <div class="history-commit-list">${itemsHtml || '<div style="padding:20px;color:var(--text-secondary-color);">No commits match filter.</div>'}</div>
    `;
  }

  function renderHistoryDetailPane() {
    const isRange = state.selectedCommitShas.length > 1 && state.activeRangeInfo;
    const det = isRange ? state.activeRangeInfo : state.activeCommitDetail;
    if (!det) {
      return `<div style="padding:32px;color:var(--text-secondary-color);">Select a commit (or ⇧-click multiple commits) to inspect changes.</div>`;
    }
    const files = det.files || [];
    let fRows = '';
    for (const f of files) {
      const act = state.activeCommitFile === f.path ? 'selected' : '';
      fRows += `
        <div class="change-file-row commit-file-item ${act}" data-cpath="${esc(f.path)}">
          <span class="change-file-path" title="${esc(f.path)}">${formatSplitPath(f.path)}</span>
          <span class="status-icon status-${esc(f.kind)}">${statusOcticon(f.kind)}</span>
        </div>
      `;
    }
    const diff = state.activeCommitDiff;
    const diffHeader = diff ? `
      <div class="diff-header-bar">
        <div class="diff-header-left">
          <span class="diff-file-title">${formatSplitPath(diff.path)}</span>
        </div>
        <div class="diff-header-right">
          ${renderDiffStatSquares(diff.additions || 0, diff.deletions || 0)}
          <button type="button" class="icon-ghost-btn ${state.diffSearchOpen ? 'active' : ''}" id="btn-diff-search-toggle" title="Find in diff (⌘F)">${window.octicon('search', '', 13)}</button>
          <button type="button" class="icon-ghost-btn" id="btn-open-hist-file" title="Open file in ${esc(state.prefs.externalEditor || 'Lube Code')}">
            ${window.octicon('code', '', 13)}
            <span>Open in ${esc(state.prefs.externalEditor || 'Lube Code')}</span>
          </button>
        </div>
      </div>
    ` : '';

    if (isRange) {
      return `
        <div class="commit-detail-header">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div class="commit-detail-title">${state.selectedCommitShas.length} commits selected</div>
            <button type="button" class="primer-btn primary" id="btn-range-squash">Squash ${state.selectedCommitShas.length} Commits…</button>
          </div>
          <div class="commit-detail-subbar">
            <span>Combined diff across ${files.length} changed file${files.length === 1 ? '' : 's'}</span>
            ${renderDiffStatSquares(det.totalAdditions || 0, det.totalDeletions || 0)}
          </div>
        </div>
        <div class="commit-detail-split">
          <div class="commit-files-col">${fRows}</div>
          <div class="commit-diff-col">
            ${diff ? diffHeader + renderDiffBodyContent(diff, diff.path, false) : '<div style="padding:24px;color:var(--text-secondary-color);">No file diff available.</div>'}
          </div>
        </div>
      `;
    }

    let tagBadges = '';
    for (const tg of (det.tags || [])) {
      tagBadges += `<span class="history-ref-pill tag-pill">${window.octicon('tag', '', 11)} ${esc(tg)}</span>`;
    }
    return `
      <div class="commit-detail-header">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div class="commit-detail-title">${esc(det.summary)}</div>
          <div style="display:flex;gap:6px;align-items:center;">${tagBadges}</div>
        </div>
        ${det.body ? `<div class="commit-detail-body">${esc(det.body)}</div>` : ''}
        <div class="commit-detail-subbar">
          ${renderAvatar()}
          <strong style="color:var(--text-color);">${esc(det.author)}</strong>
          <span>committed ${esc(det.relativeDate)}</span>
          <button type="button" class="sha-badge-btn" id="btn-copy-commit-sha" title="Copy full commit SHA">
            ${window.octicon('gitCommit', '', 12)}
            <span>${esc(det.shortSha)}</span>
            ${window.octicon('copy', '', 11)}
          </button>
          <span>${files.length} changed file${files.length === 1 ? '' : 's'}</span>
          ${renderDiffStatSquares(det.totalAdditions || 0, det.totalDeletions || 0)}
          ${state.git.webUrl ? `<button type="button" class="icon-ghost-btn" id="btn-view-commit-gh">${window.octicon('linkExternal', '', 12)} <span>View on GitHub</span></button>` : ''}
        </div>
      </div>
      <div class="commit-detail-split">
        <div class="commit-files-col">${fRows}</div>
        <div class="commit-diff-col">
          ${diff ? diffHeader + renderDiffBodyContent(diff, diff.path, false) : '<div style="padding:24px;color:var(--text-secondary-color);">No file diff available.</div>'}
        </div>
      </div>
    `;
  }

  function renderPopupMenu() {
    const pm = state.popupMenu;
    if (!pm) return '';
    let items = '';

    if (pm.kind === 'file') {
      items = `
        <button type="button" class="ctx-item danger" data-mact="file.discard">Discard Changes…</button>
        <button type="button" class="ctx-item" data-mact="file.stash">Stash All Changes</button>
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="file.ignore">Ignore File (Add to .gitignore)</button>
        ${pm.ext ? `<button type="button" class="ctx-item" data-mact="file.ignoreExt">Ignore All *${esc(pm.ext)} Files</button>` : ''}
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="file.editor">Open in ${esc(state.prefs.externalEditor || 'Lube Code')}</button>
        <button type="button" class="ctx-item" data-mact="file.finder">Show in Finder</button>
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="file.copyRel">Copy Relative Path</button>
        <button type="button" class="ctx-item" data-mact="file.copyAbs">Copy Path</button>
      `;
    } else if (pm.kind === 'diffLine') {
      const selSet = state.partialLines[state.activeFilePath];
      items = `
        ${pm.lineKey ? `<button type="button" class="ctx-item" data-mact="diff.toggleLine">${isLineIncluded(state.activeFilePath, pm.lineKey) ? 'Exclude Line from Commit' : 'Include Line in Commit'}</button>` : ''}
        ${pm.lineKey ? `<button type="button" class="ctx-item danger" data-mact="diff.discardLine">Discard Added/Modified Line…</button>` : ''}
        ${pm.hunkKeys && pm.hunkKeys.length > 0 ? `<button type="button" class="ctx-item danger" data-mact="diff.discardHunk">Discard Entire Hunk (${pm.hunkKeys.length} lines)…</button>` : ''}
        ${selSet && selSet.size > 0 ? `<button type="button" class="ctx-item danger" data-mact="diff.discardSelected">Discard ${selSet.size} Staged Line${selSet.size === 1 ? '' : 's'}…</button>` : ''}
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="diff.copyLine">Copy Line Text</button>
      `;
    } else if (pm.kind === 'commit') {
      const multi = state.selectedCommitShas.length > 1;
      items = multi ? `
        <button type="button" class="ctx-item" data-mact="commit.squashRange">Squash ${state.selectedCommitShas.length} Commits…</button>
        <button type="button" class="ctx-item" data-mact="commit.cherryPickRange">Cherry-pick ${state.selectedCommitShas.length} Commits</button>
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="commit.copyShas">Copy ${state.selectedCommitShas.length} SHAs</button>
      ` : `
        <button type="button" class="ctx-item" data-mact="commit.checkout">Checkout Commit</button>
        <button type="button" class="ctx-item" data-mact="commit.createBranch">Create Branch from Commit…</button>
        <button type="button" class="ctx-item" data-mact="commit.createTag">Create Tag…</button>
        ${pm.tags && pm.tags.length > 0 ? `<button type="button" class="ctx-item danger" data-mact="commit.deleteTag">Delete Tag ${esc(pm.tags[0])}</button>` : ''}
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="commit.revert">Revert Changes in Commit</button>
        <button type="button" class="ctx-item" data-mact="commit.cherryPick">Cherry-pick Commit</button>
        <button type="button" class="ctx-item danger" data-mact="commit.reset">Reset to Commit…</button>
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="commit.copySha">Copy SHA</button>
        ${state.git.webUrl ? `<button type="button" class="ctx-item" data-mact="commit.viewGh">View on GitHub</button>` : ''}
      `;
    } else if (pm.kind === 'repo') {
      items = `
        <button type="button" class="ctx-item" data-mact="repo.editor">Open in ${esc(state.prefs.externalEditor || 'Lube Code')}</button>
        <button type="button" class="ctx-item" data-mact="repo.finder">Show in Finder</button>
        <button type="button" class="ctx-item" data-mact="repo.terminal">Open in ${esc(state.prefs.externalShell || 'Terminal')}</button>
        ${pm.webUrl ? `<button type="button" class="ctx-item" data-mact="repo.github">View on GitHub</button>` : ''}
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="repo.alias">Change Alias…</button>
        <button type="button" class="ctx-item danger" data-mact="repo.remove">Remove…</button>
      `;
    } else if (pm.kind === 'branch') {
      items = `
        <button type="button" class="ctx-item" data-mact="br.checkout">Checkout ${esc(pm.branch)}</button>
        <button type="button" class="ctx-item" data-mact="br.newFrom">New Branch from ${esc(pm.branch)}…</button>
        <div class="ctx-sep"></div>
        ${!pm.isRemote ? `<button type="button" class="ctx-item" data-mact="br.rename">Rename…</button>` : ''}
        ${pm.branch !== state.git.branch ? `<button type="button" class="ctx-item" data-mact="br.mergeInto">Merge into ${esc(state.git.branch)}</button>` : ''}
        ${pm.branch !== state.git.branch ? `<button type="button" class="ctx-item" data-mact="br.rebaseOnto">Rebase ${esc(state.git.branch)} onto ${esc(pm.branch)}</button>` : ''}
        ${!pm.isRemote && pm.branch !== state.git.defaultBranch ? `<div class="ctx-sep"></div><button type="button" class="ctx-item danger" data-mact="br.delete">Delete ${esc(pm.branch)}…</button>` : ''}
      `;
    } else if (pm.kind === 'pr') {
      items = `
        <button type="button" class="ctx-item" data-mact="pr.checkout">Checkout Pull Request #${pm.number}</button>
        <button type="button" class="ctx-item" data-mact="pr.checks">View CI Check Runs…</button>
        ${pm.url ? `<button type="button" class="ctx-item" data-mact="pr.openUrl">View Pull Request on GitHub</button>` : ''}
        ${pm.url ? `<button type="button" class="ctx-item" data-mact="pr.copyUrl">Copy Pull Request URL</button>` : ''}
      `;
    } else if (pm.kind === 'syncOptions') {
      items = `
        <button type="button" class="ctx-item" data-mact="sync.fetch">Fetch origin <span style="opacity:0.6;font-size:11px;">⇧⌘T</span></button>
        <button type="button" class="ctx-item" data-mact="sync.pull">Pull origin <span style="opacity:0.6;font-size:11px;">⇧⌘P</span></button>
        <button type="button" class="ctx-item" data-mact="sync.pullRebase">Pull origin (with Rebase)</button>
        <div class="ctx-sep"></div>
        <button type="button" class="ctx-item" data-mact="sync.push">Push origin <span style="opacity:0.6;font-size:11px;">⌘P</span></button>
        <button type="button" class="ctx-item danger" data-mact="sync.forcePush">Force Push origin (--force-with-lease)…</button>
      `;
    }

    return `<div class="context-menu-popup" style="left:${pm.x}px;top:${pm.y}px">${items}</div>`;
  }

  function renderRepoFoldout(sw) {
    if (state.openFoldout !== 'repo') return '';
    const q = state.repoFilter.trim().toLowerCase();
    const list = (state.repos || []).filter((r) => {
      const disp = displayRepoName(r).toLowerCase();
      return !q || disp.includes(q) || (r.name || '').toLowerCase().includes(q) || (r.owner || '').toLowerCase().includes(q) || (r.path || '').toLowerCase().includes(q);
    });
    const groups = new Map();
    for (const r of list) {
      const gname = r.owner ? r.owner : (r.isGitHub ? 'GitHub.com' : 'Other');
      if (!groups.has(gname)) groups.set(gname, []);
      groups.get(gname).push(r);
    }
    let groupsHtml = '';
    for (const [gname, items] of groups.entries()) {
      groupsHtml += `<div class="foldout-group-header">${esc(gname)}</div>`;
      for (const r of items) {
        const sel = r.path === state.activeRepo ? 'selected' : '';
        const disp = displayRepoName(r);
        groupsHtml += `
          <div class="foldout-list-row repo-switch-item ${sel}" data-rpath="${esc(r.path)}" data-rname="${esc(r.name)}" data-rweb="${esc(r.webUrl || '')}" title="${esc(r.path)}">
            ${window.octicon(repoIconName(r), '', 15)}
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(disp)}</span>
            ${disp !== r.name ? `<span class="foldout-row-sub">(${esc(r.name)})</span>` : ''}
          </div>
        `;
      }
    }

    const addMenu = state.showAddRepoMenu ? `
      <div class="add-repo-menu">
        <button type="button" class="ctx-item" data-addrepo="clone">Clone Repository… <span style="opacity:0.6;font-size:11px;">⇧⌘O</span></button>
        <button type="button" class="ctx-item" data-addrepo="create">Create New Repository… <span style="opacity:0.6;font-size:11px;">⌘N</span></button>
        <button type="button" class="ctx-item" data-addrepo="local">Add Existing Repository… <span style="opacity:0.6;font-size:11px;">⌘O</span></button>
      </div>
    ` : '';

    return `
      <div class="toolbar-foldout-panel repo-foldout-panel" style="width:${sw}px">
        <div class="foldout-top-bar">
          <div class="filter-input-wrap" style="flex:1">
            <span class="filter-icon">${window.octicon('filter', '', 13)}</span>
            <input id="repo-filter-input" class="primer-input" type="text" placeholder="Filter" value="${esc(state.repoFilter)}" />
          </div>
          <button type="button" class="primer-btn" id="btn-repo-add-menu">
            <span>Add</span>
            ${window.octicon('triangleDown', '', 11)}
          </button>
          ${addMenu}
        </div>
        <div class="foldout-scroll-list">${groupsHtml || '<div style="padding:16px;color:var(--text-secondary-color);">No matching repositories</div>'}</div>
      </div>
    `;
  }

  function renderBranchFoldout() {
    if (state.openFoldout !== 'branch') return '';
    const bdata = state.branches || { defaultBranch: 'main', local: [], remote: [] };
    const q = state.branchFilter.trim().toLowerCase();
    const curBranch = state.git.branch || 'main';

    let bodyHtml = '';
    if (state.branchFoldoutTab === 'branches') {
      const locals = (bdata.local || []).filter((b) => !q || b.name.toLowerCase().includes(q));
      const remotes = (bdata.remote || []).filter((b) => (!q || b.name.toLowerCase().includes(q)) && !locals.some((l) => `origin/${l.name}` === b.name));
      const defItem = locals.find((b) => b.isDefault);
      const otherLocals = locals.filter((b) => !b.isDefault);

      let listHtml = '';
      if (defItem) {
        listHtml += `<div class="foldout-group-header">Default branch</div>`;
        listHtml += `
          <div class="foldout-list-row branch-checkout-item ${defItem.name === curBranch ? 'selected' : ''}" data-bname="${esc(defItem.name)}" data-remote="0">
            ${window.octicon(defItem.name === curBranch ? 'check' : 'gitBranch', '', 14)}
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;">${esc(defItem.name)}</span>
            <span class="foldout-row-sub">${esc(defItem.relativeDate)}</span>
          </div>
        `;
      }
      if (otherLocals.length > 0) {
        listHtml += `<div class="foldout-group-header">Other branches</div>`;
        for (const b of otherLocals) {
          listHtml += `
            <div class="foldout-list-row branch-checkout-item ${b.name === curBranch ? 'selected' : ''}" data-bname="${esc(b.name)}" data-remote="0">
              ${window.octicon(b.name === curBranch ? 'check' : 'gitBranch', '', 14)}
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(b.name)}</span>
              <span class="foldout-row-sub">${esc(b.relativeDate)}</span>
            </div>
          `;
        }
      }
      if (remotes.length > 0) {
        listHtml += `<div class="foldout-group-header">Remote branches</div>`;
        for (const b of remotes) {
          listHtml += `
            <div class="foldout-list-row branch-checkout-item" data-bname="${esc(b.name)}" data-remote="1">
              ${window.octicon('gitBranch', '', 14)}
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(b.name)}</span>
              <span class="foldout-row-sub">${esc(b.relativeDate)}</span>
            </div>
          `;
        }
      }

      bodyHtml = `
        <div class="foldout-top-bar">
          <div class="filter-input-wrap" style="flex:1">
            <span class="filter-icon">${window.octicon('filter', '', 13)}</span>
            <input id="branch-filter-input" class="primer-input" type="text" placeholder="Filter" value="${esc(state.branchFilter)}" />
          </div>
          <button type="button" class="primer-btn" id="btn-foldout-new-branch">New Branch</button>
        </div>
        <div class="foldout-scroll-list">${listHtml || '<div style="padding:16px;color:var(--text-secondary-color);">No matching branches</div>'}</div>
        <div class="foldout-footer-bar">
          <button type="button" class="primer-btn" id="btn-foldout-merge-into" style="width:100%;">
            ${window.octicon('gitMerge', '', 14)}
            <span>Choose a branch to merge into <strong>${esc(curBranch)}</strong></span>
          </button>
        </div>
      `;
    } else {
      const prs = (state.pullRequests || []).filter((p) => !q || p.title.toLowerCase().includes(q) || String(p.number).includes(q));
      let prHtml = '';
      for (const pr of prs) {
        const dot = pr.checks && pr.checks !== 'none' ? `<span class="pr-status-dot ${esc(pr.checks)}"></span>` : '';
        prHtml += `
          <div class="foldout-list-row pr-checkout-item" data-prnum="${pr.number}" data-prurl="${esc(pr.url || '')}">
            <span style="color:var(${pr.isDraft ? '--pr-draft-icon-color' : '--pr-open-icon-color'});display:flex;">
              ${window.octicon(pr.isDraft ? 'gitPullRequestDraft' : 'gitPullRequest', '', 15)}
            </span>
            <div style="flex:1;min-width:0;">
              <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(pr.title)}</div>
              <div style="font-size:11px;color:var(--text-secondary-color);">#${pr.number} opened by ${esc(pr.author)} • ${esc(pr.headRefName)}</div>
            </div>
            ${dot}
          </div>
        `;
      }
      bodyHtml = `
        <div class="foldout-top-bar">
          <div class="filter-input-wrap" style="flex:1">
            <span class="filter-icon">${window.octicon('filter', '', 13)}</span>
            <input id="branch-filter-input" class="primer-input" type="text" placeholder="Filter pull requests" value="${esc(state.branchFilter)}" />
          </div>
          <button type="button" class="icon-ghost-btn" id="btn-refresh-prs" title="Refresh Pull Requests">${window.octicon('sync', '', 14)}</button>
        </div>
        <div class="foldout-scroll-list">
          ${prHtml || `<div style="padding:24px 16px;text-align:center;color:var(--text-secondary-color);">
            <div style="font-weight:600;color:var(--text-color);margin-bottom:4px;">You're all caught up!</div>
            <div>No open pull requests in <strong>${esc(state.git.name)}</strong>.</div>
          </div>`}
        </div>
        <div class="foldout-footer-bar">
          <button type="button" class="primer-btn primary" id="btn-foldout-create-pr" style="width:100%;">
            ${window.octicon('gitPullRequest', '', 14)}
            <span>Create Pull Request</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="toolbar-foldout-panel branch-foldout-panel">
        <div class="foldout-tabs-header">
          <button type="button" class="repo-tab-btn foldout-tab-switch ${state.branchFoldoutTab === 'branches' ? 'active' : ''}" data-ftab="branches">Branches</button>
          <button type="button" class="repo-tab-btn foldout-tab-switch ${state.branchFoldoutTab === 'prs' ? 'active' : ''}" data-ftab="prs">
            <span>Pull Requests</span>
            <span class="tab-count-badge">${(state.pullRequests || []).length}</span>
          </button>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function render() {
    const app = document.getElementById('app');
    if (!app) return;
    const sw = state.prefs.sidebarWidth || 290;
    const g = state.git || {};
    const files = Array.isArray(g.files) ? g.files : [];
    const sync = computeSyncButton(g);

    const activePr = (state.pullRequests || []).find((p) => p.headRefName === g.branch);
    const prBadgeHtml = activePr ? `
      <span class="pr-toolbar-pill" id="btn-toolbar-pr-badge" data-prnum="${activePr.number}" title="View CI checks for PR #${activePr.number}">
        #${activePr.number}
        ${activePr.checks && activePr.checks !== 'none' ? `<span class="pr-status-dot ${esc(activePr.checks)}"></span>` : ''}
      </span>
    ` : '';

    let pills = '';
    if (sync.behind > 0 || sync.ahead > 0) {
      pills = `<span class="ahead-behind-pills">` +
        (sync.behind > 0 ? `<span class="ab-pill">${sync.behind} ${window.octicon('arrowDown', '', 10)}</span>` : '') +
        (sync.ahead > 0 ? `<span class="ab-pill">${sync.ahead} ${window.octicon('arrowUp', '', 10)}</span>` : '') +
        `</span>`;
    }

    app.innerHTML = `
      <div id="desktop-app-chrome">
        <div id="desktop-app-title-bar"></div>
        <div id="desktop-app-toolbar">
          <div class="sidebar-section" id="toolbar-sidebar-sec" style="width:${sw}px">
            <div class="toolbar-dropdown ${state.openFoldout === 'repo' ? 'open' : ''}" style="width:100%">
              <div class="toolbar-button">
                <button type="button" id="btn-repo-foldout">
                  <span class="icon">${window.octicon(repoIconName(g), '', 16)}</span>
                  <span class="text">
                    <span class="description">Current Repository</span>
                    <span class="title">${esc(displayRepoName(g))}</span>
                  </span>
                  <span class="dropdown-arrow">${window.octicon(state.openFoldout === 'repo' ? 'foldUp' : 'triangleDown', '', 12)}</span>
                </button>
              </div>
              ${renderRepoFoldout(sw)}
            </div>
          </div>
          <div class="branch-and-sync">
            <div class="toolbar-dropdown toolbar-slot ${state.openFoldout === 'branch' ? 'open' : ''}">
              <div class="toolbar-button">
                <button type="button" id="btn-branch-foldout">
                  <span class="icon">${window.octicon('gitBranch', '', 16)}</span>
                  <span class="text">
                    <span class="description">Current Branch</span>
                    <span class="title">${esc(g.branch || 'main')}</span>
                  </span>
                  ${prBadgeHtml}
                  <span class="dropdown-arrow">${window.octicon(state.openFoldout === 'branch' ? 'foldUp' : 'triangleDown', '', 12)}</span>
                </button>
              </div>
              ${renderBranchFoldout()}
            </div>
            <div class="toolbar-dropdown toolbar-slot" style="max-width:330px;">
              <div class="toolbar-button">
                <button type="button" id="btn-sync-origin">
                  <span class="icon ${state.syncBusy ? 'spin-sync' : ''}">${window.octicon(sync.icon, '', 16)}</span>
                  <span class="text">
                    <span class="title">${esc(sync.title)}</span>
                    <span class="description">${esc(sync.desc)}</span>
                  </span>
                  ${pills}
                  ${state.syncBusy ? '<span class="toolbar-progress-bar" style="width:75%"></span>' : ''}
                </button>
                ${g.hasRemote ? `<button type="button" class="sync-split-arrow" id="btn-sync-more" title="Fetch / Pull / Force Push options">${window.octicon('triangleDown', '', 11)}</button>` : ''}
              </div>
            </div>
          </div>
        </div>
        <div id="desktop-app-contents">
          <aside id="repository-sidebar" style="width:${sw}px">
            <div id="repository-tab-bar">
              <button type="button" class="repo-tab-btn ${state.activeTab === 'changes' ? 'active' : ''}" data-tab="changes">
                <span>Changes</span>
                ${files.length > 0 ? `<span class="tab-count-badge">${files.length}</span>` : ''}
              </button>
              <button type="button" class="repo-tab-btn ${state.activeTab === 'history' ? 'active' : ''}" data-tab="history">
                <span>History</span>
              </button>
            </div>
            <div id="sidebar-body" style="flex:1;min-height:0;display:flex;flex-direction:column;">
              ${state.activeTab === 'changes' ? renderChangesSidebar() : renderHistorySidebar()}
            </div>
            <div id="sidebar-resizer"></div>
          </aside>
          <main id="repository-main">
            ${state.activeTab === 'changes' ? renderWorkingDiffPane() : renderHistoryDetailPane()}
          </main>
        </div>
        ${state.openFoldout ? '<div class="foldout-backdrop" id="foldout-backdrop"></div>' : ''}
        ${renderPopupMenu()}
        ${window.LGitModals ? window.LGitModals.render(state) : ''}
        ${state.toast ? `<div class="toast-banner ${state.toast.isError ? 'error' : ''}">${esc(state.toast.text)}</div>` : ''}
      </div>
    `;

    bindEvents(files, sync);
  }

  async function triggerCommitSubmit() {
    if (state.commitBusy) return;
    const summary = state.commitSummary.trim() || (state.selectedFiles.size === 1 ? defaultSummaryPlaceholder() : '');
    if (!summary && !state.amendCommit) return;
    if (state.selectedFiles.size === 0 && !state.amendCommit) return;

    const coAuthors = state.showCoAuthors ? state.coAuthorsText.split(',').map((s) => s.trim()).filter(Boolean) : [];
    state.commitBusy = true;
    render();
    const r = await rpc('git.commit', {
      summary,
      description: state.commitDesc,
      coAuthors,
      amend: state.amendCommit,
      selectedFiles: Array.from(state.selectedFiles),
      partialLines: serializePartialLines()
    });
    state.commitBusy = false;
    if (r && r.ok) {
      state.commitSummary = '';
      state.commitDesc = '';
      state.amendCommit = false;
      state.partialLines = {};
      state.git = r.git;
      state.historyLoadedRepo = '';
      syncSelectionWithFiles(state.git.files || []);
    } else if (r && r.error) {
      showToast(r.error, true);
    }
    render();
  }

  function scrollCurrentSearchHit() {
    const el = document.querySelector('.diff-find-hit.current');
    if (el) el.scrollIntoView({ block: 'center', behavior: 'auto' });
  }

  function bindEvents(files, sync) {
    const tb = document.getElementById('desktop-app-title-bar');
    if (tb) {
      tb.addEventListener('mousedown', (e) => {
        if (e.button === 0 && e.detail === 1) postNative('__lgit_drag');
      });
      tb.addEventListener('dblclick', () => postNative('__lgit_zoom'));
    }

    // Sidebar draggable resizer (persists width on mouseup!)
    const resizer = document.getElementById('sidebar-resizer');
    if (resizer) {
      resizer.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        resizer.classList.add('dragging');
        const onMove = (me) => {
          const nw = Math.max(230, Math.min(540, me.clientX));
          state.prefs.sidebarWidth = nw;
          const sb = document.getElementById('repository-sidebar');
          const ts = document.getElementById('toolbar-sidebar-sec');
          if (sb) sb.style.width = `${nw}px`;
          if (ts) ts.style.width = `${nw}px`;
        };
        const onUp = () => {
          resizer.classList.remove('dragging');
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          rpc('prefs.save', { sidebarWidth: state.prefs.sidebarWidth });
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });
    }

    document.querySelectorAll('.repo-tab-btn:not(.foldout-tab-switch):not(.modal-tab-switch)').forEach((btn) => {
      btn.addEventListener('click', async () => {
        state.activeTab = btn.dataset.tab;
        if (state.activeTab === 'history') {
          state.branches = await rpc('branch.list', {});
          await ensureHistoryLoaded(false);
        }
        render();
      });
    });

    // Toolbar foldouts & PR CI badge
    const backdrop = document.getElementById('foldout-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', () => {
        state.openFoldout = null; state.showAddRepoMenu = false; render();
      });
    }
    const prPill = document.getElementById('btn-toolbar-pr-badge');
    if (prPill) {
      prPill.addEventListener('click', (e) => {
        e.stopPropagation();
        openModal('prChecks', { number: Number(prPill.dataset.prnum) });
      });
    }
    const btnRepoFold = document.getElementById('btn-repo-foldout');
    if (btnRepoFold) {
      btnRepoFold.addEventListener('click', () => {
        state.openFoldout = state.openFoldout === 'repo' ? null : 'repo';
        state.showAddRepoMenu = false;
        render();
        const rf = document.getElementById('repo-filter-input');
        if (rf) rf.focus();
      });
    }
    const btnBranchFold = document.getElementById('btn-branch-foldout');
    if (btnBranchFold) {
      btnBranchFold.addEventListener('click', async () => {
        state.openFoldout = state.openFoldout === 'branch' ? null : 'branch';
        if (state.openFoldout === 'branch') {
          state.branches = await rpc('branch.list', {});
          if (state.prsLoadedRepo !== state.activeRepo) {
            state.prsLoadedRepo = state.activeRepo;
            rpc('gh.prs', {}).then((r) => {
              state.pullRequests = (r && r.prs) || [];
              if (state.openFoldout === 'branch') render();
            });
          }
        }
        render();
        const bf = document.getElementById('branch-filter-input');
        if (bf) bf.focus();
      });
    }

    const repoFilterIn = document.getElementById('repo-filter-input');
    if (repoFilterIn) {
      repoFilterIn.addEventListener('input', (e) => {
        state.repoFilter = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nf = document.getElementById('repo-filter-input');
        if (nf) { nf.focus(); nf.setSelectionRange(pos, pos); }
      });
    }
    const btnAddRepoMenu = document.getElementById('btn-repo-add-menu');
    if (btnAddRepoMenu) {
      btnAddRepoMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        state.showAddRepoMenu = !state.showAddRepoMenu;
        render();
      });
    }
    document.querySelectorAll('[data-addrepo]').forEach((item) => {
      item.addEventListener('click', async () => {
        const kind = item.dataset.addrepo;
        state.openFoldout = null; state.showAddRepoMenu = false;
        if (kind === 'local') {
          const r = await rpc('repo.addLocal', {});
          if (r && r.init) applyInit(r.init);
          else if (r && r.error) showToast(r.error, true);
        } else {
          openModal(kind === 'clone' ? 'cloneRepo' : 'newRepo', { initReadme: true, gitignore: 'Lube', license: 'MIT' });
        }
        render();
      });
    });
    document.querySelectorAll('.repo-switch-item').forEach((row) => {
      row.addEventListener('click', async () => {
        const rp = row.dataset.rpath;
        state.openFoldout = null;
        state.selectedFiles.clear();
        state.partialLines = {};
        state.activeFilePath = '';
        state.activeDiff = null;
        state.historyLoadedRepo = '';
        state.prsLoadedRepo = '';
        const r = await rpc('repo.switch', { path: rp });
        if (r && r.init) applyInit(r.init);
      });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        state.popupMenu = {
          kind: 'repo',
          path: row.dataset.rpath,
          name: row.dataset.rname,
          webUrl: row.dataset.rweb,
          x: Math.min(e.clientX, window.innerWidth - 230),
          y: Math.min(e.clientY, window.innerHeight - 230)
        };
        render();
      });
    });

    document.querySelectorAll('.foldout-tab-switch').forEach((tb) => {
      tb.addEventListener('click', async () => {
        state.branchFoldoutTab = tb.dataset.ftab;
        if (state.branchFoldoutTab === 'prs') {
          const r = await rpc('gh.prs', {});
          state.pullRequests = (r && r.prs) || [];
        }
        render();
      });
    });
    const branchFilterIn = document.getElementById('branch-filter-input');
    if (branchFilterIn) {
      branchFilterIn.addEventListener('input', (e) => {
        state.branchFilter = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nf = document.getElementById('branch-filter-input');
        if (nf) { nf.focus(); nf.setSelectionRange(pos, pos); }
      });
    }
    document.querySelectorAll('.branch-checkout-item').forEach((row) => {
      row.addEventListener('click', async () => {
        const bn = row.dataset.bname;
        state.openFoldout = null;
        const r = await rpc('branch.checkout', { branch: bn, strategy: 'bring' });
        if (r && r.ok) {
          state.git = r.git;
          state.branches = await rpc('branch.list', {});
          state.historyLoadedRepo = '';
          syncSelectionWithFiles(state.git.files || []);
        } else if (r && r.needsStashChoice) {
          openModal('switchBranchStash', { targetBranch: bn });
        } else if (r && r.error) {
          showToast(r.error, true);
        }
        render();
      });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        state.popupMenu = {
          kind: 'branch',
          branch: row.dataset.bname,
          isRemote: row.dataset.remote === '1',
          x: Math.min(e.clientX, window.innerWidth - 240),
          y: Math.min(e.clientY, window.innerHeight - 230)
        };
        render();
      });
    });
    document.querySelectorAll('.pr-checkout-item').forEach((row) => {
      row.addEventListener('click', async () => {
        const num = Number(row.dataset.prnum);
        state.openFoldout = null;
        const r = await rpc('gh.checkoutPr', { number: num });
        if (r && r.ok) {
          state.git = r.git;
          syncSelectionWithFiles(state.git.files || []);
        } else if (r && r.error) {
          showToast(r.error, true);
        }
        render();
      });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        state.popupMenu = {
          kind: 'pr',
          number: Number(row.dataset.prnum),
          url: row.dataset.prurl,
          x: Math.min(e.clientX, window.innerWidth - 240),
          y: Math.min(e.clientY, window.innerHeight - 200)
        };
        render();
      });
    });

    const btnRefreshPrs = document.getElementById('btn-refresh-prs');
    if (btnRefreshPrs) btnRefreshPrs.addEventListener('click', async () => { const r = await rpc('gh.prs', {}); state.pullRequests = (r && r.prs) || []; render(); });
    const btnFoldNewBr = document.getElementById('btn-foldout-new-branch');
    if (btnFoldNewBr) btnFoldNewBr.addEventListener('click', () => openModal('newBranch', {}));
    const btnFoldMerge = document.getElementById('btn-foldout-merge-into');
    if (btnFoldMerge) btnFoldMerge.addEventListener('click', () => openModal('mergeBranch', {}));
    const btnFoldCreatePr = document.getElementById('btn-foldout-create-pr');
    if (btnFoldCreatePr) btnFoldCreatePr.addEventListener('click', () => openModal('createPr', {}));

    // Sync button & split options arrow
    const btnSync = document.getElementById('btn-sync-origin');
    if (btnSync) {
      btnSync.addEventListener('click', async () => {
        if (state.syncBusy) return;
        if (sync.action === 'publish') return openModal('publishRepo', {});
        state.syncBusy = true; render();
        const method = sync.action === 'pull' ? 'sync.pull' : (sync.action === 'push' ? 'sync.push' : 'sync.fetch');
        const res = await rpc(method, {});
        state.syncBusy = false;
        if (res && res.git) {
          state.git = res.git;
          state.lastFetchedText = 'just now';
        } else if (res && res.error) {
          showToast(res.error, true);
        }
        render();
      });
    }
    const btnSyncMore = document.getElementById('btn-sync-more');
    if (btnSyncMore) {
      btnSyncMore.addEventListener('click', (e) => {
        e.stopPropagation();
        const rect = btnSyncMore.getBoundingClientRect();
        state.popupMenu = { kind: 'syncOptions', x: Math.min(rect.left - 190, window.innerWidth - 250), y: rect.bottom + 4 };
        render();
      });
    }

    // History tab & Branch Compare & Multi-Commit Selection
    const cmpSel = document.getElementById('history-compare-select');
    if (cmpSel) {
      cmpSel.addEventListener('change', () => {
        state.historyCompareBranch = cmpSel.value;
        ensureHistoryLoaded(true);
      });
    }
    const btnCmpMerge = document.getElementById('btn-compare-merge');
    if (btnCmpMerge) {
      btnCmpMerge.addEventListener('click', async () => {
        const r = await rpc('branch.merge', { source: state.historyCompareBranch, squash: false });
        if (r && r.ok) {
          state.git = r.git;
          state.historyCompareBranch = '';
          ensureHistoryLoaded(true);
          showToast(`Merged ${state.historyCompareBranch || 'branch'} into ${state.git.branch}`);
        } else if (r && r.error) showToast(r.error, true);
      });
    }
    const histSearch = document.getElementById('history-search-input');
    if (histSearch) {
      histSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { state.historyQuery = histSearch.value; ensureHistoryLoaded(true); }
      });
      histSearch.addEventListener('input', (e) => { state.historyQuery = e.target.value; });
    }
    const clearHist = document.getElementById('btn-clear-hist-search');
    if (clearHist) clearHist.addEventListener('click', () => { state.historyQuery = ''; ensureHistoryLoaded(true); });

    document.querySelectorAll('.history-commit-item').forEach((row) => {
      row.addEventListener('click', (e) => {
        const sha = row.dataset.sha;
        const allShas = state.historyCommits.map((c) => c.sha);
        if (e.shiftKey && state.activeCommitSha) {
          const i1 = allShas.indexOf(state.activeCommitSha);
          const i2 = allShas.indexOf(sha);
          if (i1 >= 0 && i2 >= 0 && i1 !== i2) {
            const slice = allShas.slice(Math.min(i1, i2), Math.max(i1, i2) + 1);
            selectHistoryRange(slice);
            return;
          }
        } else if (e.metaKey || e.ctrlKey) {
          const cur = new Set(state.selectedCommitShas);
          if (cur.has(sha) && cur.size > 1) cur.delete(sha);
          else cur.add(sha);
          const ordered = allShas.filter((s) => cur.has(s));
          if (ordered.length > 1) { selectHistoryRange(ordered); return; }
        }
        state.selectedCommitShas = [sha];
        selectHistoryCommit(sha);
      });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const sha = row.dataset.sha;
        if (!state.selectedCommitShas.includes(sha)) state.selectedCommitShas = [sha];
        const cObj = state.historyCommits.find((c) => c.sha === sha) || {};
        state.popupMenu = {
          kind: 'commit',
          sha,
          tags: cObj.tags || [],
          x: Math.min(e.clientX, window.innerWidth - 240),
          y: Math.min(e.clientY, window.innerHeight - 260)
        };
        render();
      });
    });

    const btnRangeSquash = document.getElementById('btn-range-squash');
    if (btnRangeSquash) {
      btnRangeSquash.addEventListener('click', () => {
        const selectedObjs = state.historyCommits.filter((c) => state.selectedCommitShas.includes(c.sha));
        const oldest = selectedObjs[selectedObjs.length - 1];
        const baseParent = (oldest && oldest.parents && oldest.parents[0]) || '';
        if (!baseParent) return showToast('Cannot squash root commit without parent', true);
        openModal('squashCommits', {
          count: selectedObjs.length,
          baseParent,
          summary: selectedObjs[0].summary,
          description: selectedObjs.slice(1).map((c) => `- ${c.summary}`).join('\n')
        });
      });
    }

    document.querySelectorAll('.commit-file-item').forEach((row) => {
      row.addEventListener('click', async () => {
        const cp = row.dataset.cpath;
        state.activeCommitFile = cp;
        if (state.selectedCommitShas.length > 1 && state.activeRangeInfo) {
          state.activeCommitDiff = await rpc('history.rangeFileDiff', {
            baseRef: state.activeRangeInfo.baseRef,
            newest: state.selectedCommitShas[0],
            path: cp
          });
        } else {
          state.activeCommitDiff = await rpc('history.commitFileDiff', { sha: state.activeCommitSha, path: cp });
        }
        render();
      });
    });
    const btnCopySha = document.getElementById('btn-copy-commit-sha');
    if (btnCopySha) btnCopySha.addEventListener('click', () => { rpc('clipboard.copy', { text: state.activeCommitSha }); showToast('Copied commit SHA'); });
    const btnViewGh = document.getElementById('btn-view-commit-gh');
    if (btnViewGh) btnViewGh.addEventListener('click', () => rpc('shell.openUrl', { url: `${state.git.webUrl}/commit/${state.activeCommitSha}` }));
    const btnOpenHistFile = document.getElementById('btn-open-hist-file');
    if (btnOpenHistFile) btnOpenHistFile.addEventListener('click', () => rpc('shell.openEditor', { path: state.activeCommitFile }));

    // Changes filter & filter options popover
    const filterInput = document.getElementById('file-filter-input');
    if (filterInput) {
      filterInput.addEventListener('input', (e) => {
        state.fileFilter = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nf = document.getElementById('file-filter-input');
        if (nf) { nf.focus(); nf.setSelectionRange(pos, pos); }
      });
    }
    const clearBtn = document.getElementById('btn-clear-filter');
    if (clearBtn) clearBtn.addEventListener('click', () => { state.fileFilter = ''; state.fileFilterMode = 'all'; render(); });
    const btnFilterOpts = document.getElementById('btn-filter-opts');
    if (btnFilterOpts) {
      btnFilterOpts.addEventListener('click', (e) => {
        e.stopPropagation();
        state.showFilterOpts = !state.showFilterOpts;
        render();
      });
    }
    document.querySelectorAll('[data-fmode]').forEach((fb) => {
      fb.addEventListener('click', () => {
        state.fileFilterMode = fb.dataset.fmode;
        state.showFilterOpts = false;
        render();
      });
    });

    const visibleFiles = filterChangedFiles(files);
    const chkAll = document.getElementById('chk-select-all');
    if (chkAll) {
      const someChecked = visibleFiles.some((f) => state.selectedFiles.has(f.path));
      const everyChecked = visibleFiles.length > 0 && visibleFiles.every((f) => state.selectedFiles.has(f.path));
      chkAll.indeterminate = someChecked && !everyChecked;
      chkAll.addEventListener('change', () => {
        state.partialLines = {};
        if (chkAll.checked) visibleFiles.forEach((f) => state.selectedFiles.add(f.path));
        else visibleFiles.forEach((f) => state.selectedFiles.delete(f.path));
        render();
      });
    }

    document.querySelectorAll('.change-file-row:not(.stash-file-item):not(.commit-file-item)').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target && e.target.classList.contains('file-chk')) return;
        state.viewingStash = false;
        state.activeFilePath = row.dataset.path;
        state.diffContextLines = 3;
        loadActiveWorkingDiff(state.activeFilePath);
        render();
      });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const p = row.dataset.path;
        const dot = p.lastIndexOf('.');
        state.popupMenu = {
          kind: 'file',
          path: p,
          ext: dot > 0 ? p.slice(dot) : '',
          x: Math.min(e.clientX, window.innerWidth - 230),
          y: Math.min(e.clientY, window.innerHeight - 260)
        };
        render();
      });
    });

    document.querySelectorAll('.file-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        const p = chk.dataset.path;
        delete state.partialLines[p];
        if (chk.checked) state.selectedFiles.add(p);
        else state.selectedFiles.delete(p);
        render();
      });
    });

    // Conflict resolution buttons
    document.querySelectorAll('[data-resolve]').forEach((rb) => {
      rb.addEventListener('click', async () => {
        const r = await rpc('git.resolveConflict', { path: state.activeFilePath, side: rb.dataset.resolve });
        if (r && r.git) {
          state.git = r.git;
          syncSelectionWithFiles(state.git.files || []);
          render();
        }
      });
    });
    const btnOpCont = document.getElementById('btn-op-continue');
    if (btnOpCont) {
      btnOpCont.addEventListener('click', async () => {
        const r = await rpc('git.continueOperation', {});
        if (r && r.ok) { state.git = r.git; syncSelectionWithFiles(state.git.files || []); render(); }
        else if (r && r.error) showToast(r.error, true);
      });
    }
    const btnOpAbort = document.getElementById('btn-op-abort');
    if (btnOpAbort) {
      btnOpAbort.addEventListener('click', async () => {
        const r = await rpc('branch.abort', {});
        if (r && r.git) { state.git = r.git; syncSelectionWithFiles(state.git.files || []); render(); }
      });
    }

    // Diff header, In-Diff Search, 4-Mode Image Diff & Gutter Partial Staging + Right-Click Line Discard
    const btnCopyPath = document.getElementById('btn-copy-diff-path');
    if (btnCopyPath) btnCopyPath.addEventListener('click', () => { rpc('clipboard.copy', { text: state.activeFilePath }); showToast('Copied relative path'); });
    const btnOpenLCode = document.getElementById('btn-open-in-lcode');
    if (btnOpenLCode) btnOpenLCode.addEventListener('click', () => rpc('shell.openEditor', { path: state.activeFilePath }));
    const btnOpenBin = document.getElementById('btn-open-bin-external');
    if (btnOpenBin) btnOpenBin.addEventListener('click', () => rpc('shell.revealFinder', { path: state.activeFilePath }));

    const btnSearchToggle = document.getElementById('btn-diff-search-toggle');
    if (btnSearchToggle) {
      btnSearchToggle.addEventListener('click', () => {
        state.diffSearchOpen = !state.diffSearchOpen;
        render();
        const si = document.getElementById('diff-search-input');
        if (si) si.focus();
      });
    }
    const diffSearchIn = document.getElementById('diff-search-input');
    if (diffSearchIn) {
      diffSearchIn.addEventListener('input', (e) => {
        state.diffSearchQuery = e.target.value;
        state.diffSearchHitIdx = 0;
        const pos = e.target.selectionStart;
        render();
        const ni = document.getElementById('diff-search-input');
        if (ni) { ni.focus(); ni.setSelectionRange(pos, pos); }
        scrollCurrentSearchHit();
      });
      diffSearchIn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && state.diffSearchTotal > 0) {
          state.diffSearchHitIdx = e.shiftKey
            ? (state.diffSearchHitIdx - 1 + state.diffSearchTotal) % state.diffSearchTotal
            : (state.diffSearchHitIdx + 1) % state.diffSearchTotal;
          render();
          const ni = document.getElementById('diff-search-input');
          if (ni) ni.focus();
          scrollCurrentSearchHit();
        }
      });
    }
    const btnFindPrev = document.getElementById('btn-diff-find-prev');
    if (btnFindPrev) {
      btnFindPrev.addEventListener('click', () => {
        if (state.diffSearchTotal > 0) {
          state.diffSearchHitIdx = (state.diffSearchHitIdx - 1 + state.diffSearchTotal) % state.diffSearchTotal;
          render();
          scrollCurrentSearchHit();
        }
      });
    }
    const btnFindNext = document.getElementById('btn-diff-find-next');
    if (btnFindNext) {
      btnFindNext.addEventListener('click', () => {
        if (state.diffSearchTotal > 0) {
          state.diffSearchHitIdx = (state.diffSearchHitIdx + 1) % state.diffSearchTotal;
          render();
          scrollCurrentSearchHit();
        }
      });
    }
    const btnFindClose = document.getElementById('btn-diff-find-close');
    if (btnFindClose) btnFindClose.addEventListener('click', () => { state.diffSearchOpen = false; state.diffSearchQuery = ''; render(); });

    document.querySelectorAll('.img-mode-btn').forEach((ib) => {
      ib.addEventListener('click', () => { state.imageDiffMode = ib.dataset.imode; render(); });
    });
    const imgSlider = document.getElementById('img-diff-slider');
    if (imgSlider) {
      imgSlider.addEventListener('input', (e) => { state.imageSliderPct = Number(e.target.value); render(); });
    }

    const btnGear = document.getElementById('btn-diff-gear');
    if (btnGear) {
      btnGear.addEventListener('click', (e) => {
        e.stopPropagation();
        state.showDiffGear = !state.showDiffGear;
        render();
      });
    }
    const chkWs = document.getElementById('chk-hide-ws');
    if (chkWs) {
      chkWs.addEventListener('change', async () => {
        state.prefs.hideWhitespace = chkWs.checked;
        await rpc('prefs.save', { hideWhitespace: chkWs.checked });
        loadActiveWorkingDiff(state.activeFilePath);
      });
    }
    document.querySelectorAll('input[name="diff-mode"]').forEach((rad) => {
      rad.addEventListener('change', async () => {
        state.prefs.diffMode = rad.value;
        await rpc('prefs.save', { diffMode: rad.value });
        render();
      });
    });

    document.querySelectorAll('.diff-gutter-selectable').forEach((td) => {
      td.addEventListener('click', () => {
        const lkey = td.dataset.lkey;
        if (lkey && state.activeDiff) toggleDiffLine(state.activeFilePath, state.activeDiff, lkey);
      });
    });
    if (state.activeTab === 'changes' && !state.viewingStash && state.activeDiff) {
      document.querySelectorAll('.diff-line-tr, .diff-hunk-tr').forEach((tr) => {
        tr.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          const lkey = tr.dataset.lkey || '';
          const hIdx = Number(tr.dataset.hunkidx);
          const hunk = (state.activeDiff.hunks || []).find((h) => h.index === hIdx);
          const hunkKeys = hunk ? (hunk.lines || []).filter((l) => l.type === 'add' || l.type === 'del').map((l) => l.key) : [];
          state.popupMenu = {
            kind: 'diffLine',
            lineKey: lkey,
            hunkKeys,
            rawText: tr.dataset.rawtext || '',
            x: Math.min(e.clientX, window.innerWidth - 250),
            y: Math.min(e.clientY, window.innerHeight - 200)
          };
          render();
        });
      });
    }

    document.querySelectorAll('.hunk-chk').forEach((hc) => {
      const hIdx = Number(hc.dataset.hunk);
      const hunk = (state.activeDiff && state.activeDiff.hunks || []).find((h) => h.index === hIdx);
      if (hunk) {
        const hKeys = (hunk.lines || []).filter((l) => l.type === 'add' || l.type === 'del').map((l) => l.key);
        const some = hKeys.some((k) => isLineIncluded(state.activeFilePath, k));
        const all = hKeys.length > 0 && hKeys.every((k) => isLineIncluded(state.activeFilePath, k));
        hc.indeterminate = some && !all;
        hc.addEventListener('change', () => toggleDiffHunk(state.activeFilePath, state.activeDiff, hunk));
      }
    });
    document.querySelectorAll('.hunk-expand-btn').forEach((eb) => {
      eb.addEventListener('click', () => {
        state.diffContextLines = state.diffContextLines >= 20 ? 3 : 25;
        loadActiveWorkingDiff(state.activeFilePath);
      });
    });

    // Suggested next steps cards & Stash viewer
    document.querySelectorAll('[data-suggest]').forEach((sb) => {
      sb.addEventListener('click', async () => {
        const s = sb.dataset.suggest;
        if (s === 'editor') await rpc('shell.openEditor', {});
        else if (s === 'finder') await rpc('shell.revealFinder', {});
        else if (s === 'github' && state.git.webUrl) await rpc('shell.openUrl', { url: state.git.webUrl });
        else if (s === 'publish') openModal('publishRepo', {});
        else if (s === 'push') {
          state.syncBusy = true; render();
          const r = await rpc('sync.push', {});
          state.syncBusy = false;
          if (r && r.git) state.git = r.git;
          render();
        }
      });
    });

    const btnStashRow = document.getElementById('btn-stash-row');
    if (btnStashRow) {
      btnStashRow.addEventListener('click', async () => {
        state.viewingStash = !state.viewingStash;
        if (state.viewingStash) {
          const ref = (state.git.stashes && state.git.stashes[0] && state.git.stashes[0].ref) || 'stash@{0}';
          const det = await rpc('stash.detail', { ref });
          state.stashDetail = det;
          const sfiles = (det && det.files) || [];
          if (sfiles.length > 0) {
            state.activeStashFile = sfiles[0].path;
            state.activeStashDiff = await rpc('stash.fileDiff', { ref, path: state.activeStashFile });
          }
        }
        render();
      });
    }
    document.querySelectorAll('.stash-file-item').forEach((row) => {
      row.addEventListener('click', async () => {
        const sp = row.dataset.spath;
        state.activeStashFile = sp;
        const ref = (state.git.stashes && state.git.stashes[0] && state.git.stashes[0].ref) || 'stash@{0}';
        state.activeStashDiff = await rpc('stash.fileDiff', { ref, path: sp });
        render();
      });
    });
    const btnStashRestore = document.getElementById('btn-stash-restore');
    if (btnStashRestore) {
      btnStashRestore.addEventListener('click', async () => {
        const ref = (state.git.stashes && state.git.stashes[0] && state.git.stashes[0].ref) || 'stash@{0}';
        const r = await rpc('stash.restore', { ref, pop: true });
        if (r && r.ok) { state.viewingStash = false; state.git = r.git; syncSelectionWithFiles(state.git.files || []); render(); }
      });
    }
    const btnStashDiscard = document.getElementById('btn-stash-discard');
    if (btnStashDiscard) {
      btnStashDiscard.addEventListener('click', async () => {
        const ref = (state.git.stashes && state.git.stashes[0] && state.git.stashes[0].ref) || 'stash@{0}';
        const r = await rpc('stash.drop', { ref });
        if (r && r.ok) { state.viewingStash = false; state.git = r.git; render(); }
      });
    }

    // Commit composer bindings (including Cmd+Enter to commit!)
    const sumInput = document.getElementById('commit-summary-input');
    if (sumInput) {
      sumInput.addEventListener('input', (e) => {
        state.commitSummary = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const ni = document.getElementById('commit-summary-input');
        if (ni) { ni.focus(); ni.setSelectionRange(pos, pos); }
      });
      sumInput.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); triggerCommitSubmit(); }
      });
    }
    const descInput = document.getElementById('commit-desc-input');
    if (descInput) {
      descInput.addEventListener('input', (e) => { state.commitDesc = e.target.value; });
      descInput.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); triggerCommitSubmit(); }
      });
    }
    const coInput = document.getElementById('coauthors-input');
    if (coInput) coInput.addEventListener('input', (e) => { state.coAuthorsText = e.target.value; });

    const btnCo = document.getElementById('btn-toggle-coauthors');
    if (btnCo) btnCo.addEventListener('click', () => { state.showCoAuthors = !state.showCoAuthors; render(); });
    const btnAmend = document.getElementById('btn-toggle-amend');
    if (btnAmend) {
      btnAmend.addEventListener('click', () => {
        state.amendCommit = !state.amendCommit;
        if (state.amendCommit && !state.commitSummary && state.git.lastCommit && state.git.lastCommit.exists) {
          state.commitSummary = state.git.lastCommit.summary || '';
          state.commitDesc = state.git.lastCommit.body || '';
        }
        render();
      });
    }
    const btnAi = document.getElementById('btn-ai-commit');
    if (btnAi) {
      btnAi.addEventListener('click', async () => {
        if (state.aiBusy) return;
        state.aiBusy = true;
        const r = await rpc('ai.generateCommit', { selectedFiles: Array.from(state.selectedFiles) });
        state.aiBusy = false;
        if (r && r.ok) {
          state.commitSummary = r.summary || '';
          state.commitDesc = r.description || '';
          render();
        }
      });
    }
    const btnCommit = document.getElementById('btn-commit-submit');
    if (btnCommit) btnCommit.addEventListener('click', triggerCommitSubmit);

    const btnUndo = document.getElementById('btn-undo-commit');
    if (btnUndo) {
      btnUndo.addEventListener('click', async () => {
        const lastC = state.git.lastCommit || {};
        const r = await rpc('git.undoCommit', {});
        if (r && r.ok) {
          if (!state.commitSummary && lastC.summary) state.commitSummary = lastC.summary;
          if (!state.commitDesc && lastC.body) state.commitDesc = lastC.body;
          state.git = r.git;
          syncSelectionWithFiles(state.git.files || []);
          render();
        }
      });
    }

    // Unified Context Menu (`[data-mact]`) execution!
    document.querySelectorAll('[data-mact]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const pm = state.popupMenu;
        state.popupMenu = null;
        if (!pm) return;
        const act = btn.dataset.mact;

        if (act === 'file.discard') return requestDiscardFiles([pm.path], false);
        if (act === 'file.stash') { const r = await rpc('stash.create', {}); if (r && r.git) { state.git = r.git; syncSelectionWithFiles([]); } }
        else if (act === 'file.ignore') { const r = await rpc('git.ignorePattern', { pattern: pm.path }); if (r && r.git) { state.git = r.git; syncSelectionWithFiles(state.git.files || []); } }
        else if (act === 'file.ignoreExt') { const r = await rpc('git.ignorePattern', { pattern: `*${pm.ext}` }); if (r && r.git) { state.git = r.git; syncSelectionWithFiles(state.git.files || []); } }
        else if (act === 'file.editor') await rpc('shell.openEditor', { path: pm.path });
        else if (act === 'file.finder') await rpc('shell.revealFinder', { path: pm.path });
        else if (act === 'file.copyRel') await rpc('clipboard.copy', { text: pm.path });
        else if (act === 'file.copyAbs') await rpc('clipboard.copy', { text: `${state.activeRepo}/${pm.path}` });

        else if (act === 'diff.toggleLine' && pm.lineKey) toggleDiffLine(state.activeFilePath, state.activeDiff, pm.lineKey);
        else if (act === 'diff.discardLine' && pm.lineKey) return requestDiscardLines(state.activeFilePath, (state.activeDiff && state.activeDiff.kind) || 'modified', [pm.lineKey]);
        else if (act === 'diff.discardHunk' && pm.hunkKeys) return requestDiscardLines(state.activeFilePath, (state.activeDiff && state.activeDiff.kind) || 'modified', pm.hunkKeys);
        else if (act === 'diff.discardSelected') {
          const selSet = state.partialLines[state.activeFilePath];
          if (selSet) return requestDiscardLines(state.activeFilePath, (state.activeDiff && state.activeDiff.kind) || 'modified', Array.from(selSet));
        }
        else if (act === 'diff.copyLine') await rpc('clipboard.copy', { text: pm.rawText || '' });

        else if (act === 'commit.checkout') { const r = await rpc('history.checkoutCommit', { sha: pm.sha }); if (r && r.git) { state.git = r.git; showToast(`Checked out ${pm.sha.slice(0, 7)}`); } }
        else if (act === 'commit.createBranch') return openModal('newBranch', { base: pm.sha });
        else if (act === 'commit.createTag') return openModal('createTag', { sha: pm.sha });
        else if (act === 'commit.deleteTag' && pm.tags && pm.tags[0]) { const r = await rpc('history.deleteTag', { name: pm.tags[0] }); if (r && r.ok) ensureHistoryLoaded(true); }
        else if (act === 'commit.revert') { const r = await rpc('history.revert', { sha: pm.sha }); if (r && r.git) { state.git = r.git; ensureHistoryLoaded(true); } }
        else if (act === 'commit.cherryPick') { const r = await rpc('history.cherryPick', { sha: pm.sha }); if (r && r.git) { state.git = r.git; ensureHistoryLoaded(true); } }
        else if (act === 'commit.reset') return openModal('confirmReset', { sha: pm.sha, resetMode: 'mixed' });
        else if (act === 'commit.copySha') await rpc('clipboard.copy', { text: pm.sha });
        else if (act === 'commit.viewGh' && state.git.webUrl) await rpc('shell.openUrl', { url: `${state.git.webUrl}/commit/${pm.sha}` });
        else if (act === 'commit.squashRange') { const b = document.getElementById('btn-range-squash'); if (b) return b.click(); }
        else if (act === 'commit.cherryPickRange') {
          for (const s of [...state.selectedCommitShas].reverse()) await rpc('history.cherryPick', { sha: s });
          const r = await rpc('git.refresh', {}); if (r && r.git) state.git = r.git;
          ensureHistoryLoaded(true);
        }
        else if (act === 'commit.copyShas') await rpc('clipboard.copy', { text: state.selectedCommitShas.join('\n') });

        else if (act === 'repo.editor') await rpc('shell.openEditor', { path: pm.path });
        else if (act === 'repo.finder') await rpc('shell.revealFinder', { path: pm.path });
        else if (act === 'repo.terminal') await rpc('shell.openTerminal', {});
        else if (act === 'repo.github' && pm.webUrl) await rpc('shell.openUrl', { url: pm.webUrl });
        else if (act === 'repo.alias') {
          const curAlias = (state.prefs.repoAliases && state.prefs.repoAliases[pm.path]) || '';
          return openModal('changeAlias', { path: pm.path, origName: pm.name, alias: curAlias });
        }
        else if (act === 'repo.remove') return requestRemoveRepo(pm.path, pm.name);

        else if (act === 'br.checkout') {
          state.openFoldout = null;
          const r = await rpc('branch.checkout', { branch: pm.branch, strategy: 'bring' });
          if (r && r.git) { state.git = r.git; syncSelectionWithFiles(state.git.files || []); }
          else if (r && r.needsStashChoice) return openModal('switchBranchStash', { targetBranch: pm.branch });
        }
        else if (act === 'br.newFrom') return openModal('newBranch', { base: pm.branch });
        else if (act === 'br.rename') return openModal('renameBranch', { targetBranch: pm.branch, newName: pm.branch });
        else if (act === 'br.delete') return openModal('deleteBranch', { targetBranch: pm.branch });
        else if (act === 'br.mergeInto') { state.openFoldout = null; const r = await rpc('branch.merge', { source: pm.branch, squash: false }); if (r && r.git) state.git = r.git; }
        else if (act === 'br.rebaseOnto') return openModal('rebaseBranch', { onto: pm.branch });

        else if (act === 'pr.checkout') { state.openFoldout = null; const r = await rpc('gh.checkoutPr', { number: pm.number }); if (r && r.git) state.git = r.git; }
        else if (act === 'pr.checks') return openModal('prChecks', { number: pm.number });
        else if (act === 'pr.openUrl' && pm.url) await rpc('shell.openUrl', { url: pm.url });
        else if (act === 'pr.copyUrl' && pm.url) await rpc('clipboard.copy', { text: pm.url });

        else if (act === 'sync.fetch') return executeMenuCommand('repo.fetch');
        else if (act === 'sync.pull') return executeMenuCommand('repo.pull');
        else if (act === 'sync.pullRebase') {
          state.syncBusy = true; render();
          const r = await rpc('sync.pull', { rebase: true });
          state.syncBusy = false;
          if (r && r.git) state.git = r.git;
          if (r && r.error) showToast(r.error, true);
        }
        else if (act === 'sync.push') return executeMenuCommand('repo.push');
        else if (act === 'sync.forcePush') return requestForcePush();

        render();
      });
    });

    // Modal bindings
    const closeModal = () => { state.modal = null; render(); };
    const mClose = document.getElementById('btn-modal-close');
    const mCancel = document.getElementById('btn-modal-cancel');
    if (mClose) mClose.addEventListener('click', closeModal);
    if (mCancel) mCancel.addEventListener('click', closeModal);

    if (state.modal) {
      const m = state.modal;
      document.querySelectorAll('.modal-tab-switch').forEach((tb) => {
        tb.addEventListener('click', () => { m.tab = tb.dataset.mtab; render(); });
      });
      const cloneFilter = document.getElementById('modal-clone-filter');
      if (cloneFilter) {
        cloneFilter.addEventListener('input', (e) => {
          m.filter = e.target.value;
          const pos = e.target.selectionStart;
          render();
          const nf = document.getElementById('modal-clone-filter');
          if (nf) { nf.focus(); nf.setSelectionRange(pos, pos); }
        });
      }
      document.querySelectorAll('.clone-gh-row').forEach((row) => {
        row.addEventListener('click', () => {
          m.selectedUrl = row.dataset.url;
          m.localPath = `/Volumes/1tb_External/dev/${row.dataset.name}`;
          render();
        });
      });
      const btnBrowse = document.getElementById('btn-modal-browse');
      if (btnBrowse) {
        btnBrowse.addEventListener('click', async () => {
          const r = await rpc('repo.browseFolder', {});
          if (r && r.ok && r.path) { m.localPath = r.path; render(); }
        });
      }
      const brNameIn = document.getElementById('modal-branch-name');
      if (brNameIn) {
        brNameIn.addEventListener('input', (e) => {
          m.name = e.target.value;
          const pos = e.target.selectionStart;
          render();
          const nf = document.getElementById('modal-branch-name');
          if (nf) { nf.focus(); nf.setSelectionRange(pos, pos); }
        });
      }
      document.querySelectorAll('.merge-branch-pick').forEach((row) => {
        row.addEventListener('click', async () => {
          m.source = row.dataset.bname;
          const cmp = await rpc('branch.compare', { base: state.git.branch, target: m.source });
          if (cmp && cmp.ok) {
            m.compareInfo = `This will merge ${cmp.ahead} commit${cmp.ahead === 1 ? '' : 's'} from ${m.source} into ${state.git.branch}.`;
          }
          render();
        });
      });

      // Preferences draft live sync so switching tabs never loses edits!
      const syncPrefDraftFromDom = () => {
        if (!m.draft) m.draft = {};
        const ed = document.getElementById('pref-editor-select'); if (ed) m.draft.externalEditor = ed.value;
        const sh = document.getElementById('pref-shell-select'); if (sh) m.draft.externalShell = sh.value;
        const gn = document.getElementById('pref-git-name'); if (gn) m.draft.gitName = gn.value;
        const ge = document.getElementById('pref-git-email'); if (ge) m.draft.gitEmail = ge.value;
        const db = document.getElementById('pref-def-branch'); if (db) m.draft.defaultBranch = db.value;
        const cd = document.getElementById('pref-chk-discard'); if (cd) m.draft.confirmDiscardChanges = cd.checked;
        const cr = document.getElementById('pref-chk-remove'); if (cr) m.draft.confirmRepositoryRemoval = cr.checked;
        const cf = document.getElementById('pref-chk-force'); if (cf) m.draft.confirmForcePush = cf.checked;
      };
      document.querySelectorAll('[data-psec]').forEach((nb) => {
        nb.addEventListener('click', () => { syncPrefDraftFromDom(); m.section = nb.dataset.psec; render(); });
      });
      const btnRefreshGh = document.getElementById('btn-pref-refresh-gh');
      if (btnRefreshGh) {
        btnRefreshGh.addEventListener('click', async () => {
          state.account = await rpc('gh.account', {});
          render();
        });
      }

      // Repo Settings draft sync across Remote / Ignored / Git Config tabs
      const syncRepoDraftFromDom = () => {
        const ru = document.getElementById('modal-remote-url'); if (ru) m.remoteUrl = ru.value;
        const gi = document.getElementById('modal-gitignore-text'); if (gi) m.gitignoreContent = gi.value;
        const ln = document.getElementById('modal-local-git-name'); if (ln) m.localName = ln.value;
        const le = document.getElementById('modal-local-git-email'); if (le) m.localEmail = le.value;
      };
      document.querySelectorAll('[data-rsec]').forEach((nb) => {
        nb.addEventListener('click', () => { syncRepoDraftFromDom(); m.section = nb.dataset.rsec; render(); });
      });
      document.querySelectorAll('input[name="repo-git-scope"]').forEach((rad) => {
        rad.addEventListener('change', () => { syncRepoDraftFromDom(); m.useLocalGitConfig = rad.value === 'local'; render(); });
      });

      document.querySelectorAll('.theme-choice-card').forEach((tc) => {
        tc.addEventListener('click', async () => {
          const th = tc.dataset.theme;
          state.prefs.theme = th;
          applyThemeAndZoom();
          await rpc('prefs.save', { theme: th });
          render();
        });
      });
      document.querySelectorAll('.pr-check-link').forEach((lk) => {
        lk.addEventListener('click', () => rpc('shell.openUrl', { url: lk.dataset.url }));
      });

      const btnWtAdd = document.getElementById('btn-wt-add');
      if (btnWtAdd) {
        btnWtAdd.addEventListener('click', async () => {
          const wp = (document.getElementById('modal-wt-path') || {}).value || '';
          const wb = (document.getElementById('modal-wt-branch') || {}).value || 'main';
          const r = await rpc('worktree.add', { path: wp, branch: wb });
          if (r && r.ok) { m.worktrees = r.worktrees; m.error = ''; } else if (r) m.error = r.error;
          render();
        });
      }
      document.querySelectorAll('.wt-remove-btn').forEach((rb) => {
        rb.addEventListener('click', async () => {
          const r = await rpc('worktree.remove', { path: rb.dataset.wt });
          if (r && r.ok) m.worktrees = r.worktrees;
          render();
        });
      });

      const mSubmit = document.getElementById('btn-modal-submit');
      if (mSubmit) {
        mSubmit.addEventListener('click', async () => {
          if (m.kind === 'cloneRepo') {
            const url = m.tab === 'url' ? ((document.getElementById('modal-clone-url') || {}).value || '') : (m.selectedUrl || '');
            const lp = ((document.getElementById('modal-clone-path') || {}).value || '');
            m.busy = true; render();
            const r = await rpc('repo.clone', { url, localPath: lp });
            m.busy = false;
            if (r && r.ok && r.init) { state.modal = null; applyInit(r.init); }
            else { m.error = (r && r.error) || 'Clone failed'; render(); }
          } else if (m.kind === 'newRepo') {
            const name = (document.getElementById('modal-newrepo-name') || {}).value || '';
            const description = (document.getElementById('modal-newrepo-desc') || {}).value || '';
            const localPath = (document.getElementById('modal-newrepo-path') || {}).value || '';
            const initReadme = !!(document.getElementById('modal-newrepo-readme') || {}).checked;
            const gitignore = (document.getElementById('modal-newrepo-gi') || {}).value || 'None';
            const license = (document.getElementById('modal-newrepo-lic') || {}).value || 'None';
            const r = await rpc('repo.create', { name, description, localPath, initReadme, gitignore, license });
            if (r && r.ok && r.init) { state.modal = null; applyInit(r.init); }
            else { m.error = (r && r.error) || 'Failed to create repository'; render(); }
          } else if (m.kind === 'publishRepo') {
            const name = (document.getElementById('modal-pub-name') || {}).value || '';
            const description = (document.getElementById('modal-pub-desc') || {}).value || '';
            const isPrivate = !!(document.getElementById('modal-pub-private') || {}).checked;
            const org = (document.getElementById('modal-pub-org') || {}).value || '';
            m.busy = true; render();
            const r = await rpc('gh.publishRepo', { name, description, isPrivate, org });
            m.busy = false;
            if (r && r.ok) { state.git = r.git; state.modal = null; showToast('Repository published to GitHub!'); render(); }
            else { m.error = (r && r.error) || 'Publish failed'; render(); }
          } else if (m.kind === 'newBranch') {
            const name = (document.getElementById('modal-branch-name') || {}).value || '';
            const baseEl = document.querySelector('input[name="br-base"]:checked');
            const base = m.base || (baseEl ? baseEl.value : '');
            const r = await rpc('branch.create', { name, base });
            if (r && r.ok) { state.git = r.git; state.modal = null; render(); }
            else { m.error = (r && r.error) || 'Failed to create branch'; render(); }
          } else if (m.kind === 'renameBranch') {
            const nn = (document.getElementById('modal-rename-input') || {}).value || '';
            const oldB = m.targetBranch || state.git.branch;
            const r = await rpc('branch.rename', { oldName: oldB, newName: nn });
            if (r && r.ok) { state.git = r.git; state.modal = null; render(); }
            else { m.error = (r && r.error) || 'Rename failed'; render(); }
          } else if (m.kind === 'deleteBranch') {
            const delRem = !!(document.getElementById('modal-del-remote') || {}).checked;
            const target = m.targetBranch || state.git.branch;
            if (target === state.git.branch) {
              await rpc('branch.checkout', { branch: state.git.defaultBranch || 'main', strategy: 'bring' });
            }
            const r = await rpc('branch.delete', { name: target, deleteRemote: delRem });
            if (r && r.ok) { state.git = r.git; state.modal = null; render(); }
            else { m.error = (r && r.error) || 'Delete failed'; render(); }
          } else if (m.kind === 'switchBranchStash') {
            const chEl = document.querySelector('input[name="stash-choice"]:checked');
            const strat = chEl ? chEl.value : 'stash';
            const r = await rpc('branch.checkout', { branch: m.targetBranch, strategy: strat });
            if (r && r.ok) { state.git = r.git; state.modal = null; syncSelectionWithFiles(state.git.files || []); render(); }
          } else if (m.kind === 'mergeBranch') {
            const sq = !!(document.getElementById('modal-merge-squash') || {}).checked;
            const r = await rpc('branch.merge', { source: m.source, squash: sq });
            if (r && r.ok) { state.git = r.git; state.modal = null; render(); }
            else { m.error = (r && r.error) || 'Merge conflict or error'; if (r && r.git) state.git = r.git; render(); }
          } else if (m.kind === 'rebaseBranch') {
            const onto = (document.getElementById('modal-rebase-onto') || {}).value || m.onto || 'main';
            const r = await rpc('branch.rebase', { onto });
            if (r && r.ok) { state.git = r.git; state.modal = null; render(); }
            else { m.error = (r && r.error) || 'Rebase stopped with conflicts'; if (r && r.git) state.git = r.git; render(); }
          } else if (m.kind === 'createPr') {
            const title = (document.getElementById('modal-pr-title') || {}).value || '';
            const body = (document.getElementById('modal-pr-body') || {}).value || '';
            const draft = !!(document.getElementById('modal-pr-draft') || {}).checked;
            m.busy = true; render();
            const r = await rpc('gh.createPr', { title, body, base: state.git.defaultBranch || 'main', draft });
            m.busy = false;
            if (r && r.ok) {
              state.modal = null;
              if (r.url) rpc('shell.openUrl', { url: r.url });
              showToast('Pull request created!');
            } else { m.error = (r && r.error) || 'Failed to create PR'; render(); }
          } else if (m.kind === 'createTag') {
            const tn = (document.getElementById('modal-tag-name') || {}).value || '';
            const tm = (document.getElementById('modal-tag-msg') || {}).value || '';
            const r = await rpc('history.createTag', { name: tn, sha: m.sha || 'HEAD', message: tm });
            if (r && r.ok) { state.modal = null; ensureHistoryLoaded(true); }
            else { m.error = (r && r.error) || 'Tag failed'; render(); }
          } else if (m.kind === 'confirmDiscard') {
            if ((document.getElementById('modal-dont-ask-discard') || {}).checked) {
              state.prefs.confirmDiscardChanges = false;
              await rpc('prefs.save', { confirmDiscardChanges: false });
            }
            let r;
            if (m.mode === 'all') r = await rpc('git.discardAll', {});
            else if (m.mode === 'lines') r = await rpc('git.discardLines', { path: m.path, kind: m.fileKind || 'modified', lineKeys: m.lineKeys });
            else r = await rpc('git.discardFiles', { paths: m.paths || [] });
            if (r && r.ok && r.git) {
              if (m.mode === 'lines') delete state.partialLines[m.path];
              state.modal = null;
              state.git = r.git;
              syncSelectionWithFiles(state.git.files || []);
              await loadActiveWorkingDiff(state.activeFilePath);
            } else { m.error = (r && r.error) || 'Discard failed'; render(); }
          } else if (m.kind === 'confirmRemoveRepo') {
            if ((document.getElementById('modal-dont-ask-remove') || {}).checked) {
              state.prefs.confirmRepositoryRemoval = false;
              await rpc('prefs.save', { confirmRepositoryRemoval: false });
            }
            const trash = !!(document.getElementById('modal-remove-trash') || {}).checked;
            const r = await rpc('repo.remove', { path: m.path, moveToTrash: trash });
            state.modal = null;
            if (r && r.init) applyInit(r.init);
          } else if (m.kind === 'confirmForcePush') {
            if ((document.getElementById('modal-dont-ask-force') || {}).checked) {
              state.prefs.confirmForcePush = false;
              await rpc('prefs.save', { confirmForcePush: false });
            }
            state.modal = null;
            state.syncBusy = true; render();
            const r = await rpc('sync.push', { force: true });
            state.syncBusy = false;
            if (r && r.git) state.git = r.git;
            if (r && r.error) showToast(r.error, true);
            render();
          } else if (m.kind === 'confirmReset') {
            const rmEl = document.querySelector('input[name="reset-mode"]:checked');
            const rmode = rmEl ? rmEl.value : 'mixed';
            const r = await rpc('history.reset', { sha: m.sha, mode: rmode });
            state.modal = null;
            if (r && r.git) { state.git = r.git; syncSelectionWithFiles(state.git.files || []); ensureHistoryLoaded(true); }
          } else if (m.kind === 'squashCommits') {
            const sum = (document.getElementById('modal-squash-summary') || {}).value || '';
            const desc = (document.getElementById('modal-squash-desc') || {}).value || '';
            const r = await rpc('history.squashCommits', { baseParent: m.baseParent, summary: sum, description: desc });
            if (r && r.ok) { state.git = r.git; state.modal = null; ensureHistoryLoaded(true); }
            else { m.error = (r && r.error) || 'Squash failed'; render(); }
          } else if (m.kind === 'changeAlias') {
            const al = (document.getElementById('modal-alias-input') || {}).value || '';
            const r = await rpc('repo.setAlias', { path: m.path, alias: al });
            state.modal = null;
            if (r && r.init) applyInit(r.init);
          } else if (m.kind === 'preferences') {
            syncPrefDraftFromDom();
            const d = m.draft || {};
            const patch = {
              externalEditor: d.externalEditor,
              externalShell: d.externalShell,
              defaultBranch: d.defaultBranch,
              confirmDiscardChanges: d.confirmDiscardChanges,
              confirmRepositoryRemoval: d.confirmRepositoryRemoval,
              confirmForcePush: d.confirmForcePush
            };
            Object.assign(state.prefs, patch);
            await rpc('prefs.save', patch);
            if (d.gitName || d.gitEmail) {
              const ur = await rpc('git.setIdentity', { name: d.gitName, email: d.gitEmail, global: true });
              if (ur && ur.user) state.git.user = ur.user;
            }
            state.modal = null;
            render();
          } else if (m.kind === 'repoSettings') {
            syncRepoDraftFromDom();
            if (m.remoteUrl && m.remoteUrl.trim()) {
              const r = await rpc('repo.setRemote', { url: m.remoteUrl.trim() });
              if (r && r.git) state.git = r.git;
            }
            if (m.gitignoreContent !== undefined) {
              const r = await rpc('repo.saveGitignore', { content: m.gitignoreContent });
              if (r && r.git) state.git = r.git;
            }
            if (m.useLocalGitConfig) {
              const ur = await rpc('git.setIdentity', { name: m.localName || '', email: m.localEmail || '', global: false });
              if (ur && ur.user) state.git.user = ur.user;
            } else if (m.globalName || m.globalEmail) {
              const ur = await rpc('git.setIdentity', { name: m.globalName, email: m.globalEmail, global: true });
              if (ur && ur.user) state.git.user = ur.user;
            }
            state.modal = null;
            render();
          }
        });
      }
    }
  }

  function applyInit(msg) {
    state.prefs = Object.assign(state.prefs, msg.prefs || {});
    applyThemeAndZoom();
    state.repos = msg.repos || [];
    state.activeRepo = msg.activeRepo || '';
    state.git = msg.git || state.git;
    state.branches = msg.branches || state.branches;
    state.account = msg.account || state.account;
    if (msg.cloneUrlPending) {
      openModal('cloneRepo', { tab: 'url', selectedUrl: msg.cloneUrlPending });
    }
    if (msg.firstDiff && msg.firstDiff.path) {
      state.activeFilePath = msg.firstDiff.path;
      state.activeDiff = msg.firstDiff;
    }
    syncSelectionWithFiles(Array.isArray(state.git.files) ? state.git.files : []);
    if (state.git.isGitHub && state.prsLoadedRepo !== state.activeRepo) {
      state.prsLoadedRepo = state.activeRepo;
      rpc('gh.prs', {}).then((r) => {
        state.pullRequests = (r && r.prs) || [];
        render();
      });
    }
    render();
  }

  function connectWS() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws`);
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.type === 'hot_reload') {
        if (msg.target === 'css') {
          const link = document.getElementById('lgit-css');
          if (link) link.href = `/desktop.css?t=${Date.now()}`;
        } else {
          location.reload();
        }
        return;
      }
      if (msg.type === 'command') {
        executeMenuCommand(msg.command);
        return;
      }
      if (msg.type === 'init') {
        applyInit(msg);
        return;
      }
      if (msg.type === 'rpc_result' && pendingRpc.has(msg.id)) {
        const resolve = pendingRpc.get(msg.id);
        pendingRpc.delete(msg.id);
        resolve(msg.result);
      }
    };
    ws.onclose = () => setTimeout(connectWS, 400);
  }

  // Global click-away listener for context menus & popovers + keyboard shortcuts
  window.addEventListener('mousedown', (e) => {
    if (state.popupMenu && !e.target.closest('.context-menu-popup')) {
      state.popupMenu = null;
      render();
    }
    if (state.showDiffGear && !e.target.closest('#diff-gear-popover') && !e.target.closest('#btn-diff-gear')) {
      state.showDiffGear = false;
      render();
    }
    if (state.showFilterOpts && !e.target.closest('.filter-opts-popover') && !e.target.closest('#btn-filter-opts')) {
      state.showFilterOpts = false;
      render();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.popupMenu || state.modal || state.openFoldout || state.showDiffGear || state.showFilterOpts || state.diffSearchOpen) {
        state.popupMenu = null; state.modal = null; state.openFoldout = null; state.showDiffGear = false; state.showFilterOpts = false;
        if (state.diffSearchOpen) { state.diffSearchOpen = false; state.diffSearchQuery = ''; }
        render();
      }
      return;
    }
    if (e.metaKey && !e.altKey && !e.ctrlKey) {
      const k = e.key.toLowerCase();
      if (!e.shiftKey && k === '1') { e.preventDefault(); executeMenuCommand('view.changes'); }
      else if (!e.shiftKey && k === '2') { e.preventDefault(); executeMenuCommand('view.history'); }
      else if (!e.shiftKey && k === 't') { e.preventDefault(); executeMenuCommand('view.repoList'); }
      else if (!e.shiftKey && k === 'b') { e.preventDefault(); executeMenuCommand('view.branchList'); }
      else if (!e.shiftKey && k === 'l') { e.preventDefault(); executeMenuCommand('view.toggleFileFilter'); }
      else if (!e.shiftKey && k === 'f') { e.preventDefault(); executeMenuCommand('edit.find'); }
      else if (!e.shiftKey && k === ',') { e.preventDefault(); executeMenuCommand('app.preferences'); }
      else if (!e.shiftKey && k === '/') { e.preventDefault(); executeMenuCommand('help.shortcuts'); }
      else if (e.shiftKey && k === 'b') { e.preventDefault(); executeMenuCommand('branch.compare'); }
      else if (e.shiftKey && k === 'n') { e.preventDefault(); executeMenuCommand('branch.new'); }
    }
  });

  setTimeout(() => {
    render();
    connectWS();
  }, 10);
})();
