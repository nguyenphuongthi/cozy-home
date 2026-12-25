// All sounds are synthesized, so there are no audio files to load.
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
    this.purrGain = this.buildPurr();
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

  // Voice with a moving pitch and two moving mouth resonances.
  voice(position, { time, pitch, mouth, gain = 0.5, trill = 0 }) {
    if (!this.context) return;
    const c = this.context;
    const t = c.currentTime + 0.01;
    const out = c.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(gain, t + time * 0.16);
    out.gain.setValueAtTime(gain, t + time * 0.5);
    out.gain.exponentialRampToValueAtTime(0.001, t + time);
    out.connect(this.at(position));
    const curve = (param, points, scale = 1) => points.forEach(([at, v], i) => {
      if (i) param.linearRampToValueAtTime(v * scale, t + at * time);
      else param.setValueAtTime(v * scale, t);
    });
    const sources = ['sawtooth', 'triangle'].map((type) => {
      const o = c.createOscillator();
      o.type = type;
      curve(o.frequency, pitch);
      return o;
    });
    for (const [scale, q, level] of [[1, 5, 1], [2.3, 7, 0.45], [3.6, 9, 0.16]]) {
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q;
      curve(f.frequency, mouth, scale);
      const g = c.createGain();
      g.gain.value = level;
      for (const o of sources) o.connect(f);
      f.connect(g).connect(out);
    }
    if (trill) {
      const lfo = c.createOscillator();
      lfo.frequency.value = trill;
      const depth = c.createGain();
      depth.gain.value = gain * 0.45;
      lfo.connect(depth).connect(out.gain);
      sources.push(lfo);
    }
    for (const o of sources) {
      o.start(t);
      o.stop(t + time + 0.05);
    }
  }

  meow(position) {
    const k = 0.92 + Math.random() * 0.2;
    this.voice(position, {
      time: 0.55 + Math.random() * 0.3,
      pitch: [[0, 480 * k], [0.25, 720 * k], [0.6, 640 * k], [1, 400 * k]],
      mouth: [[0, 520], [0.35, 1250], [0.65, 1050], [1, 480]],
    });
  }

  chirp(position) {
    this.voice(position, { time: 0.26, pitch: [[0, 520], [1, 860]], mouth: [[0, 700], [1, 1300]], gain: 0.3, trill: 27 });
  }

  buildPurr() {
    const c = this.context;
    const s = this.noiseSource(true);
    const low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 260;
    const pulse = c.createGain();
    pulse.gain.value = 0.5;
    const lfo = c.createOscillator();
    lfo.type = 'sawtooth';
    lfo.frequency.value = 25;
    const depth = c.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(pulse.gain);
    const out = this.at({ x: 0, y: 0, z: 0 }, 0);
    s.connect(low).connect(pulse).connect(out);
    s.start();
    lfo.start();
    return out;
  }

  purr(position, level) {
    if (!this.context) return;
    this.purrGain.gain.setTargetAtTime(level * 1.1, this.context.currentTime, 0.4);
    this.move(this.purrGain.panner, position);
  }

  land(position) {
    this.burst(position, { frequency: 150, type: 'lowpass', gain: 0.5, decay: 0.09 });
  }

  crunch(position) {
    this.burst(position, { frequency: 2400 + Math.random() * 1400, q: 2, gain: 0.07, decay: 0.035 });
  }
}
