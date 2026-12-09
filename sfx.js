// sfx.js — synthesised sound effects, zero audio files.
//
// Five sounds cover every device on the site:
//   tick   a short click           (blocks moving, buttons, stepping)
//   chomp  a solid mechanical bite (knife cutting, press stamping)
//   pop    a soft bubble           (a value appearing, a container filling)
//   chime  a two-note rise         (success)
//   buzz   a low sawtooth growl    (failure, type error)
//
// Everything is built from oscillators and a noise buffer at call time, so the
// whole thing is ~3 KB and needs no network request.
//
// Browsers block audio until the user interacts. Every play* call resumes the
// context, and the pages call sfx.unlock() from their first click.

const SFX = (() => {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.28;          // keep the whole kit gentle
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // A tiny noise buffer, reused by every percussive sound.
  function noise() {
    if (!ctx) return null;
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.25);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  // A single enveloped oscillator note.
  // attack is deliberately short but never zero: a 0 attack clicks.
  function tone(freq, dur, opts = {}) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + dur);

    const peak = opts.gain !== undefined ? opts.gain : 0.5;
    const atk = opts.attack !== undefined ? opts.attack : 0.004;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g); g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // A filtered noise burst — the mechanical part of every sound.
  function burst(dur, opts = {}) {
    if (!ensure() || muted) return;
    const buf = noise();
    if (!buf) return;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = opts.filter || 'bandpass';
    filt.frequency.setValueAtTime(opts.freq || 1800, t0);
    if (opts.sweepTo) filt.frequency.exponentialRampToValueAtTime(opts.sweepTo, t0 + dur);
    filt.Q.value = opts.q || 1.2;

    const g = ctx.createGain();
    const peak = opts.gain !== undefined ? opts.gain : 0.4;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  return {
    // Call from any user gesture so the browser lets audio through.
    unlock() { ensure(); },

    setMuted(v) { muted = !!v; },
    isMuted() { return muted; },

    // --- the five sounds ---------------------------------------------------
    tick() {
      tone(1400, 0.045, { type: 'square', gain: 0.16, attack: 0.002 });
      burst(0.03, { freq: 4200, gain: 0.10, q: 2 });
    },

    chomp() {
      // low body + a short bright edge = a blade meeting something solid
      tone(150, 0.16, { type: 'triangle', gain: 0.55, slideTo: 80 });
      burst(0.12, { freq: 1400, sweepTo: 500, gain: 0.42, q: 1.0 });
    },

    pop() {
      tone(520, 0.10, { type: 'sine', gain: 0.35, slideTo: 880 });
      burst(0.05, { freq: 2600, gain: 0.12, q: 3 });
    },

    chime() {
      // a rising major third, then a fifth above — reads as "you got it"
      tone(660, 0.18, { type: 'sine', gain: 0.30 });
      tone(880, 0.22, { type: 'sine', gain: 0.26, delay: 0.09 });
      tone(1320, 0.30, { type: 'sine', gain: 0.18, delay: 0.18 });
    },

    buzz() {
      // two detuned saws beating against each other = clearly "wrong"
      tone(120, 0.26, { type: 'sawtooth', gain: 0.30, slideTo: 88 });
      tone(126, 0.26, { type: 'sawtooth', gain: 0.24, slideTo: 92 });
      burst(0.10, { freq: 320, gain: 0.16, q: 0.7 });
    },
  };
})();

// Expose as a module and as a global, so both module pages and plain
// <script> pages can use it.
if (typeof window !== 'undefined') window.SFX = SFX;
export default SFX;
export { SFX };
