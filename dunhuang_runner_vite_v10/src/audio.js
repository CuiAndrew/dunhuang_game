/** Synthesized placeholder audio. Failure/denial never blocks starting a run. */
export class AudioManager {
  constructor(settings) {
    this.settings = { ...settings };
    this.ctx = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicPaused = false;
    this.blocked = false;
    this.musicVoices = new Set();
    this.sfxVoices = new Set();
    this._unlockPromise = null;
  }
  async unlock() {
    if (this._unlockPromise) return this._unlockPromise;
    this._unlockPromise = this._unlock();
    try { return await this._unlockPromise; }
    finally { this._unlockPromise = null; }
  }
  async _unlock() {
    try {
      if (!this.ctx) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return false;
        this.ctx = new Context();
        this.master = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.master.gain.value = 0.65;
        this.musicGain.gain.value = this.settings.music ? 0.16 : 0;
        this.sfxGain.gain.value = this.settings.sfx ? 0.30 : 0;
        this.musicGain.connect(this.master);
        this.sfxGain.connect(this.master);
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'closed') return false;
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return this.ctx.state === 'running';
    } catch { return false; }
  }
  gain(node, value) {
    if (!this.ctx || !node) return;
    const now = this.ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(node.gain.value, now);
    node.gain.linearRampToValueAtTime(value, now + 0.08);
  }
  applySettings(settings) {
    this.settings = { ...settings };
    this.gain(this.sfxGain, settings.sfx ? 0.30 : 0);
    this.gain(this.musicGain, settings.music && !this.blocked && !this.musicPaused ? 0.16 : 0);
    if (!settings.music) this.stopMusic();
    else if (!this.blocked && !this.musicPaused) this.startMusic();
  }
  voice(frequency, duration, type, volume, delay, music = false) {
    if (!this.ctx || this.ctx.state !== 'running' || this.blocked) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    const voices = music ? this.musicVoices : this.sfxVoices;
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(music ? this.musicGain : this.sfxGain);
    voices.add(osc);
    osc.onended = () => { voices.delete(osc); osc.disconnect(); gain.disconnect(); };
    osc.start(t); osc.stop(t + duration + 0.03);
  }
  tone(frequency, duration = .12, type = 'sine', volume = .3, delay = 0) {
    if (this.settings.sfx) this.voice(frequency, duration, type, volume, delay);
  }
  sfx(name) {
    const sounds = {
      coin: [[920,.09,'sine',.25,0],[1320,.11,'sine',.18,.045]],
      jump: [[360,.15,'triangle',.18,0],[520,.13,'triangle',.12,.06]],
      slide: [[180,.12,'triangle',.12,0]],
      power: [520,660,790,980].map((f,i)=>[f,.18,'sine',.14,i*.055]),
      shield: [[420,.26,'sine',.15,0],[840,.28,'sine',.1,.03]],
      hit: [[120,.26,'sawtooth',.14,0],[82,.32,'triangle',.10,.02]],
      perfect: [[720,.11,'triangle',.18,0],[1080,.13,'triangle',.13,.06]],
      ui: [[560,.07,'sine',.10,0]]
    };
    for (const tone of sounds[name] || []) this.tone(...tone);
  }
  startMusic() {
    if (!this.ctx || this.ctx.state !== 'running' || !this.settings.music || this.blocked || this.musicPaused || this.musicTimer !== null) return;
    this.gain(this.musicGain, .16);
    const scale = [196,220,261.63,293.66,329.63,392];
    const play = () => {
      if (!this.settings.music || this.blocked || this.musicPaused) return;
      this.voice(scale[this.musicStep++ % scale.length]/2, 1.3, 'sine', .20, 0, true);
    };
    play(); this.musicTimer = setInterval(play, 720);
  }
  stopMusic() {
    clearInterval(this.musicTimer); this.musicTimer = null;
    for (const voice of [...this.musicVoices]) { try { voice.stop(); } catch {} }
    this.musicVoices.clear();
  }
  pauseMusic() { this.musicPaused = true; this.stopMusic(); this.gain(this.musicGain, 0); }
  resumeMusic() { this.musicPaused = false; if (!this.blocked) this.startMusic(); }
  async pauseAll() {
    this.blocked = true; this.pauseMusic();
    for (const voice of [...this.sfxVoices]) { try { voice.stop(); } catch {} }
    this.sfxVoices.clear();
    try { if (this.ctx?.state === 'running') await this.ctx.suspend(); } catch {}
  }
  async resumeAll() {
    this.blocked = false;
    const ready = await this.unlock();
    // A second blur may have happened while AudioContext.resume was pending.
    if (ready && !this.blocked) this.resumeMusic();
    return ready;
  }
  dispose() { this.stopMusic(); void this.ctx?.close().catch(()=>{}); }
}
