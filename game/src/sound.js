// Every sound is synthesised here with WebAudio: short blips for mining, placing and jumping,
// a rising whoosh for a flip, a chime for a gem, a small fanfare for the win and a low fall.
// The bank answers to: mine, place, jump, land, flip, gem, win, lose.

export function createSound() {
  let ac = null;
  let master = null;

  function ensure() {
    if (!ac) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      ac = new AudioCtor();
      master = ac.createGain();
      master.gain.value = 0.18;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  function tone({ type = 'square', from = 220, to = 220, dur = 0.12, gain = 0.4, delay = 0 }) {
    if (!ensure()) return;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function hiss({ dur = 0.06, gain = 0.3, freq = 900, q = 0.8, delay = 0 }) {
    if (!ensure()) return;
    const t0 = ac.currentTime + delay;
    const frames = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, frames, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = ac.createGain();
    amp.gain.value = gain;
    src.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    src.start(t0);
  }

  const bank = {
    mine() {
      hiss({ dur: 0.05, gain: 0.32, freq: 520 + Math.random() * 320 });
      tone({ type: 'square', from: 170, to: 82, dur: 0.07, gain: 0.16 });
    },
    place() {
      tone({ type: 'triangle', from: 340, to: 210, dur: 0.07, gain: 0.28 });
      hiss({ dur: 0.025, gain: 0.12, freq: 1600 });
    },
    jump() {
      tone({ type: 'sine', from: 250, to: 430, dur: 0.1, gain: 0.16 });
    },
    land() {
      hiss({ dur: 0.05, gain: 0.1, freq: 300 });
    },
    flip() {
      tone({ type: 'sine', from: 300, to: 980, dur: 0.26, gain: 0.26 });
      tone({ type: 'triangle', from: 150, to: 620, dur: 0.3, gain: 0.12, delay: 0.02 });
      hiss({ dur: 0.22, gain: 0.16, freq: 2400, q: 0.5 });
    },
    gem() {
      const notes = [880, 1320, 1760];
      notes.forEach((f, i) => tone({ type: 'sine', from: f, to: f * 1.01, dur: 0.22, gain: 0.24, delay: i * 0.06 }));
    },
    win() {
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((f, i) => tone({ type: 'triangle', from: f, to: f, dur: 0.32, gain: 0.22, delay: i * 0.11 }));
      tone({ type: 'sine', from: 262, to: 262, dur: 1.2, gain: 0.1, delay: 0.1 });
    },
    lose() {
      tone({ type: 'sawtooth', from: 240, to: 46, dur: 1.1, gain: 0.2 });
      hiss({ dur: 0.7, gain: 0.12, freq: 180, q: 0.4 });
    },
  };

  return {
    unlock: ensure,
    play(name) {
      const make = bank[name];
      if (make) make();
    },
  };
}
