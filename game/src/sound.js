// A tiny oscillator synth: no files, no assets, no schedule of its own beyond
// the notes a click or a fall asks for. Muted with M, and harmless if the
// browser never gives us an audio context.

export function createSound() {
  let ctx = null;
  let on = true;

  function audio() {
    if (!on) return null;
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const a = audio();
    if (!a) return;
    const t0 = a.currentTime;
    const osc = a.createOscillator();
    const amp = a.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain == null ? 0.07 : gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    get on() {
      return on;
    },

    toggle() {
      on = !on;
      if (on) tone(660, 0.09, 'triangle', 0.05);
      return on;
    },

    mine(type) {
      const base = type === 'basalt' ? 150 : type === 'chalk' ? 240 : 190;
      tone(base, 0.12, 'square', 0.05, base * 0.6);
    },

    place() {
      tone(180, 0.1, 'triangle', 0.06, 120);
    },

    lift() {
      tone(330, 0.14, 'sine', 0.05, 520);
    },

    tick() {
      tone(420, 0.05, 'square', 0.03);
    },

    win() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((f, i) => setTimeout(() => tone(f, 0.5, 'sine', 0.07), i * 90));
    },

    lose() {
      const notes = [330, 262, 208, 156];
      notes.forEach((f, i) => setTimeout(() => tone(f, 0.55, 'triangle', 0.06), i * 120));
    },
  };
}
