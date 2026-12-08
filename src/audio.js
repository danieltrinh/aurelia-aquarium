// Procedural Web Audio API underwater soundscape:
// warm ocean ambience, gentle rain-on-water layer, generative chill pentatonic water-harp music,
// plus delicate organic SFX (plops, chimes, bubbles, glass taps, camera shutter).

import { clamp } from './utils.js';

const CHILL_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export class AmbientAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.rainGain = null;
    this.enabled = false;
    this.musicEnabled = true;
    this.rainActive = false;
    this.volume = 0.52;
    this.bubbleLoopTimer = null;
    this.musicLoopTimer = null;
  }

  _init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.ctx.destination);

    // 1. Warm filtered underwater pink/brown noise bed
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 310;
    filter.Q.value = 0.7;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 85;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.26;
    noise.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    noise.start();

    // 2. Soft gentle rain-on-water patter layer (fades in when weather === 'rain')
    const rainBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const rData = rainBuf.getChannelData(0);
    for (let i = 0; i < rData.length; i++) {
      rData[i] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 0.85 : 0.25);
    }
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = rainBuf;
    rainSrc.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1450;
    rainFilter.Q.value = 0.55;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = this.rainActive ? 0.14 : 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

    this._scheduleBubbleBurble();
    this._scheduleChillNote();
  }

  _scheduleBubbleBurble() {
    const nextMs = 1100 + Math.random() * 1900;
    this.bubbleLoopTimer = setTimeout(() => {
      if (this.enabled && this.ctx && this.ctx.state === 'running') {
        this.playBubble(0.14);
      }
      this._scheduleBubbleBurble();
    }, nextMs);
  }

  _scheduleChillNote() {
    const nextMs = 2200 + Math.random() * 2600;
    this.musicLoopTimer = setTimeout(() => {
      if (this.enabled && this.musicEnabled && this.ctx && this.ctx.state === 'running') {
        this._playAmbientHarpNote();
      }
      this._scheduleChillNote();
    }, nextMs);
  }

  _playAmbientHarpNote() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freq = CHILL_SCALE[Math.floor(Math.random() * CHILL_SCALE.length)];
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.048, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.6);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.22;

    osc.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 2.7);
    osc2.stop(now + 2.7);
  }

  setRain(active) {
    this.rainActive = Boolean(active);
    if (this.ctx && this.rainGain) {
      this.rainGain.gain.setTargetAtTime(this.rainActive ? 0.15 : 0, this.ctx.currentTime, 0.45);
    }
  }

  setMusicEnabled(on) {
    this.musicEnabled = Boolean(on);
  }

  toggle() {
    if (!this.enabled) {
      this._init();
      if (!this.ctx) return false;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.enabled = true;
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.25);
      this.setRain(this.rainActive);
      this.playBubble(0.25);
    } else {
      this.enabled = false;
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      }
    }
    return this.enabled;
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.enabled && this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.1);
    }
  }

  playBubble(strength = 0.2) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const startFreq = 260 + Math.random() * 240;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 2.1, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(strength * 0.24, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playWaterPlop() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420 + Math.random() * 110, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playGlassTap(aggressive = false) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(aggressive ? 620 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.08);

    gain.gain.setValueAtTime(aggressive ? 0.22 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playChime() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const chosen = [notes[Math.floor(Math.random() * 2)], notes[2 + Math.floor(Math.random() * 2)]];
    chosen.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.001, now + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.1, now + i * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.7);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.75);
    });
  }

  playShutter() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.05);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }
}
