/* Loup-garou — son de la télé : voix off du narrateur et habillage sonore discret (Web Audio). */
(function (root) {
  'use strict';
  const A = {
    ctx: null, master: null, amb: null, ambKind: null, muted: false, voiceOn: true, cache: {}, queue: Promise.resolve(), speaking: false, cur: null,
    unlock() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const C = root.AudioContext || root.webkitAudioContext; if (!C) return;
      this.ctx = new C(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.master.connect(this.ctx.destination);
      this.bus = this.ctx.createGain(); this.bus.gain.value = 1; this.bus.connect(this.master);
      // bruit brun réutilisable
      const len = this.ctx.sampleRate * 4, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      this.noise = b;
      const wl = this.ctx.sampleRate * 2, wb = this.ctx.createBuffer(1, wl, this.ctx.sampleRate), wd = wb.getChannelData(0);
      for (let i = 0; i < wl; i++) wd[i] = Math.random() * 2 - 1;
      this.white = wb;
    },
    setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.1); if (m && root.speechSynthesis) root.speechSynthesis.cancel(); if (m && this.cur) this.cur.pause(); },
    duck(on) { if (this.amb) this.amb.g.gain.setTargetAtTime(on ? this.amb.level * 0.35 : this.amb.level, this.ctx.currentTime, 0.25); },

    /* ---------- ambiances ---------- */
    ambience(kind) {
      if (!this.ctx || this.ambKind === kind) return; this.ambKind = kind;
      const t = this.ctx.currentTime;
      if (this.amb) { const o = this.amb; o.g.gain.setTargetAtTime(0, t, 0.8); setTimeout(() => o.nodes.forEach(n => { try { n.stop(); } catch (e) {} }), 4000); this.amb = null; }
      if (!kind) return;
      const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.bus); const nodes = [];
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'nuit' ? 420 : 900; lp.Q.value = 0.4; lp.connect(g);
      // vent
      const n = this.ctx.createBufferSource(); n.buffer = this.noise; n.loop = true; const ng = this.ctx.createGain(); ng.gain.value = kind === 'nuit' ? 0.5 : 0.28; n.connect(ng).connect(lp); n.start(); nodes.push(n);
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = this.ctx.createGain(); lg.gain.value = kind === 'nuit' ? 0.22 : 0.12; lfo.connect(lg).connect(ng.gain); lfo.start(); nodes.push(lfo);
      if (kind === 'nuit' || kind === 'vote') {
        // nappe grave, deux sinus légèrement désaccordés
        [55, 82.6, 110.3].forEach((f, i) => { const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const og = this.ctx.createGain(); og.gain.value = [0.16, 0.09, 0.04][i]; o.connect(og).connect(g); o.start(); nodes.push(o); });
      }
      if (kind === 'vote') { this.pulse = setInterval(() => this.heartbeat(), 1500); nodes.push({ stop: () => clearInterval(this.pulse) }); }
      const level = kind === 'nuit' ? 0.5 : kind === 'vote' ? 0.45 : 0.32;
      g.gain.setTargetAtTime(level, t, 1.5);
      this.amb = { g, nodes, level };
    },

    /* ---------- effets ---------- */
    env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
    boom() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(32, t + 1.4);
      const g = this.ctx.createGain(); this.env(g, t, 0.01, 0.9, 1.6); o.connect(g).connect(this.bus); o.start(t); o.stop(t + 1.8);
      const n = this.ctx.createBufferSource(); n.buffer = this.white; const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.6);
      const ng = this.ctx.createGain(); this.env(ng, t, 0.005, 0.35, 0.7); n.connect(f).connect(ng).connect(this.bus); n.start(t); n.stop(t + 0.9);
    },
    whoosh() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      const n = this.ctx.createBufferSource(); n.buffer = this.white; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.55);
      const g = this.ctx.createGain(); this.env(g, t, 0.18, 0.22, 0.5); n.connect(f).connect(g).connect(this.bus); n.start(t); n.stop(t + 0.8);
    },
    tick(hi) {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      const n = this.ctx.createBufferSource(); n.buffer = this.white; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hi ? 3400 : 2600; f.Q.value = 6;
      const g = this.ctx.createGain(); this.env(g, t, 0.001, 0.5, 0.04); n.connect(f).connect(g).connect(this.bus); n.start(t); n.stop(t + 0.08);
    },
    heartbeat() {
      if (!this.ctx) return; const t0 = this.ctx.currentTime;
      [0, 0.24].forEach((dt, i) => { const t = t0 + dt; const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(58, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
        const g = this.ctx.createGain(); this.env(g, t, 0.006, i ? 0.32 : 0.45, 0.2); o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.3); });
    },
    // déclic sobre (validation d'une action)
    click() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.05);
      const g = this.ctx.createGain(); this.env(g, t, 0.002, 0.18, 0.06); o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.1);
    },

    /* ---------- voix off ---------- */
    async voiceFile(id) {
      if (id in this.cache) return this.cache[id];
      try { const r = await fetch(`audio/voix/${id}.mp3`, { cache: 'force-cache' }); if (!r.ok) throw 0; const b = await r.blob(); this.cache[id] = URL.createObjectURL(b); }
      catch (e) { this.cache[id] = null; }
      return this.cache[id];
    },
    preload(ids) { ids.forEach(id => this.voiceFile(id)); },
    say(ids) {
      ids = (ids || []).filter(Boolean); if (!ids.length || !this.voiceOn) return Promise.resolve();
      this.stopVoice();
      const token = this.token = {};
      const run = async () => {
        for (const id of ids) {
          if (token !== this.token || this.muted) return;
          const url = await this.voiceFile(id);
          this.duck(true); this.speaking = true;
          if (url) await new Promise(res => { const a = new Audio(url); this.cur = a; a.volume = 1; a.onended = a.onerror = res; a.play().catch(res); });
          else await this.tts((root.LG_NARR || {})[id] || '');
          this.speaking = false; this.duck(false);
          await new Promise(r => setTimeout(r, 250));
        }
      };
      return run();
    },
    stopVoice() { this.token = null; if (this.cur) { try { this.cur.pause(); } catch (e) {} this.cur = null; } if (root.speechSynthesis) root.speechSynthesis.cancel(); this.duck(false); },
    tts(txt) {
      return new Promise(res => {
        if (!txt || !root.speechSynthesis) return res();
        const u = new SpeechSynthesisUtterance(txt); u.lang = 'fr-FR'; u.rate = 0.95; u.pitch = 0.9;
        const v = root.speechSynthesis.getVoices().filter(v => /^fr(-|_)FR/i.test(v.lang));
        const pref = v.find(v => /Thomas|Daniel|Google français|Amélie|Audrey/i.test(v.name)) || v[0]; if (pref) u.voice = pref;
        u.onend = u.onerror = () => res(); root.speechSynthesis.speak(u);
        setTimeout(res, 15000);
      });
    }
  };
  root.LG_AUDIO = A;
})(window);
