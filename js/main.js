import { parseLevel, evaluate, rippleFrom, canPlace, tileAt } from './core.js';
import { LEVELS, CHAPTERS } from './levels.js';
import { STORY, CHAPTER_BLURBS, LEVEL_TIPS, LEVEL_LINES } from './story.js';
import { Sound, MUSIC_URL } from './audio.js';
import { Scene } from './scenes.js';

const BEAT = 0.62; // seconds per ripple step
const SAVE_KEY = 'ripplewick.v1';
const BELL_COLORS = ['#7fe3ff', '#c9a8ff', '#8dffc4', '#ffb3cf', '#ffe08a'];
const FIXED_COLOR = '#d9dfef';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (s) => document.querySelector(s);
const sound = new Sound();

// ---------- save ----------
const save = (() => {
  let s = { done: {}, music: true, sfx: true, assist: false, seenStory: {} };
  try {
    s = { ...s, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') };
  } catch {}
  return {
    get: () => s,
    put: () => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(s));
      } catch {}
    },
  };
})();
sound.musicOn = save.get().music;
sound.sfxOn = save.get().sfx;

// ---------- screens ----------
const scene = new Scene($('#scene'), { reduceMotion });

// each place has its own picture and its own turn of the score
function setPlace(name, home = 0) {
  scene.set(name, home);
  sound.mood(name);
}
const solvedIn = (chapter) => LEVELS.filter((l) => l.chapter === chapter && save.get().done[l.id]).length;

function show(id) {
  document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === id));
  if (id === 'screen-game') {
    const chapter = LEVELS[G.index].chapter;
    setPlace(chapter, solvedIn(chapter));
    requestAnimationFrame(resize);
  } else if (id === 'screen-title' || id === 'screen-chapters' || id === 'screen-credits') setPlace('title');
}

// ---------- game state ----------
const G = {
  index: 0,
  lv: null,
  tray: [], // {k, color, placed: idx|null}
  placed: [], // {x,y,k,tray, color}
  undo: [],
  selected: null, // tray index
  focus: null, // {x,y,k,color}
  drag: null,
  ring: null, // {start, ev, done, events}
  result: null,
  hover: null,
  particles: [],
  hintsUsed: 0,
  hint: null, // first press of Hint: an area to look in
  cache: new Map(),
  lift: 0,
};

const canvas = $('#board');
const ctx = canvas.getContext('2d');
let W = 0;
let H = 0;
let DPR = 1;
let S = 64;
let OX = 0;
let OY = 0;

function resize() {
  const wrap = $('#board-wrap');
  const r = wrap.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = r.width;
  H = r.height;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  if (G.lv) {
    const top = H < 420 ? 20 : 34; // room for the beat counter
    const bottom = H < 420 ? 14 : 46; // room for coaching tips
    // never below 8px: a collapsed window mid-resize must not give negative radii
    S = Math.max(8, Math.floor(Math.min((W - 28) / G.lv.w, (H - top - bottom) / G.lv.h, 96)));
    OX = Math.round((W - S * G.lv.w) / 2);
    OY = Math.round(top + (H - top - bottom - S * G.lv.h) / 2);
    if (r.width) scene.board = { x0: r.left + OX - 12, x1: r.left + OX + G.lv.w * S + 12, y0: r.top + OY - 12, y1: r.top + OY + G.lv.h * S + 12 };
  }
}
window.addEventListener('resize', resize);

const cellCenter = (x, y) => [OX + (x + 0.5) * S, OY + (y + 0.5) * S];
function cellAt(px, py) {
  if (!G.lv) return null;
  const x = Math.floor((px - OX) / S);
  const y = Math.floor((py - OY) / S);
  if (x < 0 || y < 0 || x >= G.lv.w || y >= G.lv.h) return null;
  return { x, y };
}
const bellAt = (x, y) => G.placed.find((b) => b.x === x && b.y === y);
const fixedAt = (x, y) => G.lv.anchored.find((b) => b.x === x && b.y === y);
const occupied = (x, y) => !!(bellAt(x, y) || fixedAt(x, y));
const allBells = () => [...G.lv.anchored.map((b) => ({ ...b, color: FIXED_COLOR })), ...G.placed];

function field(b) {
  const key = `${b.x},${b.y},${b.k}`;
  let f = G.cache.get(key);
  if (!f) G.cache.set(key, (f = rippleFrom(G.lv, b.x, b.y, b.k)));
  return f;
}

// ---------- level flow ----------
function loadLevel(i, { story = true } = {}) {
  i = Math.max(0, Math.min(LEVELS.length - 1, i));
  const def = LEVELS[i];
  const firstOfChapter = i === 0 || LEVELS[i - 1].chapter !== def.chapter;
  if (story && firstOfChapter && !save.get().seenStory[def.chapter]) {
    const seq = i === 0 && !save.get().seenStory.prologue ? ['prologue'] : [def.chapter];
    // the first lake teaches itself: no second card between the prologue and the first move
    if (seq[0] === 'prologue') save.get().seenStory['first-light'] = true;
    playStory(seq, () => loadLevel(i, { story: false }));
    return;
  }
  G.index = i;
  G.lv = parseLevel(def);
  G.tray = G.lv.tray.map((k, n) => ({ k, color: BELL_COLORS[n % BELL_COLORS.length], placed: null }));
  G.placed = [];
  G.undo = [];
  G.selected = null;
  G.focus = null;
  G.ring = null;
  G.result = null;
  G.particles = [];
  G.hintsUsed = 0;
  G.hint = null;
  G.cache = new Map();
  const ch = CHAPTERS.find((c) => c.id === def.chapter);
  const num = LEVELS.filter((l, j) => l.chapter === def.chapter && j <= i).length;
  $('#level-chapter').textContent = `${ch.title} · ${num}`;
  $('#level-name').textContent = def.name;
  $('#result').classList.add('hidden');
  $('#screen-game').classList.remove('has-result');
  show('screen-game');
  resize();
  renderTray();
  updateButtons();
  $('#help').classList.add('hidden');
  // Bram says one thing in the middle of each chapter, the first time you get there
  const said = LEVEL_LINES[def.id];
  const fresh = said && !save.get().seenStory[`line:${def.id}`];
  if (fresh) {
    if (sound.ctx) {
      save.get().seenStory[`line:${def.id}`] = true;
      save.put();
    }
    sound.voice(said.key, 0.4);
    scene.react('speak');
  }
  const tip = [fresh ? `Bram: "${said.text}"` : '', LEVEL_TIPS[def.id] || ''].filter(Boolean).join(' ');
  toast(tip, !tip ? 0 : def.id === 'first-light-1' ? Infinity : 6500);
  if (def.id === 'first-light-2' && !save.get().seenStory.listen) {
    save.get().seenStory.listen = true;
    save.put();
    sound.voice('first-light');
    scene.react('speak');
  }
  history.replaceState(null, '', '#' + def.id);
}

let toastTimer = 0;
function toast(msg, ms = 2600) {
  const el = $('#toast');
  clearTimeout(toastTimer);
  if (!msg) {
    el.classList.remove('show');
    return;
  }
  el.textContent = msg;
  el.classList.add('show');
  if (ms !== Infinity) toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// the keeper's face beside the lines he speaks
function drawPortrait(on) {
  const c = $('#portrait');
  c.hidden = !on;
  if (!on) return;
  const x = c.getContext('2d');
  x.setTransform(2, 0, 0, 2, 0, 0);
  x.clearRect(0, 0, 96, 96);
  Scene.prototype.keeper.call({ x, glow: Scene.prototype.glow }, 14, 170, 170, 0);
}

function playStory(keys, done) {
  const key = keys[0];
  const st = STORY[key];
  $('#story-kicker').textContent = st.kicker;
  $('#story-title').textContent = st.title;
  const body = $('#story-body');
  body.innerHTML = '';
  for (const line of st.body) {
    const p = document.createElement('p');
    p.textContent = line.text;
    if (line.voice) p.className = 'voice';
    body.appendChild(p);
  }
  show('screen-story');
  setPlace(key === 'prologue' ? 'title' : key);
  const spoken = st.body.find((l) => l.voice);
  if (spoken) {
    sound.voice(spoken.key);
    scene.react('speak');
  }
  drawPortrait(!!spoken);
  $('#btn-story-next').onclick = () => {
    sound.unlock();
    sound.hush();
    save.get().seenStory[key] = true;
    save.put();
    if (keys.length > 1) playStory(keys.slice(1), done);
    else done();
  };
  $('#btn-story-next').focus();
}

// ---------- tray ----------
const BELL_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="bg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffe6a0"/><stop offset="1" stop-color="#b9822e"/></linearGradient></defs><path d="M20 5c1.6 0 2.6 1 2.6 2.4 5.4 1.2 8.4 5.7 8.4 12.2 0 4.4 1.2 7 4 9.4v2H5v-2c2.8-2.4 4-5 4-9.4 0-6.5 3-11 8.4-12.2C17.4 6 18.4 5 20 5z" fill="url(#bg)"/><circle cx="20" cy="34" r="3.2" fill="#8a5a1c"/></svg>`;

function renderTray() {
  const tray = $('#tray');
  tray.innerHTML = '';
  G.tray.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = 'tray-bell' + (t.placed !== null ? ' used' : '') + (G.selected === i ? ' selected' : '');
    b.style.setProperty('--c', t.color);
    b.style.setProperty('--bell', String(0.7 + 0.075 * Math.min(t.k, 6)));
    b.innerHTML = `${BELL_SVG}<span class="k" style="border-color:${t.color};color:${t.color}">${t.k}</span>`;
    b.setAttribute('aria-label', `Bell of strength ${t.k}${t.placed !== null ? ', placed' : ''}`);
    b.addEventListener('pointerdown', (e) => trayDown(e, i));
    tray.appendChild(b);
  });
}

function updateButtons() {
  const allPlaced = G.tray.every((t) => t.placed !== null);
  const busy = !!G.ring && !G.ring.done;
  $('#btn-ring').disabled = !allPlaced || busy;
  $('#btn-undo').disabled = !G.undo.length || busy;
  $('#btn-reset').disabled = !G.placed.length || busy;
  $('#btn-hint').disabled = busy;
}

function snapshot() {
  G.undo.push(JSON.stringify({ placed: G.placed, tray: G.tray.map((t) => t.placed) }));
  if (G.undo.length > 100) G.undo.shift();
}

function placeBell(trayIdx, x, y) {
  const t = G.tray[trayIdx];
  if (!canPlace(G.lv, x, y)) return false;
  const existing = bellAt(x, y);
  if (fixedAt(x, y)) return false;
  snapshot();
  if (t.placed !== null) {
    G.placed = G.placed.filter((b) => b.tray !== trayIdx);
  }
  if (existing && existing.tray !== trayIdx) {
    G.placed = G.placed.filter((b) => b !== existing);
    G.tray[existing.tray].placed = null;
  }
  const b = { x, y, k: t.k, tray: trayIdx, color: t.color, born: performance.now() };
  G.placed.push(b);
  t.placed = 1;
  G.selected = null;
  G.focus = b;
  clearRing();
  sound.plop(t.k);
  splash(x, y, t.color);
  // auto-select the next unplaced bell
  const next = G.tray.findIndex((tt) => tt.placed === null);
  if (next >= 0) G.selected = next;
  renderTray();
  updateButtons();
  if (G.index === 0 && next < 0) toast('Now press "Ring the bells".', Infinity);
  return true;
}

function dropRingTip() {
  if ($('#toast').textContent.startsWith('Now press')) toast('');
}

function removeBell(b) {
  dropRingTip();
  snapshot();
  G.placed = G.placed.filter((p) => p !== b);
  G.tray[b.tray].placed = null;
  if (G.focus === b) G.focus = null;
  clearRing();
  sound.pick();
  renderTray();
  updateButtons();
}

function clearRing() {
  G.ring = null;
  G.result = null;
  $('#result').classList.add('hidden');
  $('#screen-game').classList.remove('has-result');
}

function undo() {
  if (!G.undo.length || (G.ring && !G.ring.done)) return;
  dropRingTip();
  const s = JSON.parse(G.undo.pop());
  G.placed = s.placed;
  s.tray.forEach((p, i) => (G.tray[i].placed = p));
  G.focus = null;
  clearRing();
  sound.pick();
  renderTray();
  updateButtons();
}

function resetBells() {
  if (!G.placed.length || (G.ring && !G.ring.done)) return;
  dropRingTip();
  snapshot();
  G.placed = [];
  G.tray.forEach((t) => (t.placed = null));
  G.selected = 0;
  G.focus = null;
  clearRing();
  sound.pick();
  renderTray();
  updateButtons();
}

function hint() {
  if (G.ring && !G.ring.done) return;
  const sol = LEVELS[G.index].solution;
  // first solution bell not yet matched by a placed bell of the same strength
  const matched = new Set();
  const target = sol.find((s) => {
    const b = G.placed.find((p) => p.x === s.x && p.y === s.y && p.k === s.k && !matched.has(p));
    if (b) {
      matched.add(b);
      return false;
    }
    return true;
  });
  if (!target) {
    toast('Every bell is where it should be. Ring them!');
    return;
  }
  // choose a tray bell of that strength that is not correctly placed
  let ti = G.tray.findIndex((t) => t.k === target.k && t.placed === null);
  if (ti < 0) ti = G.tray.findIndex((t, i) => t.k === target.k && ![...matched].some((m) => m.tray === i));
  if (ti < 0) return;
  const key = `${target.x},${target.y},${target.k}`;
  if (G.hint?.key !== key) {
    // first press: only a 3 x 3 area to look in
    G.hintsUsed++;
    const cx = Math.max(1, Math.min(G.lv.w - 2, target.x + ((target.x + target.y) % 3) - 1));
    const cy = Math.max(1, Math.min(G.lv.h - 2, target.y + ((target.x * 2 + target.k) % 3) - 1));
    G.hint = { key, x: cx, y: cy, k: target.k };
    if (G.ring) clearRing();
    sound.pick();
    toast(`A bell of ${target.k} belongs inside the gold frame. Press Hint again to place it.`, 4200);
    return;
  }
  G.hint = null;
  placeBell(ti, target.x, target.y);
  toast('A bell of ' + target.k + ' belongs here.');
}

// ---------- ringing ----------
function ring() {
  if (G.tray.some((t) => t.placed === null) || (G.ring && !G.ring.done)) return;
  sound.unlock();
  G.focus = null;
  G.selected = null;
  renderTray();
  const bells = allBells();
  const ev = evaluate(G.lv, bells, G.cache);
  const events = [];
  // initial strike
  bells.forEach((b) => sound.bell(b.k, 0, 0.42));
  for (let beat = 1; beat <= ev.lastBeat; beat++) sound.tick(beat * BEAT);
  toast('');
  ev.lanterns.forEach((l) => {
    l.arrivals.forEach((a) => {
      if (!(l.lit && a.beat === l.litBeat)) sound.tink(bells[a.bell].k, a.beat * BEAT);
    });
    if (l.lit) {
      const ks = l.arrivals.filter((a) => a.beat === l.litBeat).map((a) => bells[a.bell].k);
      sound.glass(ks, l.litBeat * BEAT);
      events.push({ beat: l.litBeat, type: 'lit', l });
    } else if (l.arrivals.length) {
      const last = Math.max(...l.arrivals.map((a) => a.beat));
      sound.thud(last * BEAT + 0.1);
      events.push({ beat: last, type: 'miss', l });
    }
  });
  ev.owls.forEach((o) => {
    if (o.woken) {
      sound.hoot(o.beat * BEAT + 0.05);
      events.push({ beat: o.beat, type: 'owl', o });
    }
  });
  const duration = (ev.lastBeat + 1.6) * BEAT;
  sound.duck(duration);
  G.hint = null;
  G.ring = { start: performance.now(), ev, bells, events, duration, done: false, fired: new Set() };
  updateButtons();
}

function ringTick(now) {
  const r = G.ring;
  if (!r) return;
  const t = (now - r.start) / 1000 / BEAT; // beats
  r.t = t;
  r.events.forEach((e, i) => {
    if (r.fired.has(i) || t < e.beat) return;
    r.fired.add(i);
    if (e.type === 'lit') burst(e.l.x, e.l.y, '#ffd27a', 26);
    if (e.type === 'owl') scene.react('owl');
    if (e.type === 'owl')
      r.ev.owls.forEach((o) => (o.flyStart ??= o === e.o ? now : now + 120 + Math.abs(o.x - e.o.x) * 70 + Math.abs(o.y - e.o.y) * 70));
    if (e.type === 'miss') e.l.missAt = now;
  });
  if (!r.done && t * BEAT >= r.duration) {
    r.done = true;
    finishRing();
  }
}

function finishRing() {
  const ev = G.ring.ev;
  const card = $('#result');
  const title = $('#result-title');
  const text = $('#result-text');
  const next = $('#btn-next');
  const retry = $('#btn-retry');
  card.querySelector('.result-card').classList.toggle('win', ev.solved);
  if (ev.solved) {
    const def = LEVELS[G.index];
    const prev = save.get().done[def.id];
    save.get().done[def.id] = { hints: prev ? Math.min(prev.hints, G.hintsUsed) : G.hintsUsed };
    save.put();
    sound.fanfare();
    scene.react('win');
    scene.set(def.chapter, solvedIn(def.chapter));
    scene.boat();
    title.textContent = ev.lanterns.length > 1 ? 'Every lantern is lit' : 'The lantern is lit';
    const lines = ['The water remembers your bells.', 'A boat turns toward the light.', 'A window lights up in the village.', 'Bram nods without looking up.', 'The lake holds its breath, then glows.'];
    text.textContent = G.hintsUsed ? `Solved with ${G.hintsUsed} hint${G.hintsUsed > 1 ? 's' : ''}.` : lines[G.index % lines.length];
    next.style.display = '';
    retry.style.display = 'none';
    next.textContent = G.index === LEVELS.length - 1 ? 'Dawn' : 'Next';
    for (const l of ev.lanterns) burst(l.x, l.y, '#ffe9b0', 14);
    if (G.index === LEVELS.length - 1) {
      const lv = G.lv;
      for (let y = 0; y < lv.h; y++)
        for (let x = 0; x < lv.w; x++)
          if (tileAt(lv, x, y) !== '#') setTimeout(() => G.lv === lv && burst(x, y, '#ffd27a', 5), 90 * (x + y));
    }
  } else {
    title.textContent = 'Not yet';
    text.textContent = explain(ev);
    next.style.display = 'none';
    retry.style.display = '';
  }
  card.classList.remove('hidden');
  $('#screen-game').classList.add('has-result');
  updateButtons();
  (ev.solved ? next : retry).focus({ preventScroll: true });
}

function explain(ev) {
  const owl = ev.owls.find((o) => o.woken);
  if (owl) return `A ripple reached an owl on beat ${owl.beat} and woke the flock. Keep ripples off the posts.`;
  const dark = ev.lanterns.filter((l) => !l.lit);
  const l = dark[0];
  const need = l.need === 3 ? 'three ripples' : 'two ripples';
  if (!l.arrivals.length) return `A lantern heard nothing at all. It needs ${need} on the same beat.`;
  if (l.arrivals.length < l.need) return `A lantern heard only ${l.arrivals.length === 1 ? 'one ripple' : 'two ripples'}. It needs ${need} on the same beat.`;
  const beats = [...new Set(l.arrivals.map((a) => a.beat))].sort((a, b) => a - b);
  let gap = '';
  if (l.need === 2 && beats.length > 1) {
    const g = Math.min(...beats.slice(1).map((b, i) => b - beats[i]));
    gap = ` The nearest two are ${g} beat${g > 1 ? 's' : ''} apart: move a bell so they match.`;
  }
  return `A lantern heard ripples on beats ${beats.join(', ')}. ${l.need === 3 ? 'Three' : 'Two'} of them must arrive together.${gap}`;
}

// ---------- input ----------
let downAt = null;
function boardPoint(e) {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}

function trayDown(e, i) {
  e.preventDefault();
  sound.unlock();
  if (G.ring && !G.ring.done) return;
  if (G.ring) clearRing();
  const t = G.tray[i];
  G.drag = { trayIdx: i, k: t.k, color: t.color, from: 'tray', sx: e.clientX, sy: e.clientY, moved: false, px: null, py: null };
  window.addEventListener('pointermove', dragMove);
  window.addEventListener('pointerup', dragUp, { once: true });
}

// a drag cut short by the system (call, edge swipe) must not leave a stuck bell
window.addEventListener('pointercancel', () => {
  window.removeEventListener('pointermove', dragMove);
  window.removeEventListener('pointerup', dragUp);
  G.drag = null;
  downAt = null;
});

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (G.ring && (!G.ring.done || G.ring.ev.solved)) return;
  const [px, py] = boardPoint(e);
  const c = cellAt(px, py);
  downAt = { px, py, c };
  if (!c) return;
  const b = bellAt(c.x, c.y);
  if (b) {
    if (G.ring) clearRing();
    G.drag = { trayIdx: b.tray, k: b.k, color: b.color, from: 'board', bell: b, sx: e.clientX, sy: e.clientY, moved: false, px, py };
    window.addEventListener('pointermove', dragMove);
    window.addEventListener('pointerup', dragUp, { once: true });
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (G.drag || !downAt) return;
  const [px, py] = boardPoint(e);
  const c = cellAt(px, py);
  const start = downAt;
  downAt = null;
  if (!c || !start.c || c.x !== start.c.x || c.y !== start.c.y) return;
  if (G.ring && G.ring.done && !G.ring.ev.solved) clearRing();
  if (G.ring) return;
  const f = fixedAt(c.x, c.y);
  if (f) {
    G.focus = G.focus && G.focus.x === f.x && G.focus.y === f.y ? null : { ...f, color: FIXED_COLOR };
    sound.bell(f.k, 0, 0.18);
    return;
  }
  if (G.selected !== null && canPlace(G.lv, c.x, c.y) && !occupied(c.x, c.y)) {
    placeBell(G.selected, c.x, c.y);
    return;
  }
  if (G.selected !== null && !canPlace(G.lv, c.x, c.y)) refuse();
  G.focus = null;
});

canvas.addEventListener('pointermove', (e) => {
  const [px, py] = boardPoint(e);
  G.hover = cellAt(px, py);
});
canvas.addEventListener('pointerleave', () => (G.hover = null));

function dragMove(e) {
  const d = G.drag;
  if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) {
    d.moved = true;
    if (d.from === 'board') sound.pick();
  }
  const r = canvas.getBoundingClientRect();
  d.px = e.clientX - r.left;
  d.py = e.clientY - r.top;
}

function dragUp(e) {
  window.removeEventListener('pointermove', dragMove);
  const d = G.drag;
  G.drag = null;
  downAt = null;
  if (!d) return;
  if (!d.moved) {
    if (d.from === 'tray') {
      if (G.tray[d.trayIdx].placed !== null) {
        const b = G.placed.find((p) => p.tray === d.trayIdx);
        G.focus = b || null;
      } else G.selected = G.selected === d.trayIdx ? null : d.trayIdx;
      sound.pick();
      renderTray();
    } else {
      // tap on a placed bell: toggle its preview
      G.focus = G.focus === d.bell ? null : d.bell;
      sound.bell(d.k, 0, 0.16);
    }
    return;
  }
  const r = canvas.getBoundingClientRect();
  const c = cellAt(e.clientX - r.left, e.clientY - r.top);
  if (c && canPlace(G.lv, c.x, c.y) && !fixedAt(c.x, c.y)) {
    placeBell(d.trayIdx, c.x, c.y);
  } else if (d.from === 'board') {
    removeBell(d.bell);
  } else if (c && !canPlace(G.lv, c.x, c.y)) refuse();
}

function refuse() {
  sound.thud();
  toast('Bells float only on open water.', 1600);
}

// ---------- effects ----------
function splash(x, y, color) {
  burst(x, y, color, 10, 0.6);
}
function burst(x, y, color, n = 20, speed = 1) {
  if (reduceMotion) n = Math.min(n, 6);
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    G.particles.push({ x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4 * speed, born: now, life: 900 + Math.random() * 700, color });
  }
}

// ---------- drawing ----------
function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawWater(now) {
  const lv = G.lv;
  const t = now / 1000;
  // lake body
  const pad = S * 0.18;
  roundRect(ctx, OX - pad, OY - pad, S * lv.w + pad * 2, S * lv.h + pad * 2, S * 0.5);
  const g = ctx.createLinearGradient(0, OY, 0, OY + S * lv.h);
  g.addColorStop(0, 'rgba(20,52,96,0.8)');
  g.addColorStop(1, 'rgba(10,28,60,0.72)');
  ctx.fillStyle = g;
  ctx.save();
  ctx.shadowColor = 'rgba(30,70,130,0.85)';
  ctx.shadowBlur = S * 0.9 * DPR;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.clip();
  // moon reflection
  const mg = ctx.createRadialGradient(OX + S * lv.w * 0.72, OY + S * lv.h * 0.3, 0, OX + S * lv.w * 0.72, OY + S * lv.h * 0.3, S * lv.w * 0.7);
  mg.addColorStop(0, 'rgba(160,200,255,0.12)');
  mg.addColorStop(1, 'rgba(160,200,255,0)');
  ctx.fillStyle = mg;
  ctx.fillRect(OX - pad, OY - pad, S * lv.w + pad * 2, S * lv.h + pad * 2);
  // corner ticks mark the squares
  ctx.strokeStyle = 'rgba(170,205,255,0.2)';
  ctx.lineWidth = 1;
  const tick = Math.max(2, S * 0.07);
  for (let x = 0; x <= lv.w; x++)
    for (let y = 0; y <= lv.h; y++) {
      const px = OX + x * S;
      const py = OY + y * S;
      ctx.beginPath();
      ctx.moveTo(px - tick, py);
      ctx.lineTo(px + tick, py);
      ctx.moveTo(px, py - tick);
      ctx.lineTo(px, py + tick);
      ctx.stroke();
    }
  // sheen strokes
  if (!reduceMotion) {
    ctx.lineCap = 'round';
    for (let y = 0; y < lv.h; y++)
      for (let x = 0; x < lv.w; x++) {
        const tt = tileAt(lv, x, y);
        if (tt === '#') continue;
        const ph = hash(x, y) * 6.28;
        const a = Math.max(0, Math.sin(t * 0.8 + ph)) * 0.14;
        if (a < 0.01) continue;
        const [cx, cy] = cellCenter(x, y);
        const off = (hash(x, y, 2) - 0.5) * S * 0.5;
        ctx.strokeStyle = `rgba(190,220,255,${a})`;
        ctx.lineWidth = Math.max(1, S * 0.025);
        ctx.beginPath();
        ctx.moveTo(cx - S * 0.16 + off * 0.3, cy + off);
        ctx.quadraticCurveTo(cx - S * 0.08 + off * 0.3, cy + off - S * 0.06, cx + off * 0.3, cy + off);
        ctx.quadraticCurveTo(cx + S * 0.08 + off * 0.3, cy + off + S * 0.06, cx + S * 0.16 + off * 0.3, cy + off);
        ctx.stroke();
      }
  }
  ctx.restore();
}

function drawRock(x, y) {
  let [cx, cy] = cellCenter(x, y);
  const size = 0.78 + hash(x, y, 20) * 0.24;
  cx += (hash(x, y, 21) - 0.5) * S * 0.1;
  cy += (hash(x, y, 22) - 0.5) * S * 0.08;
  const n = 9;
  const shine = ctx.createRadialGradient(cx, cy + S * 0.42, 0, cx, cy + S * 0.42, S * 0.46);
  shine.addColorStop(0, 'rgba(4,10,24,0.55)');
  shine.addColorStop(1, 'rgba(4,10,24,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(cx - S * 0.46, cy + S * 0.18, S * 0.92, S * 0.48);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = S * (0.44 + hash(x, y, i) * 0.1) * size;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r * 0.92;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(cx, cy - S * 0.5, cx, cy + S * 0.5);
  g.addColorStop(0, '#4a5670');
  g.addColorStop(0.5, '#2c3550');
  g.addColorStop(1, '#161c30');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // frost along the top edge
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(150,175,220,0.16)';
  ctx.beginPath();
  ctx.moveTo(cx - S * 0.5, cy - S * 0.1);
  ctx.lineTo(cx - S * 0.08 + (hash(x, y, 30) - 0.5) * S * 0.2, cy - S * 0.5);
  ctx.lineTo(cx + (hash(x, y, 31) - 0.5) * S * 0.25, cy + S * 0.12);
  ctx.lineTo(cx - S * 0.36, cy + S * 0.4);
  ctx.fill();
  const fg = ctx.createLinearGradient(cx, cy - S * 0.5, cx, cy - S * 0.1);
  fg.addColorStop(0, 'rgba(220,232,255,0.5)');
  fg.addColorStop(1, 'rgba(220,232,255,0)');
  ctx.fillStyle = fg;
  ctx.fillRect(cx - S * 0.6, cy - S * 0.6, S * 1.2, S * 0.5);
  ctx.restore();
  // waterline
  ctx.strokeStyle = 'rgba(160,200,255,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy + S * 0.36, S * 0.42, S * 0.08, 0, 0, Math.PI);
  ctx.stroke();
  // some islands carry a snowy pine
  if (hash(x, y, 23) > 0.62) {
    const px = cx + (hash(x, y, 24) - 0.5) * S * 0.3;
    const base = cy - S * 0.08;
    const tall = S * (0.38 + hash(x, y, 25) * 0.18);
    for (let k = 0; k < 3; k++) {
      const top = base - tall + k * tall * 0.24;
      const half = tall * (0.16 + k * 0.08);
      ctx.fillStyle = '#12261f';
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px + half, top + tall * 0.4);
      ctx.lineTo(px - half, top + tall * 0.4);
      ctx.fill();
      ctx.fillStyle = 'rgba(222,234,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px + half * 0.42, top + tall * 0.17);
      ctx.lineTo(px - half * 0.42, top + tall * 0.17);
      ctx.fill();
    }
  }
}

function drawReeds(x, y, now) {
  const [cx, cy] = cellCenter(x, y);
  const t = now / 1000;
  ctx.fillStyle = 'rgba(70,110,70,0.18)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + S * 0.28, S * 0.42, S * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bx = cx + (hash(x, y, i) - 0.5) * S * 0.75;
    const by = cy + S * 0.32;
    const hgt = S * (0.45 + hash(x, y, i + 9) * 0.35);
    const sway = reduceMotion ? 0 : Math.sin(t * 1.3 + hash(x, y, i + 3) * 6) * S * 0.05;
    ctx.strokeStyle = i % 2 ? '#7f9a5a' : '#5f7d47';
    ctx.lineWidth = Math.max(1.5, S * 0.035);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + sway * 0.4, by - hgt * 0.6, bx + sway, by - hgt);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.fillStyle = '#8a5a34';
      ctx.beginPath();
      ctx.ellipse(bx + sway, by - hgt + S * 0.06, S * 0.035, S * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function lanternState(l) {
  const r = G.ring;
  const lit = !!(r && l && l.lit && r.t >= l.litBeat);
  return { lit, litFor: lit ? r.t - l.litBeat : 0 };
}

function drawLanternGlow(x, y, intensity, big) {
  const [cx, cy] = cellCenter(x, y);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const R = S * (big ? 2.2 : 1.6) * (0.85 + 0.15 * intensity);
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, `rgba(255,200,110,${0.55 * intensity})`);
  g.addColorStop(0.35, `rgba(255,150,60,${0.22 * intensity})`);
  g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  // reflection streak
  const rg = ctx.createLinearGradient(cx, cy, cx, cy + S * 1.2);
  rg.addColorStop(0, `rgba(255,200,120,${0.3 * intensity})`);
  rg.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(cx - S * 0.12, cy + S * 0.2, S * 0.24, S * 1.0);
  ctx.restore();
}

function drawLantern(x, y, big, now, evL) {
  const [cx, cy0] = cellCenter(x, y);
  const t = now / 1000;
  const bob = reduceMotion ? 0 : Math.sin(t * 1.6 + x + y * 1.7) * S * 0.03;
  const cy = cy0 + bob;
  const { lit, litFor } = lanternState(evL);
  const w = S * (big ? 0.62 : 0.4);
  const h = S * (big ? 0.66 : 0.5);
  // float ring
  ctx.strokeStyle = 'rgba(180,210,255,0.18)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy0 + h * 0.55, w * 0.75, S * 0.08, 0, 0, Math.PI * 2);
  ctx.stroke();
  // body
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, w * 0.32);
  let fill;
  if (lit) {
    const k = Math.min(1, litFor * 2);
    fill = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
    fill.addColorStop(0, `rgba(255,240,190,${0.6 + 0.4 * k})`);
    fill.addColorStop(1, `rgba(255,150,60,${0.6 + 0.4 * k})`);
  } else {
    let flick = 0;
    if (evL && evL.missAt) {
      const e = (now - evL.missAt) / 1000;
      flick = e < 0.9 ? Math.sin((Math.PI * Math.max(0, e)) / 0.9) * 0.45 : 0;
    }
    fill = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
    fill.addColorStop(0, `rgba(${110 + flick * 140},${105 + flick * 80},${140 - flick * 40},1)`);
    fill.addColorStop(1, `rgba(${60 + flick * 120},${55 + flick * 60},${90 - flick * 30},1)`);
  }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = lit ? 'rgba(255,230,160,0.9)' : 'rgba(200,200,240,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // ribs
  const ribs = big ? 3 : 2;
  ctx.strokeStyle = lit ? 'rgba(170,80,20,0.45)' : 'rgba(20,20,40,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= ribs; i++) {
    const rx = cx - w / 2 + (w * i) / (ribs + 1);
    ctx.beginPath();
    ctx.moveTo(rx, cy - h / 2 + 3);
    ctx.lineTo(rx, cy + h / 2 - 3);
    ctx.stroke();
  }
  // caps
  ctx.fillStyle = '#2a1d16';
  roundRect(ctx, cx - w * 0.36, cy - h / 2 - S * 0.06, w * 0.72, S * 0.08, 3);
  ctx.fill();
  roundRect(ctx, cx - w * 0.36, cy + h / 2 - S * 0.02, w * 0.72, S * 0.08, 3);
  ctx.fill();
  // need-pips and a halo ring for the great lantern
  if (big) {
    ctx.strokeStyle = lit ? 'rgba(255,225,150,0.8)' : 'rgba(255,215,140,0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, S * 0.44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx + (i - 1) * S * 0.12, cy - h / 2 - S * 0.14, S * 0.035, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ffe7a8' : 'rgba(255,220,150,0.55)';
      ctx.fill();
    }
  }
}

function badge(x, y, text, color) {
  ctx.font = `600 ${Math.max(11, S * 0.2)}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + S * 0.18;
  roundRect(ctx, x - w / 2, y - S * 0.15, w, S * 0.3, S * 0.15);
  ctx.fillStyle = 'rgba(8,12,30,0.88)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

function drawOwl(x, y, now, evO) {
  let [cx, cy] = cellCenter(x, y);
  const t = now / 1000;
  // post
  ctx.fillStyle = '#4a3326';
  roundRect(ctx, cx - S * 0.09, cy + S * 0.05, S * 0.18, S * 0.4, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,210,255,0.15)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + S * 0.44, S * 0.2, S * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  let fly = 0;
  if (evO && evO.flyStart) fly = Math.max(0, Math.min(1.6, (now - evO.flyStart) / 1000));
  const awake = fly > 0;
  cy -= fly * fly * S * 1.2;
  cx += fly * S * 0.5;
  const flap = awake ? Math.sin(t * 30) : 0;
  ctx.save();
  if (fly > 0.8) ctx.globalAlpha = Math.max(0, 1 - (fly - 0.8) / 0.7);
  // wings when awake
  if (awake) {
    ctx.fillStyle = '#5c4a6e';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * S * 0.26, cy - S * 0.05, S * 0.2, S * 0.07 + flap * S * 0.05, s * (0.5 + flap * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const breathe = reduceMotion || awake ? 0 : Math.sin(t * 2 + x) * S * 0.01;
  // body
  ctx.fillStyle = '#6f5c86';
  ctx.beginPath();
  ctx.ellipse(cx, cy - S * 0.08, S * 0.2 + breathe, S * 0.24 + breathe, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b8a7c9';
  ctx.beginPath();
  ctx.ellipse(cx, cy - S * 0.02, S * 0.12, S * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  // ear tufts
  ctx.fillStyle = '#6f5c86';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * S * 0.08, cy - S * 0.27);
    ctx.lineTo(cx + s * S * 0.17, cy - S * 0.38);
    ctx.lineTo(cx + s * S * 0.17, cy - S * 0.22);
    ctx.fill();
  }
  // eyes
  for (const s of [-1, 1]) {
    const ex = cx + s * S * 0.075;
    const ey = cy - S * 0.15;
    if (awake) {
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(ex, ey, S * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(ex, ey, S * 0.025, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#2a2035';
      ctx.lineWidth = Math.max(1.2, S * 0.022);
      ctx.beginPath();
      ctx.arc(ex, ey - S * 0.01, S * 0.04, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#e0a84a';
  ctx.beginPath();
  ctx.moveTo(cx - S * 0.025, cy - S * 0.1);
  ctx.lineTo(cx + S * 0.025, cy - S * 0.1);
  ctx.lineTo(cx, cy - S * 0.05);
  ctx.fill();
  // z's
  if (!awake && !reduceMotion) {
    const p = (t * 0.5 + hash(x, y)) % 1;
    ctx.fillStyle = `rgba(200,210,255,${0.6 * (1 - p)})`;
    ctx.font = `italic ${Math.max(10, S * 0.18)}px Georgia, serif`;
    ctx.textAlign = 'left';
    ctx.fillText('z', cx + S * 0.2 + p * S * 0.12, cy - S * 0.3 - p * S * 0.25);
  }
  if (awake && fly < 1.2) {
    ctx.globalAlpha = 1 - fly / 1.2;
    badge(cx, cy - S * 0.5, 'Hoo!', '#ffe066');
  }
  ctx.restore();
}

function drawBell(px, py, k, color, { fixed = false, scale = 1, ghost = false, ringing = 0 } = {}) {
  const s = S * 0.42 * scale * (0.7 + 0.075 * Math.min(k, 6));
  ctx.save();
  ctx.translate(px, py);
  if (ringing) ctx.rotate(Math.sin(ringing * 18) * 0.25 * Math.max(0, 1 - ringing));
  if (ghost) ctx.globalAlpha = 0.55;
  // shadow on water
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.95, s * 0.8, s * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // body
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.95);
  ctx.bezierCurveTo(s * 0.55, -s * 0.95, s * 0.62, -s * 0.3, s * 0.66, s * 0.25);
  ctx.quadraticCurveTo(s * 0.7, s * 0.6, s * 0.95, s * 0.72);
  ctx.lineTo(-s * 0.95, s * 0.72);
  ctx.quadraticCurveTo(-s * 0.7, s * 0.6, -s * 0.66, s * 0.25);
  ctx.bezierCurveTo(-s * 0.62, -s * 0.3, -s * 0.55, -s * 0.95, 0, -s * 0.95);
  const g = ctx.createLinearGradient(-s, 0, s, 0);
  if (fixed) {
    g.addColorStop(0, '#5b6378');
    g.addColorStop(0.45, '#b4bccd');
    g.addColorStop(1, '#3d4458');
  } else {
    g.addColorStop(0, '#9b6a25');
    g.addColorStop(0.42, '#ffe39a');
    g.addColorStop(1, '#8a5a1c');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // clapper
  ctx.fillStyle = fixed ? '#30364a' : '#6b4313';
  ctx.beginPath();
  ctx.arc(0, s * 0.85, s * 0.17, 0, Math.PI * 2);
  ctx.fill();
  // crown loop
  ctx.strokeStyle = fixed ? '#8d95aa' : '#c99a44';
  ctx.lineWidth = s * 0.12;
  ctx.beginPath();
  ctx.arc(0, -s * 1.05, s * 0.16, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
  // strength badge
  const bx = px + s * 0.85;
  const by = py + s * 0.55;
  const r = Math.max(9, S * 0.15);
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fillStyle = fixed ? '#1b2033' : '#0b1430';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = `700 ${Math.max(11, S * 0.19)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(k), bx, by + 1);
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawPreview(b, now) {
  // tints every square this bell's ripple will reach
  const f = field(b);
  const pulse = reduceMotion ? 0.5 : (now / 1000 / BEAT) % (b.k + 1.5);
  for (let i = 0; i < f.length; i++) {
    const d = f[i];
    if (d < 0) continue;
    const x = i % G.lv.w;
    const y = (i / G.lv.w) | 0;
    const near = Math.max(0, 1 - Math.abs(pulse - d));
    ctx.fillStyle = hexA(b.color, 0.09 + near * 0.16);
    roundRect(ctx, OX + x * S + 3, OY + y * S + 3, S - 6, S - 6, S * 0.18);
    ctx.fill();
  }
}

function drawBeats(b, now) {
  // the beat at which the ripple arrives, written above rocks and reeds
  const f = field(b);
  const pulse = reduceMotion ? 0.5 : (now / 1000 / BEAT) % (b.k + 1.5);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < f.length; i++) {
    const d = f[i];
    if (d <= 0) continue;
    const x = i % G.lv.w;
    const y = (i / G.lv.w) | 0;
    const tt = tileAt(G.lv, x, y);
    if (tt === 'L' || tt === 'G' || tt === 'O' || occupied(x, y)) continue;
    const [cx, cy] = cellCenter(x, y);
    const near = Math.max(0, 1 - Math.abs(pulse - d));
    if (tt === '~') {
      ctx.beginPath();
      ctx.arc(cx, cy, S * 0.19, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6,12,28,0.85)';
      ctx.fill();
    }
    ctx.font = `700 ${Math.max(11, S * 0.24)}px system-ui, sans-serif`;
    ctx.fillStyle = hexA(b.color, 0.8 + near * 0.2);
    ctx.fillText(String(d), cx, cy + 1);
  }
}

// Under every lantern and owl: one coloured chip per bell that reaches it, with
// the beat. This is the whole puzzle at a glance: make the numbers match.
function drawChips(bells) {
  const lv = G.lv;
  for (let i = 0; i < lv.tiles.length; i++) {
    const t = lv.tiles[i];
    if (t !== 'L' && t !== 'G' && t !== 'O') continue;
    const hits = bells.map((b) => ({ beat: field(b)[i], color: b.color, ghost: b.ghost })).filter((a) => a.beat > 0);
    if (!hits.length) continue;
    hits.sort((a, b) => a.beat - b.beat);
    const [cx, cy] = cellCenter(i % lv.w, (i / lv.w) | 0);
    const r = Math.max(7, S * 0.125);
    const step = Math.min(r * 2.1, (S - r) / hits.length);
    hits.forEach((a, n) => {
      const px = cx + (n - (hits.length - 1) / 2) * step;
      const py = cy + S * 0.4;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = t === 'O' ? '#4a1420' : '#0a1128';
      ctx.fill();
      ctx.strokeStyle = t === 'O' ? '#ff8f8f' : a.color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash(a.ghost ? [3, 2] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = a.color;
      ctx.font = `700 ${Math.max(9, r * 1.25)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(a.beat), px, py + 1);
    });
  }
}

function drawHintArea(now) {
  if (!G.hint || G.ring) return;
  const w = Math.min(3, G.lv.w);
  const h = Math.min(3, G.lv.h);
  const x = OX + Math.max(0, G.hint.x - 1) * S;
  const y = OY + Math.max(0, G.hint.y - 1) * S;
  const a = reduceMotion ? 0.8 : 0.6 + 0.3 * Math.sin(now / 320);
  roundRect(ctx, x + 3, y + 3, w * S - 6, h * S - 6, S * 0.3);
  ctx.fillStyle = 'rgba(255,207,115,0.1)';
  ctx.fill();
  ctx.strokeStyle = `rgba(255,207,115,${a})`;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

// The wavefront is the real arrival time, smoothed between square centres, so it
// bends round rocks and drags through reeds exactly as the rules say.
const WR = 12; // wave pixels per square
const wave = document.createElement('canvas');
const wctx = wave.getContext('2d');

function waveTimes(f) {
  const { w, h, tiles } = G.lv;
  const out = new Float32Array(w * WR * h * WR).fill(-1);
  const edge = new Float32Array(w * WR * h * WR); // 0 where a ripple's reach ends, so no hard squares
  for (let py = 0; py < h * WR; py++)
    for (let px = 0; px < w * WR; px++) {
      const u = (px + 0.5) / WR;
      const v = (py + 0.5) / WR;
      const own = Math.floor(v) * w + Math.floor(u);
      if (tiles[own] === '#' || f[own] < 0) continue;
      const x0 = Math.floor(u - 0.5);
      const y0 = Math.floor(v - 0.5);
      let sum = 0;
      let weight = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const x = x0 + dx;
        const y = y0 + dy;
        if (x < 0 || y < 0 || x >= w || y >= h || f[y * w + x] < 0) continue;
        const k = Math.max(0.001, 1 - Math.abs(u - 0.5 - x)) * Math.max(0.001, 1 - Math.abs(v - 0.5 - y));
        sum += f[y * w + x] * k;
        weight += k;
      }
      out[py * w * WR + px] = weight ? sum / weight : f[own];
      const c = Math.max(0, Math.min(1, (weight - 0.5) * 2));
      edge[py * w * WR + px] = c * c * (3 - 2 * c);
    }
  return { at: out, edge };
}

function drawRipples(now) {
  const r = G.ring;
  if (!r) return;
  const t = r.t ?? 0;
  const { w, h } = G.lv;
  const fields = r.bells.map((b) => field(b));
  if (!r.waves) {
    r.waves = fields.map(waveTimes);
    r.rgb = r.bells.map((b) => {
      const n = parseInt(b.color.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    });
  }
  if (wave.width !== w * WR || wave.height !== h * WR) {
    wave.width = w * WR;
    wave.height = h * WR;
  }
  const img = wctx.createImageData(wave.width, wave.height);
  const d = img.data;
  for (let p = 0; p < wave.width * wave.height; p++) {
    let red = 0;
    let green = 0;
    let blue = 0;
    let sum = 0;
    let first = 0;
    let second = 0;
    for (let i = 0; i < r.waves.length; i++) {
      const at = r.waves[i].at[p];
      if (at < 0) continue;
      const age = t - at;
      if (age < -0.4) continue;
      const crest = Math.exp(-age * age * 22);
      const echo = Math.exp(-(age - 0.5) * (age - 0.5) * 40) * 0.4;
      const wash = age > 0 ? 0.16 * Math.exp(-age * 1.2) : 0;
      const a = (crest * 0.72 + echo * 0.8 + wash * 1.1) * r.waves[i].edge[p];
      red += r.rgb[i][0] * a;
      green += r.rgb[i][1] * a;
      blue += r.rgb[i][2] * a;
      sum += a;
      if (crest > first) {
        second = first;
        first = crest;
      } else if (crest > second) second = crest;
    }
    if (sum < 0.01) continue;
    const gold = first * second * 0.8; // two crests in one place at one time
    const q = p * 4;
    d[q] = red / sum + (255 - red / sum) * gold;
    d[q + 1] = green / sum + (190 - green / sum) * gold;
    d[q + 2] = blue / sum + (70 - blue / sum) * gold;
    d[q + 3] = Math.min(215, (sum + gold * Math.min(1, sum * 2)) * 215);
  }
  wctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = `blur(${Math.max(1, S * 0.03)}px)`; // ignored where unsupported
  ctx.drawImage(wave, OX, OY, w * S, h * S);
  ctx.filter = 'none';
  // a glint on every square where two ripples arrive on the same beat
  for (let i = 0; i < w * h; i++) {
    const beats = fields.map((f) => f[i]).filter((v) => v > 0).sort((a, b) => a - b);
    for (let n = 1; n < beats.length; n++) {
      if (beats[n] !== beats[n - 1] || beats[n] === beats[n - 2]) continue;
      const age = t - beats[n];
      if (age < 0 || age > 1.4) continue;
      const [cx, cy] = cellCenter(i % w, (i / w) | 0);
      const a = Math.sin(Math.min(1, age / 0.25) * Math.PI * 0.5) * (1 - age / 1.4);
      const len = S * (0.2 + age * 0.18);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.55);
      g.addColorStop(0, `rgba(255,180,70,${0.7 * a})`);
      g.addColorStop(1, 'rgba(255,180,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - S * 0.55, cy - S * 0.55, S * 1.1, S * 1.1);
      ctx.strokeStyle = `rgba(255,220,140,${0.9 * a})`;
      ctx.lineWidth = Math.max(1, S * 0.022);
      ctx.beginPath();
      ctx.moveTo(cx - len, cy);
      ctx.lineTo(cx + len, cy);
      ctx.moveTo(cx, cy - len);
      ctx.lineTo(cx, cy + len);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawParticles(now) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  G.particles = G.particles.filter((p) => now - p.born < p.life);
  for (const p of G.particles) {
    const a = (now - p.born) / p.life;
    const e = (now - p.born) / 1000;
    const x = OX + (p.x + p.vx * e * 0.9) * S;
    const y = OY + (p.y + p.vy * e * 0.9 + e * e * 0.3) * S;
    ctx.fillStyle = hexA(p.color.length === 7 ? p.color : '#ffd27a', 0.9 * (1 - a));
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, S * 0.04 * (1 - a)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBoard(now) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!G.lv) return;
  ringTick(now);
  drawWater(now);
  const lv = G.lv;
  const ev = G.ring?.ev;
  // hover highlight for placement
  const active = G.drag?.moved ? G.drag : G.selected !== null ? { k: G.tray[G.selected]?.k, color: G.tray[G.selected]?.color } : null;
  let hoverCell = null;
  if (G.drag?.moved && G.drag.px != null) hoverCell = cellAt(G.drag.px, G.drag.py);
  else if (G.selected !== null && G.hover) hoverCell = G.hover;
  // preview: dragged bell at hover cell, else focused bell
  let shown = null;
  if (!G.ring) {
    if (active && hoverCell && canPlace(lv, hoverCell.x, hoverCell.y) && !fixedAt(hoverCell.x, hoverCell.y)) {
      shown = { x: hoverCell.x, y: hoverCell.y, k: active.k, color: active.color, ghost: true };
    } else if (G.focus) shown = G.focus;
    if (shown) drawPreview(shown, now);
    drawHintArea(now);
  }
  drawRipples(now);
  // static things
  for (let y = 0; y < lv.h; y++)
    for (let x = 0; x < lv.w; x++) {
      const t = tileAt(lv, x, y);
      if (t === '#') drawRock(x, y);
      else if (t === '~') drawReeds(x, y, now);
    }
  // glows first (additive), then lanterns
  if (ev)
    for (const l of ev.lanterns) {
      const st = lanternState(l);
      if (st.lit) drawLanternGlow(l.x, l.y, Math.min(1, st.litFor * 1.5), l.need === 3);
    }
  for (let y = 0; y < lv.h; y++)
    for (let x = 0; x < lv.w; x++) {
      const t = tileAt(lv, x, y);
      if (t === 'L' || t === 'G') drawLantern(x, y, t === 'G', now, ev?.lanterns.find((l) => l.x === x && l.y === y));
      else if (t === 'O') drawOwl(x, y, now, ev?.owls.find((o) => o.x === x && o.y === y));
    }
  if (!G.ring) {
    if (shown) drawBeats(shown, now);
    // a bell being dragged counts where it hovers, not where it was
    const moving = G.drag?.moved ? G.drag.trayIdx : -1;
    const bells = allBells().filter((b) => b.fixed || b.tray !== moving);
    if (shown?.ghost) bells.push(shown);
    if (LEVELS[G.index].chapter === 'first-light' || save.get().assist) drawChips(bells);
  }
  if (G.ring?.done && !G.ring.ev.solved) drawChips(G.ring.bells);
  // placement target outline
  if (hoverCell && active && !G.ring) {
    const ok = canPlace(lv, hoverCell.x, hoverCell.y) && !fixedAt(hoverCell.x, hoverCell.y);
    ctx.strokeStyle = ok ? hexA(active.color || '#ffffff', 0.9) : 'rgba(255,120,120,0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    roundRect(ctx, OX + hoverCell.x * S + 4, OY + hoverCell.y * S + 4, S - 8, S - 8, S * 0.2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // bells
  const ringAge = G.ring ? (now - G.ring.start) / 1000 : 0;
  for (const b of lv.anchored) {
    const [cx, cy] = cellCenter(b.x, b.y);
    // stone plinth
    ctx.fillStyle = '#1f2638';
    ctx.beginPath();
    ctx.ellipse(cx, cy + S * 0.32, S * 0.36, S * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    drawBell(cx, cy, b.k, FIXED_COLOR, { fixed: true, ringing: G.ring ? ringAge : 0 });
  }
  for (const b of G.placed) {
    if (G.drag?.moved && G.drag.bell === b) continue;
    const [cx, cy] = cellCenter(b.x, b.y);
    const pop = b.born ? Math.min(1, (now - b.born) / 220) : 1;
    const sc = 0.6 + 0.4 * (1 - Math.pow(1 - pop, 3)) + (pop < 1 ? 0 : 0);
    drawBell(cx, cy, b.k, b.color, { scale: sc, ringing: G.ring ? ringAge : 0 });
    if (G.focus === b && !G.ring) {
      ctx.strokeStyle = hexA(b.color, 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, S * 0.46, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (G.focus && G.focus.color === FIXED_COLOR && !G.ring) {
    const [cx, cy] = cellCenter(G.focus.x, G.focus.y);
    ctx.strokeStyle = 'rgba(220,225,240,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, S * 0.46, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawParticles(now);
  // dragged bell follows the pointer
  if (G.drag?.moved && G.drag.px != null) drawBell(G.drag.px, G.drag.py - S * 0.15, G.drag.k, G.drag.color, { scale: 1.12 });
  // beat counter while ringing
  if (G.ring && !G.ring.done) {
    const beat = Math.max(0, Math.floor(G.ring.t));
    ctx.font = `600 ${Math.max(12, S * 0.2)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(230,236,255,0.75)';
    ctx.textBaseline = 'middle';
    ctx.fillText(beat === 0 ? '' : `beat ${beat}`, W / 2, Math.max(14, OY - S * 0.18 - 12));
  }
}

function frame(now) {
  // ask for the next frame first, so one bad frame cannot freeze the game
  requestAnimationFrame(frame);
  scene.draw(now);
  if ($('#screen-game').classList.contains('active')) {
    const wrap = $('#board-wrap');
    if (Math.abs(wrap.clientWidth - W) > 1 || Math.abs(wrap.clientHeight - H) > 1) resize();
    drawBoard(now);
  }
}
requestAnimationFrame(frame);

// ---------- ending ----------
let endingTimers = [];
function playEnding() {
  endingTimers.forEach(clearTimeout);
  sound.hush();
  const lines = $('#ending-lines');
  lines.innerHTML = '';
  const back = $('#btn-ending-back');
  back.classList.add('hidden');
  show('screen-ending');
  setPlace('dawn');
  scene.set('ending');
  sound.unlock();
  sound.dawn();
  const at = [1.2, 4.6, 8, 12, 15.5];
  endingTimers = STORY.ending.body.map((line, i) =>
    setTimeout(() => {
      const p = document.createElement('p');
      p.textContent = line.text;
      if (line.voice) {
        p.className = 'voice';
        sound.voice(line.key);
        scene.react('speak');
      }
      lines.appendChild(p);
      while (lines.children.length > 2) lines.firstChild.remove();
    }, at[i] * 1000),
  );
  const lit = LEVELS.filter((l) => save.get().done[l.id]).length;
  const clean = LEVELS.filter((l) => save.get().done[l.id] && save.get().done[l.id].hints === 0).length;
  let tally = $('#ending-tally');
  if (!tally) {
    tally = document.createElement('p');
    tally.id = 'ending-tally';
    back.parentNode.insertBefore(tally, back);
  }
  tally.textContent = `${lit} lakes lit, ${clean} without a hint.`;
  tally.classList.add('hidden');
  endingTimers.push(setTimeout(() => { tally.classList.remove('hidden'); back.classList.remove('hidden'); }, 6000));
}

// ---------- chapters ----------
function firstUnsolved() {
  const i = LEVELS.findIndex((l) => !save.get().done[l.id]);
  return i < 0 ? 0 : i;
}
function unlocked(i) {
  if (i === 0) return true;
  const l = LEVELS[i];
  if (LEVELS[i - 1].chapter !== l.chapter) return true; // every chapter opens freely
  return !!save.get().done[LEVELS[i - 1].id] || !!save.get().done[l.id];
}
function renderChapters() {
  const list = $('#chapter-list');
  list.innerHTML = '';
  const nextI = firstUnsolved();
  for (const ch of CHAPTERS) {
    const div = document.createElement('div');
    div.className = 'chapter';
    const lv = LEVELS.map((l, i) => ({ l, i })).filter(({ l }) => l.chapter === ch.id);
    const done = lv.filter(({ l }) => save.get().done[l.id]).length;
    div.innerHTML = `<h3>${ch.title}</h3><p>${CHAPTER_BLURBS[ch.id]} · ${done}/${lv.length} lit</p>`;
    const dots = document.createElement('div');
    dots.className = 'dots';
    lv.forEach(({ l, i }, n) => {
      const b = document.createElement('button');
      const ok = unlocked(i);
      b.className = 'dot' + (save.get().done[l.id] ? ' done' : '') + (ok ? '' : ' locked') + (i === nextI ? ' next' : '');
      b.textContent = n + 1;
      b.title = l.name;
      b.setAttribute('aria-label', `${ch.title} ${n + 1}: ${l.name}${save.get().done[l.id] ? ', lit' : ''}${ok ? '' : ', locked'}`);
      if (ok) b.onclick = () => loadLevel(i);
      dots.appendChild(b);
    });
    div.appendChild(dots);
    list.appendChild(div);
  }
  show('screen-chapters');
}

// ---------- wiring ----------
$('#btn-begin').onclick = () => {
  sound.unlock();
  loadLevel(firstUnsolved());
};
$('#btn-chapters').onclick = () => {
  sound.unlock();
  renderChapters();
};
$('#btn-credits').onclick = () => show('screen-credits');
$('#btn-credits-back').onclick = () => show('screen-title');
$('#btn-chapters-back').onclick = () => show('screen-title');
$('#btn-ending-back').onclick = () => {
  endingTimers.forEach(clearTimeout);
  renderChapters();
};
$('#btn-menu').onclick = () => renderChapters();
$('#btn-ring').onclick = ring;
$('#btn-help').onclick = () => $('#help').classList.remove('hidden');
$('#assist').checked = !!save.get().assist;
$('#assist').onchange = (e) => {
  save.get().assist = e.target.checked;
  save.put();
};
$('#btn-help-close').onclick = () => $('#help').classList.add('hidden');
$('#btn-undo').onclick = undo;
$('#btn-reset').onclick = resetBells;
$('#btn-hint').onclick = hint;
$('#btn-retry').onclick = () => {
  clearRing();
  updateButtons();
};
$('#btn-next').onclick = () => {
  if (G.index >= LEVELS.length - 1) {
    playEnding();
    return;
  }
  loadLevel(G.index + 1);
};
const soundBtn = $('#btn-sound');
function syncSoundBtn() {
  soundBtn.classList.toggle('off', !save.get().music && !save.get().sfx);
  soundBtn.title = save.get().music ? 'Sound on' : 'Music off';
}
soundBtn.onclick = () => {
  // cycle: all on -> music off -> all off -> all on
  const s = save.get();
  if (s.music && s.sfx) s.music = false;
  else if (!s.music && s.sfx) s.sfx = false;
  else {
    s.music = true;
    s.sfx = true;
  }
  sound.unlock();
  sound.setMusic(s.music);
  sound.setSfx(s.sfx);
  save.put();
  syncSoundBtn();
  toast(s.music && s.sfx ? 'Sound on' : s.sfx ? 'Music off' : 'All sound off', 1400);
};
syncSoundBtn();
$('#credit-music').textContent = MUSIC_URL
  ? 'Music: generated with Eleven Music (ElevenLabs, elevenlabs.io).'
  : 'Music: written in code, a different turn of the same song for each chapter.';

window.addEventListener('keydown', (e) => {
  if (!$('#screen-game').classList.contains('active')) return;
  // while help is open, keys close it and never touch the puzzle underneath
  if (!$('#help').classList.contains('hidden')) {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      $('#help').classList.add('hidden');
    }
    return;
  }
  if (e.key === ' ' || e.key === 'Enter') {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON' && e.key === 'Enter') return;
    e.preventDefault();
    if (G.ring && G.ring.done) {
      if (G.ring.ev.solved) $('#btn-next').click();
      else $('#btn-retry').click();
    } else ring();
  } else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') undo();
  else if (e.key === 'c' || e.key === 'C') resetBells();
  else if (e.key === 'h' || e.key === 'H') hint();
  else if (e.key === 'Escape') renderChapters();
  else if (/^[1-9]$/.test(e.key)) {
    const i = G.tray.findIndex((t) => t.placed === null && String(t.k) === e.key);
    if (i >= 0) {
      G.selected = i;
      renderTray();
    }
  }
});

// deep link: #level-id opens that level (used by the gameplay video and for sharing)
const startId = location.hash.slice(1);
if (startId) {
  const i = LEVELS.findIndex((l) => l.id === startId);
  if (i >= 0) {
    save.get().seenStory[LEVELS[i].chapter] = save.get().seenStory[LEVELS[i].chapter] || i !== 0;
    loadLevel(i, { story: false });
  }
}

// small hook for automated recording/testing
window.__rw = {
  G,
  LEVELS,
  cellCenterPage(x, y) {
    const r = canvas.getBoundingClientRect();
    const [cx, cy] = cellCenter(x, y);
    return [r.left + cx, r.top + cy];
  },
  loadLevel,
  sound,
  scene,
  show,
  playEnding,
  playStory,
  Sound,
  place: placeBell,
  ring,
  solve() {
    // places the stored solution (testing only)
    const sol = LEVELS[G.index].solution;
    const used = new Set();
    for (const s of sol) {
      const ti = G.tray.findIndex((t, i) => t.k === s.k && !used.has(i));
      used.add(ti);
      placeBell(ti, s.x, s.y);
    }
  },
};
