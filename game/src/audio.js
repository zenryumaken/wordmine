// WebAudio synth sound effects: no audio files, nothing fetched. The
// context is created on the first player gesture, so the page stays silent
// until it is played.
export function createAudio() {
  const audio = { muted: false };
  let ctx = null;

  function context() {
    if (ctx === null) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        ctx = new Ctor();
      } catch {
        ctx = undefined;
      }
    }
    return ctx || null;
  }

  function tone(freq, dur, type, gain, when = 0, slideTo = null) {
    if (audio.muted) return;
    const ac = context();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // A dig is a low wooden thunk.
  audio.dig = function dig() {
    tone(190, 0.09, 'sine', 0.22, 0, 95);
    tone(90, 0.07, 'triangle', 0.14, 0, 60);
  };

  // A claimed word climbs a little arpeggio, higher when the streak grows.
  audio.claim = function claim(streak) {
    const base = [523.25, 659.25, 783.99, 1046.5];
    const lift = Math.min(streak, 5) * 12;
    base.forEach((f, i) => tone(f + lift, 0.16, 'sine', 0.18, i * 0.07));
  };

  // A wrong word buzzes down.
  audio.wrong = function wrong() {
    tone(150, 0.28, 'sawtooth', 0.1, 0, 75);
  };

  // A cleared board gets a short fanfare.
  audio.clear = function clear() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.2, 'triangle', 0.16, i * 0.09));
  };

  audio.click = function click() {
    tone(880, 0.05, 'sine', 0.1);
  };

  audio.unlock = function unlock() {
    context();
  };

  return audio;
}
