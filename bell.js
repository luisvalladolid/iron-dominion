/* The ringside bell, shared by the training page and the rounds timer. */
(() => {
  'use strict';
  // Uneven partials make it sound struck and metallic. Most of the energy sits at 1.5 to 4 kHz, where phone speakers are loudest.
  const PARTIALS = [[780, 0.5, 1.1], [1172, 0.35, 0.8], [1565, 0.6, 0.85], [1572, 0.4, 0.8], [2150, 0.9, 0.65], [3040, 0.8, 0.5], [3049, 0.4, 0.45], [4210, 0.45, 0.28]];
  const GAP = 0.34, TAIL = 1.3;

  /** Samples for a number of strikes, driven hard and then scaled to just under full volume, so it is loud without clipping. */
  function ring(strikes, rate) {
    const data = new Float32Array(Math.ceil((GAP * (strikes - 1) + TAIL) * rate));
    for (let n = 0; n < data.length; n++) {
      const t = n / rate, strike = Math.min(strikes - 1, Math.floor(t / GAP)), s = t - strike * GAP;
      let v = 0;
      for (const [f, a, d] of PARTIALS) v += a * Math.exp(-s / (d * 0.45)) * Math.sin(2 * Math.PI * f * s);
      if (s < 0.006) v += (Math.random() * 2 - 1) * 1.5 * (1 - s / 0.006);
      data[n] = Math.tanh(v * 1.6) * Math.min(1, s / 0.0008) * Math.min(1, (data.length - n) / (rate * 0.05));
    }
    return level(data);
  }
  /** Short, dry knocks for the last three seconds and for changing sides. */
  function knock(count, rate) {
    const data = new Float32Array(Math.ceil((0.14 * (count - 1) + 0.12) * rate));
    for (let n = 0; n < data.length; n++) { const s = (n / rate) % 0.14; data[n] = Math.tanh(4 * Math.exp(-s / 0.022) * Math.sin(2 * Math.PI * 1650 * s)); }
    return level(data);
  }
  function level(data) { let top = 0; for (const v of data) top = Math.max(top, Math.abs(v)); for (let n = 0; n < data.length; n++) data[n] *= 0.97 / top; return data; }

  const KINDS = { start: (r) => ring(1, r), end: (r) => ring(3, r), finish: (r) => ring(6, r), tick: (r) => knock(1, r), swap: (r) => knock(3, r) };
  const buffers = {}; let ctx, playing;
  /** Browsers only allow sound after a tap, so call this from every tap that starts a clock. */
  function unlock() {
    try {
      // On iPhones, web sound follows the silent switch unless the page asks for playback.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running') ctx.resume();
      for (const k of Object.keys(KINDS)) if (!buffers[k]) { const d = KINDS[k](ctx.sampleRate); buffers[k] = ctx.createBuffer(1, d.length, ctx.sampleRate); buffers[k].copyToChannel(d, 0); }
    } catch { /* no audio on this device */ }
  }
  function play(kind, volume = 1) {
    unlock(); if (!ctx || !buffers[kind] || volume <= 0) return;
    try {
      playing?.stop(); const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buffers[kind]; gain.gain.value = Math.min(1, volume); src.connect(gain).connect(ctx.destination); src.start(); playing = src;
    } catch { /* no audio on this device */ }
  }
  globalThis.RingBell = { play, unlock, KINDS };
})();
