// audio.js — every sound in Rival Rumble is synthesized live with WebAudio:
// no audio files, no network. Short oscillator/noise bursts for hits, blocks,
// jumps and UI; a quiet two-bar bass-and-pluck loop for the fight music.
// The AudioContext is created on the first user gesture (browsers require it).
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, duration, type, volume, slideTo) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration, volume, lowpass) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass || 1200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
  }

  playEvent(event) {
    if (!this.ctx) return;
    switch (event.type) {
      case 'hit':
        this.noise(0.09, 0.5, 900);
        this.tone(160, 0.1, 'square', 0.35, 60);
        break;
      case 'block':
        this.tone(520, 0.07, 'triangle', 0.3, 380);
        this.noise(0.05, 0.2, 3000);
        break;
      case 'armor':
        this.tone(110, 0.12, 'sawtooth', 0.3, 70);
        break;
      case 'clash':
        this.tone(880, 0.08, 'square', 0.25, 440);
        this.noise(0.08, 0.3, 4000);
        break;
      case 'projectile':
        this.noise(0.14, 0.25, 2400);
        this.tone(700, 0.12, 'sine', 0.2, 1400);
        break;
      case 'jump':
        this.tone(300, 0.1, 'sine', 0.15, 520);
        break;
      case 'dash':
        this.noise(0.08, 0.18, 1800);
        break;
      case 'super':
        this.tone(90, 0.5, 'sawtooth', 0.45, 30);
        this.noise(0.4, 0.4, 800);
        this.tone(880, 0.4, 'sine', 0.2, 1760);
        break;
      case 'teleport':
        this.tone(1200, 0.15, 'sine', 0.25, 200);
        break;
      case 'ko':
        this.tone(70, 0.8, 'sawtooth', 0.5, 28);
        this.noise(0.5, 0.5, 600);
        this.tone(440, 0.7, 'triangle', 0.25, 110);
        break;
      case 'timeup':
        this.tone(660, 0.15, 'square', 0.3);
        this.tone(660, 0.15, 'square', 0.3);
        break;
      case 'fight':
        this.tone(220, 0.12, 'square', 0.35);
        this.tone(440, 0.25, 'square', 0.35);
        break;
      case 'draw':
        this.tone(330, 0.3, 'triangle', 0.3, 220);
        break;
      case 'ui':
        this.tone(660, 0.06, 'sine', 0.25);
        break;
      case 'select':
        this.tone(520, 0.08, 'sine', 0.3, 780);
        break;
      default:
        break;
    }
  }

  // A quiet loop: a walking bass line with a plucked fifth above it.
  // Two bars of 8 eighth-notes at 132 bpm; scheduled step by step.
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const bass = [55, 0, 55, 65.4, 55, 0, 49, 58.3, 55, 0, 55, 65.4, 82.4, 0, 73.4, 65.4];
    const pluck = [220, 0, 261.6, 0, 329.6, 0, 261.6, 0, 220, 0, 261.6, 0, 392, 329.6, 261.6, 0];
    const stepMs = 60000 / 132 / 2;
    this.musicTimer = setInterval(() => {
      if (this.muted || !this.ctx) return;
      const i = this.musicStep % 16;
      const now = this.ctx.currentTime;
      if (bass[i]) this.musicTone(bass[i], stepMs / 1000 * 0.95, 'triangle', 0.5, now);
      if (pluck[i]) this.musicTone(pluck[i], stepMs / 1000 * 0.6, 'sine', 0.16, now);
      this.musicStep += 1;
    }, stepMs);
  }

  musicTone(freq, duration, type, volume, when) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
