// modals.js - Complete 1:1 GitHub Desktop v4.0.1 Modals & Confirmation Dialogs
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.LGitModals = {
    render(state) {
      const m = state.modal;
      if (!m) return '';
      const kind = m.kind;

      if (kind === 'cloneRepo') return this.renderCloneModal(state, m);
      if (kind === 'newRepo') return this.renderNewRepoModal(state, m);
      if (kind === 'publishRepo') return this.renderPublishRepoModal(state, m);
      if (kind === 'newBranch') return this.renderNewBranchModal(state, m);
      if (kind === 'renameBranch') return this.renderRenameBranchModal(state, m);
      if (kind === 'deleteBranch') return this.renderDeleteBranchModal(state, m);
      if (kind === 'switchBranchStash') return this.renderSwitchStashModal(state, m);
      if (kind === 'mergeBranch') return this.renderMergeModal(state, m);
      if (kind === 'rebaseBranch') return this.renderRebaseModal(state, m);
      if (kind === 'createPr') return this.renderCreatePrModal(state, m);
      if (kind === 'createTag') return this.renderCreateTagModal(state, m);
      if (kind === 'worktrees') return this.renderWorktreesModal(state, m);
      if (kind === 'preferences') return this.renderPreferencesModal(state, m);
      if (kind === 'repoSettings') return this.renderRepoSettingsModal(state, m);
      if (kind === 'confirmDiscard') return this.renderConfirmDiscardModal(state, m);
      if (kind === 'confirmRemoveRepo') return this.renderConfirmRemoveRepoModal(state, m);
      if (kind === 'confirmForcePush') return this.renderConfirmForcePushModal(state, m);
      if (kind === 'confirmReset') return this.renderConfirmResetModal(state, m);
      if (kind === 'squashCommits') return this.renderSquashCommitsModal(state, m);
      if (kind === 'changeAlias') return this.renderChangeAliasModal(state, m);
      if (kind === 'prChecks') return this.renderPrChecksModal(state, m);
      if (kind === 'shortcuts' || kind === 'about') return this.renderInfoModal(state, m);
      return '';
    },

    wrap(title, bodyHtml, footerHtml, extraCls, tabsHtml) {
      return `
        <div class="modal-overlay" id="modal-overlay">
          <div class="ghd-modal ${extraCls || ''}">
            <div class="ghd-modal-header">
              <span>${esc(title)}</span>
              <button type="button" class="ghd-modal-close" id="btn-modal-close">${window.octicon('x', '', 15)}</button>
            </div>
            ${tabsHtml || ''}
            ${bodyHtml}
            ${footerHtml ? `<div class="ghd-modal-footer">${footerHtml}</div>` : ''}
          </div>
        </div>
      `;
    },

    renderPublishRepoModal(state, m) {
      const defName = m.name !== undefined ? m.name : (state.git.name || '');
      const priv = m.isPrivate !== undefined ? m.isPrivate : true;
      return this.wrap(
        'Publish Repository',
        `<div class="ghd-modal-body">
          <div class="form-hint">Publish this local repository to <strong>GitHub.com</strong> (${esc((state.account && state.account.login) || 'authenticated account')}).</div>
          <div class="form-field">
            <label>Name</label>
            <input id="modal-pub-name" class="form-input" type="text" value="${esc(defName)}" />
          </div>
          <div class="form-field">
            <label>Description</label>
            <input id="modal-pub-desc" class="form-input" type="text" placeholder="Optional repository description" value="${esc(m.description || '')}" />
          </div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-pub-private" ${priv ? 'checked' : ''} />
            <span>Keep this code private</span>
          </label>
          <div class="form-field">
            <label>Organization (optional)</label>
            <input id="modal-pub-org" class="form-input" type="text" placeholder="None (publish under personal account)" value="${esc(m.org || '')}" />
          </div>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit" ${m.busy ? 'disabled' : ''}>${m.busy ? 'Publishing…' : 'Publish Repository'}</button>`
      );
    },

    renderConfirmDiscardModal(state, m) {
      let msg = '';
      if (m.mode === 'all') {
        msg = `Are you sure you want to discard all uncommitted changes in <strong>${esc(state.git.name)}</strong>?`;
      } else if (m.mode === 'lines') {
        const cnt = (m.lineKeys || []).length;
        msg = `Are you sure you want to discard <strong>${cnt} changed line${cnt === 1 ? '' : 's'}</strong> in <code>${esc(m.path)}</code>?`;
      } else {
        const paths = m.paths || [];
        msg = paths.length === 1
          ? `Are you sure you want to discard all changes to <code>${esc(paths[0])}</code>?`
          : `Are you sure you want to discard all changes to <strong>${paths.length} files</strong>?`;
      }
      return this.wrap(
        m.mode === 'lines' ? 'Discard Selected Changes' : 'Discard Changes',
        `<div class="ghd-modal-body">
          <div>${msg}</div>
          <div class="form-hint">Changes can be restored from Trash only for untracked files; modified lines cannot be recovered once discarded.</div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-dont-ask-discard" />
            <span>Do not show this message again</span>
          </label>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn danger" id="btn-modal-submit">Discard Changes</button>`
      );
    },

    renderConfirmRemoveRepoModal(state, m) {
      const rname = m.name || (m.path || '').split('/').pop();
      return this.wrap(
        'Remove Repository',
        `<div class="ghd-modal-body">
          <div>Are you sure you want to remove the repository <strong>${esc(rname)}</strong> from Lube Git?</div>
          <div class="form-hint">${esc(m.path)}</div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-remove-trash" />
            <span>Also move this repository to Trash</span>
          </label>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-dont-ask-remove" />
            <span>Do not show this message again</span>
          </label>
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn danger" id="btn-modal-submit">Remove</button>`
      );
    },

    renderConfirmForcePushModal(state, m) {
      const br = state.git.branch || 'main';
      return this.wrap(
        'Are you sure you want to force push?',
        `<div class="ghd-modal-body">
          <div>Force pushing (<code>--force-with-lease</code>) will rewrite history on <strong>origin/${esc(br)}</strong>. Other collaborators working on this branch may need to reset their local branches.</div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-dont-ask-force" />
            <span>Do not show this message again</span>
          </label>
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn danger" id="btn-modal-submit">Begin Force Push</button>`
      );
    },

    renderConfirmResetModal(state, m) {
      const mode = m.resetMode || 'mixed';
      return this.wrap(
        'Reset Branch to Commit',
        `<div class="ghd-modal-body">
          <div>Reset <strong>${esc(state.git.branch)}</strong> to commit <code>${esc((m.sha || '').slice(0, 8))}</code>:</div>
          <label class="popover-option"><input type="radio" name="reset-mode" value="soft" ${mode === 'soft' ? 'checked' : ''} /> <span><strong>Soft</strong> — Keep all subsequent changes staged</span></label>
          <label class="popover-option"><input type="radio" name="reset-mode" value="mixed" ${mode === 'mixed' ? 'checked' : ''} /> <span><strong>Mixed</strong> — Keep all subsequent changes in working directory</span></label>
          <label class="popover-option"><input type="radio" name="reset-mode" value="hard" ${mode === 'hard' ? 'checked' : ''} /> <span style="color:var(--color-deleted);"><strong>Hard</strong> — Permanently discard all subsequent commits and local edits</span></label>
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn danger" id="btn-modal-submit">Reset Branch</button>`
      );
    },

    renderSquashCommitsModal(state, m) {
      return this.wrap(
        `Squash ${m.count || 2} Commits`,
        `<div class="ghd-modal-body">
          <div class="form-hint">Squashing <strong>${m.count || 2}</strong> commits into a single commit on <strong>${esc(state.git.branch)}</strong>:</div>
          <div class="form-field">
            <label>Summary</label>
            <input id="modal-squash-summary" class="form-input" type="text" value="${esc(m.summary || '')}" />
          </div>
          <div class="form-field">
            <label>Description</label>
            <textarea id="modal-squash-desc" class="form-textarea">${esc(m.description || '')}</textarea>
          </div>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Squash Commits</button>`
      );
    },

    renderChangeAliasModal(state, m) {
      return this.wrap(
        'Change Repository Alias',
        `<div class="ghd-modal-body">
          <div class="form-hint">Create a custom display alias for <strong>${esc(m.origName || '')}</strong> (leave empty to restore repository name).</div>
          <div class="form-field">
            <label>Alias</label>
            <input id="modal-alias-input" class="form-input" type="text" placeholder="${esc(m.origName || '')}" value="${esc(m.alias || '')}" />
          </div>
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Change Alias</button>`
      );
    },

    renderPrChecksModal(state, m) {
      const checks = m.checks || [];
      let rows = '';
      for (const c of checks) {
        const conc = (c.conclusion || c.status || '').toUpperCase();
        const dotCls = (conc === 'SUCCESS') ? 'success' : ((conc === 'FAILURE' || conc === 'ERROR') ? 'failure' : 'pending');
        rows += `
          <div class="foldout-list-row" style="justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="pr-status-dot ${dotCls}"></span>
              <span style="font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(c.name)}</span>
            </div>
            ${c.url ? `<button type="button" class="icon-ghost-btn pr-check-link" data-url="${esc(c.url)}">${window.octicon('linkExternal', '', 12)} <span>Logs</span></button>` : `<span class="form-hint">${esc(conc)}</span>`}
          </div>
        `;
      }
      return this.wrap(
        `Checks for Pull Request #${m.number}`,
        `<div class="ghd-modal-body">
          <div class="clone-repo-list" style="height:210px;">
            ${m.loading ? '<div style="padding:18px;color:var(--text-secondary-color);">Loading GitHub Actions checks…</div>' : (rows || '<div style="padding:18px;color:var(--text-secondary-color);">No CI check runs reported for this pull request.</div>')}
          </div>
        </div>`,
        `<button type="button" class="primer-btn primary" id="btn-modal-cancel">Close</button>`
      );
    },

    renderCloneModal(state, m) {
      const tab = m.tab || 'github';
      const tabsHtml = `
        <div class="ghd-modal-tabs">
          <button type="button" class="repo-tab-btn modal-tab-switch ${tab === 'github' ? 'active' : ''}" data-mtab="github">
            ${window.octicon('markGithub', '', 13)} <span>GitHub.com</span>
          </button>
          <button type="button" class="repo-tab-btn modal-tab-switch ${tab === 'url' ? 'active' : ''}" data-mtab="url">
            ${window.octicon('globe', '', 13)} <span>URL</span>
          </button>
        </div>
      `;

      let inner = '';
      if (tab === 'github') {
        const q = (m.filter || '').trim().toLowerCase();
        const ghRepos = (m.ghRepos || []).filter((r) => !q || (r.nameWithOwner || '').toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q));
        let rows = '';
        for (const r of ghRepos) {
          const sel = m.selectedUrl === r.url ? 'selected' : '';
          const ic = r.isPrivate ? 'lock' : (r.isFork ? 'repoForked' : 'repo');
          rows += `
            <div class="foldout-list-row clone-gh-row ${sel}" data-url="${esc(r.url)}" data-name="${esc(r.name)}">
              ${window.octicon(ic, '', 14)}
              <span style="font-weight:500;">${esc(r.nameWithOwner)}</span>
            </div>
          `;
        }
        inner = `
          <div class="form-field">
            <input id="modal-clone-filter" class="form-input" type="text" placeholder="Filter your repositories" value="${esc(m.filter || '')}" />
          </div>
          <div class="clone-repo-list">
            ${m.loading ? '<div style="padding:18px;color:var(--text-secondary-color);">Loading repositories from GitHub.com…</div>' : (rows || '<div style="padding:18px;color:var(--text-secondary-color);">No matching GitHub repositories.</div>')}
          </div>
          <div class="form-field">
            <label>Local Path</label>
            <div style="display:flex;gap:8px;">
              <input id="modal-clone-path" class="form-input" type="text" value="${esc(m.localPath || '/Volumes/1tb_External/dev/')}" />
              <button type="button" class="primer-btn" id="btn-modal-browse">Choose…</button>
            </div>
          </div>
        `;
      } else {
        inner = `
          <div class="form-field">
            <label>Repository URL or GitHub username and repository</label>
            <input id="modal-clone-url" class="form-input" type="text" placeholder="https://github.com/owner/repo.git or owner/repo" value="${esc(m.selectedUrl || '')}" />
          </div>
          <div class="form-field">
            <label>Local Path</label>
            <div style="display:flex;gap:8px;">
              <input id="modal-clone-path" class="form-input" type="text" value="${esc(m.localPath || '/Volumes/1tb_External/dev/')}" />
              <button type="button" class="primer-btn" id="btn-modal-browse">Choose…</button>
            </div>
          </div>
        `;
      }

      return this.wrap(
        'Clone a Repository',
        `<div class="ghd-modal-body">${inner}${m.error ? `<div style="color:var(--color-deleted);font-size:12px;">${esc(m.error)}</div>` : ''}</div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit" ${m.busy ? 'disabled' : ''}>${m.busy ? 'Cloning…' : 'Clone'}</button>`,
        '',
        tabsHtml
      );
    },

    renderNewRepoModal(state, m) {
      const body = `
        <div class="ghd-modal-body">
          <div class="form-field">
            <label>Name</label>
            <input id="modal-newrepo-name" class="form-input" type="text" placeholder="my-awesome-project" value="${esc(m.name || '')}" />
          </div>
          <div class="form-field">
            <label>Description</label>
            <input id="modal-newrepo-desc" class="form-input" type="text" placeholder="Optional project description" value="${esc(m.description || '')}" />
          </div>
          <div class="form-field">
            <label>Local Path</label>
            <div style="display:flex;gap:8px;">
              <input id="modal-newrepo-path" class="form-input" type="text" value="${esc(m.localPath || '/Volumes/1tb_External/dev')}" />
              <button type="button" class="primer-btn" id="btn-modal-browse">Choose…</button>
            </div>
          </div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-newrepo-readme" ${m.initReadme ? 'checked' : ''} />
            <span>Initialize this repository with a README</span>
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div class="form-field">
              <label>Git Ignore</label>
              <select id="modal-newrepo-gi" class="form-select">
                ${['None', 'Lube', 'C / C++', 'Node', 'Python', 'Rust'].map((x) => `<option value="${x}" ${m.gitignore === x ? 'selected' : ''}>${x}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label>License</label>
              <select id="modal-newrepo-lic" class="form-select">
                ${['None', 'MIT', 'Apache-2.0'].map((x) => `<option value="${x}" ${m.license === x ? 'selected' : ''}>${x}</option>`).join('')}
              </select>
            </div>
          </div>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>
      `;
      return this.wrap(
        'Create a New Repository',
        body,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Create Repository</button>`
      );
    },

    renderNewBranchModal(state, m) {
      const cur = state.git.branch || 'main';
      const defB = state.git.defaultBranch || 'main';
      const slug = (m.name || '').trim().replace(/\s+/g, '-');
      const body = `
        <div class="ghd-modal-body">
          <div class="form-field">
            <label>Name</label>
            <input id="modal-branch-name" class="form-input" type="text" placeholder="feature/awesome-change" value="${esc(m.name || '')}" />
            ${slug && slug !== (m.name || '').trim() ? `<div class="form-hint">Will be created as <strong>${esc(slug)}</strong></div>` : ''}
          </div>
          ${cur !== defB && !m.base ? `
            <div class="form-field">
              <label>Create branch based on…</label>
              <label class="popover-option"><input type="radio" name="br-base" value="${esc(defB)}" checked /> <span>${esc(defB)} (default branch)</span></label>
              <label class="popover-option"><input type="radio" name="br-base" value="${esc(cur)}" /> <span>${esc(cur)} (current branch)</span></label>
            </div>
          ` : `<div class="form-hint">Your new branch will be based on <strong>${esc(m.base || cur)}</strong>.</div>`}
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>
      `;
      return this.wrap(
        'Create a Branch',
        body,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Create Branch</button>`
      );
    },

    renderRenameBranchModal(state, m) {
      const target = m.targetBranch || state.git.branch || 'main';
      return this.wrap(
        'Rename Branch',
        `<div class="ghd-modal-body">
          <div class="form-field">
            <label>Rename <strong>${esc(target)}</strong> to:</label>
            <input id="modal-rename-input" class="form-input" type="text" value="${esc(m.newName || target)}" />
          </div>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Rename ${esc(target)}</button>`
      );
    },

    renderDeleteBranchModal(state, m) {
      const target = m.targetBranch || state.git.branch || 'main';
      return this.wrap(
        'Delete Branch',
        `<div class="ghd-modal-body">
          <div>Delete branch <strong>${esc(target)}</strong>? This action cannot be undone.</div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-del-remote" />
            <span>Yes, delete this branch on the remote</span>
          </label>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn danger" id="btn-modal-submit">Delete</button>`
      );
    },

    renderSwitchStashModal(state, m) {
      const cur = state.git.branch || 'main';
      const target = m.targetBranch || 'main';
      return this.wrap(
        'Switch Branch',
        `<div class="ghd-modal-body">
          <div>You have changes on this branch. What would you like to do with them?</div>
          <label class="popover-option">
            <input type="radio" name="stash-choice" value="stash" checked />
            <span>Leave my changes on <strong>${esc(cur)}</strong> (Stash them)</span>
          </label>
          <label class="popover-option">
            <input type="radio" name="stash-choice" value="bring" />
            <span>Bring my changes to <strong>${esc(target)}</strong></span>
          </label>
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Switch Branch</button>`
      );
    },

    renderMergeModal(state, m) {
      const cur = state.git.branch || 'main';
      const locals = ((state.branches && state.branches.local) || []).filter((b) => b.name !== cur);
      let rows = '';
      for (const b of locals) {
        const sel = m.source === b.name ? 'selected' : '';
        rows += `
          <div class="foldout-list-row merge-branch-pick ${sel}" data-bname="${esc(b.name)}">
            ${window.octicon('gitBranch', '', 14)}
            <span>${esc(b.name)}</span>
            <span class="foldout-row-sub">${esc(b.relativeDate)}</span>
          </div>
        `;
      }
      return this.wrap(
        `Merge into ${cur}`,
        `<div class="ghd-modal-body">
          <div class="clone-repo-list" style="height:190px;">
            ${rows || '<div style="padding:18px;color:var(--text-secondary-color);">Create another branch first to merge into ' + esc(cur) + '.</div>'}
          </div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-merge-squash" ${m.squash ? 'checked' : ''} />
            <span>Squash and merge into single commit</span>
          </label>
          ${m.compareInfo ? `<div class="form-hint">${esc(m.compareInfo)}</div>` : ''}
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit" ${!m.source ? 'disabled' : ''}>Merge into ${esc(cur)}</button>`
      );
    },

    renderRebaseModal(state, m) {
      const cur = state.git.branch || 'main';
      const locals = ((state.branches && state.branches.local) || []).filter((b) => b.name !== cur);
      return this.wrap(
        `Rebase ${cur}`,
        `<div class="ghd-modal-body">
          <div class="form-field">
            <label>Choose a base branch to rebase <strong>${esc(cur)}</strong> onto:</label>
            <select id="modal-rebase-onto" class="form-select">
              ${locals.map((b) => `<option value="${esc(b.name)}" ${m.onto === b.name ? 'selected' : ''}>${esc(b.name)}</option>`).join('') || `<option value="origin/${esc(state.git.defaultBranch || 'main')}">origin/${esc(state.git.defaultBranch || 'main')}</option>`}
            </select>
          </div>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Begin Rebase</button>`
      );
    },

    renderCreatePrModal(state, m) {
      const cur = state.git.branch || 'main';
      const defB = state.git.defaultBranch || 'main';
      return this.wrap(
        'Create Pull Request',
        `<div class="ghd-modal-body">
          <div class="form-hint">Opening a pull request from <strong>${esc(cur)}</strong> into <strong>${esc(defB)}</strong></div>
          <div class="form-field">
            <label>Title</label>
            <input id="modal-pr-title" class="form-input" type="text" placeholder="Pull request title" value="${esc(m.title || cur)}" />
          </div>
          <div class="form-field">
            <label>Description</label>
            <textarea id="modal-pr-body" class="form-textarea" placeholder="Summary of changes…">${esc(m.body || '')}</textarea>
          </div>
          <label class="popover-option">
            <input type="checkbox" class="lgit-checkbox" id="modal-pr-draft" />
            <span>Create as draft pull request</span>
          </label>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit" ${m.busy ? 'disabled' : ''}>${m.busy ? 'Creating…' : 'Create Pull Request'}</button>`
      );
    },

    renderCreateTagModal(state, m) {
      return this.wrap(
        'Create a Tag',
        `<div class="ghd-modal-body">
          <div class="form-field">
            <label>Tag Name</label>
            <input id="modal-tag-name" class="form-input" type="text" placeholder="v0.2.0" value="${esc(m.name || '')}" />
          </div>
          <div class="form-field">
            <label>Annotation Message (optional)</label>
            <input id="modal-tag-msg" class="form-input" type="text" placeholder="Release notes summary" value="${esc(m.message || '')}" />
          </div>
          <div class="form-hint">Target commit: <code>${esc((m.sha || 'HEAD').slice(0, 8))}</code></div>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Create Tag</button>`
      );
    },

    renderWorktreesModal(state, m) {
      const wts = m.worktrees || [];
      let rows = '';
      for (const w of wts) {
        rows += `
          <div class="foldout-list-row" style="justify-content:space-between;">
            <div style="min-width:0;">
              <div style="font-weight:600;">${esc(w.branch || 'detached')} <span style="opacity:0.65;font-family:var(--font-family-monospace);font-size:11px;">(${esc(w.shortSha)})</span></div>
              <div style="font-size:11px;color:var(--text-secondary-color);">${esc(w.path)}</div>
            </div>
            ${!w.isMain ? `<button type="button" class="primer-btn danger wt-remove-btn" data-wt="${esc(w.path)}">Remove</button>` : '<span class="form-hint">Main</span>'}
          </div>
        `;
      }
      return this.wrap(
        'Manage Git Worktrees',
        `<div class="ghd-modal-body">
          <div class="clone-repo-list" style="height:170px;">${rows}</div>
          <div style="display:grid;grid-template-columns:1fr 140px auto;gap:8px;align-items:end;">
            <div class="form-field"><label>New Worktree Path</label><input id="modal-wt-path" class="form-input" type="text" placeholder="/Volumes/1tb_External/dev/wt-feature" /></div>
            <div class="form-field"><label>Branch</label><input id="modal-wt-branch" class="form-input" type="text" placeholder="main" /></div>
            <button type="button" class="primer-btn primary" id="btn-wt-add">Add</button>
          </div>
          ${m.error ? `<div style="color:var(--color-deleted);">${esc(m.error)}</div>` : ''}
        </div>`,
        `<button type="button" class="primer-btn primary" id="btn-modal-cancel">Done</button>`,
        'wide'
      );
    },

    renderPreferencesModal(state, m) {
      const sec = m.section || 'appearance';
      const acc = state.account || {};
      const draft = m.draft || {};
      let content = '';

      if (sec === 'accounts') {
        content = `
          <div style="font-size:14px;font-weight:600;">GitHub.com</div>
          ${acc.loggedIn ? `
            <div style="display:flex;align-items:center;gap:12px;padding:12px;border:1px solid var(--box-border-color);border-radius:6px;background:var(--box-alt-background-color);">
              <span class="author-avatar" style="width:40px;height:40px;">${acc.avatarUrl ? `<img src="${esc(acc.avatarUrl)}" alt="" />` : esc(acc.login.slice(0,2).toUpperCase())}</span>
              <div style="flex:1;">
                <div style="font-weight:600;font-size:13px;">${esc(acc.name || acc.login)}</div>
                <div style="color:var(--text-secondary-color);font-size:12px;">@${esc(acc.login)} • Authenticated via GitHub CLI (gh)</div>
              </div>
              <button type="button" class="primer-btn" id="btn-pref-refresh-gh">Refresh</button>
            </div>
          ` : `<div class="form-hint">Run <code>gh auth login</code> in Terminal to connect your GitHub.com account.</div>`}
        `;
      } else if (sec === 'integrations') {
        content = `
          <div class="form-field">
            <label>External Editor</label>
            <select id="pref-editor-select" class="form-select">
              ${['Lube Code', 'Visual Studio Code', 'Cursor', 'Xcode'].map((x) => `<option value="${x}" ${draft.externalEditor === x ? 'selected' : ''}>${x}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label>Shell</label>
            <select id="pref-shell-select" class="form-select">
              ${['Terminal', 'iTerm2'].map((x) => `<option value="${x}" ${draft.externalShell === x ? 'selected' : ''}>${x}</option>`).join('')}
            </select>
          </div>
        `;
      } else if (sec === 'git') {
        content = `
          <div class="form-field">
            <label>Name (Global Git Config)</label>
            <input id="pref-git-name" class="form-input" type="text" value="${esc(draft.gitName || '')}" />
          </div>
          <div class="form-field">
            <label>Email (Global Git Config)</label>
            <input id="pref-git-email" class="form-input" type="text" value="${esc(draft.gitEmail || '')}" />
          </div>
          <div class="form-field">
            <label>Default branch name for new repositories</label>
            <input id="pref-def-branch" class="form-input" type="text" value="${esc(draft.defaultBranch || 'main')}" />
          </div>
        `;
      } else if (sec === 'appearance') {
        const curTh = (state.prefs && state.prefs.theme) || 'dark';
        content = `
          <div style="font-weight:600;">Application Theme</div>
          <div class="theme-cards-grid">
            <div class="theme-choice-card ${curTh === 'light' ? 'selected' : ''}" data-theme="light">
              <div class="theme-preview-box" style="background:#ffffff;">
                <div style="height:14px;background:#24292e;"></div>
                <div style="flex:1;display:flex;"><div style="width:35%;background:#f6f8fa;border-right:1px solid #e1e4e8;"></div><div style="flex:1;padding:5px;"><div style="height:6px;background:#cdffd8;margin-bottom:3px;"></div><div style="height:6px;background:#ffdce0;"></div></div></div>
              </div>
              <div style="font-weight:600;text-align:center;">Light</div>
            </div>
            <div class="theme-choice-card ${curTh === 'dark' ? 'selected' : ''}" data-theme="dark">
              <div class="theme-preview-box" style="background:#24292e;">
                <div style="height:14px;background:#1d2125;"></div>
                <div style="flex:1;display:flex;"><div style="width:35%;background:#1d2125;border-right:1px solid #141414;"></div><div style="flex:1;padding:5px;"><div style="height:6px;background:#113a1b;margin-bottom:3px;"></div><div style="height:6px;background:#450c0f;"></div></div></div>
              </div>
              <div style="font-weight:600;text-align:center;">Dark</div>
            </div>
            <div class="theme-choice-card ${curTh === 'high-contrast' ? 'selected' : ''}" data-theme="high-contrast">
              <div class="theme-preview-box" style="background:#0a0c10;">
                <div style="height:14px;background:#010409;border-bottom:1px solid #7a828e;"></div>
                <div style="flex:1;display:flex;"><div style="width:35%;background:#010409;border-right:1px solid #7a828e;"></div><div style="flex:1;padding:5px;"><div style="height:6px;background:#1f7a38;margin-bottom:3px;"></div><div style="height:6px;background:#a81c2b;"></div></div></div>
              </div>
              <div style="font-weight:600;text-align:center;">High Contrast</div>
            </div>
          </div>
        `;
      } else {
        content = `
          <div style="font-weight:600;">Show a confirmation dialog before…</div>
          <label class="popover-option"><input type="checkbox" class="lgit-checkbox" id="pref-chk-discard" ${draft.confirmDiscardChanges !== false ? 'checked' : ''} /> <span>Discarding changes</span></label>
          <label class="popover-option"><input type="checkbox" class="lgit-checkbox" id="pref-chk-remove" ${draft.confirmRepositoryRemoval !== false ? 'checked' : ''} /> <span>Removing repositories</span></label>
          <label class="popover-option"><input type="checkbox" class="lgit-checkbox" id="pref-chk-force" ${draft.confirmForcePush !== false ? 'checked' : ''} /> <span>Force pushing</span></label>
        `;
      }

      const navItems = [
        ['accounts', 'person', 'Accounts'],
        ['integrations', 'code', 'Integrations'],
        ['git', 'gitCommit', 'Git'],
        ['appearance', 'eye', 'Appearance'],
        ['prompts', 'check', 'Prompts']
      ].map(([id, ic, lbl]) => `
        <button type="button" class="prefs-nav-item ${sec === id ? 'active' : ''}" data-psec="${id}">
          ${window.octicon(ic, '', 14)} <span>${lbl}</span>
        </button>
      `).join('');

      return this.wrap(
        'Settings',
        `<div class="prefs-split-layout">
          <div class="prefs-nav-col">${navItems}</div>
          <div class="prefs-content-col">${content}</div>
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Save</button>`,
        'wide'
      );
    },

    renderRepoSettingsModal(state, m) {
      const sec = m.section || 'remote';
      let content = '';
      if (sec === 'remote') {
        content = `
          <div class="form-field">
            <label>Primary remote repository (origin)</label>
            <input id="modal-remote-url" class="form-input" type="text" value="${esc(m.remoteUrl !== undefined ? m.remoteUrl : (state.git.remoteUrl || ''))}" placeholder="https://github.com/owner/repo.git" />
          </div>
        `;
      } else if (sec === 'ignored') {
        content = `
          <div class="form-field" style="flex:1;">
            <label>Ignored Files (.gitignore)</label>
            <textarea id="modal-gitignore-text" class="form-textarea" style="min-height:220px;">${esc(m.gitignoreContent || '')}</textarea>
          </div>
        `;
      } else {
        const useLocal = !!m.useLocalGitConfig;
        content = `
          <div style="font-weight:600;">For this repository I wish to…</div>
          <label class="popover-option"><input type="radio" name="repo-git-scope" value="global" ${!useLocal ? 'checked' : ''} /> <span>Use my global Git config (${esc(m.globalName || '')} &lt;${esc(m.globalEmail || '')}&gt;)</span></label>
          <label class="popover-option"><input type="radio" name="repo-git-scope" value="local" ${useLocal ? 'checked' : ''} /> <span>Use a local Git config</span></label>
          ${useLocal ? `
            <div class="form-field"><label>Local Name</label><input id="modal-local-git-name" class="form-input" type="text" value="${esc(m.localName || '')}" /></div>
            <div class="form-field"><label>Local Email</label><input id="modal-local-git-email" class="form-input" type="text" value="${esc(m.localEmail || '')}" /></div>
          ` : ''}
        `;
      }

      return this.wrap(
        'Repository Settings',
        `<div class="prefs-split-layout" style="min-height:300px;">
          <div class="prefs-nav-col">
            <button type="button" class="prefs-nav-item ${sec === 'remote' ? 'active' : ''}" data-rsec="remote">${window.octicon('globe', '', 14)} <span>Remote</span></button>
            <button type="button" class="prefs-nav-item ${sec === 'ignored' ? 'active' : ''}" data-rsec="ignored">${window.octicon('diffIgnored', '', 14)} <span>Ignored Files</span></button>
            <button type="button" class="prefs-nav-item ${sec === 'gitconfig' ? 'active' : ''}" data-rsec="gitconfig">${window.octicon('gitCommit', '', 14)} <span>Git Config</span></button>
          </div>
          <div class="prefs-content-col">${content}</div>
        </div>`,
        `<button type="button" class="primer-btn" id="btn-modal-cancel">Cancel</button>
         <button type="button" class="primer-btn primary" id="btn-modal-submit">Save</button>`,
        'wide'
      );
    },

    renderInfoModal(state, m) {
      if (m.kind === 'about') {
        return this.wrap(
          'About Lube Git',
          `<div class="ghd-modal-body" style="align-items:center;text-align:center;padding:28px 20px;">
            <div style="width:56px;height:56px;border-radius:14px;background:#0366d6;color:#fff;display:flex;align-items:center;justify-content:center;">
              ${window.octicon('gitPullRequest', '', 28)}
            </div>
            <div style="font-size:18px;font-weight:600;">Lube Git (lgit) v0.1.0</div>
            <div style="color:var(--text-secondary-color);max-width:410px;line-height:1.5;">
              100% GitHub Desktop v4.0.1 functionality & Primer visual design rebuilt natively from scratch in Lube + pure C99 AppKit/WebKit (~3.8 MB footprint vs 1.1 GB Electron).
            </div>
          </div>`,
          `<button type="button" class="primer-btn primary" id="btn-modal-cancel">Close</button>`
        );
      }
      return this.wrap(
        'Keyboard Shortcuts',
        `<div class="ghd-modal-body">
          <div style="display:grid;grid-template-columns:1fr auto;gap:8px 16px;font-size:12px;">
            <span>Show Changes / History</span><code>⌘1 / ⌘2</code>
            <span>Repository List / Branches List</span><code>⌘T / ⌘B</code>
            <span>Filter Changed Files / Find in Diff</span><code>⌘L / ⌘F</code>
            <span>Commit Changes</span><code>⌘↩</code>
            <span>New / Add Local / Clone Repository</span><code>⌘N / ⌘O / ⇧⌘O</code>
            <span>New / Rename / Delete Branch</span><code>⇧⌘N / ⇧⌘R / ⇧⌘D</code>
            <span>Compare / Merge / Squash / Rebase</span><code>⇧⌘B / ⇧⌘M / ⇧⌘H / ⇧⌘E</code>
            <span>Push / Pull / Fetch</span><code>⌘P / ⇧⌘P / ⇧⌘T</code>
            <span>Open in Lube Code / Finder / Terminal</span><code>⇧⌘A / ⇧⌘F / ⌃\`</code>
            <span>Zoom In / Out / Reset / Settings</span><code>⌘+ / ⌘- / ⌘0 / ⌘,</code>
          </div>
        </div>`,
        `<button type="button" class="primer-btn primary" id="btn-modal-cancel">Done</button>`
      );
    }
  };
})();
