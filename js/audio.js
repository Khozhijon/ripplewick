// Ripplewick audio. Bells, glass, owls and water are synthesised live with the
// Web Audio API so every note is in tune with the puzzle. An optional AI music bed
// (assets/audio/music.mp3, made with Eleven Music) plays under it when present;
// otherwise a soft generative pad is used.

// Set to 'assets/audio/music.mp3' once the Eleven Music score is added.
export const MUSIC_URL = null;

const NOTE = {
  // bigger bell = deeper note. D major pentatonic.
  1: 659.25, // E5
  2: 587.33, // D5
  3: 493.88, // B4
  4: 440.0, // A4
  5: 369.99, // F#4
  6: 329.63, // E4
  7: 293.66, // D4
};
const BELL_PARTIALS = [
  [0.5, 0.35, 3.2],
  [1, 1, 2.6],
  [1.19, 0.45, 1.6],
  [1.5, 0.3, 1.4],
  [2.0, 0.28, 1.1],
  [2.51, 0.16, 0.8],
  [3.0, 0.1, 0.6],
  [4.07, 0.06, 0.4],
];

export class Sound {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.musicEl = null;
    this.padTimer = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.init(new AC());
  }

  // Builds the mixer on any context. With { offlineDur } it targets an
  // OfflineAudioContext (used to render the gameplay video's soundtrack).
  async init(ctx, { offlineDur = 0 } = {}) {
    this.ctx = ctx;
    this.offlineDur = offlineDur;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    // gentle lake reverb from a generated impulse response
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.makeImpulse(3.2, 2.6);
    this.verbGain = ctx.createGain();
    this.verbGain.gain.value = 0.38;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxOn ? 1 : 0;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicOn ? 1 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.sfx.connect(this.verb);
    this.verb.connect(this.verbGain);
    this.verbGain.connect(comp);
    this.sfx.connect(comp);
    this.musicBus.connect(comp);
    comp.connect(this.master);
    this.master.connect(ctx.destination);
    this.startWater();
    if (offlineDur) await this.startMusicOffline();
    else this.startMusic();
  }

  async startMusicOffline() {
    if (!MUSIC_URL) {
      this.startPad();
      return;
    }
    const data = await (await fetch(MUSIC_URL)).arrayBuffer();
    const buf = await this.ctx.decodeAudioData(data);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0.5;
    src.connect(g);
    g.connect(this.musicBus);
    src.start(0);
  }

  makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  noiseBuffer(seconds, brown = false) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  startWater() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(6, true);
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.value = 0.11;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.05;
    lfo.connect(lfoG);
    lfoG.connect(g.gain);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.musicBus);
    src.start();
    lfo.start();
  }

  startMusic() {
    // Prefer the AI-generated score when it ships with the build (see MUSIC_URL).
    if (MUSIC_URL) {
      const el = new Audio(MUSIC_URL);
      el.loop = true;
      const node = this.ctx.createMediaElementSource(el);
      const g = this.ctx.createGain();
      g.gain.value = 0.5;
      node.connect(g);
      g.connect(this.musicBus);
      this.musicEl = el;
      el.play().catch(() => this.startPad());
      el.addEventListener('error', () => this.startPad(), { once: true });
      return;
    }
    this.startPad();
  }

  startPad() {
    const ctx = this.ctx;
    const chords = [
      [146.83, 220.0, 293.66, 369.99],
      [123.47, 185.0, 246.94, 293.66],
      [110.0, 164.81, 220.0, 277.18],
      [130.81, 196.0, 261.63, 329.63],
    ];
    let n = 0;
    const play = (at) => {
      const t = at ?? ctx.currentTime;
      const chord = chords[n++ % chords.length];
      chord.forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = (Math.random() - 0.5) * 8;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.05 : 0.022, t + 3);
        g.gain.linearRampToValueAtTime(0, t + 9.6);
        o.connect(lp);
        lp.connect(g);
        g.connect(this.musicBus);
        g.connect(this.verb);
        o.start(t);
        o.stop(t + 10);
      });
    };
    if (this.offlineDur) {
      for (let at = 0; at < this.offlineDur; at += 8) play(at);
      return;
    }
    play();
    this.padTimer = setInterval(play, 8000);
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.2);
  }

  setSfx(on) {
    this.sfxOn = on;
    if (this.sfx) this.sfx.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }

  bell(k, when = 0, vol = 0.5) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const f0 = NOTE[k] || 440;
    const out = ctx.createGain();
    out.gain.value = vol;
    out.connect(this.sfx);
    for (const [ratio, amp, dec] of BELL_PARTIALS) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f0 * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp * 0.22, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec * (1.4 - k * 0.06 + 0.4));
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + dec * 2 + 0.2);
    }
    // strike transient
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(0.05);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f0 * 3;
    bp.Q.value = 2;
    const ng = ctx.createGain();
    ng.gain.value = 0.18;
    n.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    n.start(t);
  }

  // a ripple touching glass: tiny, high, quiet
  tink(k, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = (NOTE[k] || 440) * 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g);
    g.connect(this.sfx);
    o.start(t);
    o.stop(t + 0.6);
  }

  // a lantern catching light: the meeting bells sound together, an octave up, plus shimmer
  glass(ks, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const freqs = [...new Set(ks)].map((k) => (NOTE[k] || 440) * 2);
    if (freqs.length === 1) freqs.push(freqs[0] * 1.5);
    freqs.forEach((f, i) => {
      for (const [mul, a, d] of [
        [1, 0.09, 2.4],
        [2.01, 0.03, 1.4],
        [3.02, 0.015, 0.9],
      ]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * mul;
        const g = ctx.createGain();
        const st = t + i * 0.035;
        g.gain.setValueAtTime(0, st);
        g.gain.linearRampToValueAtTime(a, st + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, st + d);
        o.connect(g);
        g.connect(this.sfx);
        o.start(st);
        o.stop(st + d + 0.1);
      }
    });
  }

  // mistimed meeting: a dull, short knock
  thud(when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g);
    g.connect(this.sfx);
    o.start(t);
    o.stop(t + 0.3);
  }

  hoot(when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    [0, 0.42].forEach((off, i) => {
      const t = t0 + off;
      const o = ctx.createOscillator();
      o.type = 'sine';
      const base = i === 0 ? 392 : 330;
      o.frequency.setValueAtTime(base * 0.94, t);
      o.frequency.linearRampToValueAtTime(base, t + 0.08);
      o.frequency.linearRampToValueAtTime(base * 0.9, t + 0.34);
      const vib = ctx.createOscillator();
      vib.frequency.value = 9;
      const vg = ctx.createGain();
      vg.gain.value = 6;
      vib.connect(vg);
      vg.connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.06);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.36);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      o.connect(lp);
      lp.connect(g);
      g.connect(this.sfx);
      o.start(t);
      vib.start(t);
      o.stop(t + 0.4);
      vib.stop(t + 0.4);
    });
    // wing flutter
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(0.6);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0 + 0.75);
    for (let i = 0; i < 6; i++) {
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.78 + i * 0.09);
      g.gain.linearRampToValueAtTime(0.01, t0 + 0.82 + i * 0.09);
    }
    n.connect(bp);
    bp.connect(g);
    g.connect(this.sfx);
    n.start(t0 + 0.75);
  }

  // placing a bell on the water
  plop(k = 3, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(420 + (6 - k) * 40, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g);
    g.connect(this.sfx);
    o.start(t);
    o.stop(t + 0.2);
  }

  pick(when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(900, t);
    o.frequency.exponentialRampToValueAtTime(1400, t + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g);
    g.connect(this.sfx);
    o.start(t);
    o.stop(t + 0.1);
  }

  // all lanterns lit: rising arpeggio
  fanfare(when = 0) {
    [7, 5, 4, 3, 2, 1].forEach((k, i) => this.bell(k, when + i * 0.11, 0.32));
    this.glass([2, 4, 1], when + 0.75);
  }
}
