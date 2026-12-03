/* Pouring and brewing sound, made with Web Audio (no audio files).
   const snd = coffeeSound();  snd.enable() must run inside a tap/click (browser rule).
   Call snd.update(pour, brew, dt) every frame: pour 0..1 = how hard coffee is pouring,
   brew 0..1 = how lively the brewing bubbles are. */
window.coffeeSound = function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ctx = null, master, pourGain, pourBand, rumbleGain, on = false;

  function build() {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // two seconds of soft noise, looped, is the body of the pour
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;

    pourBand = ctx.createBiquadFilter();
    pourBand.type = 'bandpass'; pourBand.frequency.value = 900; pourBand.Q.value = 0.9;
    const gurgle = ctx.createGain(); gurgle.gain.value = 0.75;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 9;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.35;
    lfo.connect(lfoAmt).connect(gurgle.gain);
    pourGain = ctx.createGain(); pourGain.gain.value = 0;
    src.connect(pourBand).connect(gurgle).connect(pourGain).connect(master);

    // the low splash of liquid landing in the cup
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 320;
    rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
    src.connect(low).connect(rumbleGain).connect(master);

    src.start(); lfo.start();
  }

  function bubble(level) {
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    const f = 380 + Math.random() * 900, dur = 0.04 + Math.random() * 0.07;
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * (1.6 + Math.random() * 0.8), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.018 + 0.05 * level * Math.random(), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  return {
    get on() { return on; },
    enable() {
      try {
        if (!ctx) build();
        ctx.resume();
        on = true;
        master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.15);
      } catch (e) { on = false; }
      return on;
    },
    disable() {
      on = false;
      if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    },
    update(pour, brew, dt) {
      if (!ctx || !on) return;
      const t = ctx.currentTime;
      pourGain.gain.setTargetAtTime(0.55 * pour, t, 0.07);
      rumbleGain.gain.setTargetAtTime(0.35 * pour, t, 0.1);
      pourBand.frequency.setTargetAtTime(700 + 1500 * brew, t, 0.2);   // pitch rises as the cup fills
      const rate = 2 + 22 * brew * (0.4 + pour);
      if (Math.random() < rate * dt) bubble(brew);
    },
    silence() { if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
    resume() { if (ctx && on) master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.15); }
  };
};
