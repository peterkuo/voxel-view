'use strict';

const el = id => document.getElementById(id);
const STORAGE_LANG_KEY = 'voxel-view.language';
const STORAGE_STATE_KEY = 'voxel-view.state.v1';
const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_UNDO = 60;
const SIN_E = 0.50;
const COS_E = Math.sqrt(1 - SIN_E * SIN_E);

// Language setup
const languageSelect = el('language');
let langChoice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { langChoice ||= matchLanguage(localStorage.getItem(STORAGE_LANG_KEY)); } catch {}
el('version').textContent = RELEASE;
languageSelect.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) languageSelect.add(new Option(text.name, code));

function currentLang() {
  return langChoice || detectLanguage(navigator.languages, navigator.language);
}

function tr(key) {
  const code = currentLang();
  return (messages[code] && messages[code][key]) || messages.en[key] || key;
}

// Persistent state (schemaVersion: 1)
let appState = {
  schemaVersion: 1,
  solvedLevels: [],
  sound: true,
  guide: true,
  lastLevel: 1,
  freeDraft: []
};

function sanitizeBlocks(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!Array.isArray(item) || item.length !== 3) continue;
    const [x, y, z] = item;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) continue;
    if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE || z < 0 || z >= GRID_SIZE) continue;
    const key = `${x},${y},${z}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([x, y, z]);
    if (out.length >= TOTAL_CELLS) break;
  }
  return out;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    if (Array.isArray(parsed.solvedLevels)) {
      appState.solvedLevels = [...new Set(
        parsed.solvedLevels.filter(n => Number.isInteger(n) && n >= 1 && n <= LEVELS.length)
      )];
    }
    if (typeof parsed.sound === 'boolean') appState.sound = parsed.sound;
    if (typeof parsed.guide === 'boolean') appState.guide = parsed.guide;
    if (Number.isInteger(parsed.lastLevel) && parsed.lastLevel >= 1 && parsed.lastLevel <= LEVELS.length) {
      appState.lastLevel = parsed.lastLevel;
    }
    if (Array.isArray(parsed.freeDraft)) {
      appState.freeDraft = sanitizeBlocks(parsed.freeDraft);
    }
  } catch {
    // Gracefully fall back to defaults on corrupt data.
  }
}

// A page writes only its own change. Never copy its old set of wins back.
function mergeProgress(data, change, completed) {
  const previous = data?.schemaVersion === 1 ? data : {};
  const solved = new Set(Array.isArray(previous.solvedLevels) ? previous.solvedLevels : []);
  if (completed != null) solved.add(completed);
  return { ...previous, schemaVersion: 1, ...change,
    solvedLevels: LEVELS.filter(level => solved.has(level.id)).map(level => level.id) };
}

function saveState(change, completed) {
  function commit() {
    try {
      let data;
      try { data = JSON.parse(localStorage.getItem(STORAGE_STATE_KEY)); } catch {}
      const next = mergeProgress(data, change, completed);
      // Clearing the record ends a generation, including delayed storage events.
      if (!navigator.locks?.request && !next.generation) {
        next.generation = Date.now().toString(36) + Math.random().toString(36);
      }
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(next));
      updateProgress(next.solvedLevels);
    } catch { /* Keep the current puzzle playable in restricted storage. */ }
  }
  if (navigator.locks?.request) navigator.locks.request(STORAGE_STATE_KEY, commit).catch(commit);
  else commit();
}

function updateProgress(ids) {
  appState.solvedLevels = ids;
  el('solvedProgress').textContent = ids.length + ' / ' + LEVELS.length;
  if (el('levelDialog').open) renderLevelGrid();
}

window.addEventListener('storage', event => {
  if (event.key !== null && event.key !== STORAGE_STATE_KEY) return;
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_STATE_KEY));
    // Older engines without Web Locks may race another read/modify/write.
    // Reconcile only the incoming operation, never this tab's stale snapshot.
    if (!navigator.locks?.request && event.newValue && data) {
      const incoming = JSON.parse(event.newValue);
      if (!data.generation || incoming.generation !== data.generation) {
        updateProgress(mergeProgress(data, {}).solvedLevels);
        return;
      }
      const added = mergeProgress(incoming, {}).solvedLevels;
      const missing = added.filter(id => !data.solvedLevels?.includes(id));
      if (missing.length) {
        const merged = missing.reduce((row, id) => mergeProgress(row, {}, id), data);
        localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(merged));
        updateProgress(merged.solvedLevels);
        return;
      }
    }
    updateProgress(mergeProgress(data, {}).solvedLevels);
  } catch {}
});

loadState();

// Runtime scene state
let mode = 'challenge'; // 'challenge' | 'free' | 'custom'
let levelIndex = Math.max(0, Math.min(LEVELS.length - 1, appState.lastLevel - 1));
let customTargetBlocks = null;
let voxels = new Uint8Array(GRID_SIZE * GRID_SIZE * GRID_SIZE);
let undoStack = [];
const levelDrafts = new Map();
let freeDraftState = {
  voxels: blocksToVoxels(appState.freeDraft),
  undoStack: []
};
let tool = 'add'; // 'add' | 'remove'
let yaw = 0;
let targetYaw = 0;
let animFrame = 0;
let hitFaces = [];
let hoverTarget = null;
let hintBlock = null;
let solved = false;
let solvedCelebrated = false;
let toastTimer = 0;
let audioCtx = null;
window.addEventListener('pagehide', () => {
  if (audioCtx) audioCtx.close().catch(() => {});
  audioCtx = null;
});

function hasUnsavedWork() {
  return countBlocks() > 0 && !solved;
}
window.hasUnsavedWork = hasUnsavedWork;

// Error escape hatch (ignore benign ResizeObserver loop notifications)
function showErrorBanner(event) {
  const msg = String(event?.message || event?.reason?.message || event?.reason || '');
  if (/ResizeObserver loop/i.test(msg)) return;
  const banner = el('errorBanner');
  if (banner) banner.hidden = false;
}
window.addEventListener('error', showErrorBanner);
window.addEventListener('unhandledrejection', showErrorBanner);

el('errorReload').onclick = () => history.go(0);
el('errorReset').onclick = () => {
  try {
    localStorage.removeItem(STORAGE_STATE_KEY);
    localStorage.removeItem(STORAGE_LANG_KEY);
  } catch {}
  location.hash = '';
  history.go(0);
};

// WebAudio tactile wooden sound (strictly gesture-triggered, zero keep-alive)
function getAudio() {
  if (!appState.sound) return null;
  if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    } catch { return null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playWoodTap(kind, layerY = 0) {
  const ctx = getAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  if (kind === 'add') {
    const base = 240 + layerY * 32;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base * 1.18, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.065);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  } else if (kind === 'remove') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.07);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (kind === 'turn') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.032);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  } else if (kind === 'undo') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.06);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }
}

function playSolvedChime() {
  const ctx = getAudio();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99]; // C5, E5, G5 gentle marimba triad
  notes.forEach((freq, i) => {
    const start = ctx.currentTime + i * 0.095;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.11, start + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.65);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.68);
  });
}

// Voxel helpers
function blocksToVoxels(list) {
  const arr = new Uint8Array(GRID_SIZE * GRID_SIZE * GRID_SIZE);
  if (list) {
    for (const [x, y, z] of list) {
      if (inBounds(x, y, z)) arr[blockIndex(x, y, z)] = 1;
    }
  }
  return arr;
}

function voxelsCount(arr) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) n += arr[i];
  return n;
}

function saveCurrentDraft() {
  if (mode === 'free') {
    freeDraftState = {
      voxels: new Uint8Array(voxels),
      undoStack: undoStack.map(s => new Uint8Array(s))
    };
    appState.freeDraft = getBlocks();
    saveState({ freeDraft: appState.freeDraft });
  } else if (mode === 'challenge') {
    levelDrafts.set(levelIndex, {
      voxels: new Uint8Array(voxels),
      undoStack: undoStack.map(s => new Uint8Array(s))
    });
  }
}

function syncFreeDraft() {
  if (mode !== 'free') return;
  freeDraftState = {
    voxels: new Uint8Array(voxels),
    undoStack: undoStack.map(s => new Uint8Array(s))
  };
  appState.freeDraft = getBlocks();
  saveState({ freeDraft: appState.freeDraft });
}

function getBlocks() {
  const list = [];
  for (let i = 0; i < voxels.length; i++) {
    if (voxels[i]) list.push(indexToBlock(i));
  }
  return list;
}

function countBlocks() {
  let n = 0;
  for (let i = 0; i < voxels.length; i++) n += voxels[i];
  return n;
}

function inBounds(x, y, z) {
  return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE && z >= 0 && z < GRID_SIZE;
}

function hasBlock(x, y, z) {
  return inBounds(x, y, z) && voxels[blockIndex(x, y, z)] === 1;
}

function pushUndo() {
  undoStack.push(new Uint8Array(voxels));
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  el('undoBtn').disabled = undoStack.length === 0;
}

function setBlocks(list, clearUndo = false) {
  voxels = new Uint8Array(GRID_SIZE * GRID_SIZE * GRID_SIZE);
  if (list) {
    for (const [x, y, z] of list) {
      if (inBounds(x, y, z)) voxels[blockIndex(x, y, z)] = 1;
    }
  }
  if (clearUndo) undoStack = [];
  hintBlock = null;
  solvedCelebrated = false;
  el('undoBtn').disabled = undoStack.length === 0;
}

function getTargetBlocks() {
  if (mode === 'challenge') return LEVELS[levelIndex].blocks;
  if (mode === 'custom' && customTargetBlocks) return customTargetBlocks;
  return null;
}

// Toast (Top Layer popover when supported, never shifts layout)
function showToast(text) {
  const node = el('toast');
  node.textContent = text;
  node.hidden = false;
  try {
    if (typeof node.showPopover === 'function' && !node.matches(':popover-open')) {
      node.showPopover();
    }
  } catch {}
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    try {
      if (typeof node.hidePopover === 'function' && node.matches(':popover-open')) {
        node.hidePopover();
      }
    } catch {}
    node.hidden = true;
  }, 2100);
}

// Translation & R034 bold-keyed help
function buildHelpSteps() {
  const host = el('helpSteps');
  host.replaceChildren();
  const pairs = [
    ['helpBuild', 'helpBuildStrong'],
    ['helpRotate', 'helpRotateStrong'],
    ['helpViews', 'helpViewsStrong'],
    ['helpShare', 'helpShareStrong'],
    ['helpKeys', 'helpKeysStrong']
  ];
  for (const [bodyKey, strongKey] of pairs) {
    const p = document.createElement('p');
    const text = tr(bodyKey);
    const key = tr(strongKey);
    const pos = key ? text.indexOf(key) : -1;
    if (pos >= 0) {
      p.append(text.slice(0, pos));
      const b = document.createElement('strong');
      b.textContent = key;
      p.append(b, text.slice(pos + key.length));
    } else {
      p.textContent = text;
    }
    host.append(p);
  }
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle;
  languageSelect.options[0].textContent = t.auto;
  languageSelect.value = langChoice || 'auto';

  for (const [id, key] of [
    ['language', 'language'],
    ['help', 'help'],
    ['close', 'close'],
    ['closeLevels', 'close'],
    ['closeShare', 'close'],
    ['prevLevel', 'prevLevel'],
    ['nextLevel', 'nextLevel'],
    ['rotateLeft', 'rotateLeft'],
    ['resetView', 'resetView'],
    ['rotateRight', 'rotateRight'],
    ['isoCanvas', 'canvasLabel'],
    ['svgTop', 'topView'],
    ['svgFront', 'frontView'],
    ['svgRight', 'rightView']
  ]) {
    const node = el(id);
    if (node) node.setAttribute('aria-label', t[key]);
  }
  const resetBtn = el('resetView');
  if (resetBtn) resetBtn.title = t.resetView;
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (t[key]) node.textContent = t[key];
  }
  const fb = el('feedback');
  if (fb) {
    const params = new URLSearchParams({ app: 'voxel-view', v: RELEASE, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  buildHelpSteps();
  updateUI();
  renderCanvas();
}

languageSelect.onchange = () => {
  langChoice = matchLanguage(languageSelect.value);
  try {
    if (langChoice) localStorage.setItem(STORAGE_LANG_KEY, langChoice);
    else localStorage.removeItem(STORAGE_LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};
window.addEventListener('languagechange', () => { if (!langChoice) translate(); });

// Projections SVG rendering
function drawProjectionSVG(svgId, current, target, isMatched) {
  const svg = el(svgId);
  const ns = SVG_NS;
  svg.replaceChildren();

  const mk = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };

  // Faint drafting board background
  svg.append(mk('rect', {
    x: 2, y: 2, width: 96, height: 96, rx: 5,
    fill: isMatched ? '#f9f3e4' : '#f4f1ea',
    stroke: isMatched ? '#c8972e' : '#d9d2c4',
    'stroke-width': isMatched ? 1.8 : 1
  }));

  const pad = 6;
  const cell = (100 - pad * 2) / GRID_SIZE; // 17.6

  // Grid lines
  for (let i = 1; i < GRID_SIZE; i++) {
    const pos = pad + i * cell;
    svg.append(mk('line', {
      x1: pos, y1: pad, x2: pos, y2: 100 - pad,
      stroke: '#e3ddd0', 'stroke-width': 0.8
    }));
    svg.append(mk('line', {
      x1: pad, y1: pos, x2: 100 - pad, y2: pos,
      stroke: '#e3ddd0', 'stroke-width': 0.8
    }));
  }

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const idx = r * GRID_SIZE + c;
      const x = pad + c * cell + 1.4;
      const y = pad + r * cell + 1.4;
      const s = cell - 2.8;
      const hasCurr = current[idx] === 1;
      const hasTgt = target ? target[idx] === 1 : false;

      if (!target) {
        if (hasCurr) {
          svg.append(mk('rect', {
            x, y, width: s, height: s, rx: 2.2,
            fill: '#c8a276', stroke: '#6e4f32', 'stroke-width': 0.9
          }));
        }
        continue;
      }

      if (!appState.guide) {
        // Blind-check mode: always keep the target silhouette visible, and draw player blocks neutrally without right/wrong colors.
        if (hasTgt) {
          svg.append(mk('rect', {
            x, y, width: s, height: s, rx: 2.2,
            fill: isMatched ? '#7a5a38' : 'rgba(110, 79, 50, 0.14)',
            stroke: isMatched ? '#d4a234' : '#8a6f52',
            'stroke-width': isMatched ? 1.2 : 1.2,
            'stroke-dasharray': isMatched ? '' : '3.2 2.2'
          }));
        }
        if (hasCurr && !isMatched) {
          const inset = 2.4;
          svg.append(mk('rect', {
            x: x + inset, y: y + inset, width: s - inset * 2, height: s - inset * 2, rx: 1.8,
            fill: 'rgba(184, 142, 94, 0.86)',
            stroke: '#6e4f32',
            'stroke-width': 0.9
          }));
        }
        continue;
      }

      if (hasCurr && hasTgt) {
        svg.append(mk('rect', {
          x, y, width: s, height: s, rx: 2.2,
          fill: isMatched ? '#7a5a38' : '#5f452d',
          stroke: isMatched ? '#d4a234' : '#4a3522',
          'stroke-width': isMatched ? 1.2 : 0.8
        }));
      } else if (!hasCurr && hasTgt) {
        svg.append(mk('rect', {
          x, y, width: s, height: s, rx: 2.2,
          fill: 'rgba(110, 79, 50, 0.12)',
          stroke: '#8a6f52',
          'stroke-width': 1.2,
          'stroke-dasharray': '3.2 2.2'
        }));
      } else if (hasCurr && !hasTgt) {
        svg.append(mk('rect', {
          x, y, width: s, height: s, rx: 2.2,
          fill: 'rgba(178, 86, 61, 0.22)',
          stroke: '#b2563d',
          'stroke-width': 1.3
        }));
        svg.append(mk('line', {
          x1: x + 3, y1: y + 3, x2: x + s - 3, y2: y + s - 3,
          stroke: '#b2563d', 'stroke-width': 1.1, 'stroke-linecap': 'round'
        }));
      }
    }
  }
}

function updateUI() {
  const blocks = getBlocks();
  const currViews = computeViews(blocks);
  const tgtBlocks = getTargetBlocks();
  const tgtViews = tgtBlocks ? computeViews(tgtBlocks) : null;

  const topOk = tgtViews ? arraysEqual(currViews.top, tgtViews.top) : false;
  const frontOk = tgtViews ? arraysEqual(currViews.front, tgtViews.front) : false;
  const rightOk = tgtViews ? arraysEqual(currViews.right, tgtViews.right) : false;
  const allOk = Boolean(tgtViews && topOk && frontOk && rightOk);

  solved = allOk;
  if (allOk && !solvedCelebrated) {
    solvedCelebrated = true;
    playSolvedChime();
    if (mode === 'challenge') {
      const id = LEVELS[levelIndex].id;
      if (!appState.solvedLevels.includes(id)) {
        appState.solvedLevels.push(id);
        saveState({}, id);
      }
    }
  } else if (!allOk) {
    solvedCelebrated = false;
  }

  // Projections
  drawProjectionSVG('svgTop', currViews.top, tgtViews?.top || null, Boolean(tgtViews && topOk));
  drawProjectionSVG('svgFront', currViews.front, tgtViews?.front || null, Boolean(tgtViews && frontOk));
  drawProjectionSVG('svgRight', currViews.right, tgtViews?.right || null, Boolean(tgtViews && rightOk));

  el('cardTop').classList.toggle('matched', Boolean(tgtViews && topOk));
  el('cardFront').classList.toggle('matched', Boolean(tgtViews && frontOk));
  el('cardRight').classList.toggle('matched', Boolean(tgtViews && rightOk));
  el('canvasFrame').classList.toggle('solved', allOk);

  // Counters & mode chrome
  el('blockCount').textContent = String(blocks.length);
  el('modeChallenge').setAttribute('aria-selected', String(mode !== 'free'));
  el('modeFree').setAttribute('aria-selected', String(mode === 'free'));
  el('levelNav').hidden = mode !== 'challenge';
  el('customBadge').hidden = mode !== 'custom';
  el('hintBtn').hidden = mode === 'free';
  el('solvedStrip').hidden = !allOk;
  el('solvedNext').hidden = !(mode === 'challenge' && levelIndex < LEVELS.length - 1) && mode !== 'custom';
  el('solvedNext').textContent = tr(mode === 'custom' ? 'backToLevels' : 'nextAction');

  const pad2 = n => String(n).padStart(2, '0');
  el('levelLabel').textContent = `${pad2(levelIndex + 1)} / ${pad2(LEVELS.length)}`;
  el('prevLevel').disabled = levelIndex === 0;
  el('nextLevel').disabled = levelIndex === LEVELS.length - 1;
  el('solvedProgress').textContent = `${appState.solvedLevels.length} / ${LEVELS.length}`;
  el('matchLegend').hidden = mode === 'free';
  el('undoBtn').disabled = undoStack.length === 0;

  // Tool states
  el('toolAdd').classList.toggle('active', tool === 'add');
  el('toolAdd').setAttribute('aria-pressed', String(tool === 'add'));
  el('toolRemove').classList.toggle('active', tool === 'remove');
  el('toolRemove').setAttribute('aria-pressed', String(tool === 'remove'));

  // Pref checkboxes
  el('soundToggle').checked = appState.sound;
  el('guideToggle').checked = appState.guide;
}

// Isometric canvas math & rendering
const canvas = el('isoCanvas');
const ctx = canvas.getContext('2d');
let canvasW = 480;
let canvasH = 380;
let unitScale = 44;
let originX = 240;
let originY = 235;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvasW = rect.width;
  canvasH = rect.height;
  canvas.width = Math.round(canvasW * dpr);
  canvas.height = Math.round(canvasH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Fit 5x5x5 diagonal cleanly with generous breathing room
  const spanX = 5.5 * Math.SQRT2;
  const spanY = 5.4 * Math.SQRT2 * SIN_E + 5.2 * COS_E;
  unitScale = Math.min((canvasW * 0.86) / spanX, ((canvasH - 42) * 0.88) / spanY);
  originX = canvasW / 2;
  originY = (canvasH - 22) / 2 + 1.85 * COS_E * unitScale * 0.62;
  renderCanvas();
}

function projectPoint(wx, wy, wz, a = yaw + Math.PI / 4) {
  const cx = wx - 2.0;
  const cz = wz - 2.0;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const depthXY = cx * cosA + cz * sinA;
  const rightX = cx * sinA - cz * cosA;
  return [
    originX + rightX * unitScale,
    originY + depthXY * SIN_E * unitScale - wy * COS_E * unitScale
  ];
}

function drawPoly(pts, fill, stroke, lineWidth = 1) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

// Deterministic subtle beechwood grain lines on a quad face
function drawWoodGrain(pts, seed) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.clip();

  ctx.strokeStyle = 'rgba(92, 62, 34, 0.085)';
  ctx.lineWidth = Math.max(0.7, unitScale * 0.022);
  const fracA = 0.28 + ((seed * 37) % 19) / 100;
  const fracB = 0.64 + ((seed * 53) % 17) / 100;
  for (const t of [fracA, fracB]) {
    const sx = pts[0][0] + (pts[3][0] - pts[0][0]) * t;
    const sy = pts[0][1] + (pts[3][1] - pts[0][1]) * t;
    const ex = pts[1][0] + (pts[2][0] - pts[1][0]) * t;
    const ey = pts[1][1] + (pts[2][1] - pts[1][1]) * t;
    const mx = (sx + ex) * 0.5;
    const my = (sy + ey) * 0.5 + (((seed % 2) ? 1 : -1) * unitScale * 0.04);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }
  ctx.restore();
}

function cubeFaces(x, y, z, a) {
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const x0 = x - 0.5, x1 = x + 0.5;
  const z0 = z - 0.5, z1 = z + 0.5;
  const y0 = y, y1 = y + 1;
  const p = (px, py, pz) => projectPoint(px, py, pz, a);
  const faces = [];

  if (sinA > 1e-4) {
    faces.push({
      x, y, z, nx: 0, ny: 0, nz: 1, kind: 'front',
      poly: [p(x0, y1, z1), p(x1, y1, z1), p(x1, y0, z1), p(x0, y0, z1)],
      color: '#cfa97d',
      depth: 0.5 * sinA
    });
  } else if (sinA < -1e-4) {
    faces.push({
      x, y, z, nx: 0, ny: 0, nz: -1, kind: 'back',
      poly: [p(x1, y1, z0), p(x0, y1, z0), p(x0, y0, z0), p(x1, y0, z0)],
      color: '#bfa07a',
      depth: -0.5 * sinA
    });
  }

  if (cosA > 1e-4) {
    faces.push({
      x, y, z, nx: 1, ny: 0, nz: 0, kind: 'right',
      poly: [p(x1, y1, z1), p(x1, y1, z0), p(x1, y0, z0), p(x1, y0, z1)],
      color: '#ae8559',
      depth: 0.5 * cosA
    });
  } else if (cosA < -1e-4) {
    faces.push({
      x, y, z, nx: -1, ny: 0, nz: 0, kind: 'left',
      poly: [p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1), p(x0, y0, z0)],
      color: '#c49d72',
      depth: -0.5 * cosA
    });
  }

  faces.push({
    x, y, z, nx: 0, ny: 1, nz: 0, kind: 'top',
    poly: [p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)],
    color: '#e7d0ac',
    depth: 1
  });

  return faces;
}

function drawBaseTray(a) {
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const p = (wx, wy, wz) => projectPoint(wx, wy, wz, a);
  const thickness = 0.24;

  // Soft ambient tray shadow
  const sh = [
    p(-0.62, -thickness - 0.04, -0.62),
    p(4.62, -thickness - 0.04, -0.62),
    p(4.62, -thickness - 0.04, 4.62),
    p(-0.62, -thickness - 0.04, 4.62)
  ];
  drawPoly(sh, 'rgba(72, 54, 34, 0.08)', null);

  // Tray skirt (two visible sides)
  if (sinA > 1e-4) {
    drawPoly([p(-0.55, 0, 4.55), p(4.55, 0, 4.55), p(4.55, -thickness, 4.55), p(-0.55, -thickness, 4.55)], '#d5cab8', '#a69882', 1);
  } else if (sinA < -1e-4) {
    drawPoly([p(4.55, 0, -0.55), p(-0.55, 0, -0.55), p(-0.55, -thickness, -0.55), p(4.55, -thickness, -0.55)], '#cfc3b0', '#a69882', 1);
  }
  if (cosA > 1e-4) {
    drawPoly([p(4.55, 0, 4.55), p(4.55, 0, -0.55), p(4.55, -thickness, -0.55), p(4.55, -thickness, 4.55)], '#c3b6a0', '#a69882', 1);
  } else if (cosA < -1e-4) {
    drawPoly([p(-0.55, 0, -0.55), p(-0.55, 0, 4.55), p(-0.55, -thickness, 4.55), p(-0.55, -thickness, -0.55)], '#cdc1ad', '#a69882', 1);
  }

  // Tray top frame
  drawPoly(
    [p(-0.55, 0, -0.55), p(4.55, 0, -0.55), p(4.55, 0, 4.55), p(-0.55, 0, 4.55)],
    solved ? '#f6efe0' : '#eee8db',
    solved ? '#c8972e' : '#b8ad9a',
    solved ? 1.8 : 1.1
  );

  // Individual 5x5 hit-testable floor cells
  const baseTiles = [];
  for (let z = 0; z < GRID_SIZE; z++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const poly = [
        p(x - 0.5, 0, z - 0.5),
        p(x + 0.5, 0, z - 0.5),
        p(x + 0.5, 0, z + 0.5),
        p(x - 0.5, 0, z + 0.5)
      ];
      const hovered = hoverTarget && hoverTarget.type === 'base' && hoverTarget.x === x && hoverTarget.z === z;
      drawPoly(poly, hovered && tool === 'add' ? 'rgba(110, 79, 50, 0.14)' : null, 'rgba(140, 125, 102, 0.34)', 0.9);
      baseTiles.push({ type: 'base', x, y: -1, z, nx: 0, ny: 1, nz: 0, poly });
    }
  }

  // Subtle compass face markers cleanly outside the wooden base rim (Front / Right)
  ctx.save();
  ctx.font = `600 ${Math.max(10, Math.round(unitScale * 0.28))}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fPos = p(2, -0.14, 5.18);
  ctx.fillStyle = '#6e4f32';
  ctx.fillText(tr('axisF'), fPos[0], fPos[1]);
  const rPos = p(5.18, -0.14, 2);
  ctx.fillStyle = '#7e664b';
  ctx.fillText(tr('axisR'), rPos[0], rPos[1]);
  ctx.restore();

  return baseTiles;
}

function drawGhostCube(x, y, z, a, style) {
  if (!inBounds(x, y, z)) return;
  const faces = cubeFaces(x, y, z, a);
  ctx.save();
  if (style === 'hint') {
    for (const f of faces) {
      ctx.beginPath();
      ctx.moveTo(f.poly[0][0], f.poly[0][1]);
      for (let i = 1; i < f.poly.length; i++) ctx.lineTo(f.poly[i][0], f.poly[i][1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(200, 151, 46, 0.22)';
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#c8972e';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  } else if (style === 'add') {
    for (const f of faces) {
      drawPoly(f.poly, 'rgba(110, 79, 50, 0.16)', 'rgba(110, 79, 50, 0.55)', 1.2);
    }
  } else if (style === 'remove') {
    for (const f of faces) {
      drawPoly(f.poly, 'rgba(178, 86, 61, 0.22)', 'rgba(178, 86, 61, 0.85)', 1.4);
    }
  }
  ctx.restore();
}

function renderCanvas() {
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasW, canvasH);
  const a = yaw + Math.PI / 4;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);

  hitFaces = drawBaseTray(a);

  // Subtle ambient shadow directly on floor beneath bottom blocks
  for (let z = 0; z < GRID_SIZE; z++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (!hasBlock(x, 0, z)) continue;
      const p = (wx, wy, wz) => projectPoint(wx, wy, wz, a);
      drawPoly([
        p(x - 0.5, 0, z - 0.5),
        p(x + 0.5, 0, z - 0.5),
        p(x + 0.5, 0, z + 0.5),
        p(x - 0.5, 0, z + 0.5)
      ], 'rgba(72, 52, 32, 0.16)', null);
    }
  }

  const blocks = getBlocks();
  // Exact orthographic painter's depth order
  blocks.sort((b1, b2) => {
    const d1 = ((b1[0] - 2) * cosA + (b1[2] - 2) * sinA) * COS_E + (b1[1] + 0.5) * SIN_E;
    const d2 = ((b2[0] - 2) * cosA + (b2[2] - 2) * sinA) * COS_E + (b2[1] + 0.5) * SIN_E;
    return d1 - d2;
  });

  const edgeStroke = solved ? '#c8972e' : 'rgba(90, 64, 38, 0.58)';
  const edgeWidth = solved ? 1.5 : 1.05;

  for (const [x, y, z] of blocks) {
    const faces = cubeFaces(x, y, z, a);
    const seed = x * 31 + y * 17 + z * 13 + 7;
    for (const f of faces) {
      drawPoly(f.poly, f.color, edgeStroke, edgeWidth);
      drawWoodGrain(f.poly, seed + f.nx * 5 + f.nz * 3);
      // Crisp top highlight bevel
      if (f.kind === 'top') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 250, 238, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(f.poly[3][0], f.poly[3][1]);
        ctx.lineTo(f.poly[0][0], f.poly[0][1]);
        ctx.lineTo(f.poly[1][0], f.poly[1][1]);
        ctx.stroke();
        ctx.restore();
      }
      hitFaces.push({ type: 'block', ...f });
    }
    if (hoverTarget && hoverTarget.type === 'block' && tool === 'remove' &&
        hoverTarget.x === x && hoverTarget.y === y && hoverTarget.z === z) {
      drawGhostCube(x, y, z, a, 'remove');
    }
  }

  // Hover ghost preview in Add mode
  if (hoverTarget && tool === 'add') {
    const nx = hoverTarget.x + hoverTarget.nx;
    const ny = hoverTarget.y + hoverTarget.ny;
    const nz = hoverTarget.z + hoverTarget.nz;
    if (inBounds(nx, ny, nz) && !hasBlock(nx, ny, nz)) {
      drawGhostCube(nx, ny, nz, a, 'add');
    }
  }

  // Hint ghost block
  if (hintBlock && !hasBlock(hintBlock[0], hintBlock[1], hintBlock[2])) {
    drawGhostCube(hintBlock[0], hintBlock[1], hintBlock[2], a, 'hint');
  }
}

// Smooth yaw rotation
function animateYaw() {
  cancelAnimationFrame(animFrame);
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    yaw = targetYaw;
    renderCanvas();
    return;
  }
  const step = () => {
    const diff = targetYaw - yaw;
    if (Math.abs(diff) < 0.004) {
      yaw = targetYaw;
      renderCanvas();
      return;
    }
    yaw += diff * 0.24;
    renderCanvas();
    animFrame = requestAnimationFrame(step);
  };
  animFrame = requestAnimationFrame(step);
}

function rotateBy(delta) {
  targetYaw = Math.round((targetYaw + delta) / (Math.PI / 2)) * (Math.PI / 2);
  playWoodTap('turn');
  animateYaw();
}

// Hit testing (front-to-back)
function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    const hit = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function pickFace(px, py) {
  for (let i = hitFaces.length - 1; i >= 0; i--) {
    const face = hitFaces[i];
    if (pointInPoly(px, py, face.poly)) return face;
  }
  return null;
}

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
}

// Canvas pointer interaction: single-finger tap = add/remove; horizontal drag = rotate
let dragState = null;

canvas.addEventListener('pointerdown', e => {
  if (e.button === 2) return; // handled by contextmenu for quick remove
  canvas.setPointerCapture?.(e.pointerId);
  dragState = {
    id: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    lastX: e.clientX,
    moved: false,
    shift: e.shiftKey
  };
});

canvas.addEventListener('pointermove', e => {
  if (dragState && dragState.id === e.pointerId) {
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) >= 7) {
      dragState.moved = true;
      cancelAnimationFrame(animFrame);
    }
    if (dragState.moved) {
      const stepX = e.clientX - dragState.lastX;
      dragState.lastX = e.clientX;
      yaw += stepX * 0.009;
      targetYaw = yaw;
      hoverTarget = null;
      renderCanvas();
    }
    return;
  }
  if (e.pointerType === 'mouse') {
    const [px, py] = pointerPos(e);
    hoverTarget = pickFace(px, py);
    renderCanvas();
  }
});

function handleTapAt(clientX, clientY, forceRemove) {
  const rect = canvas.getBoundingClientRect();
  const hit = pickFace(clientX - rect.left, clientY - rect.top);
  if (!hit) return;

  const activeTool = forceRemove ? 'remove' : tool;
  if (activeTool === 'add') {
    const nx = hit.x + hit.nx;
    const ny = hit.y + hit.ny;
    const nz = hit.z + hit.nz;
    if (!inBounds(nx, ny, nz) || hasBlock(nx, ny, nz)) return;
    pushUndo();
    voxels[blockIndex(nx, ny, nz)] = 1;
    if (hintBlock && hintBlock[0] === nx && hintBlock[1] === ny && hintBlock[2] === nz) {
      hintBlock = null;
    }
    playWoodTap('add', ny);
    syncFreeDraft();
    updateUI();
    renderCanvas();
  } else if (hit.type === 'block') {
    if (!hasBlock(hit.x, hit.y, hit.z)) return;
    pushUndo();
    voxels[blockIndex(hit.x, hit.y, hit.z)] = 0;
    playWoodTap('remove', hit.y);
    syncFreeDraft();
    updateUI();
    renderCanvas();
  }
}

canvas.addEventListener('pointerup', e => {
  if (!dragState || dragState.id !== e.pointerId) return;
  const wasMoved = dragState.moved;
  const shift = dragState.shift;
  dragState = null;
  if (!wasMoved) {
    handleTapAt(e.clientX, e.clientY, shift);
  }
});

canvas.addEventListener('pointercancel', () => { dragState = null; });
canvas.addEventListener('pointerleave', () => { hoverTarget = null; renderCanvas(); });
canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  dragState = null;
  handleTapAt(e.clientX, e.clientY, true);
});

// Mode, level & action wiring
function loadLevel(idx, keepHashClean = true) {
  saveCurrentDraft();
  mode = 'challenge';
  levelIndex = Math.max(0, Math.min(LEVELS.length - 1, idx));
  customTargetBlocks = null;
  appState.lastLevel = levelIndex + 1;
  saveState({ lastLevel: appState.lastLevel });
  const saved = levelDrafts.get(levelIndex);
  if (saved) {
    voxels = new Uint8Array(saved.voxels);
    undoStack = saved.undoStack.map(s => new Uint8Array(s));
    hintBlock = null;
    solvedCelebrated = false;
    el('undoBtn').disabled = undoStack.length === 0;
  } else {
    setBlocks([], true);
  }
  if (keepHashClean && location.protocol !== 'file:' && location.hash) {
    history.replaceState(null, '', location.pathname + location.search);
  }
  updateUI();
  renderCanvas();
}

function enterFreeMode() {
  if (mode === 'free') return;
  saveCurrentDraft();
  const carryBlocks = countBlocks() > 0 && voxelsCount(freeDraftState.voxels) === 0;
  mode = 'free';
  customTargetBlocks = null;
  hintBlock = null;
  solvedCelebrated = false;
  if (!carryBlocks) {
    voxels = new Uint8Array(freeDraftState.voxels);
    undoStack = freeDraftState.undoStack.map(s => new Uint8Array(s));
    el('undoBtn').disabled = undoStack.length === 0;
  } else {
    syncFreeDraft();
  }
  if (location.protocol !== 'file:') {
    history.replaceState(null, '', location.pathname + location.search + '#mode=free');
  }
  updateUI();
  renderCanvas();
}

el('modeChallenge').onclick = () => {
  if (mode === 'challenge') return;
  loadLevel(levelIndex, true);
};
el('modeFree').onclick = () => enterFreeMode();
el('prevLevel').onclick = () => { if (levelIndex > 0) loadLevel(levelIndex - 1); };
el('nextLevel').onclick = () => { if (levelIndex < LEVELS.length - 1) loadLevel(levelIndex + 1); };
el('solvedNext').onclick = () => {
  if (mode === 'custom') loadLevel(Math.max(0, Math.min(LEVELS.length - 1, appState.lastLevel - 1)), true);
  else if (levelIndex < LEVELS.length - 1) loadLevel(levelIndex + 1);
};

// Level picker dialog
function renderLevelGrid() {
  const grid = el('levelGrid');
  grid.replaceChildren();
  for (let i = 0; i < LEVELS.length; i++) {
    const lvl = LEVELS[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lvl-cell';
    if (i === levelIndex && mode === 'challenge') btn.classList.add('current');
    if (appState.solvedLevels.includes(lvl.id)) btn.classList.add('done');
    btn.textContent = String(lvl.id).padStart(2, '0');
    btn.onclick = () => {
      loadLevel(i, true);
      el('levelDialog').close();
    };
    grid.append(btn);
  }
}

el('chooseLevel').onclick = () => {
  renderLevelGrid();
  el('levelDialog').showModal();
};

// Tool buttons
function setTool(next) {
  tool = next;
  updateUI();
  renderCanvas();
}
el('toolAdd').onclick = () => setTool('add');
el('toolRemove').onclick = () => setTool('remove');
el('rotateLeft').onclick = () => rotateBy(-Math.PI / 2);
el('rotateRight').onclick = () => rotateBy(Math.PI / 2);
el('resetView').onclick = () => {
  const twoPi = Math.PI * 2;
  yaw = ((yaw + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  targetYaw = 0;
  playWoodTap('turn');
  animateYaw();
};

el('undoBtn').onclick = () => {
  if (!undoStack.length) return;
  voxels = undoStack.pop();
  hintBlock = null;
  playWoodTap('undo');
  syncFreeDraft();
  updateUI();
  renderCanvas();
};

el('hintBtn').onclick = () => {
  const target = getTargetBlocks();
  if (!target) return;
  // Prefer lowest y missing block from target so it's immediately buildable
  const sorted = [...target].sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[2] - b[2]);
  const missing = sorted.find(([x, y, z]) => !hasBlock(x, y, z));
  if (!missing) {
    hintBlock = null;
    showToast(tr('noHint'));
    return;
  }
  hintBlock = missing;
  playWoodTap('turn');
  showToast(tr('hintShown'));
  renderCanvas();
};

el('clearBtn').onclick = () => {
  if (countBlocks() === 0) return;
  pushUndo();
  voxels = new Uint8Array(GRID_SIZE * GRID_SIZE * GRID_SIZE);
  hintBlock = null;
  solvedCelebrated = false;
  playWoodTap('remove');
  syncFreeDraft();
  showToast(tr('clearConfirmHint'));
  updateUI();
  renderCanvas();
};

// Share URL Hash: #level=N in Levels mode, #p=<22-char base64url> in Free/Shared puzzle mode
function buildSharePayload() {
  const base = location.protocol === 'file:'
    ? 'https://peterkuo.github.io/voxel-view/'
    : (location.origin + location.pathname);
  if (mode === 'challenge') {
    return { url: `${base}#level=${levelIndex + 1}`, toastKey: 'shareLevelCopied' };
  }
  const blocks = mode === 'custom' ? customTargetBlocks : getBlocks();
  if (!blocks || !blocks.length) return null;
  return { url: `${base}#p=${encodeVoxels(blocks)}`, toastKey: 'shareCopied' };
}

function copyLocally(value) {
  const box = document.createElement('textarea');
  const focus = document.activeElement;
  box.value = value;
  box.readOnly = true;
  box.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.append(box);
  try {
    box.select();
    return document.execCommand('copy');
  } catch { return false; }
  finally { box.remove(); focus?.focus({ preventScroll: true }); }
}

el('shareBtn').onclick = async () => {
  const payload = buildSharePayload();
  if (!payload) {
    showToast(tr('shareEmpty'));
    return;
  }
  if (navigator.clipboard && navigator.clipboard.writeText && location.protocol !== 'file:') {
    try {
      await navigator.clipboard.writeText(payload.url).catch(() => { throw Error('clipboard-denied'); });
      showToast(tr(payload.toastKey));
      return;
    } catch {}
  }
  if (copyLocally(payload.url)) return showToast(tr(payload.toastKey));
  const input = el('shareInput');
  input.value = payload.url;
  el('shareDialog').showModal();
  input.focus();
  input.select();
};

// Preferences & Help dialog
el('help').onclick = () => el('helpDialog').showModal();
el('soundToggle').onchange = () => {
  appState.sound = el('soundToggle').checked;
  saveState({ sound: appState.sound });
};
el('guideToggle').onchange = () => {
  appState.guide = el('guideToggle').checked;
  saveState({ guide: appState.guide });
  updateUI();
};

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.target.matches('input, select, textarea')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === '?') {
    if (!el('helpDialog').open) el('helpDialog').showModal();
  } else if (k === 'a') {
    setTool('add');
  } else if (k === 'r') {
    setTool('remove');
  } else if (k === 'q') {
    rotateBy(-Math.PI / 2);
  } else if (k === 'e') {
    rotateBy(Math.PI / 2);
  } else if (k === 'z') {
    el('undoBtn').click();
  } else if (k === 'h' && mode !== 'free') {
    el('hintBtn').click();
  }
});

// URL hash boot
function applyHash() {
  const raw = location.hash.replace(/^#/, '');
  if (!raw) return false;
  const params = new URLSearchParams(raw);
  const p = params.get('p');
  if (p) {
    const decoded = decodeVoxels(p);
    if (decoded) {
      mode = 'custom';
      customTargetBlocks = decoded;
      setBlocks([], true);
      updateUI();
      renderCanvas();
      return true;
    }
    showToast(tr('invalidLink'));
    loadLevel(0, true);
    return true;
  }
  if (params.get('mode') === 'free') {
    mode = 'free';
    customTargetBlocks = null;
    voxels = new Uint8Array(freeDraftState.voxels);
    undoStack = freeDraftState.undoStack.map(s => new Uint8Array(s));
    hintBlock = null;
    solvedCelebrated = false;
    el('undoBtn').disabled = undoStack.length === 0;
    updateUI();
    renderCanvas();
    return true;
  }
  const lvl = Number(params.get('level'));
  if (Number.isInteger(lvl) && lvl >= 1 && lvl <= LEVELS.length) {
    loadLevel(lvl - 1, false);
    return true;
  }
  return false;
}

let resizeRaf = 0;
window.addEventListener('hashchange', applyHash);
window.addEventListener('resize', resizeCanvas);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(resizeCanvas);
  }).observe(el('canvasFrame'));
}

// Initial boot
if (!applyHash()) {
  setBlocks([], true);
}
translate();
resizeCanvas();
