// diff_helpers.js - Primer Syntax Highlighter, Search Match Highlighter & 4-Mode Image Diff Renderer
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const TOKEN_RE = /(\/\/.*$|#(?!!).*$|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(fn|mut|imut|import|return|if|else|for|in|while|break|continue|try|catch|and|or|not|true|false|null|undefined|function|const|let|var|class|export|default|async|await|new|this|typeof|switch|case|static|struct|typedef|enum|union|void|int|long|double|float|char|size_t|uint8_t|uint32_t|uint64_t|bool|signed|unsigned|include|define|ifdef|endif|pub|use|impl|match|def|from|as)\b|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)(?=\s*\()/gm;

  function highlightSegment(text, isMarkdown) {
    if (!text) return '';
    if (isMarkdown && /^\s*#{1,6}\s/.test(text)) {
      return `<span class="syn-hdr">${esc(text)}</span>`;
    }
    let out = '';
    let last = 0;
    TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = TOKEN_RE.exec(text)) !== null) {
      if (m.index > last) out += esc(text.slice(last, m.index));
      if (m[1]) out += `<span class="syn-cmt">${esc(m[1])}</span>`;
      else if (m[2]) out += `<span class="syn-str">${esc(m[2])}</span>`;
      else if (m[3]) out += `<span class="syn-kw">${esc(m[3])}</span>`;
      else if (m[4]) out += `<span class="syn-num">${esc(m[4])}</span>`;
      else if (m[5]) out += `<span class="syn-fn">${esc(m[5])}</span>`;
      last = m.index + m[0].length;
    }
    if (last < text.length) out += esc(text.slice(last));
    return out;
  }

  function highlightWithSearch(rawText, searchQuery, hitCounter, activeHitIdx, isMarkdown) {
    if (!searchQuery) {
      return highlightSegment(rawText, isMarkdown);
    }
    const qLow = searchQuery.toLowerCase();
    const tLow = rawText.toLowerCase();
    let idx = tLow.indexOf(qLow);
    if (idx < 0) return highlightSegment(rawText, isMarkdown);

    let out = '';
    let pos = 0;
    while (idx >= 0) {
      if (idx > pos) out += highlightSegment(rawText.slice(pos, idx), false);
      const hitIdx = hitCounter.count++;
      const isCur = hitIdx === activeHitIdx;
      const matched = rawText.slice(idx, idx + searchQuery.length);
      out += `<mark class="diff-find-hit ${isCur ? 'current' : ''}" data-hit="${hitIdx}">${esc(matched)}</mark>`;
      pos = idx + searchQuery.length;
      idx = tLow.indexOf(qLow, pos);
    }
    if (pos < rawText.length) out += highlightSegment(rawText.slice(pos), false);
    return out;
  }

  function renderCodeLine(rawText, innerSpanInfo, searchQuery, hitCounter, activeHitIdx, filePath) {
    const isMd = /\.(md|markdown)$/i.test(filePath || '');
    if (searchQuery) {
      return highlightWithSearch(rawText || '', searchQuery, hitCounter, activeHitIdx, isMd);
    }
    if (innerSpanInfo) {
      const { pre, mid, suf, cls } = innerSpanInfo;
      return highlightSegment(pre, false) + `<span class="${cls}">${highlightSegment(mid, false)}</span>` + highlightSegment(suf, false);
    }
    return highlightSegment(rawText || '', isMd);
  }

  function computeInnerSpans(hunks) {
    const spanMap = new Map();
    for (const h of (hunks || [])) {
      const lines = h.lines || [];
      let i = 0;
      while (i < lines.length) {
        if (lines[i].type === 'del') {
          const dels = [];
          while (i < lines.length && lines[i].type === 'del') { dels.push(lines[i]); i++; }
          const adds = [];
          while (i < lines.length && lines[i].type === 'add') { adds.push(lines[i]); i++; }
          if (dels.length === adds.length && dels.length <= 14) {
            for (let k = 0; k < dels.length; k++) {
              const a = dels[k].text || '';
              const b = adds[k].text || '';
              if (a === b) continue;
              let pre = 0;
              const minLen = Math.min(a.length, b.length);
              while (pre < minLen && a[pre] === b[pre]) pre++;
              let suf = 0;
              while (suf < (minLen - pre) && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
              const aMid = a.slice(pre, a.length - suf);
              const bMid = b.slice(pre, b.length - suf);
              if (aMid.length > 0 && aMid.length < a.length) {
                spanMap.set(dels[k].key, { pre: a.slice(0, pre), mid: aMid, suf: a.slice(a.length - suf), cls: 'inner-del' });
              }
              if (bMid.length > 0 && bMid.length < b.length) {
                spanMap.set(adds[k].key, { pre: b.slice(0, pre), mid: bMid, suf: b.slice(b.length - suf), cls: 'inner-add' });
              }
            }
          }
        } else {
          i++;
        }
      }
    }
    return spanMap;
  }

  function renderImageDiff(diff, state) {
    const mode = (diff.oldImage && diff.newImage) ? (state.imageDiffMode || '2up') : '2up';
    const pct = state.imageSliderPct !== undefined ? state.imageSliderPct : 50;
    let stage = '';

    if (mode === '2up' || !diff.oldImage || !diff.newImage) {
      stage = `
        <div class="image-diff-stage">
          ${diff.oldImage ? `
            <div class="image-diff-card">
              <div class="image-checkerboard old-img"><img src="${diff.oldImage}" alt="Before" /></div>
              <div class="image-meta-caption">Deleted / Before (${(diff.oldSize / 1024).toFixed(1)} KB)</div>
            </div>
          ` : ''}
          ${diff.newImage ? `
            <div class="image-diff-card">
              <div class="image-checkerboard new-img"><img src="${diff.newImage}" alt="After" /></div>
              <div class="image-meta-caption">Added / After (${(diff.newSize / 1024).toFixed(1)} KB)</div>
            </div>
          ` : ''}
        </div>
      `;
    } else if (mode === 'swipe') {
      stage = `
        <div style="display:flex;flex-direction:column;align-items:center;padding:24px;gap:12px;">
          <div class="image-checkerboard">
            <div class="image-overlay-box">
              <img src="${diff.newImage}" alt="After" style="max-width:440px;max-height:380px;display:block;" />
              <div class="image-swipe-clip" style="width:${pct}%;">
                <img src="${diff.oldImage}" alt="Before" style="max-width:440px;max-height:380px;display:block;" />
              </div>
            </div>
          </div>
          <input type="range" id="img-diff-slider" min="0" max="100" value="${pct}" style="width:320px;" />
          <div class="image-meta-caption">Swipe Left (Before) ↔ Right (After): ${pct}%</div>
        </div>
      `;
    } else if (mode === 'onion') {
      stage = `
        <div style="display:flex;flex-direction:column;align-items:center;padding:24px;gap:12px;">
          <div class="image-checkerboard">
            <div class="image-overlay-box">
              <img src="${diff.oldImage}" alt="Before" style="max-width:440px;max-height:380px;display:block;" />
              <img src="${diff.newImage}" alt="After" style="position:absolute;inset:0;max-width:440px;max-height:380px;opacity:${pct / 100};" />
            </div>
          </div>
          <input type="range" id="img-diff-slider" min="0" max="100" value="${pct}" style="width:320px;" />
          <div class="image-meta-caption">Onion Skin Opacity: ${pct}%</div>
        </div>
      `;
    } else {
      stage = `
        <div style="display:flex;flex-direction:column;align-items:center;padding:24px;gap:12px;">
          <div class="image-checkerboard" style="background:#000;">
            <div class="image-overlay-box">
              <img src="${diff.oldImage}" alt="Before" style="max-width:440px;max-height:380px;display:block;" />
              <img src="${diff.newImage}" alt="After" style="position:absolute;inset:0;max-width:440px;max-height:380px;mix-blend-mode:difference;" />
            </div>
          </div>
          <div class="image-meta-caption">Pixel Difference Blend (black = identical pixels)</div>
        </div>
      `;
    }

    const switcher = (diff.oldImage && diff.newImage) ? `
      <div style="display:flex;justify-content:center;padding-bottom:20px;">
        <div class="image-mode-switcher">
          <button type="button" class="img-mode-btn ${mode === '2up' ? 'active' : ''}" data-imode="2up">2-up</button>
          <button type="button" class="img-mode-btn ${mode === 'swipe' ? 'active' : ''}" data-imode="swipe">Swipe</button>
          <button type="button" class="img-mode-btn ${mode === 'onion' ? 'active' : ''}" data-imode="onion">Onion Skin</button>
          <button type="button" class="img-mode-btn ${mode === 'diff' ? 'active' : ''}" data-imode="diff">Difference</button>
        </div>
      </div>
    ` : '';

    return `<div class="diff-scroll-container">${stage}${switcher}</div>`;
  }

  window.LGitDiffHelpers = {
    computeInnerSpans,
    renderCodeLine,
    renderImageDiff
  };
})();
