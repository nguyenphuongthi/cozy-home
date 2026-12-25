const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Sound {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  // Browsers only allow audio after a click.
  start() {
    if (this.context) {
      this.context.resume();
      return;
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    const c = (this.context = new Context());
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const limiter = c.createDynamicsCompressor();
    this.master.connect(limiter).connect(c.destination);
    const length = c.sampleRate * 2;
    this.noise = c.createBuffer(1, length, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.loadVoices();
    this.buildRain();
  }

  mute(on) {
    this.muted = on;
    if (this.context) this.master.gain.setTargetAtTime(on ? 0 : 0.8, this.context.currentTime, 0.05);
  }

  listen(x, y, z, yaw) {
    if (!this.context) return;
    const l = this.context.listener;
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
    if (l.positionX) {
      l.positionX.value = x;
      l.positionY.value = y;
      l.positionZ.value = z;
      l.forwardX.value = fx;
      l.forwardZ.value = fz;
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  // A point in the room that sound comes from.
  at(position, gain = 1) {
    const c = this.context;
    const g = c.createGain();
    g.gain.value = gain;
    if (!position) {
      g.connect(this.master);
      return g;
    }
    const p = c.createPanner();
    p.panningModel = 'equalpower';
    p.refDistance = 1.2;
    p.rolloffFactor = 1.3;
    this.move(p, position);
    g.connect(p).connect(this.master);
    g.panner = p;
    return g;
  }

  move(panner, { x, y, z }) {
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    } else panner.setPosition(x, y, z);
  }

  noiseSource(loop = false) {
    const s = this.context.createBufferSource();
    s.buffer = this.noise;
    s.loop = loop;
    return s;
  }

  // Filtered burst of noise, the base of most small object sounds.
  burst(position, { frequency = 800, q = 1, type = 'bandpass', gain = 0.3, attack = 0.003, decay = 0.12, delay = 0, sweep = 1 }) {
    if (!this.context) return;
    const c = this.context;
    const t = c.currentTime + delay;
    const s = this.noiseSource();
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(frequency, t);
    f.frequency.exponentialRampToValueAtTime(clamp(frequency * sweep, 20, 18000), t + attack + decay);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    s.connect(f).connect(g).connect(this.at(position));
    s.start(t, Math.random());
    s.stop(t + attack + decay + 0.05);
  }

  tone(position, { frequency = 440, to = frequency, type = 'sine', gain = 0.2, attack = 0.005, decay = 0.2, delay = 0 }) {
    if (!this.context) return;
    const c = this.context;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(frequency, t);
    o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g).connect(this.at(position));
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  // Recorded meows (public domain, Wikimedia Commons); everything else is synthesized.
  async loadVoices() {
    this.voices = [];
    await Promise.all([0, 1, 2, 3].map(async (i) => {
      try {
        const file = await fetch(`${import.meta.env.BASE_URL}sound/meow-${i}.wav`);
        this.voices[i] = await this.context.decodeAudioData(await file.arrayBuffer());
      } catch {
        // The cat stays quiet when a clip cannot be loaded.
      }
    }));
  }

  meow(position, { clip = Math.floor(Math.random() * 4), rate = 1.02 + Math.random() * 0.1, gain = 0.6 } = {}) {
    const buffer = this.voices?.[clip];
    if (!buffer) return;
    const s = this.context.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    s.connect(this.at(position, gain));
    s.start();
  }

  // A short, soft hello.
  chirp(position) {
    this.meow(position, { clip: 2, rate: 1.16, gain: 0.45 });
  }

  land(position) {
    this.burst(position, { frequency: 150, type: 'lowpass', gain: 0.5, decay: 0.09 });
  }

  crunch(position) {
    this.burst(position, { frequency: 2400 + Math.random() * 1400, q: 2, gain: 0.07, decay: 0.035 });
  }

  buildRain() {
    const c = this.context;
    this.rainTone = c.createBiquadFilter();
    this.rainTone.type = 'lowpass';
    this.rainTone.frequency.value = 900;
    this.rainGain = c.createGain();
    this.rainGain.gain.value = 0;
    const s = this.noiseSource(true);
    s.connect(this.rainTone).connect(this.rainGain).connect(this.master);
    s.start();
  }

  // Muffled behind closed glass, full outside.
  rain(amount, openness) {
    if (!this.context) return;
    const t = this.context.currentTime;
    this.rainGain.gain.setTargetAtTime(amount * (0.05 + 0.13 * openness), t, 0.3);
    this.rainTone.frequency.setTargetAtTime(700 + 5200 * openness, t, 0.3);
    if (amount > 0.4 && Math.random() < amount * 0.05) {
      this.burst(null, { frequency: 1800 + Math.random() * 2600, q: 6, gain: 0.02 + 0.03 * openness, decay: 0.03 });
    }
  }

  step(floor, fast) {
    const gain = fast ? 0.17 : 0.11;
    const spec = { wood: [170, 0.07, 900], tile: [260, 0.045, 2600], deck: [130, 0.09, 700] }[floor] ?? [170, 0.07, 900];
    this.burst(null, { frequency: spec[0] * (0.9 + Math.random() * 0.2), type: 'lowpass', gain: gain * 1.7, decay: spec[1] });
    this.burst(null, { frequency: spec[2], q: 0.8, gain: gain * 0.13, decay: 0.03, delay: 0.012 });
  }

  click(position) {
    this.burst(position, { frequency: 2900, q: 3, gain: 0.35, decay: 0.018 });
    this.burst(position, { frequency: 1500, q: 3, gain: 0.2, decay: 0.02, delay: 0.035 });
  }

  door(position, open) {
    this.burst(position, { frequency: 420, q: 1.5, gain: 0.12, attack: 0.15, decay: 0.45, sweep: open ? 1.6 : 0.6 });
    this.burst(position, { frequency: 190, type: 'lowpass', gain: open ? 0.25 : 0.7, decay: 0.12, delay: open ? 0 : 0.6 });
  }

  slide(position) {
    this.burst(position, { frequency: 700, q: 0.9, gain: 0.16, attack: 0.2, decay: 0.45, sweep: 0.7 });
  }

  cloth(position) {
    this.burst(position, { frequency: 3200, q: 0.7, gain: 0.08, attack: 0.25, decay: 0.7, sweep: 0.6 });
  }

  fridge(position, open) {
    this.burst(position, { frequency: open ? 340 : 160, type: 'lowpass', gain: 0.55, decay: 0.14 });
    if (open) this.tone(position, { frequency: 116, gain: 0.05, attack: 0.3, decay: 2.4 });
  }

  // Rattle of dry food.
  pour(position) {
    for (let i = 0; i < 26; i++) this.burst(position, { frequency: 1500 + Math.random() * 2500, q: 3, gain: 0.12, decay: 0.03, delay: i * 0.035 + Math.random() * 0.02 });
  }

  coffee(position) {
    this.burst(position, { frequency: 260, q: 2, gain: 0.3, attack: 0.2, decay: 2.2 });
    this.burst(position, { frequency: 5200, q: 0.8, gain: 0.07, attack: 0.5, decay: 2.6, delay: 0.5 });
  }

  shutter() {
    this.burst(null, { frequency: 3400, q: 1.5, gain: 0.35, decay: 0.03 });
    this.burst(null, { frequency: 2100, q: 1.5, gain: 0.3, decay: 0.04, delay: 0.09 });
  }

  found(last) {
    const notes = last ? [523, 659, 784, 1047, 1319] : [659, 988];
    notes.forEach((f, i) => this.tone(null, { frequency: f, type: 'triangle', gain: 0.16, decay: 0.5, delay: i * 0.11 }));
  }

  // Low hum that runs while a machine is on.
  hum(name, position, on) {
    if (!this.context) return;
    this.hums ??= {};
    if (!this.hums[name]) {
      if (!on) return;
      const f = this.context.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 190;
      const s = this.noiseSource(true);
      const out = this.at(position, 0);
      s.connect(f).connect(out);
      s.start();
      this.hums[name] = out;
    }
    this.hums[name].gain.setTargetAtTime(on ? 0.7 : 0, this.context.currentTime, 0.5);
  }
}
