/* Coffee pouring sound: a real recording of liquid poured into a mug (public domain,
   Wikimedia Commons "Boiling water being poured into a mug for tea"), trimmed to the pour.
   const snd = coffeeSound();  snd.enable() must run inside a tap/click (browser rule).
   Call snd.update(pour, fill, dt) every frame: pour 0..1 = how hard coffee is pouring
   (scroll speed), fill 0..1 = how full the cup is. The recording goes from the deep splash
   of an empty mug to the brighter sound of a full one, so the part that plays follows the fill. */
(function () {
const here = document.currentScript && document.currentScript.src || location.href;
window.coffeeSound = function (url) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  url = url || new URL('coffee-pour.mp3', here).href;

  let ctx = null, master, buf = null, loading = false, on = false;
  let voice = null, quiet = 0;          // voice = {src, gain, t0, off, rate}

  function build() {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
  }

  function load() {
    if (buf || loading) return;
    loading = true;
    fetch(url).then(r => r.arrayBuffer())
      .then(a => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)))
      .then(b => { buf = b; })
      .catch(() => { loading = false; });
  }

  function pos(v) { return v.off + (ctx.currentTime - v.t0) * v.rate; }

  function startVoice(at) {
    const t = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf;
    g.gain.setValueAtTime(0, t);
    src.connect(g).connect(master);
    at = Math.max(0, Math.min(at, buf.duration - 0.5));
    src.start(t, at);
    return { src, gain: g, t0: t, off: at, rate: 1 };
  }

  function stopVoice(v, fade) {
    if (!v) return;
    const t = ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0, t, fade / 3);
    try { v.src.stop(t + fade + 0.05); } catch (e) {}
  }

  return {
    get on() { return on; },
    enable() {
      try {
        if (!ctx) build();
        ctx.resume();
        load();
        on = true;
        master.gain.setTargetAtTime(1, ctx.currentTime, 0.12);
      } catch (e) { on = false; }
      return on;
    },
    disable() {
      on = false;
      if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    },
    update(pour, fill, dt) {
      if (!ctx || !on || !buf) return;
      const t = ctx.currentTime, dur = buf.duration;
      const target = 0.1 + Math.max(0, Math.min(1, fill)) * (dur - 0.8);

      if (pour < 0.03) {                       // stream stopped: let the last splash ring out
        if (voice) {
          voice.gain.gain.setTargetAtTime(0, t, 0.09);
          quiet += dt;
          if (quiet > 0.6) { stopVoice(voice, 0.05); voice = null; }
        }
        return;
      }
      quiet = 0;

      // keep playing forward; jump (with a short crossfade) only when the cup level has moved
      // well away from the part of the recording that is playing
      if (!voice || Math.abs(pos(voice) - target) > 0.7 || pos(voice) > dur - 0.4) {
        stopVoice(voice, 0.14);
        voice = startVoice(target);
      }
      // a faster pour plays slightly faster and brighter, like a heavier stream
      const ahead = target - pos(voice);
      const rate = Math.max(0.9, Math.min(1.18, 1 + ahead * 0.5));
      voice.off = pos(voice); voice.t0 = t; voice.rate = rate;
      voice.src.playbackRate.setTargetAtTime(rate, t, 0.08);
      voice.gain.gain.setTargetAtTime(Math.pow(Math.min(1, pour * 1.6), 0.6), t, 0.06);
    },
    silence() { if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
    resume() { if (ctx && on) master.gain.setTargetAtTime(1, ctx.currentTime, 0.12); }
  };
};
})();
