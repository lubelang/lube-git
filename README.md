<div align="center">

# Lube Git (`lgit`)

**100% GitHub Desktop v4.0.1 workflows & Primer visual fidelity — rebuilt natively from scratch in [Lube](https://lubelang.org) + pure C99.**

[![Version](https://img.shields.io/badge/version-0.1.0-0969da?style=flat-square)](https://github.com/lubelang/lube-git/releases/tag/v0.1.0)
[![App Bundle](https://img.shields.io/badge/macOS_.app-3.9_MB_(290x_smaller)-2da44e?style=flat-square)](https://github.com/lubelang/lube-git/releases/tag/v0.1.0)
[![Binary](https://img.shields.io/badge/binary-568_KB-8250df?style=flat-square)](https://lubelang.org)
[![Core](https://img.shields.io/badge/stack-Lube_%2B_Pure_C99-bf8700?style=flat-square)](https://lubelang.org)
[![Companion](https://img.shields.io/badge/editor-Lube_Code_(lcode)-0969da?style=flat-square)](https://lubecode.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-24292f?style=flat-square)](./LICENSE)

<br />

<img src="docs/screenshots/hero-dark-diff.png" alt="Lube Git Dark Theme Unified Diff & Partial Line Staging" width="100%" />

</div>

---

## Why Lube Git?

Stock GitHub Desktop bundles Chromium and Node.js via Electron (`1.1 GB` on disk). **Lube Git (`lgit`)** implements the complete GitHub Desktop `v4.0.1` experience — Primer **Dark**, **Light**, and **High Contrast** themes, all **382 official vector Octicons**, interactive gutter hunk/line staging, Split & 4-mode Image diffs, History branch compare, conflict resolution, and GitHub CLI (`gh`) PR workflows — in a **`568 KB`** compiled Lube binary and a **`3.9 MB`** native macOS `NSWindow` + `WKWebView` bundle (**~290× smaller**, zero Electron, zero external dependencies).

| Metric | Lube Git (`Lube Git.app` / `lgit`) | GitHub Desktop (`v4.0.1` Electron) | Improvement |
| :--- | :--- | :--- | :--- |
| **Installed macOS `.app` Size** | **`3.9 MB`** | `1,100 MB` (`1.1 GB`) | **~290× smaller** |
| **Standalone Compiled Binary** | **`568 KB`** (`lube --build --small`) | Electron + Chromium framework | **Self-contained** |
| **Bundled Runtime Dependencies** | **`0`** (`fs`, `net`, `sys`, `lgit_os` C99) | Chromium + V8 + Node.js | **Zero Electron tax** |
| **Live Self-Modifying Dev Reload** | **`< 50 ms`** (`lube --hot src/main.lube`) | Multi-minute webpack/Electron build | **Instant stateful HMR** |

---

## Visual Tour

| Split Diff, Partial Line Staging & AI Commit | Primer Light Theme (`#24292e` Toolbar + `#ffffff` Canvas) |
| :---: | :---: |
| <img src="docs/screenshots/split-diff-ai-commit.png" alt="Split Diff and AI Commit Composer" width="100%" /> | <img src="docs/screenshots/light-theme.png" alt="Primer Light Theme" width="100%" /> |

| Live Merge Conflict Resolver (`Use Ours` / `Use Theirs`) | 4-Mode Image Diff (`2-up` · `Swipe` · `Onion Skin` · `Difference`) |
| :---: | :---: |
| <img src="docs/screenshots/merge-conflict-resolver.png" alt="Merge Conflict Resolver" width="100%" /> | <img src="docs/screenshots/image-diff-swipe.png" alt="4-Mode Image Diff Swipe" width="100%" /> |

---

## Complete Feature Set

- **1:1 GitHub Desktop Chrome & Primer Themes**:
  - macOS transparent hidden titlebar (`26px`) flowing into the `50px` 3-slot top toolbar (`Current Repository` `⌘T`, `Current Branch` `⌘B` with live PR `#number` + CI check dot, and `Fetch / Pull / Push / Publish` with ahead/behind badges & split Force-Push/Rebase menu).
  - Resizable left sidebar (`Changes` `⌘1` | `History` `⌘2`), instant **Dark**, **Light**, and **High Contrast** themes, Zoom (`⌘+`/`⌘-`/`⌘0`), and complete native macOS `NSMenu` bar.
- **Changes, Context-Invariant Partial Line Staging & Commit Composer**:
  - Filter changed files (`⌘L`) with filter-mode popover (`All`, `Included`, `Excluded`, `New`, `Modified`, `Deleted`, `Conflicted`).
  - Click any gutter line number or hunk checkbox to include/exclude individual `+`/`-` lines (`git apply --cached --unidiff-zero`), or right-click any diff line/hunk to **Discard Single Line / Hunk** (`git apply --reverse --unidiff-zero`) without losing other edits in the file.
  - Commit Composer with GitHub avatar, **Copilot/AI Commit Message Generator**, **Co-Authors (`Co-authored-by:`)**, **Amend Last Commit**, `⌘↩` commit shortcut, and **Undo Last Commit** (`git reset --soft HEAD~1`).
- **Unified, Split, Syntax-Highlighted, Image & Stash Diff Viewers**:
  - Primer syntax highlighting (`--syntax-*`) layered with character/word-level inner diff highlights (`.inner-add` / `.inner-del`), **Unified** and **Split (Side-by-Side)** views, **Hide Whitespace (`-w`)**, expandable context, and **`⌘F` In-Diff Search**.
  - **4-Mode Image Diff** (`2-up`, `Swipe`, `Onion Skin`, `Difference`), Zero-Changes **Suggested Next Steps** (`Open in Lube Code` `⇧⌘A`, `Show in Finder` `⇧⌘F`, `View on GitHub` `⇧⌘G`, `Publish repository`), and full **Stashed Changes** viewer (`Restore` / `Discard`).
- **History, Branch Compare, Multi-Commit Squash, Conflicts, PRs & Worktrees**:
  - Searchable commit history with branch/tag badges, **Compare to Branch (`⇧⌘B`)**, **Multi-Commit Range Selection (`⇧-click` / `⌘-click`)** with combined range diff and **Squash N Commits**, plus `Checkout Commit`, `Revert`, `Cherry-pick`, `Create/Delete Tag`, and `Reset (`Soft`/`Mixed`/`Hard`)`.
  - Live **Merge & Rebase Conflict Resolver** (`Use Ours`, `Use Theirs`, `Mark Resolved`, `Continue`, `Abort`), **Git Worktrees** manager (`⌥⌘W`), **Clone from GitHub.com**, **Publish Repository**, **Open Pull Requests & CI Check Runs** via `gh`, and per-repository **Local vs. Global Git Config**.

---

## Install & Build from Source

### Download Prebuilt macOS Release (`arm64`)
Grab **`LubeGit-0.1.0-macos-arm64.dmg`** (`3.3 MB`) from [**Releases (`v0.1.0`)**](https://github.com/lubelang/lube-git/releases/tag/v0.1.0), drag **Lube Git.app** to `/Applications`, and optionally click **Lube Git → Install Command Line Tool…** to install `lgit`.

### Build from Source (~2 Seconds)

Requires the [Lube compiler (`v0.1.0+`)](https://lubelang.org) and a C99 compiler (`clang` / `cc`):

```sh
git clone https://github.com/lubelang/lube-git.git
cd lube-git

# Compile C99 plugin (src/c/lgit_os.c), standalone ./lgit binary, /Applications/Lube Git.app & CLI symlinks
make install

# Run in live self-modifying hot-reload mode (< 50 ms stateful updates on save)
make hot
```

### CLI Usage (`lgit`)

```sh
lgit                           # Open Lube Git (restores last active repository)
lgit /path/to/repository       # Open or switch active Lube Git window to repository
lgit clone owner/repo          # Open Lube Git Clone Repository dialog pre-filled
lgit --status                  # Print running Lube Git server status
lgit --version                 # Print Lube Git version
```

---

## Project Layout

```text
lube-git/
├── src/
│   ├── c/lgit_os.c        # Zero-dependency C99 macOS AppKit/WebKit/NSMenu/JSON/WebSocket plugin
│   ├── main.lube          # Entry point, CLI dispatcher & Cocoa/TCP event loop
│   ├── server.lube        # Non-blocking HTTP + WebSocket RPC server & --hot watcher
│   ├── git_engine.lube    # Status, unified/split/range diffs, partial line staging, conflicts & worktrees
│   ├── github_service.lube# GitHub CLI (gh) auth, clone, PRs, CI checks, Lube Code launcher & AI commit
│   ├── menus.lube         # 1:1 macOS NSMenu bar & keyboard accelerators
│   ├── state.lube         # Persistent ~/.lgit preferences, repo discovery & aliases
│   └── cli.lube           # lgit CLI argument parser & live IPC client
├── ui/
│   ├── desktop.css        # Primer Light (:root), Dark (.theme-dark) & High-Contrast (.theme-high-contrast)
│   ├── octicons.js        # All 382 official GitHub Desktop vector SVG Octicons
│   ├── diff_helpers.js    # Primer syntax highlighter, Cmd+F hit highlighter & 4-mode image diff
│   ├── modals.js          # All repository, branch, PR, conflict, reset, squash & settings dialogs
│   └── app.js             # Reactive frontend workbench & keyboard/context-menu router
└── Makefile               # Builds lgit_os.dylib, 568 KB ./lgit, Lube Git.app, and .dmg/.tar.gz
```

## Ecosystem

- [**Lube Programming Language**](https://lubelang.org) — Pure-C99 language, compiler, VM, and 18 built-in plugins (`https://github.com/lubelang/lube`)
- [**Lube Code (`lcode`)**](https://lubecode.org) — `3.44 MB` native VS Code-compatible IDE built in Lube + C99 (`https://github.com/lubelang/lube-code`)
- [**Lube Editors**](https://github.com/lubelang/lube-editors) — Official VS Code / Lube Code language extension

## License

[MIT](./LICENSE)
