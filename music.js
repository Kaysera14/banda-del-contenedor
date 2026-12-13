// ===================== music.js — procedural audio (Web Audio, no files) =====================
// La Banda del Contenedor / The Dumpster Gang.
// Music: lo-fi "alley jazz" at 2 a.m. — rootless minor-7th pads, walking-bass pluck, brushed hats,
// vibraphone notes, vinyl crackle and a rare trash-lid clank. Three layers (§7 of ARCHITECTURE.md).
// SFX: short synthesized sounds with small random pitch variation so they never get tiring.
//
// Public API (global `Music`):
//   Music.setVolume(v)      music 0..1
//   Music.setSfxVolume(v)   sfx 0..1
//   Music.sfx(name)         play one SFX (ignored if locked, suspended or volume 0; unknown names ignored)
//   Music.setLayer(n)       0: pads + bass; 1: + brushed hats; 2: + vibes. Smooth fade.
//   Music.state             'locked' | 'running' | 'suspended'
// Nothing here ever throws: if AudioContext is missing, every call is a silent no-op.
(function (root) {
  'use strict';

  // ---------------- tuning ----------------
  const MUSIC_MAX_GAIN = 0.55;   // music bus ceiling (slider at 100%)
  const SFX_MAX_GAIN = 0.6;      // sfx bus ceiling
  const BPM = 60;                // lazy tempo; 8 beats per chord = 8 s per chord
  const BEAT = 60 / BPM;
  const BEATS_PER_CHORD = 8;
  const SWING = 2 / 3;           // swung off-beat position inside a beat
  const LOOKAHEAD = 1.5;         // seconds scheduled ahead
  const TICK_MS = 250;           // scheduler period
  const LAYER_FADE = 1.2;        // time constant (s) for layer fades
  const VIBES_CHANCE = 0.28;     // per swung eighth, layer 2
  const CLANK_MIN = 40, CLANK_MAX = 80;

  // Am9 – Dm9 – G13 – Cmaj9, rootless voicings with smooth voice leading (MIDI notes)
  const PADS = [
    [55, 59, 60, 64],   // Am9   (G B C E)
    [53, 57, 60, 64],   // Dm9   (F A C E)
    [53, 57, 59, 64],   // G13   (F A B E)
    [52, 55, 59, 62],   // Cmaj9 (E G B D)
  ];
  // Walking bass, one note per beat, last note approaches the next root chromatically.
  const BASS = [
    [45, 48, 52, 55, 57, 55, 52, 49],   // Am7  → D
    [50, 53, 57, 60, 57, 53, 45, 44],   // Dm7  → G
    [43, 47, 50, 53, 55, 53, 50, 49],   // G7   → C
    [48, 52, 55, 59, 57, 55, 52, 46],   // Cmaj7 → A
  ];
  const BASS_ALT = [                    // occasional variation for the second half of the bar
    [45, 48, 52, 55, 52, 50, 48, 51],
    [50, 53, 57, 60, 62, 60, 57, 42],
    [43, 47, 50, 53, 50, 47, 45, 47],
    [48, 52, 55, 59, 60, 59, 55, 44],
  ];
  const VIBES_SCALE = [69, 72, 74, 76, 79, 81, 84]; // A minor pentatonic, upper octave

  const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);
  const curve = v => Math.pow(v, 1.5);
  const clamp01 = v => (typeof v === 'number' && isFinite(v)) ? Math.min(1, Math.max(0, v)) : 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const vary = (f, cents = 50) => f * Math.pow(2, rand(-cents, cents) / 1200);

  const hasWindow = typeof window !== 'undefined';
  const AC = hasWindow ? (window.AudioContext || window.webkitAudioContext) : null;

  // ---------------- state ----------------
  let ctx = null, failed = false;
  let master, comp, musicGain, duckGain, sfxGain, musicIn, reverbIn;
  let busPad, busBass, busHat, busVibes, busFx;
  let noiseBuf = null, crackleBuf = null, crackleSrc = null;
  let musicVolume = 0.3, sfxVolume = 0.5;
  let layer = 0;
  let beatIndex = 0, nextBeatTime = 0, nextClankTime = 0, timer = null;
  const lastSfxAt = {};

  // ---------------- graph ----------------
  function makeNoise(seconds) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function makeCrackle(seconds) {   // sparse vinyl pops + faint hiss
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      let v = (Math.random() * 2 - 1) * 0.015;
      if (Math.random() < 0.0004) v += (Math.random() * 2 - 1) * 0.6;
      d[i] = v;
    }
    return buf;
  }

  function makeImpulse(seconds, decay) {  // synthetic room for a cheap, warm reverb
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function gainNode(v, dest) {
    const g = ctx.createGain();
    g.gain.value = v;
    if (dest) g.connect(dest);
    return g;
  }

  function init() {
    if (ctx || failed) return !!ctx;
    if (!AC) { failed = true; return false; }
    try {
      ctx = new AC();

      master = gainNode(0.9, ctx.destination);
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.25;
      comp.connect(master);

      // music chain: buses → musicIn (lowpass "lo-fi" tone) → musicGain → duck → comp, + reverb send
      duckGain = gainNode(1, comp);
      musicGain = gainNode(0, duckGain);
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 2400;
      tone.Q.value = 0.4;
      tone.connect(musicGain);
      musicIn = gainNode(1, tone);

      reverbIn = gainNode(0.35);
      try {
        const conv = ctx.createConvolver();
        conv.buffer = makeImpulse(2.6, 3);
        reverbIn.connect(conv);
        conv.connect(musicGain);
      } catch (e) {               // fallback: feedback delay
        const dl = ctx.createDelay(2); dl.delayTime.value = 0.42;
        const fb = gainNode(0.3);
        reverbIn.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(musicGain);
      }

      busPad = gainNode(1, musicIn);   busPad.connect(reverbIn);
      busBass = gainNode(1, musicIn);
      busHat = gainNode(layer >= 1 ? 1 : 0, musicIn);
      busVibes = gainNode(layer >= 2 ? 1 : 0, musicIn); busVibes.connect(reverbIn);
      busFx = gainNode(1, musicIn);    busFx.connect(reverbIn);

      sfxGain = gainNode(0, comp);

      noiseBuf = makeNoise(1);
      crackleBuf = makeCrackle(4);
      return true;
    } catch (e) {
      failed = true; ctx = null;
      return false;
    }
  }

  function startCrackle() {
    try {
      if (crackleSrc) return;
      crackleSrc = ctx.createBufferSource();
      crackleSrc.buffer = crackleBuf;
      crackleSrc.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 900;
      crackleSrc.connect(hp).connect(gainNode(0.5, musicIn));
      crackleSrc.start();
    } catch (e) { /* optional */ }
  }

  // ---------------- music voices ----------------
  function pad(notes, t, dur) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.linearRampToValueAtTime(1300, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(800, t + dur + 1.5);
    lp.Q.value = 0.6;
    lp.connect(busPad);
    for (const n of notes) {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = midiHz(n);
        o.detune.value = det + rand(-2, 2);
        const g = ctx.createGain();
        const peak = 0.028;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(peak, t + 1.8);
        g.gain.setValueAtTime(peak, t + dur - 0.6);
        g.gain.linearRampToValueAtTime(0, t + dur + 1.6);   // overlaps the next chord
        o.connect(g).connect(lp);
        o.start(t); o.stop(t + dur + 1.7);
      }
    }
    // soft electric-piano "touch" on the downbeat (sine + quiet 2nd partial)
    notes.forEach((n, i) => {
      const at = t + i * 0.025;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midiHz(n + 12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.03, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 2.2);
      o.connect(g).connect(busPad);
      o.start(at); o.stop(at + 2.3);
    });
  }

  function bassPluck(note, t, vel) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = midiHz(note - 12);
    const o2 = ctx.createOscillator();   // a touch of upper body
    o2.type = 'sine';
    o2.frequency.value = midiHz(note);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(250, t + 0.35);
    const g = ctx.createGain();
    const peak = 0.22 * vel;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + BEAT * 0.95);
    const g2 = gainNode(0.25);
    o.connect(lp); o2.connect(g2); g2.connect(lp);
    lp.connect(g).connect(busBass);
    o.start(t); o2.start(t);
    o.stop(t + BEAT); o2.stop(t + BEAT);
  }

  function noiseHit(dest, t, { dur, type = 'highpass', freq = 7000, q = 0.7, gain = 0.1, attack = 0.002 }) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  function hats(beatInBar, t) {
    // brushed "tss" on the swung off-beat, a longer brush swish on 2 and 4
    noiseHit(busHat, t + BEAT * SWING, { dur: 0.06, freq: vary(7500, 150), gain: rand(0.035, 0.055) });
    if (beatInBar % 2 === 1) {
      noiseHit(busHat, t, { dur: 0.22, type: 'bandpass', freq: 3200, q: 0.6, gain: 0.05, attack: 0.03 });
    } else if (Math.random() < 0.5) {
      noiseHit(busHat, t, { dur: 0.04, freq: 8500, gain: 0.025 });
    }
    if (beatInBar === 0) {   // very soft kick thump on the one
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(busHat); o.start(t); o.stop(t + 0.32);
    }
  }

  function vibe(note, t, vel = 1) {
    const f = midiHz(note);
    const g = ctx.createGain();
    const peak = 0.055 * vel;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    const trem = ctx.createGain(); trem.gain.value = 1;     // vibraphone motor tremolo
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
    const lfoAmt = gainNode(0.25); lfo.connect(lfoAmt); lfoAmt.connect(trem.gain);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 4;  // bar overtone
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.25, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(trem); o2.connect(g2); g2.connect(trem);
    trem.connect(g).connect(busVibes);
    o.start(t); o2.start(t); lfo.start(t);
    o.stop(t + 2.5); o2.stop(t + 2.5); lfo.stop(t + 2.5);
  }

  function clank(t) {
    // trash-can lid: noise burst + inharmonic metallic ring, panned slightly, far away
    noiseHit(busFx, t, { dur: 0.12, type: 'bandpass', freq: 2500, q: 0.8, gain: 0.09 });
    const base = rand(330, 460);
    [1, 2.76, 4.07, 5.4, 6.9].forEach((ratio, i) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = base * ratio;
      const g = ctx.createGain();
      const p = 0.03 / (i + 1);
      g.gain.setValueAtTime(p, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 - i * 0.2);
      o.connect(g).connect(busFx);
      o.start(t); o.stop(t + 1.7);
    });
    // the lid wobbles: two smaller hits
    noiseHit(busFx, t + 0.18, { dur: 0.06, type: 'bandpass', freq: 3000, q: 1, gain: 0.04 });
    noiseHit(busFx, t + 0.29, { dur: 0.05, type: 'bandpass', freq: 3300, q: 1, gain: 0.025 });
  }

  // ---------------- scheduler ----------------
  let bassVariant = false;
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      if (nextBeatTime < now - 0.05) {    // we were suspended: re-align to the next bar
        nextBeatTime = now + 0.1;
        beatIndex = Math.ceil(beatIndex / BEATS_PER_CHORD) * BEATS_PER_CHORD;
      }
      if (nextClankTime < now) nextClankTime = now + rand(CLANK_MIN, CLANK_MAX);
      const horizon = now + LOOKAHEAD;
      while (nextBeatTime < horizon) {
        const t = nextBeatTime;
        const chord = Math.floor(beatIndex / BEATS_PER_CHORD) % PADS.length;
        const b = beatIndex % BEATS_PER_CHORD;
        if (b === 0) {
          pad(PADS[chord], t, BEATS_PER_CHORD * BEAT);
          bassVariant = Math.random() < 0.3;
        }
        const line = (bassVariant && b >= 4) ? BASS_ALT[chord] : BASS[chord];
        bassPluck(line[b], t, b % 4 === 0 ? 1 : rand(0.7, 0.85));
        if (layer >= 1) hats(b % 4, t);
        if (layer >= 2) {
          for (const off of [0, SWING]) {
            if (Math.random() < VIBES_CHANCE) vibe(pick(VIBES_SCALE), t + off * BEAT, rand(0.6, 1));
          }
        }
        beatIndex++;
        nextBeatTime += BEAT;
      }
      if (nextClankTime < horizon) {
        clank(nextClankTime);
        nextClankTime += rand(CLANK_MIN, CLANK_MAX);
      }
    } catch (e) { /* never break the game for audio */ }
  }

  // ---------------- SFX primitives ----------------
  function tone({ freq, end = freq, type = 'triangle', dur = 0.12, gain = 0.3, delay = 0, attack = 0.005, lp = 0, dest }) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (end !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(1, end), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = o;
    if (lp) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
      o.connect(f); out = f;
    }
    out.connect(g).connect(dest || sfxGain);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function noise({ dur = 0.06, type = 'bandpass', freq = 1500, to = 0, q = 1, gain = 0.3, delay = 0, attack = 0.002 }) {
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(sfxGain);
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.03);
  }

  function bell(freq, delay = 0, dur = 0.9, gain = 0.18) {   // vibes-like mallet
    tone({ freq, type: 'sine', dur, gain, delay });
    tone({ freq: freq * 4, type: 'sine', dur: dur * 0.25, gain: gain * 0.25, delay });
  }

  function duck(amount = 0.45, hold = 1.2) {   // music dips under big moments
    try {
      const t = ctx.currentTime;
      duckGain.gain.cancelScheduledValues(t);
      duckGain.gain.setTargetAtTime(amount, t, 0.05);
      duckGain.gain.setTargetAtTime(1, t + hold, 0.6);
    } catch (e) { /* ignore */ }
  }

  const N = midiHz;
  const SFX = {
    // rummaging in the dumpster: paper/plastic rustle + low thump, pitch-varied
    click() {
      noise({ dur: rand(0.05, 0.08), freq: vary(2200, 300), q: 1.2, gain: 0.35 });
      if (Math.random() < 0.5) noise({ dur: 0.04, freq: vary(4200, 200), q: 2, gain: 0.15, delay: 0.025 });
      tone({ freq: vary(150, 120), end: 70, type: 'sine', dur: 0.09, gain: 0.4 });
    },
    // new gang member: little paw-hop chirp
    hire() {
      const r = vary(1, 40);
      noise({ dur: 0.05, type: 'lowpass', freq: 600, gain: 0.25 });
      tone({ freq: N(76) * r, type: 'triangle', dur: 0.09, gain: 0.2, delay: 0.02 });
      tone({ freq: N(81) * r, type: 'triangle', dur: 0.14, gain: 0.2, delay: 0.09 });
    },
    // contraption assembled: clunk + two tin pings + rising third
    craft() {
      noise({ dur: 0.12, type: 'lowpass', freq: 500, gain: 0.4 });
      tone({ freq: 110, end: 60, type: 'sine', dur: 0.15, gain: 0.35 });
      tone({ freq: vary(1450, 30), type: 'sine', dur: 0.25, gain: 0.08, delay: 0.08 });
      tone({ freq: vary(2210, 30), type: 'sine', dur: 0.2, gain: 0.05, delay: 0.08 });
      tone({ freq: N(72), type: 'triangle', dur: 0.12, gain: 0.18, delay: 0.16 });
      tone({ freq: N(76), type: 'triangle', dur: 0.22, gain: 0.18, delay: 0.24 });
    },
    // "aha!": soft three-note mallet idea
    research() {
      [79, 83, 86].forEach((m, i) => bell(N(m), i * 0.07, 0.6, 0.14));
    },
    // shop purchase (tangerine / grape / monument): bottle-cap pop + bright jazzy pair
    shop() {
      tone({ freq: 900, end: 300, type: 'sine', dur: 0.06, gain: 0.3 });
      tone({ freq: N(83), type: 'square', dur: 0.1, gain: 0.07, delay: 0.05, lp: 3000 });
      tone({ freq: N(88), type: 'square', dur: 0.18, gain: 0.07, delay: 0.12, lp: 3000 });
      bell(N(91), 0.12, 0.7, 0.08);
    },
    // skunks released: comic low "prrrt" + perfume spray hiss
    skunkOn() {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(65, t + 0.45);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      const trem = ctx.createGain(); trem.gain.value = 0.6;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 28;
      const amt = gainNode(0.4); lfo.connect(amt); amt.connect(trem.gain);
      o.connect(lp).connect(trem).connect(g).connect(sfxGain);
      o.start(t); lfo.start(t); o.stop(t + 0.52); lfo.stop(t + 0.52);
      noise({ dur: 0.6, freq: 900, to: 4500, q: 0.8, gain: 0.2, delay: 0.25, attack: 0.08 });
    },
    // patrol over: lazy falling fourth
    skunkOff() {
      tone({ freq: N(67), type: 'triangle', dur: 0.2, gain: 0.15 });
      tone({ freq: N(62), type: 'triangle', dur: 0.35, gain: 0.15, delay: 0.16 });
    },
    // good event card: friendly two-note streetlight "ding-dong"
    eventGood() {
      bell(N(88), 0, 0.8, 0.16);
      bell(N(84), 0.22, 1.1, 0.16);
    },
    // bad event: muted trombone "wah-wah" + thud
    eventBad() {
      tone({ freq: 70, end: 45, type: 'sine', dur: 0.25, gain: 0.35 });
      tone({ freq: N(58), end: N(57), type: 'sawtooth', dur: 0.32, gain: 0.12, lp: 900, attack: 0.03 });
      tone({ freq: N(55), end: N(52), type: 'sawtooth', dur: 0.6, gain: 0.12, lp: 700, attack: 0.03, delay: 0.3 });
    },
    // good event claimed: quick pentatonic sparkle
    claim() {
      [76, 79, 81, 84, 88].forEach((m, i) => tone({ freq: N(m), type: 'sine', dur: 0.3, gain: 0.16, delay: i * 0.045 }));
      noise({ dur: 0.35, type: 'highpass', freq: 6000, gain: 0.06, delay: 0.05, attack: 0.05 });
    },
    // achievement: Cmaj9 vibes arpeggio
    achievement() {
      [72, 76, 79, 83, 86].forEach((m, i) => bell(N(m), i * 0.08, 1.1, 0.13));
    },
    // FEAST (tangerines): peel "pop", warm rising arpeggio, Fmaj9 swell
    feast() {
      duck(0.4, 1.6);
      tone({ freq: 1200, end: 250, type: 'sine', dur: 0.07, gain: 0.3 });
      noise({ dur: 0.12, freq: 3000, q: 1.5, gain: 0.12, delay: 0.02 });
      [60, 64, 67, 72, 76].forEach((m, i) => tone({ freq: N(m), type: 'triangle', dur: 0.4, gain: 0.2, delay: 0.1 + i * 0.09 }));
      [53, 57, 60, 64, 67].forEach(m => tone({ freq: N(m), type: 'triangle', dur: 1.8, gain: 0.07, delay: 0.55, attack: 0.25, lp: 2200 }));
      bell(N(84), 0.6, 1.4, 0.12);
    },
    // HARVEST (grapes): low boom, wine "glugs", rich Dmaj9 arpeggio
    harvest() {
      duck(0.3, 2.2);
      tone({ freq: 90, end: 40, type: 'sine', dur: 0.6, gain: 0.45 });
      for (let i = 0; i < 4; i++) {
        const f = rand(300, 520);
        tone({ freq: f, end: f * 1.8, type: 'sine', dur: 0.07, gain: 0.15, delay: 0.15 + i * 0.11 });
      }
      [50, 57, 62, 66, 69, 73, 76].forEach((m, i) => tone({ freq: N(m), type: 'triangle', dur: 0.6, gain: 0.17, delay: 0.55 + i * 0.08 }));
      [62, 66, 69, 73, 76].forEach(m => tone({ freq: N(m), type: 'triangle', dur: 2.2, gain: 0.06, delay: 1.1, attack: 0.3, lp: 2000 }));
      bell(N(88), 1.15, 1.6, 0.12);
      bell(N(93), 1.3, 1.6, 0.08);
    },
    // challenge started: suspicious low "dun-dun" + brush
    challengeStart() {
      tone({ freq: N(45), type: 'triangle', dur: 0.25, gain: 0.3, lp: 800 });
      tone({ freq: N(46), type: 'triangle', dur: 0.5, gain: 0.3, lp: 800, delay: 0.28 });
      noise({ dur: 0.3, freq: 3000, q: 0.6, gain: 0.12, delay: 0.28, attack: 0.03 });
    },
    // challenge completed: swing riff resolving on a vibes chord
    challengeDone() {
      duck(0.5, 1.4);
      [[67, 0], [69, 0.12], [72, 0.24], [76, 0.4]].forEach(([m, d]) => tone({ freq: N(m), type: 'triangle', dur: 0.2, gain: 0.2, delay: d }));
      [72, 76, 79, 83].forEach(m => bell(N(m), 0.55, 1.4, 0.1));
    },
    // Golden Dumpster complete: little big-band-in-a-bin fanfare
    won() {
      duck(0.25, 3.2);
      const riff = [[60, 0], [64, 0.15], [67, 0.3], [72, 0.45], [70, 0.7], [72, 0.85], [76, 1.05], [79, 1.25]];
      riff.forEach(([m, d]) => {
        tone({ freq: N(m), type: 'sawtooth', dur: 0.25, gain: 0.08, delay: d, lp: 2500 });
        tone({ freq: N(m), type: 'triangle', dur: 0.3, gain: 0.14, delay: d });
      });
      [60, 64, 67, 71, 74].forEach(m => tone({ freq: N(m), type: 'triangle', dur: 2.4, gain: 0.07, delay: 1.5, attack: 0.1 }));
      [84, 88, 91, 95].forEach((m, i) => bell(N(m), 1.5 + i * 0.1, 1.6, 0.1));
      noise({ dur: 1.2, type: 'highpass', freq: 5000, gain: 0.07, delay: 1.5, attack: 0.02 });
      setTimeout(() => { try { if (ctx && ctx.state === 'running') clank(ctx.currentTime); } catch (e) { /* */ } }, 1500);
    },
    // cannot afford / blocked: soft double buzz
    error() {
      tone({ freq: 150, type: 'square', dur: 0.08, gain: 0.08, lp: 600 });
      tone({ freq: 120, type: 'square', dur: 0.12, gain: 0.08, lp: 600, delay: 0.1 });
    },
    // toggle / tab switch: tiny tick
    toggle() {
      tone({ freq: vary(1300, 30), type: 'sine', dur: 0.035, gain: 0.12 });
      noise({ dur: 0.02, type: 'highpass', freq: 5000, gain: 0.06 });
    },
  };
  // friendly aliases (not part of the contract, harmless)
  SFX.buy = SFX.shop;
  SFX.skunk = SFX.skunkOn;
  SFX.prestige = SFX.feast;

  const MIN_GAP = { click: 0.025, hire: 0.05, craft: 0.06, research: 0.06, shop: 0.06, toggle: 0.03, error: 0.15, achievement: 0.25 };

  function sfx(name) {
    try {
      if (!ctx || ctx.state !== 'running' || sfxVolume <= 0) return;
      const fn = SFX[name];
      if (!fn) return;
      const now = ctx.currentTime;
      const gap = MIN_GAP[name] != null ? MIN_GAP[name] : 0.08;
      if (lastSfxAt[name] != null && now - lastSfxAt[name] < gap) return;  // bulk actions don't stack
      lastSfxAt[name] = now;
      fn();
    } catch (e) { /* never throw */ }
  }

  // ---------------- volume, layers, lifecycle ----------------
  function applyVolumes() {
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setTargetAtTime(curve(musicVolume) * MUSIC_MAX_GAIN, now, 0.3);
      sfxGain.gain.cancelScheduledValues(now);
      sfxGain.gain.setTargetAtTime(curve(sfxVolume) * SFX_MAX_GAIN, now, 0.03);
    } catch (e) { /* ignore */ }
  }

  function applyLayer() {
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      busHat.gain.cancelScheduledValues(now);
      busHat.gain.setTargetAtTime(layer >= 1 ? 1 : 0, now, LAYER_FADE);
      busVibes.gain.cancelScheduledValues(now);
      busVibes.gain.setTargetAtTime(layer >= 2 ? 1 : 0, now, LAYER_FADE);
    } catch (e) { /* ignore */ }
  }

  function start() {
    if (ctx) return;
    if (!init()) return;
    try {
      nextBeatTime = ctx.currentTime + 0.15;
      nextClankTime = ctx.currentTime + rand(CLANK_MIN, CLANK_MAX);
      beatIndex = 0;
      applyVolumes();
      startCrackle();
      if (ctx.state !== 'running' && !(typeof document !== 'undefined' && document.hidden)) {
        const p = ctx.resume(); if (p && p.catch) p.catch(() => {});
      }
      if (typeof document !== 'undefined' && document.hidden) { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); }
      schedule();
      timer = setInterval(schedule, TICK_MS);
    } catch (e) { /* ignore */ }
  }

  function onGesture() {
    if (!ctx) { start(); return; }
    // some browsers keep the context suspended until a gesture: retry on each one while visible
    try {
      if (ctx.state !== 'running' && !document.hidden) { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* ignore */ }
  }

  function onVisibility() {
    if (!ctx) return;
    try {
      const p = document.hidden ? ctx.suspend() : ctx.resume();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* ignore */ }
  }

  if (hasWindow && typeof window.addEventListener === 'function') {
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture);
    window.addEventListener('touchend', onGesture, { passive: true });
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  }

  const Music = {
    setVolume(v) { musicVolume = clamp01(v); applyVolumes(); },
    setSfxVolume(v) { sfxVolume = clamp01(v); applyVolumes(); },
    sfx,
    setLayer(n) {
      const v = Math.max(0, Math.min(2, Math.floor(Number(n) || 0)));
      if (v === layer) return;
      layer = v;
      applyLayer();
    },
    get state() {
      if (!ctx) return 'locked';
      return ctx.state === 'running' ? 'running' : 'suspended';
    },
    get layer() { return layer; },
    SFX_NAMES: Object.freeze(['click', 'hire', 'craft', 'research', 'shop', 'skunkOn', 'skunkOff', 'eventGood', 'eventBad',
      'claim', 'achievement', 'feast', 'harvest', 'challengeStart', 'challengeDone', 'won', 'error', 'toggle']),
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Music;
  else root.Music = Music;
})(this);
