// Endless quiet lo-fi: soft chords, bass, brushed drums and a wandering melody.
const TEMPO = 72;
const BEAT = 60 / TEMPO;
const CHORDS = [
  [[53, 57, 60, 64], 41], [[52, 55, 59, 62], 40], [[50, 53, 57, 60], 38], [[48, 52, 55, 59], 36],
  [[53, 57, 60, 64], 41], [[55, 59, 62, 65], 43], [[52, 55, 59, 62], 40], [[45, 52, 55, 60], 33],
];
const SCALE = [72, 74, 76, 79, 81, 84];
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

export class Music {
  constructor(sound, position) {
    this.sound = sound;
    this.position = position;
    this.playing = false;
  }

  toggle() {
    if (this.playing) this.stop();
    else this.play();
    return this.playing;
  }

  play() {
    const c = this.sound.context;
    if (!c || this.playing) return;
    this.playing = true;
    if (!this.out) {
      this.out = this.sound.at(this.position, 0);
      this.out.panner.refDistance = 2.6;
      this.out.panner.rolloffFactor = 0.8;
      this.warm = c.createBiquadFilter();
      this.warm.type = 'lowpass';
      this.warm.frequency.value = 2300;
      this.warm.connect(this.out);
      const crackle = this.sound.noiseSource(true);
      const f = c.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 5200;
      const g = c.createGain();
      g.gain.value = 0.006;
      crackle.connect(f).connect(g).connect(this.out);
      crackle.start();
    }
    this.out.gain.setTargetAtTime(0.75, c.currentTime, 0.6);
    this.next = c.currentTime + 0.25;
    this.step = 0;
    this.timer = setInterval(() => this.schedule(), 120);
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this.out?.gain.setTargetAtTime(0, this.sound.context.currentTime, 0.25);
  }

  schedule() {
    const c = this.sound.context;
    // After a paused tab, continue from now instead of catching up.
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.1;
    while (this.next < c.currentTime + 0.35) {
      this.eighth(this.step, this.next);
      // Swing: long, short.
      this.next += BEAT * (this.step % 2 ? 0.43 : 0.57);
      this.step = (this.step + 1) % (CHORDS.length * 8);
    }
  }

  eighth(step, t) {
    const [chord, bass] = CHORDS[Math.floor(step / 8)];
    const at = step % 8;
    if (at === 0) chord.forEach((n, i) => this.note(n, t + i * 0.022, BEAT * 3.6, 0.075, 'triangle'));
    if (at === 5) chord.slice(1).forEach((n) => this.note(n, t, BEAT * 1.2, 0.035, 'triangle'));
    if (at === 0 || at === 3) this.note(bass, t, BEAT * 1.3, 0.2, 'sine');
    if (at === 0 || at === 5) this.kick(t);
    if (at === 2 || at === 6) this.brush(t, 1700, 0.05, 0.13);
    this.brush(t, 7500, at % 2 ? 0.012 : 0.02, 0.04);
    if (at % 2 === 0 && Math.random() < 0.3) this.note(SCALE[Math.floor(Math.random() * SCALE.length)], t, BEAT * 1.6, 0.045, 'sine', 0.004);
  }

  note(n, t, length, gain, type, wobble = 0.002) {
    const c = this.sound.context;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, t + length);
    g.connect(this.warm);
    for (const d of [1 - wobble, 1 + wobble]) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = hz(n) * d;
      o.connect(g);
      o.start(t);
      o.stop(t + length + 0.05);
    }
  }

  kick(t) {
    const c = this.sound.context;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.warm);
    o.start(t);
    o.stop(t + 0.25);
  }

  brush(t, frequency, gain, decay) {
    const c = this.sound.context;
    const s = this.sound.noiseSource();
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = frequency;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + decay + 0.02);
  }
}
