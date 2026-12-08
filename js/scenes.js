// The world around the puzzle, drawn in code on one full-screen canvas behind
// every screen: a different shore for each chapter, boats coming home, the old keeper on
// the bank, and the dawn at the end.

const hash = (a, b = 0) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const c = (s) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};

const LOOKS = {
  title: { sky: ['#0a1030', '#22346a'], lake: ['#16325e', '#050a18'], land: '#080f22', moon: [0.8, 0.15], props: 'village', horizon: 0.56 },
  'first-light': { sky: ['#081030', '#1d3566'], lake: ['#102a52', '#050b1b'], land: '#071022', moon: [0.84, 0.14], props: 'village', horizon: 0.3 },
  'owl-isles': { sky: ['#12092c', '#36275f'], lake: ['#1c1a48', '#080620'], land: '#0c0820', moon: [0.14, 0.13], props: 'trees', horizon: 0.3 },
  reedwater: { sky: ['#04181f', '#14424a'], lake: ['#0d3138', '#031114'], land: '#041416', moon: [0.2, 0.11], props: 'reeds', horizon: 0.3 },
  'marens-bells': { sky: ['#0c1122', '#33405f'], lake: ['#1a2440', '#070a16'], land: '#0a0e1b', moon: [0.86, 0.2], props: 'tower', horizon: 0.3, aurora: true },
  'great-lantern': { sky: ['#0b0f33', '#4a2f5c'], lake: ['#1d2250', '#07081c'], land: '#0b0a1e', moon: [0.13, 0.2], props: 'harbour', horizon: 0.3 },
};

export class Scene {
  constructor(canvas, { reduceMotion = false } = {}) {
    this.c = canvas;
    this.x = canvas.getContext('2d');
    this.still = reduceMotion;
    this.mode = 'title';
    this.since = 0;
    this.boats = []; // {born}
    this.home = 0; // moored boats: puzzles solved in this chapter
    this.ripples = [];
  }

  set(mode, home = 0) {
    if (mode !== this.mode) {
      this.mode = mode;
      this.since = performance.now();
      this.boats = [];
    }
    this.home = home;
  }

  boat() {
    this.boats.push({ born: performance.now() });
  }

  // the keeper answers what happens on the lake: 'speak', 'win' or 'owl'
  react(kind) {
    this.act = { kind, born: performance.now() };
  }

  draw(now) {
    const c = this.c;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (w < 10 || h < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    this.x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = this.still ? 0 : now / 1000;
    if (this.mode === 'ending') this.ending(w, h, t, (now - this.since) / 1000);
    else this.night(w, h, t, now, LOOKS[this.mode] || LOOKS.title);
  }

  sky(w, ly, top, bottom) {
    const x = this.x;
    const g = x.createLinearGradient(0, 0, 0, ly);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    x.fillStyle = g;
    x.fillRect(0, 0, w, ly);
  }

  stars(w, ly, t, alpha = 1) {
    const x = this.x;
    for (let i = 0; i < 110; i++) {
      const a = (0.25 + 0.45 * Math.abs(Math.sin(t * 0.6 + i))) * alpha;
      x.fillStyle = `rgba(220,230,255,${a})`;
      const s = hash(i, 9) > 0.92 ? 2 : 1.2;
      x.fillRect(hash(i, 7) * w, hash(i, 8) * ly * 0.85, s, s);
    }
  }

  moon(mx, my, r, alpha = 1) {
    const x = this.x;
    const g = x.createRadialGradient(mx, my, 0, mx, my, r * 5);
    g.addColorStop(0, `rgba(200,215,255,${0.24 * alpha})`);
    g.addColorStop(1, 'rgba(200,215,255,0)');
    x.fillStyle = g;
    x.fillRect(mx - r * 5, my - r * 5, r * 10, r * 10);
    x.fillStyle = `rgba(255,248,225,${0.95 * alpha})`;
    x.beginPath();
    x.arc(mx, my, r, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = `rgba(190,196,220,${0.35 * alpha})`;
    for (const [dx, dy, rr] of [[-0.3, -0.2, 0.2], [0.25, 0.25, 0.14], [0.35, -0.3, 0.1]]) {
      x.beginPath();
      x.arc(mx + dx * r, my + dy * r, rr * r, 0, Math.PI * 2);
      x.fill();
    }
  }

  hills(w, ly, color, amp, seed) {
    const x = this.x;
    x.fillStyle = color;
    x.beginPath();
    x.moveTo(0, ly);
    for (let px = 0; px <= w + 24; px += 24) {
      x.lineTo(px, ly - 8 - Math.abs(Math.sin(px * 0.007 + seed)) * amp - hash(px, seed) * 7);
    }
    x.lineTo(w, ly);
    x.closePath();
    x.fill();
  }

  glow(px, py, r, color, a) {
    const x = this.x;
    x.save();
    x.globalCompositeOperation = 'lighter';
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(${color},${a})`);
    g.addColorStop(1, `rgba(${color},0)`);
    x.fillStyle = g;
    x.fillRect(px - r, py - r, r * 2, r * 2);
    x.restore();
  }

  pine(px, base, s, color) {
    const x = this.x;
    x.fillStyle = color;
    for (let i = 0; i < 3; i++) {
      x.beginPath();
      x.moveTo(px - s * (0.42 - i * 0.08), base - s * i * 0.28);
      x.lineTo(px, base - s * (0.55 + i * 0.28));
      x.lineTo(px + s * (0.42 - i * 0.08), base - s * i * 0.28);
      x.fill();
    }
  }

  house(px, base, s, color, lit, t) {
    const x = this.x;
    x.fillStyle = color;
    x.fillRect(px, base - s * 0.7, s, s * 0.7);
    x.beginPath();
    x.moveTo(px - s * 0.12, base - s * 0.68);
    x.lineTo(px + s * 0.5, base - s * 1.12);
    x.lineTo(px + s * 1.12, base - s * 0.68);
    x.fill();
    if (lit) {
      const a = 0.75 + 0.2 * Math.sin(t * 1.3 + px);
      x.fillStyle = `rgba(255,205,120,${a})`;
      x.fillRect(px + s * 0.34, base - s * 0.45, s * 0.2, s * 0.22);
      this.glow(px + s * 0.44, base - s * 0.34, s * 0.7, '255,180,90', 0.22);
    }
  }

  bareTree(px, base, s, color, seed) {
    const x = this.x;
    x.strokeStyle = color;
    x.lineCap = 'round';
    const branch = (bx, by, len, ang, depth) => {
      if (depth <= 0) return;
      const ex = bx + Math.cos(ang) * len;
      const ey = by + Math.sin(ang) * len;
      x.lineWidth = depth * 1.7;
      x.beginPath();
      x.moveTo(bx, by);
      x.lineTo(ex, ey);
      x.stroke();
      branch(ex, ey, len * 0.72, ang - 0.5 - hash(seed, depth) * 0.3, depth - 1);
      branch(ex, ey, len * 0.68, ang + 0.45 + hash(depth, seed) * 0.3, depth - 1);
    };
    branch(px, base, s * 0.42, -Math.PI / 2, 4);
  }

  props(kind, w, h, ly, land, t) {
    const x = this.x;
    const u = Math.max(22, Math.min(54, w * 0.035));
    if (kind === 'village') {
      for (let i = 0; i < 9; i++) this.pine(w * (0.02 + i * 0.027), ly - 4, u * (0.9 + hash(i, 3) * 0.8), land);
      for (let i = 0; i < 5; i++) this.house(w * 0.7 + i * u * 1.35, ly - 6 - hash(i, 5) * 8, u * (0.65 + hash(i, 6) * 0.3), land, true, t);
      for (let i = 0; i < 6; i++) this.pine(w * (0.9 + i * 0.022), ly - 4, u * (0.8 + hash(i, 8) * 0.7), land);
    } else if (kind === 'trees') {
      [0.05, 0.13, 0.8, 0.9, 0.96].forEach((f, i) => this.bareTree(w * f, ly, u * (2.1 + hash(i, 2)), land, i + 3));
      x.fillStyle = land;
      for (let i = 0; i < 14; i++) x.fillRect(w * (0.16 + i * 0.05), ly - 10 - hash(i, 4) * 12, 5, 24);
      // two watching eyes in the far trees
      const blink = Math.sin(t * 0.9) > -0.95 ? 1 : 0.1;
      x.fillStyle = `rgba(255,220,110,${0.85 * blink})`;
      for (const dx of [0, 9]) {
        x.beginPath();
        x.arc(w * 0.88 + dx, ly - u * 1.5, 2.4, 0, Math.PI * 2);
        x.fill();
      }
    } else if (kind === 'reeds') {
      for (let k = 0; k < 3; k++) {
        const mist = x.createLinearGradient(0, ly - 30 + k * 18, 0, ly + 10 + k * 18);
        mist.addColorStop(0, 'rgba(150,210,200,0)');
        mist.addColorStop(0.5, 'rgba(150,210,200,0.09)');
        mist.addColorStop(1, 'rgba(150,210,200,0)');
        x.fillStyle = mist;
        x.fillRect(0, ly - 30 + k * 18, w, 40);
      }
      for (let i = 0; i < 70; i++) {
        const side = i % 2;
        const bx = side ? w - hash(i, 1) * w * 0.2 : hash(i, 1) * w * 0.2;
        const by = h * (0.74 + hash(i, 2) * 0.26);
        const len = h * (0.1 + hash(i, 3) * 0.16);
        const sway = Math.sin(t * 0.9 + i) * 6;
        x.strokeStyle = i % 3 ? '#0f2f26' : '#1b4534';
        x.lineWidth = 2.5;
        x.beginPath();
        x.moveTo(bx, by);
        x.quadraticCurveTo(bx + sway * 0.4, by - len * 0.6, bx + sway, by - len);
        x.stroke();
        if (i % 5 === 0) {
          x.fillStyle = '#3d2b1c';
          x.beginPath();
          x.ellipse(bx + sway, by - len + 9, 3.5, 11, 0, 0, Math.PI * 2);
          x.fill();
        }
      }
      for (let i = 0; i < 12; i++) {
        const fx = w * hash(i, 11) + Math.sin(t * 0.5 + i * 2) * 20;
        const fy = ly + (h - ly) * hash(i, 12) * 0.8 + Math.cos(t * 0.7 + i) * 12;
        this.glow(fx, fy, 9, '190,255,160', 0.35 + 0.3 * Math.sin(t * 2 + i));
      }
    } else if (kind === 'tower') {
      x.fillStyle = land;
      const tx = w * 0.1;
      x.fillRect(tx, ly - u * 3.2, u * 0.4, u * 3.2);
      x.fillRect(tx + u * 1.5, ly - u * 2.7, u * 0.4, u * 2.7);
      x.fillRect(tx - u * 0.2, ly - u * 3.4, u * 2.2, u * 0.35);
      x.beginPath();
      x.arc(tx + u * 0.95, ly - u * 2.55, u * 0.5, Math.PI, 0);
      x.lineTo(tx + u * 1.6, ly - u * 2.0);
      x.lineTo(tx + u * 0.3, ly - u * 2.0);
      x.fill();
      for (let i = 0; i < 6; i++) {
        const px = w * (0.72 + i * 0.045);
        const ph = u * (0.6 + hash(i, 6) * 1.1);
        x.fillRect(px, ly - ph, u * 0.34, ph);
        x.beginPath();
        x.arc(px + u * 0.17, ly - ph, u * 0.17, Math.PI, 0);
        x.fill();
      }
    } else if (kind === 'harbour') {
      for (let i = 0; i < 7; i++) this.house(w * 0.02 + i * u * 1.15, ly - 5 - hash(i, 15) * 10, u * (0.6 + hash(i, 16) * 0.35), land, true, t);
      // lighthouse with a steady, slowly breathing lamp
      const lx = w * 0.88;
      x.fillStyle = land;
      x.beginPath();
      x.moveTo(lx - u * 0.45, ly);
      x.lineTo(lx - u * 0.26, ly - u * 3);
      x.lineTo(lx + u * 0.26, ly - u * 3);
      x.lineTo(lx + u * 0.45, ly);
      x.fill();
      x.fillRect(lx - u * 0.36, ly - u * 3.45, u * 0.72, u * 0.12);
      x.fillStyle = '#ffe0a0';
      x.fillRect(lx - u * 0.2, ly - u * 3.33, u * 0.4, u * 0.33);
      this.glow(lx, ly - u * 3.17, u * 2.6, '255,200,110', 0.3 + 0.08 * Math.sin(t * 0.8));
      x.fillStyle = land;
      x.fillRect(w * 0.78, ly - 6, w * 0.22, 8);
    }
  }

  lake(w, h, ly, top, bottom, t, tint = '170,205,255') {
    const x = this.x;
    const g = x.createLinearGradient(0, ly, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    x.fillStyle = g;
    x.fillRect(0, ly, w, h - ly);
    // broken moonlight on the water
    x.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const py = ly + 8 + Math.pow(hash(i, 21), 1.4) * (h - ly - 12);
      const len = 8 + hash(i, 22) * 34;
      const px = hash(i, 23) * w + Math.sin(t * 0.3 + i) * 10;
      const a = 0.04 + 0.08 * Math.max(0, Math.sin(t * 0.9 + i * 1.7));
      x.strokeStyle = `rgba(${tint},${a})`;
      x.lineWidth = 1.4;
      x.beginPath();
      x.moveTo(px - len / 2, py);
      x.quadraticCurveTo(px, py + 2, px + len / 2, py);
      x.stroke();
    }
  }

  drawBoat(px, py, s, lamp = 1) {
    const x = this.x;
    x.fillStyle = '#0a0d18';
    x.beginPath();
    x.moveTo(px - s, py - s * 0.18);
    x.quadraticCurveTo(px - s * 0.6, py + s * 0.28, px, py + s * 0.26);
    x.quadraticCurveTo(px + s * 0.75, py + s * 0.22, px + s * 1.1, py - s * 0.3);
    x.closePath();
    x.fill();
    x.strokeStyle = '#0a0d18';
    x.lineWidth = Math.max(1, s * 0.07);
    x.beginPath();
    x.moveTo(px - s * 0.1, py);
    x.lineTo(px - s * 0.1, py - s * 1.35);
    x.stroke();
    x.fillStyle = 'rgba(190,200,230,0.55)';
    x.beginPath();
    x.moveTo(px - s * 0.04, py - s * 1.28);
    x.quadraticCurveTo(px + s * 0.75, py - s * 0.85, px + s * 0.7, py - s * 0.28);
    x.lineTo(px - s * 0.04, py - s * 0.28);
    x.fill();
    if (lamp > 0) {
      x.fillStyle = `rgba(255,220,140,${lamp})`;
      x.beginPath();
      x.arc(px - s * 0.78, py - s * 0.36, Math.max(1.6, s * 0.1), 0, Math.PI * 2);
      x.fill();
      this.glow(px - s * 0.78, py - s * 0.36, s * 1.1, '255,190,100', 0.5 * lamp);
      this.glow(px - s * 0.78, py + s * 0.4, s * 0.5, '255,190,100', 0.22 * lamp);
    }
  }

  // Bram: old, stooped, white-bearded, in a patched coat and cap, leaning on his stick.
  keeper(px, base, s, t) {
    const x = this.x;
    const age = this.act ? (performance.now() - this.act.born) / 1000 : 99;
    const ease = age < 3 ? Math.sin(Math.min(1, age / 0.4) * Math.PI * 0.5) * Math.min(1, (3 - age) / 0.6) : 0;
    const kind = ease > 0 ? this.act.kind : '';
    const lift = kind === 'win' ? 0.2 * ease : 0; // raises his stick
    const nodX = kind === 'owl' ? Math.sin(age * 14) * 0.03 * ease * s : 0; // shakes his head
    const nodY = kind === 'speak' ? Math.abs(Math.sin(age * 5)) * 0.02 * ease * s : kind === 'win' ? -0.03 * ease * s : 0;
    const sway = Math.sin(t * 0.7) * s * 0.012;
    const P = (dx, dy, top = true) => [px + dx * s + (top ? sway : 0), base - dy * s];
    const shape = (color, pts) => {
      x.fillStyle = color;
      x.beginPath();
      x.moveTo(...P(...pts[0]));
      for (const p of pts.slice(1)) {
        if (p.length > 3) x.quadraticCurveTo(...P(p[0], p[1]), ...P(p[2], p[3]));
        else x.lineTo(...P(p[0], p[1]));
      }
      x.closePath();
      x.fill();
    };
    // lamp light on him and the stones
    this.glow(px + s * 0.56, base - s * 0.12, s * (0.95 + 0.5 * (kind === 'win' ? ease : 0)), '255,175,85', 0.4 + 0.04 * Math.sin(t * 3) + (kind && kind !== 'owl' ? 0.25 * ease : 0));
    // long skirt
    shape('#232a48', [[-0.24, 0, false], [-0.2, 0.3, -0.12, 0.46], [0.14, 0.46], [0.24, 0.24, 0.26, 0, false]]);
    // coat over a bent back
    shape('#3d4a63', [[-0.2, 0.28], [-0.34, 0.62, -0.06, 0.74], [0.12, 0.82, 0.22, 0.66], [0.2, 0.5, 0.3, 0.42], [0.1, 0.36, 0.02, 0.24], [-0.06, 0.34, -0.2, 0.28]]);
    // head pushed forward
    x.save();
    x.translate(nodX, nodY);
    x.fillStyle = '#dcb49a';
    x.beginPath();
    x.arc(...P(0.19, 0.79), s * 0.095, 0, Math.PI * 2);
    x.fill();
    // white beard
    shape('#e8ebf5', [[0.13, 0.76], [0.14, 0.66, 0.22, 0.62], [0.31, 0.68, 0.27, 0.77], [0.2, 0.73, 0.13, 0.76]]);
    // wool cap
    x.fillStyle = '#6d2f45';
    x.beginPath();
    x.arc(...P(0.18, 0.835), s * 0.1, Math.PI * 0.92, Math.PI * 2.08);
    x.fill();
    shape('#4c2031', [[0.07, 0.83], [0.31, 0.84], [0.35, 0.815], [0.07, 0.8]]);
    x.strokeStyle = '#5a3a30';
    x.lineWidth = Math.max(1, s * 0.012);
    x.beginPath();
    x.moveTo(...P(0.215, 0.8));
    x.lineTo(...P(0.255, 0.8));
    x.stroke();
    x.restore();
    // arm, hand and stick
    x.lineCap = 'round';
    x.strokeStyle = '#4a5876';
    x.lineWidth = s * 0.085;
    x.beginPath();
    x.moveTo(...P(0.1, 0.63));
    x.quadraticCurveTo(...P(0.22, 0.45 + lift * 0.4), ...P(0.34, 0.5 + lift));
    x.stroke();
    x.strokeStyle = '#8a6a48';
    x.lineWidth = Math.max(2, s * 0.032);
    x.beginPath();
    x.moveTo(...P(0.4, lift, false));
    x.lineTo(...P(0.36, 0.54 + lift));
    x.stroke();
    x.fillStyle = '#dcb49a';
    x.beginPath();
    x.arc(...P(0.36, 0.5 + lift), s * 0.035, 0, Math.PI * 2);
    x.fill();
    // his lamp on the ground
    x.fillStyle = '#ffd58a';
    x.fillRect(px + s * 0.5, base - s * 0.18, s * 0.13, s * 0.16);
    x.fillStyle = '#2a1d16';
    x.fillRect(px + s * 0.48, base - s * 0.21, s * 0.17, s * 0.035);
    x.fillRect(px + s * 0.48, base - s * 0.03, s * 0.17, s * 0.035);
    x.fillStyle = '#0d1122';
    x.beginPath();
    x.ellipse(px + s * 0.14, base + s * 0.03, s * 0.66, s * 0.07, 0, 0, Math.PI * 2);
    x.fill();
  }

  bank(w, h, color, side = -1) {
    const x = this.x;
    const bw = Math.min(280, w * 0.24);
    const x0 = side < 0 ? 0 : w;
    x.fillStyle = color;
    x.beginPath();
    x.moveTo(x0, h);
    x.lineTo(x0, h - 70);
    x.quadraticCurveTo(x0 - side * bw * 0.55, h - 74, x0 - side * bw, h);
    x.fill();
  }

  // where boat i ties up: either side of the board, or below it on a narrow screen
  mooring(i, w, h, ly) {
    const b = this.mode === 'title' ? null : this.board;
    const size = Math.max(12, Math.min(28, w * 0.022));
    if (!b) return [w * (0.28 + i * 0.09), ly + 14, size * 0.8];
    const col = Math.floor(i / 2);
    const side = i % 2 ? 1 : -1;
    if (b.x0 > size * 7.5) return [(side < 0 ? b.x0 : b.x1) + side * (size * 1.7 + col * size * 2.1), ly + 20 + col * size * 1.5, size];
    return [w * (0.12 + i * 0.15), Math.min(h - 30, b.y1 + size * 1.6 + (i % 2) * 8), size * 0.9];
  }

  night(w, h, t, now, L) {
    const x = this.x;
    const ly = Math.round(h * L.horizon);
    this.sky(w, ly, L.sky[0], L.sky[1]);
    this.stars(w, ly, t);
    if (L.aurora) {
      for (let k = 0; k < 3; k++) {
        x.strokeStyle = `rgba(${k === 1 ? '130,255,200' : '150,170,255'},0.07)`;
        x.lineWidth = 22 - k * 5;
        x.beginPath();
        for (let px = 0; px <= w; px += 30) {
          const py = ly * (0.25 + k * 0.13) + Math.sin(px * 0.006 + t * 0.15 + k * 2) * ly * 0.12;
          if (px === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.stroke();
      }
    }
    this.moon(w * L.moon[0], h * L.moon[1] * (L.horizon > 0.4 ? 1 : 0.8), Math.max(14, Math.min(34, w * 0.022)));
    this.hills(w, ly, mix(L.land, L.sky[1], 0.45), h * 0.07, 2);
    this.hills(w, ly, L.land, h * 0.035, 5);
    this.lake(w, h, ly, L.lake[0], L.lake[1], t);
    this.props(L.props, w, h, ly, L.land, t);
    // boats brought home moor beside the lake you are playing; a new one sails in
    this.boats = this.boats.filter((b) => now - b.born < 3500);
    const coming = this.boats.length ? 1 - Math.pow(1 - clamp((now - this.boats[0].born) / 3500), 2) : 1;
    for (let i = 0; i < this.home; i++) {
      let [bx, by, size] = this.mooring(i, w, h, ly);
      if (i === this.home - 1 && coming < 1) bx = (bx < w / 2 ? -60 : w + 60) * (1 - coming) + bx * coming;
      this.drawBoat(bx, by + Math.sin(t * 1.2 + i) * 1.6, size, 1);
    }
    const wide = w >= 720;
    this.bank(w, h, '#050813', -1);
    if (this.mode !== 'reedwater') this.bank(w, h, '#050813', 1);
    if (wide) {
      const s = Math.min(150, h * 0.2);
      this.keeper(Math.min(90, w * 0.075), h - 50, s, t);
    }
    if (this.mode === 'title') this.titleLife(w, h, ly, t, now);
  }

  titleLife(w, h, ly, t, now) {
    const x = this.x;
    if (Math.random() < 0.02 && this.ripples.length < 6) this.ripples.push({ x: Math.random() * w, y: ly + 30 + Math.random() * (h - ly - 40), b: now });
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      const e = (now - r.b) / 1000;
      if (e > 4 || e < 0) {
        this.ripples.splice(i, 1);
        continue;
      }
      x.strokeStyle = `rgba(160,210,255,${0.35 * (1 - e / 4)})`;
      x.lineWidth = 1.2;
      x.beginPath();
      x.ellipse(r.x, r.y, e * 60, e * 16, 0, 0, Math.PI * 2);
      x.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const px = hash(i, 1) * w + Math.sin(t * 0.2 + i) * 10;
      const depth = hash(i, 2);
      const py = ly + 22 + depth * (h - ly - 60) + Math.sin(t * 1.4 + i) * 2;
      this.lantern(px, py, 6 + depth * 9);
    }
    this.drawBoat(w * 0.62 + Math.sin(t * 0.1) * 30, ly + 24, Math.max(16, w * 0.018), 0.9);
  }

  lantern(px, py, s) {
    const x = this.x;
    this.glow(px, py, s * 4.5, '255,185,95', 0.55);
    const rg = x.createLinearGradient(px, py, px, py + s * 4.5);
    rg.addColorStop(0, 'rgba(255,190,110,0.35)');
    rg.addColorStop(1, 'rgba(255,190,110,0)');
    x.fillStyle = rg;
    x.fillRect(px - s * 0.3, py + s * 0.7, s * 0.6, s * 3.8);
    const g = x.createLinearGradient(0, py - s, 0, py + s);
    g.addColorStop(0, '#fff0be');
    g.addColorStop(1, '#ffa24a');
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(px, py, s * 0.72, s * 0.85, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#2a1d16';
    x.fillRect(px - s * 0.45, py - s * 0.98, s * 0.9, s * 0.22);
    x.fillRect(px - s * 0.45, py + s * 0.76, s * 0.9, s * 0.22);
  }

  // The night ends: lanterns open a path, five boats sail in, the sky warms.
  ending(w, h, t, e) {
    const x = this.x;
    const d = clamp((e - 2) / 20);
    const ly = Math.round(h * 0.44);
    this.sky(w, ly, mix('#0a1030', '#43518f', d), mix('#2a2c5c', '#ffb27a', d));
    this.stars(w, ly, t, 1 - d);
    this.moon(w * 0.8, h * (0.12 + d * 0.05), Math.max(14, w * 0.02), 1 - d * 0.85);
    // sunrise
    const sy = ly + 46 - d * 82;
    this.glow(w * 0.5, sy, Math.max(w, h) * 0.42, '255,170,90', 0.45 * d);
    x.fillStyle = `rgba(255,232,180,${d})`;
    x.beginPath();
    x.arc(w * 0.5, sy, Math.max(20, w * 0.032), 0, Math.PI * 2);
    x.fill();
    this.hills(w, ly, mix('#10142c', '#7a5478', d), h * 0.07, 2);
    this.hills(w, ly, mix('#080f22', '#2d2242', d), h * 0.035, 5);
    this.lake(w, h, ly, mix('#16295a', '#b8788a', d), mix('#050a18', '#1c2046', d), t, '255,225,190');
    this.props('harbour', w, h, ly, mix('#080f22', '#2d2242', d), t);
    // the lantern path lights one by one
    const n = 11;
    for (let i = 0; i < n; i++) {
      if (e < 0.5 + i * 0.45) break;
      const k = i / (n - 1);
      const py = ly + 18 + Math.pow(k, 1.6) * (h - ly - 90);
      const spread = 30 + k * w * 0.22;
      for (const side of [-1, 1]) this.lantern(w * 0.5 + side * spread, py + Math.sin(t * 1.4 + i + side) * 2, 3 + k * 8);
    }
    // five boats come home, one for each chapter
    for (let i = 0; i < 5; i++) {
      const p = clamp(i === 4 ? (e - 4) / 5.8 : (e - 2 - i * 0.7) / 5);
      if (p <= 0) continue;
      const k = 1 - Math.pow(1 - p, 2);
      const side = i % 2 ? 1 : -1;
      const sx = w * 0.5 + side * w * 0.62;
      const ex = w * 0.5 + side * (w * 0.1 + Math.floor(i / 2) * w * 0.11) * (i === 4 ? 0 : 1);
      const ey = ly + (i === 4 ? (h - ly) * 0.3 : 20 + i * 9);
      const bx = sx + (ex - sx) * k;
      const by = ey + Math.sin(t * 1.6 + i) * 2;
      const size = Math.max(14, w * (i === 4 ? 0.032 : 0.019));
      this.drawBoat(bx, by, size, 1);
      // his son stands up as the last boat touches in
      if (i === 4 && e > 9.8) {
        const up = clamp((e - 9.8) / 0.8);
        x.globalAlpha = up;
        x.fillStyle = '#1b1830';
        x.beginPath();
        x.ellipse(bx + size * 0.45, by - size * (0.2 + 0.25 * up), size * 0.2, size * 0.42, 0, 0, Math.PI * 2);
        x.arc(bx + size * 0.45, by - size * (0.72 + 0.25 * up), size * 0.17, 0, Math.PI * 2);
        x.fill();
        x.globalAlpha = 1;
      }
    }
    this.bank(w, h, '#0a0a18', -1);
    this.bank(w, h, '#0a0a18', 1);
    this.keeper(Math.max(34, Math.min(130, w * 0.1)), h - 50, Math.max(76, Math.min(180, h * 0.25)), t);
  }
}
