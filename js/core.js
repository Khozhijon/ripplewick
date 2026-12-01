// Ripplewick core rules. Pure logic, shared by the game and the level tools (Node).
//
// Tiles:
//   '.' open water (bells may be placed here)
//   '#' rock / shore: ripples cannot pass
//   '~' reeds: ripples pass but entering costs 2 beats
//   'L' lantern: lights when 2+ ripples arrive on the same beat
//   'G' great lantern: lights when 3+ ripples arrive on the same beat
//   'O' sleeping owl: must not be reached by any ripple
//   '1'..'9' an anchored bell with that strength (cannot be moved)
//
// A bell of strength k sends a ripple that arrives at each tile after
// (path cost) beats, and fades once the cost would exceed k.

export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function parseLevel(def) {
  const rows = def.map.map((r) => r.replace(/\s+/g, ''));
  const h = rows.length;
  const w = rows[0].length;
  const tiles = [];
  const anchored = [];
  for (let y = 0; y < h; y++) {
    if (rows[y].length !== w) throw new Error(`row ${y} width ${rows[y].length} != ${w} in ${def.id}`);
    for (let x = 0; x < w; x++) {
      const c = rows[y][x];
      if (c >= '1' && c <= '9') {
        anchored.push({ x, y, k: Number(c), fixed: true });
        tiles.push('.');
      } else tiles.push(c);
    }
  }
  return { ...def, w, h, tiles, anchored, tray: [...(def.tray || [])] };
}

export const idx = (lv, x, y) => y * lv.w + x;
export const tileAt = (lv, x, y) => (x < 0 || y < 0 || x >= lv.w || y >= lv.h ? '#' : lv.tiles[idx(lv, x, y)]);
export const canPlace = (lv, x, y) => tileAt(lv, x, y) === '.';

const stepCost = (t) => (t === '#' ? Infinity : t === '~' ? 2 : 1);

// Arrival beat for every tile from (sx,sy), limited to strength k. -1 = not reached.
export function rippleFrom(lv, sx, sy, k) {
  const n = lv.w * lv.h;
  const dist = new Array(n).fill(Infinity);
  const start = idx(lv, sx, sy);
  dist[start] = 0;
  // Costs are 1 or 2, so a small bucket queue is exact.
  const buckets = [[start]];
  for (let d = 0; d < buckets.length; d++) {
    const b = buckets[d];
    if (!b) continue;
    for (const i of b) {
      if (dist[i] !== d) continue;
      const x = i % lv.w;
      const y = (i / lv.w) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        const t = tileAt(lv, nx, ny);
        const c = stepCost(t);
        if (c === Infinity) continue;
        const nd = d + c;
        if (nd > k) continue;
        const j = idx(lv, nx, ny);
        if (nd < dist[j]) {
          dist[j] = nd;
          (buckets[nd] ||= []).push(j);
        }
      }
    }
  }
  return dist.map((d) => (d === Infinity ? -1 : d));
}

// bells: [{x,y,k}] (anchored + placed). Returns a full evaluation.
export function evaluate(lv, bells, cache) {
  const fields = bells.map((b) => {
    const key = `${b.x},${b.y},${b.k}`;
    if (cache) {
      let f = cache.get(key);
      if (!f) cache.set(key, (f = rippleFrom(lv, b.x, b.y, b.k)));
      return f;
    }
    return rippleFrom(lv, b.x, b.y, b.k);
  });
  const lanterns = [];
  const owls = [];
  for (let i = 0; i < lv.tiles.length; i++) {
    const t = lv.tiles[i];
    if (t !== 'L' && t !== 'G' && t !== 'O') continue;
    const x = i % lv.w;
    const y = (i / lv.w) | 0;
    const arrivals = [];
    fields.forEach((f, bi) => {
      if (f[i] >= 0) arrivals.push({ bell: bi, beat: f[i] });
    });
    if (t === 'O') {
      owls.push({ x, y, woken: arrivals.length > 0, beat: arrivals.length ? Math.min(...arrivals.map((a) => a.beat)) : -1, arrivals });
      continue;
    }
    const need = t === 'G' ? 3 : 2;
    const byBeat = new Map();
    for (const a of arrivals) byBeat.set(a.beat, (byBeat.get(a.beat) || 0) + 1);
    let litBeat = -1;
    for (const [beat, cnt] of [...byBeat.entries()].sort((a, b) => a[0] - b[0])) {
      if (cnt >= need) {
        litBeat = beat;
        break;
      }
    }
    lanterns.push({ x, y, need, lit: litBeat >= 0, litBeat, arrivals });
  }
  const solved = lanterns.every((l) => l.lit) && owls.every((o) => !o.woken);
  const lastBeat = Math.max(0, ...fields.flatMap((f) => f.filter((d) => d >= 0)));
  return { fields, lanterns, owls, solved, lastBeat };
}

// Enumerate every placement of the tray bells. Calls visit(bells, ev) per placement.
// Identical strengths are treated as interchangeable (combinations, not permutations).
export function forEachPlacement(lv, visit, { pruneOwls = false } = {}) {
  const free = [];
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (canPlace(lv, x, y)) free.push([x, y]);
  const occupied = new Set(lv.anchored.map((b) => idx(lv, b.x, b.y)));
  const cells = free.filter(([x, y]) => !occupied.has(idx(lv, x, y)));
  const tray = [...lv.tray].sort((a, b) => b - a);
  const cache = new Map();
  const owlIdx = [];
  lv.tiles.forEach((t, i) => t === 'O' && owlIdx.push(i));
  const safe = (x, y, k) => {
    if (!pruneOwls || !owlIdx.length) return true;
    const key = `${x},${y},${k}`;
    let f = cache.get(key);
    if (!f) cache.set(key, (f = rippleFrom(lv, x, y, k)));
    return owlIdx.every((i) => f[i] < 0);
  };
  const chosen = [];
  const used = new Set();
  let stop = false;
  function rec(ti, minCell) {
    if (stop) return;
    if (ti === tray.length) {
      const bells = [...lv.anchored, ...chosen];
      if (visit(bells, evaluate(lv, bells, cache)) === false) stop = true;
      return;
    }
    const k = tray[ti];
    const sameAsPrev = ti > 0 && tray[ti - 1] === k;
    for (let c = sameAsPrev ? minCell : 0; c < cells.length; c++) {
      if (used.has(c)) continue;
      if (!safe(cells[c][0], cells[c][1], k)) continue;
      used.add(c);
      chosen.push({ x: cells[c][0], y: cells[c][1], k });
      rec(ti + 1, c + 1);
      chosen.pop();
      used.delete(c);
      if (stop) return;
    }
  }
  rec(0, 0);
}

export function solve(lv, limit = Infinity) {
  const solutions = [];
  let total = 0;
  let near = 0;
  forEachPlacement(lv, (bells, ev) => {
    total++;
    const litCount = ev.lanterns.filter((l) => l.lit).length;
    const owlsOk = ev.owls.every((o) => !o.woken);
    if (ev.solved) {
      solutions.push(bells.filter((b) => !b.fixed).map(({ x, y, k }) => ({ x, y, k })));
      if (solutions.length >= limit) return false;
    } else if (owlsOk && litCount >= ev.lanterns.length - 1 && ev.lanterns.length > 1) near++;
    return true;
  }, { pruneOwls: true });
  return { solutions, total, near };
}
