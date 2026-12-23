// Procedural Web Audio engine (zero external audio files, works smoothly on mobile & PC)
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambientGain = null;
    this.started = false;
  }

  unlock() {
    if (this.muted) return;
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      this._startOceanAmbience();
      this.started = true;
    } catch {
      // Audio unavailable
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.muted ? 0 : 0.045, this.ctx.currentTime, 0.2);
    }
  }

  _startOceanAmbience() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const bufferSize = sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 2.2;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 340;

    // Gentle wave swell LFO
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = this.muted ? 0 : 0.045;

    source.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.ctx.destination);
    source.start();
  }

  _tone(freq, dur, type = "sine", vol = 0.08, endFreq = null) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {
      // ignore
    }
  }

  playChop() {
    this._tone(175, 0.11, "triangle", 0.12, 70);
  }

  playMine() {
    this._tone(680, 0.09, "square", 0.05, 320);
  }

  playPickup() {
    this._tone(520, 0.08, "sine", 0.07, 780);
  }

  playBuild() {
    this._tone(140, 0.12, "triangle", 0.12, 95);
    setTimeout(() => this._tone(210, 0.1, "triangle", 0.09, 130), 60);
  }

  playCraft() {
    this._tone(420, 0.09, "sine", 0.07, 640);
    setTimeout(() => this._tone(640, 0.12, "sine", 0.07, 880), 80);
  }

  playMission() {
    [440, 554, 659, 880].forEach((f, idx) => {
      setTimeout(() => this._tone(f, 0.22, "triangle", 0.08), idx * 90);
    });
  }

  playClick() {
    this._tone(620, 0.04, "sine", 0.035, 510);
  }

  playSplash() {
    this._tone(240, 0.18, "sawtooth", 0.035, 90);
  }

  playHurt() {
    this._tone(180, 0.2, "sawtooth", 0.09, 65);
  }
}
