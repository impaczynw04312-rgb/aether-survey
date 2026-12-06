// Synthesized WebAudio bleeps only — no audio files. The context is created lazily on the
// first user gesture (or the first sound request), so a headless screenshot run stays silent
// and a browser that blocks autoplay never throws.
let ctx = null;
let muted = false;

function ensure() {
  if (ctx !== null) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.08, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

export function createAudio() {
  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    scan() {
      tone(520, 0.18, 'sine', 0.09, 980);
      setTimeout(() => tone(1240, 0.22, 'sine', 0.06), 90);
    },
    crystal() {
      tone(880, 0.12, 'triangle', 0.07, 1320);
    },
    canister() {
      tone(320, 0.15, 'square', 0.05, 520);
    },
    lowFuel() {
      tone(220, 0.3, 'sawtooth', 0.05, 160);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.08), i * 130));
    },
    over() {
      tone(392, 0.5, 'sawtooth', 0.06, 110);
    },
    click() {
      tone(700, 0.06, 'sine', 0.05);
    },
    signal() {
      tone(1175, 0.16, 'sine', 0.08);
      setTimeout(() => tone(1175, 0.16, 'sine', 0.08), 220);
      setTimeout(() => tone(1568, 0.3, 'sine', 0.07), 440);
    },
    contract() {
      [880, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.07), i * 110));
    },
    gate() {
      tone(180, 0.45, 'sine', 0.1, 1400);
      setTimeout(() => tone(1400, 0.35, 'sine', 0.07, 320), 160);
    },
    resonance() {
      [1047, 1568, 2093].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.08), i * 80));
    },
    comet() {
      tone(660, 0.3, 'triangle', 0.07, 990);
      setTimeout(() => tone(1320, 0.25, 'sine', 0.05), 120);
    },
    upgrade() {
      [660, 880, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'sine', 0.07), i * 100));
    },
  };
}
