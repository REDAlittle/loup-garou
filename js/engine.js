/* Hurlune — moteur de jeu (tourne sur la télé, qui fait autorité).
   Aucune dépendance au DOM : testable sous Node. */
(function (root) {
  'use strict';
  const R = (typeof module !== 'undefined' && module.exports) ? require('./roles.js') : root.LG_ROLES;
  const ROLES = R.ROLES;

  const DEF = {
    packs: { base: true, plus: true, speciaux: true },
    comp: null,            // null = composition automatique
    debat: 180, vote: 45, action: 30, loups: 60, paroles: 30, maire: true,
    reveal: true, espion: true, compVisible: true
  };
  // étapes déclenchées par une mort ou un vote : on ne vérifie pas la victoire avant elles
  const TRIG = ['chasseur', 'successeur', 'paroles', 'verdict', 'amoureux'];
  const NUIT_ROLE = { cupidon: 'cupidon', voyante: 'voyante', renard: 'renard', salvateur: 'salvateur', infect: 'infect', gml: 'grand-mechant-loup', 'loup-blanc': 'loup-blanc', sorciere: 'sorciere', corbeau: 'corbeau' };
  const TITRES = {
    distrib: ['Découvrez votre rôle', 'Regardez votre téléphone, sans le montrer'],
    nuit: ['La nuit tombe', 'Gardez votre écran pour vous'],
    cupidon: ['L’archer se réveille', 'Sa flèche lie deux cœurs'],
    amoureux: ['Les amoureux se découvrent', 'Si l’un meurt, l’autre le suit'],
    soeurs: ['Les jumelles se reconnaissent', 'En silence'],
    voyante: ['La médium se réveille', 'Elle perce un secret'],
    renard: ['La pisteuse se réveille', 'Elle flaire les environs'],
    salvateur: ['Le gardien se réveille', 'Il choisit qui protéger'],
    loups: ['Les loups-garous se réveillent', 'Ils choisissent leur victime'],
    infect: ['Le loup maudit', 'Une morsure, une seule fois'],
    gml: ['Le loup affamé', 'Il a encore faim'],
    'loup-blanc': ['Le loup des neiges se réveille', 'Trahira-t-il la meute ?'],
    sorciere: ['L’apothicaire se réveille', 'Elle prépare ses fioles'],
    corbeau: ['Le délateur se réveille', 'Il dénonce un suspect'],
    aube: ['Le jour se lève', ''],
    chasseur: ['Le braconnier tire', 'Une dernière balle'],
    successeur: ['Le maire désigne son successeur', ''],
    maire: ['Élection du maire', 'Sa voix comptera double'],
    debat: ['Le débat est ouvert', 'Accusez, défendez-vous'],
    vote: ['Le vote', 'Qui doit quitter le village ?'],
    verdict: ['Le village a tranché', ''],
    paroles: ['Dernières paroles', ''],
    fin: ['Fin de la partie', '']
  };

  function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const clone = o => JSON.parse(JSON.stringify(o));

  class Game {
    constructor(opts) {
      opts = opts || {};
      this.now = opts.now || (() => Date.now());
      this.rand = opts.rand || Math.random;
      this.emit = opts.onEvent || (() => {});
      this.s = opts.state || Game.fresh();
      this.ins = [];
    }
    static fresh() {
      return { v: 1, phase: 'lobby', mode: 'auto', settings: clone(DEF), players: [], meneur: null, n: 0, cycle: 'lobby', seq: 0,
        step: null, queue: [], timer: null, acts: {}, night: {}, witch: { vie: true, mort: true }, infectUsed: false, foxOk: true,
        salvLast: null, ancienHit: false, wolfDied: false, powersLost: false, raven: null, chats: { loups: [], soeurs: [], amoureux: [] },
        spy: {}, accus: {}, bets: {}, know: {}, log: [], winner: null, done: false, rev: 0 };
    }

    /* ---------------- joueurs ---------------- */
    P(id) { return this.s.players.find(p => p.id === id); }
    alive() { return this.s.players.filter(p => p.alive); }
    isWolf(p) { return p.camp === 'loups' || p.role === 'loup-blanc'; }  // vu par la meute
    addPlayer(id, name) {
      const s = this.s; let p = this.P(id);
      if (p) { p.name = name || p.name; p.conn = true; this.touch(); return p; }
      if (s.phase !== 'lobby') return null;
      if (s.players.length >= 18) return null;
      name = String(name || 'Joueur').trim().slice(0, 16) || 'Joueur';
      p = { id, name, seat: s.players.length, alive: true, role: null, camp: null, lover: null, mayor: false, canVote: true,
        conn: true, ready: false, infected: false, idiotRevealed: false, death: null };
      s.players.push(p); this.touch(); return p;
    }
    removePlayer(id) {
      const s = this.s; if (s.phase !== 'lobby') return;
      s.players = s.players.filter(p => p.id !== id); s.players.forEach((p, i) => p.seat = i); this.touch();
    }
    setConn(id, on) { const p = this.P(id); if (p && p.conn !== on) { p.conn = on; this.touch(); } }
    setMeneur(id) { if (this.s.mode === 'humain' && (!this.s.meneur || this.s.meneur === id)) { this.s.meneur = id; this.touch(); return true; } return false; }
    isFirst(pid) { const f = this.s.players[0]; return !!f && f.id === pid; }
    /* réglages envoyés par le téléphone de l'organisateur (premier inscrit) : tous ceux de la télé,
       avec seulement les valeurs que la télé propose */
    configPhone(a) {
      const st = this.s.settings; const patch = {};
      const CHOIX = { debat: [90, 180, 300, 480], vote: [30, 45, 60], action: [20, 30, 45], loups: [45, 60, 90] };
      const OUINON = ['maire', 'reveal', 'espion', 'compVisible'];
      if (a.set && typeof a.set === 'object') for (const k in a.set) {
        const v = a.set[k];
        if (CHOIX[k] && CHOIX[k].includes(Number(v))) patch[k] = Number(v);
        else if (OUINON.includes(k) && typeof v === 'boolean') patch[k] = v;
      }
      if (a.compAuto === true) patch.comp = null;
      else if (a.compAuto === false && !st.comp) patch.comp = Object.assign({}, this.comp());
      if (a.compDelta && st.comp && ROLES[a.compDelta.r] && (a.compDelta.d === 1 || a.compDelta.d === -1)) {
        const r = a.compDelta.r, d = a.compDelta.d, pk = Object.keys(R.PACKS).find(k => R.PACKS[k].roles.includes(r));
        if (pk && st.packs[pk]) {
          const c = Object.assign({}, st.comp); c[r] = Math.min(18, Math.max(0, (c[r] || 0) + d));
          if (r === 'soeur' && c[r] === 1) c[r] = d > 0 ? 2 : 0;
          if (r === 'soeur' && c[r] > 2) c[r] = 2;
          patch.comp = c;
        }
      }
      if (a.mode === 'auto' || a.mode === 'humain') patch.mode = a.mode;
      if (a.packs && typeof a.packs === 'object') {
        const p = { base: true }; for (const k of Object.keys(st.packs)) if (k !== 'base') p[k] = !!a.packs[k];
        patch.packs = p;
        if (st.comp) { const c = Object.assign({}, st.comp); for (const pk in p) if (!p[pk] && R.PACKS[pk]) R.PACKS[pk].roles.forEach(r => delete c[r]); patch.comp = c; }
      }
      if (Object.keys(patch).length) this.configure(patch);
    }
    configure(patch) {
      const st = this.s.settings;
      for (const k in patch) if (k in st) st[k] = patch[k];
      if ('mode' in patch) { this.s.mode = patch.mode === 'humain' ? 'humain' : 'auto'; if (this.s.mode === 'auto') this.s.meneur = null; }
      this.touch();
    }
    comp() {
      const st = this.s.settings;
      return st.comp ? st.comp : R.composition(this.s.players.length, st.packs);
    }
    canStart() {
      const n = this.s.players.length, c = this.comp();
      if (n < 3) return 'Il faut au moins 3 joueurs (5 conseillés).';
      if (R.totalComp(c) !== n) return `La composition compte ${R.totalComp(c)} rôles pour ${n} joueurs.`;
      if (!Object.keys(c).some(r => c[r] > 0 && ROLES[r].camp === 'loups')) return 'Il faut au moins un loup-garou.';
      if (this.s.mode === 'humain' && !this.s.meneur) return 'Le meneur doit d’abord se connecter avec son téléphone.';
      return null;
    }
    touch() { this.s.rev++; }

    /* ---------------- démarrage ---------------- */
    start() {
      const s = this.s; const err = this.canStart(); if (err) return err;
      const c = this.comp(); s.compUsed = clone(c);
      const bag = []; for (const r in c) for (let i = 0; i < c[r]; i++) bag.push(r);
      shuffle(bag, this.rand);
      s.players.forEach((p, i) => {
        p.role = bag[i]; p.camp = ROLES[p.role].camp; p.alive = true; p.lover = null; p.mayor = false; p.canVote = true;
        p.ready = false; p.infected = false; p.idiotRevealed = false; p.death = null;
      });
      Object.assign(s, { phase: 'jeu', n: 0, cycle: 'distrib', queue: [], night: {}, witch: { vie: true, mort: true }, infectUsed: false, foxOk: true,
        salvLast: null, ancienHit: false, wolfDied: false, powersLost: false, raven: null, chats: { loups: [], soeurs: [], amoureux: [] },
        spy: {}, accus: {}, bets: {}, know: {}, log: [], winner: null, done: false });
      s.players.forEach(p => s.know[p.id] = []);
      this.log('Distribution', `${s.players.length} joueurs, ${s.players.filter(p => this.isWolf(p)).length} loups dans la partie.`);
      this.begin({ k: 'distrib' });
      return null;
    }
    restart() {
      const s = this.s;
      s.players.forEach(p => { Object.assign(p, { alive: true, role: null, camp: null, lover: null, mayor: false, canVote: true, ready: false, infected: false, idiotRevealed: false, death: null }); });
      Object.assign(s, { phase: 'lobby', cycle: 'lobby', step: null, queue: [], timer: null, acts: {}, winner: null, done: false, n: 0 });
      this.touch();
    }

    /* ---------------- journal ---------------- */
    log(quand, txt, ids) { this.s.log.push({ q: quand, txt, ids: ids || [] }); }
    lbl() { return this.s.cycle === 'night' ? `Nuit ${this.s.n}` : this.s.cycle === 'day' ? `Jour ${this.s.n}` : 'Début'; }
    nm(id) { const p = this.P(id); return p ? p.name : '?'; }
    rn(id) { const p = this.P(id); if (!p) return ''; const r = ROLES[p.role]; return r ? r.nom : ''; }

    /* ---------------- cycle des étapes ---------------- */
    has(role) { const c = this.s.compUsed || {}; return (c[role] || 0) > 0; }
    buildNight() {
      const s = this.s; s.n++; s.cycle = 'night'; s.night = { n: s.n }; s.spy = {}; s.chats = { loups: [], soeurs: [], amoureux: [] };
      const q = [{ k: 'nuit' }];
      if (s.n === 1 && this.has('cupidon')) q.push({ k: 'cupidon' });
      if (s.n === 1 && (s.compUsed.soeur || 0) >= 2) q.push({ k: 'soeurs' });
      for (const k of ['voyante', 'renard', 'salvateur']) if (this.has(k)) q.push({ k });
      q.push({ k: 'loups' });
      if (this.has('infect')) q.push({ k: 'infect' });
      if (this.has('grand-mechant-loup')) q.push({ k: 'gml' });
      if (this.has('loup-blanc') && s.n % 2 === 0) q.push({ k: 'loup-blanc' });
      if (this.has('sorciere')) q.push({ k: 'sorciere' });
      if (this.has('corbeau')) q.push({ k: 'corbeau' });
      q.push({ k: 'aube' });
      s.queue = q;
    }
    buildDay() {
      const s = this.s; s.cycle = 'day'; s.accus = {};
      const q = [];
      if (s.n === 1 && s.settings.maire && !s.players.some(p => p.alive && p.mayor)) q.push({ k: 'maire' });
      q.push({ k: 'debat' }, { k: 'vote' });
      s.queue = q;
    }
    next() {
      const s = this.s; if (s.done) return;
      let st = s.queue.shift();
      if (!st) {
        const w = this.winner(); if (w) return this.finish(w);
        if (s.cycle === 'night') this.buildDay(); else this.buildNight();
        st = s.queue.shift();
      }
      if (!TRIG.includes(st.k)) { const w = this.winner(); if (w) return this.finish(w); }
      this.begin(st);
    }
    flushIns() { if (this.ins.length) { this.s.queue = this.ins.concat(this.s.queue); this.ins = []; } }

    dur(st) {
      const s = this.s, set = s.settings;
      const d = { distrib: 60, nuit: 7, amoureux: 9, soeurs: 9, aube: 6, chasseur: 30, successeur: 30, maire: 45, debat: set.debat, vote: set.vote, verdict: 9, paroles: set.paroles, loups: set.loups };
      if (st.k in d) return d[st.k];
      return set.action;
    }
    begin(st) {
      const s = this.s;
      st.id = ++s.seq; s.step = st; s.acts = {}; st.data = st.data || {}; st.fake = false; st.doneAt = null;
      const al = this.alive();
      const role = NUIT_ROLE[st.k];
      // acteurs
      if (st.k === 'distrib') st.actors = s.players.map(p => p.id);
      else if (st.k === 'amoureux') st.actors = al.filter(p => p.lover).map(p => p.id);
      else if (st.k === 'soeurs') st.actors = al.filter(p => p.role === 'soeur').map(p => p.id);
      else if (st.k === 'loups') st.actors = al.filter(p => this.isWolf(p)).map(p => p.id);
      else if (role) {
        st.actors = al.filter(p => p.role === role).map(p => p.id);
        const villagePower = ROLES[role].camp === 'village';
        if (villagePower && s.powersLost) st.actors = [];
        if (st.k === 'renard' && !s.foxOk) st.actors = [];
        if (st.k === 'sorciere' && !s.witch.vie && !s.witch.mort) st.actors = [];
        if (st.k === 'infect' && (s.infectUsed || !this.attackLands())) st.actors = [];
        if (st.k === 'gml' && s.wolfDied) st.actors = [];
      }
      else if (st.k === 'maire' || st.k === 'debat') st.actors = al.map(p => p.id);
      else if (st.k === 'vote') st.actors = al.filter(p => p.canVote).map(p => p.id);
      else st.actors = st.actors || [];
      if (role && st.actors.length === 0) st.fake = true;

      // effets à l'ouverture
      if (st.k === 'nuit') this.log(`Nuit ${s.n}`, 'La nuit tombe.');
      if (st.k === 'sorciere' && !st.fake) st.data.victim = this.witchVictim();
      if (st.k === 'aube') this.resolveNight(st);
      if (st.k === 'vote') { st.data.raven = s.raven; }
      if (st.k === 'loups') { st.data.spyOk = s.settings.espion && !s.powersLost && al.some(p => p.role === 'petite-fille'); }

      // minuterie
      let d = this.dur(st);
      if (st.fake) d = 7 + Math.floor(this.rand() * 6);
      if (st.k === 'aube') d = 6 + 6 * (st.data.morts || []).length;
      if (st.k === 'verdict') d = 8 + Math.min(6, (st.data.votes || []).length * 0.6);
      if (st.k === 'distrib' || st.k === 'nuit') d = this.dur(st);
      // laisser à la voix off le temps de finir (mode automatique)
      const VD = root.LG_NARR_DUR || {};
      const vd = s.mode === 'auto' ? (st.voice || []).reduce((a, id) => a + (VD[id] || 0) + 0.35, 0) : 0;
      if (vd && st.k !== 'fin') d = Math.max(d, Math.ceil(vd + 2));
      st.minEnd = this.now() + (vd ? (vd + 1) * 1000 : 0);
      st.dur = d;
      s.timer = { end: this.now() + d * 1000, dur: d, paused: null };

      if (!st.voice) {
        const V = { distrib: ['intro'], gml: ['gml'], verdict: ['verdict'] };
        if (st.k === 'verdict') { const w = (st.data || {}).why; st.voice = w === 'egalite' || w === 'personne' ? ['egalite'] : w === 'bouc' ? ['bouc'] : w === 'idiot' ? ['idiot'] : ['maire', 'chasseur'].includes((st.data || {}).kind) ? [] : ['verdict']; if ((st.data || {}).chagrin) st.voice.push('chagrin'); }
        else st.voice = V[st.k] || [st.k];
      }
      const T = TITRES[st.k] || ['', ''];
      st.title = st.title || T[0]; st.sub = st.sub !== undefined ? st.sub : T[1];
      this.flushIns();
      this.emit({ type: 'step', step: st });
      this.touch();
    }

    /* ---------------- actions des joueurs ---------------- */
    act(pid, a) {
      const s = this.s; if (!a || !a.t) return;
      if (a.t === 'start') { if (s.phase === 'lobby' && s.players[0] && s.players[0].id === pid) return this.start(); return; }
      if (a.t === 'config') { if (s.phase === 'lobby' && this.isFirst(pid)) this.configPhone(a); return; }
      if (a.t === 'rejouer') { if (s.phase === 'fin' && this.isFirst(pid)) this.restart(); return; }
      /* arrêter à tout moment : premier inscrit ou meneur humain ; mêmes joueurs, même salle */
      if (a.t === 'arreter') { if (s.phase !== 'lobby' && (this.isFirst(pid) || pid === s.meneur)) this.restart(); return; }
      if (a.t === 'bet') { const p = this.P(pid); if (p && !p.alive && !s.bets[pid] && ['village', 'loups', 'amoureux', 'loup-blanc'].includes(a.camp)) { s.bets[pid] = a.camp; this.touch(); } return; }
      if (pid === s.meneur) return this.meneurAct(a);
      const st = s.step; if (!st || s.done) return;
      if (a.step && a.step !== st.id) return;
      const p = this.P(pid); if (!p) return;
      const isActor = (st.actors || []).includes(pid);

      if (a.t === 'chat') {
        const canal = this.canalOf(pid); const txt = String(a.txt || '').trim().slice(0, 160);
        if (!canal || !txt || s.cycle !== 'night' || this.dayish(st) || !p.alive) return;
        s.chats[canal].push({ from: pid, txt, at: this.now() }); if (s.chats[canal].length > 40) s.chats[canal].shift();
        this.touch(); return;
      }
      if (a.t === 'spy') {
        if (st.k === 'loups' && st.data.spyOk && p.alive && p.role === 'petite-fille' && !s.powersLost && !s.spy[pid]) {
          s.spy[pid] = true;
          if (this.rand() < 0.2) { s.night.pfCaught = pid; s.chats.loups.push({ from: null, txt: `Vous sentez un regard… la curieuse vous épie : c’est ${p.name} !`, at: this.now() }); this.log(`Nuit ${s.n}`, `La curieuse (${p.name}) se fait repérer par les loups.`, [pid]); }
          this.touch();
        }
        return;
      }
      if (a.t === 'accuse') {
        if (st.k !== 'debat' || !p.alive) return;
        const t = a.target && this.P(a.target) && this.P(a.target).alive && a.target !== pid ? a.target : null;
        if (t) s.accus[pid] = t; else delete s.accus[pid];
        this.touch(); return;
      }
      if (a.t === 'pret' && st.k === 'debat') { if (p.alive) { s.acts[pid] = { pret: !!a.on }; this.checkDone(); this.touch(); } return; }
      if (!isActor) return;
      if (st.k === 'distrib') { p.ready = true; s.acts[pid] = { ok: 1 }; this.checkDone(); this.touch(); return; }
      if (st.doneAt && st.k !== 'loups' && st.k !== 'vote' && st.k !== 'maire') return; // déjà joué
      const v = this.validate(st, p, a);
      if (!v) return;
      s.acts[pid] = v;
      this.onActed(st, p, v);
      this.checkDone();
      this.touch();
    }
    canalOf(pid) {
      const p = this.P(pid); if (!p || !p.alive) return null;
      const st = this.s.step; if (!st) return null;
      if (this.isWolf(p) && st.k === 'loups') return 'loups';
      if (p.role === 'soeur' && !this.isWolf(p)) return 'soeurs';
      if (p.lover) return 'amoureux';
      return null;
    }
    // options valides pour une étape et un acteur
    options(st, p) {
      const al = this.alive(); const s = this.s;
      switch (st.k) {
        case 'cupidon': return al.map(x => x.id);
        case 'voyante': return al.filter(x => x.id !== p.id).map(x => x.id);
        case 'renard': return al.map(x => x.id);
        case 'salvateur': return al.filter(x => x.id !== s.salvLast).map(x => x.id);
        case 'loups': return al.filter(x => !this.isWolf(x)).map(x => x.id);
        case 'gml': return al.filter(x => !this.isWolf(x) && x.id !== s.night.wolfTarget).map(x => x.id);
        case 'loup-blanc': return al.filter(x => this.isWolf(x) && x.id !== p.id).map(x => x.id);
        case 'sorciere': return al.filter(x => x.id !== p.id).map(x => x.id);
        case 'corbeau': return al.filter(x => x.id !== p.id).map(x => x.id);
        case 'chasseur': return al.filter(x => x.id !== p.id).map(x => x.id);
        case 'successeur': return al.filter(x => x.id !== p.id).map(x => x.id);
        case 'maire': return al.map(x => x.id);
        case 'vote': return al.filter(x => x.id !== p.id).map(x => x.id);
        default: return [];
      }
    }
    validate(st, p, a) {
      const opts = this.options(st, p);
      const s = this.s;
      if (st.k === 'cupidon') {
        const t = Array.isArray(a.targets) ? [...new Set(a.targets)] : [];
        if (t.length !== 2 || !t.every(x => opts.includes(x))) return null; return { targets: t };
      }
      if (st.k === 'infect') return { yes: !!a.yes };
      if (st.k === 'sorciere') {
        const save = !!a.save && s.witch.vie && !!st.data.victim;
        const kill = a.kill && s.witch.mort && opts.includes(a.kill) ? a.kill : null;
        return { save, kill };
      }
      if (st.k === 'loup-blanc' || st.k === 'corbeau') {
        if (a.target == null) return { target: null };
        return opts.includes(a.target) ? { target: a.target } : null;
      }
      if (['voyante', 'renard', 'salvateur', 'loups', 'gml', 'chasseur', 'successeur', 'maire', 'vote'].includes(st.k)) {
        if (st.k === 'salvateur' && a.target == null) return { target: null };
        return opts.includes(a.target) ? { target: a.target } : null;
      }
      if (['amoureux', 'soeurs'].includes(st.k)) return { ok: 1 };
      return null;
    }
    onActed(st, p, v) {
      const s = this.s;
      if (st.k === 'voyante') {
        const t = this.P(v.target);
        s.know[p.id].push({ n: s.n, k: 'voyante', id: t.id, txt: `${t.name} est ${ROLES[t.role].nom}.`, role: t.role });
        this.log(`Nuit ${s.n}`, `La médium (${p.name}) découvre que ${t.name} est ${ROLES[t.role].nom}.`, [p.id, t.id]);
      }
      if (st.k === 'renard') {
        const grp = this.foxGroup(v.target); const loup = grp.some(id => this.isWolf(this.P(id)));
        const noms = grp.map(id => this.nm(id)).join(', ');
        if (loup) s.know[p.id].push({ n: s.n, k: 'renard', txt: `Il y a au moins un loup parmi ${noms}.` });
        else { s.foxOk = false; s.know[p.id].push({ n: s.n, k: 'renard', txt: `Aucun loup parmi ${noms}. Tu perds la piste.` }); }
        this.log(`Nuit ${s.n}`, `La pisteuse (${p.name}) flaire ${noms} : ${loup ? 'au moins un loup' : 'aucun loup, elle perd la piste'}.`, [p.id]);
      }
    }
    foxGroup(id) {
      const al = this.alive().sort((a, b) => a.seat - b.seat); const i = al.findIndex(p => p.id === id); if (i < 0) return [id];
      const n = al.length; const g = [al[(i - 1 + n) % n].id, id, al[(i + 1) % n].id];
      return [...new Set(g)];
    }
    checkDone() {
      const s = this.s, st = s.step; if (!st || st.doneAt) return;
      const act = st.actors || [];
      let done = false;
      if (st.k === 'debat') {
        const al = this.alive(); const prets = al.filter(p => s.acts[p.id] && s.acts[p.id].pret).length;
        done = al.length > 0 && prets > al.length / 2;
      } else if (act.length) done = act.every(id => s.acts[id]);
      if (st.k === 'loups' && done) { // la meute doit être d'accord
        const t = act.map(id => s.acts[id].target); done = t.every(x => x === t[0]);
      }
      if (done) {
        st.doneAt = this.now();
        const linger = { voyante: 5, renard: 5, distrib: 2, loups: 3, vote: 2, maire: 2, debat: 1 }[st.k] ?? 1.5;
        if (s.mode === 'auto' && s.timer) s.timer.end = Math.max(st.minEnd || 0, Math.min(s.timer.end, this.now() + linger * 1000));
      }
    }

    /* ---------------- meneur humain ---------------- */
    meneurAct(a) {
      const s = this.s;
      if (a.t === 'next') { if (s.step && !s.done) this.end(); return; }
      if (a.t === 'plus30' && s.timer) { if (s.timer.paused != null) s.timer.paused += 30000; else s.timer.end += 30000; s.timer.dur += 30; this.touch(); return; }
      if (a.t === 'pause' && s.timer) { if (s.timer.paused == null) s.timer.paused = Math.max(0, s.timer.end - this.now()); else { s.timer.end = this.now() + s.timer.paused; s.timer.paused = null; } this.touch(); return; }
    }

    /* ---------------- horloge ---------------- */
    tick() {
      const s = this.s; if (!s.step || s.done || !s.timer || s.timer.paused != null) return;
      if (this.now() < s.timer.end) return;
      if (s.mode === 'humain' && s.step.k !== 'distrib') return; // le meneur décide
      this.end();
    }
    pause(on) { const s = this.s; if (!s.timer) return; if (on && s.timer.paused == null) s.timer.paused = Math.max(0, s.timer.end - this.now()); if (!on && s.timer.paused != null) { s.timer.end = this.now() + s.timer.paused; s.timer.paused = null; } this.touch(); }

    /* ---------------- résolution des étapes ---------------- */
    end() {
      const s = this.s, st = s.step; if (!st) return;
      const A = s.acts;
      const one = () => { const id = (st.actors || [])[0]; return id ? A[id] : null; };
      switch (st.k) {
        case 'distrib': break;
        case 'cupidon': {
          let t = one() && one().targets;
          if (!t && st.actors.length) { const al = shuffle(this.alive().map(p => p.id), this.rand); t = al.slice(0, 2); }
          if (t && t.length === 2) {
            const [a, b] = t.map(id => this.P(id)); a.lover = b.id; b.lover = a.id;
            this.log('Nuit 1', `L’archer unit ${a.name} et ${b.name}.`, [a.id, b.id]);
            this.ins.push({ k: 'amoureux' });
          }
          break;
        }
        case 'salvateur': { const v = one(); const t = v ? v.target : null; s.night.protect = t; s.salvLast = t; if (t) this.log(`Nuit ${s.n}`, `Le gardien protège ${this.nm(t)}.`, [t]); break; }
        case 'loups': {
          const tally = {}; st.actors.forEach(id => { const v = A[id]; if (v && v.target) tally[v.target] = (tally[v.target] || 0) + 1; });
          const max = Math.max(0, ...Object.values(tally));
          const top = Object.keys(tally).filter(k => tally[k] === max);
          s.night.wolfTarget = top.length ? top[Math.floor(this.rand() * top.length)] : null;
          if (s.night.wolfTarget) this.log(`Nuit ${s.n}`, `Les loups attaquent ${this.nm(s.night.wolfTarget)}.`, [s.night.wolfTarget]);
          break;
        }
        case 'infect': { const v = one(); if (v && v.yes && this.attackLands()) { s.night.infect = true; s.infectUsed = true; } break; }
        case 'gml': { const v = one(); if (v && v.target) { s.night.gmlTarget = v.target; this.log(`Nuit ${s.n}`, `Le loup affamé attaque aussi ${this.nm(v.target)}.`, [v.target]); } break; }
        case 'loup-blanc': { const v = one(); if (v && v.target) { s.night.lbTarget = v.target; this.log(`Nuit ${s.n}`, `Le loup des neiges trahit la meute et attaque ${this.nm(v.target)}.`, [v.target]); } break; }
        case 'sorciere': {
          const v = one(); if (v) {
            if (v.save && st.data.victim) { s.night.saved = true; s.witch.vie = false; this.log(`Nuit ${s.n}`, `L’apothicaire sauve ${this.nm(st.data.victim)} avec son antidote.`, [st.data.victim]); }
            if (v.kill) { s.night.witchKill = v.kill; s.witch.mort = false; this.log(`Nuit ${s.n}`, `L’apothicaire empoisonne ${this.nm(v.kill)}.`, [v.kill]); }
          }
          break;
        }
        case 'corbeau': { const v = one(); s.raven = v && v.target ? v.target : null; if (s.raven) this.log(`Nuit ${s.n}`, `Le délateur dénonce ${this.nm(s.raven)}.`, [s.raven]); break; }
        case 'chasseur': {
          const v = one(); if (v && v.target) {
            this.log(this.lbl(), `Le braconnier ${this.nm(st.actors[0])} abat ${this.nm(v.target)} (${this.rn(v.target)}).`, [v.target]);
            const data = { kind: 'chasseur', elim: v.target };
            this.ins.push({ k: 'verdict', title: `Le braconnier abat ${this.nm(v.target)}`, sub: this.s.settings.reveal ? this.rn(v.target) : '', data });
            data.morts = this.killDiff(v.target, 'chasseur');
            if (data.morts.length > 1) data.chagrin = true;
          }
          break;
        }
        case 'successeur': {
          let t = one() && one().target; if (!t) { const al = this.alive(); t = al.length ? al[Math.floor(this.rand() * al.length)].id : null; }
          if (t) { this.P(t).mayor = true; this.log(this.lbl(), `${this.nm(t)} devient maire.`, [t]); }
          break;
        }
        case 'maire': {
          const res = this.tally(st.actors, false);
          const top = res.top; const t = top.length ? top[Math.floor(this.rand() * top.length)] : (this.alive()[0] || {}).id;
          if (t) { this.P(t).mayor = true; this.log('Jour 1', `${this.nm(t)} est élu maire.`, [t]); this.ins.push({ k: 'verdict', title: `${this.nm(t)} est élu maire`, sub: 'Sa voix comptera double', data: { kind: 'maire', elu: t, votes: res.votes } }); }
          break;
        }
        case 'vote': this.resolveVote(st); break;
        case 'fin': return;
      }
      this.flushIns();
      this.next();
    }
    tally(voters, weighted) {
      const s = this.s; const counts = {}; const votes = [];
      voters.forEach(id => { const v = s.acts[id]; if (!v || !v.target) return; const w = weighted && this.P(id).mayor ? 2 : 1; counts[v.target] = (counts[v.target] || 0) + w; votes.push({ from: id, to: v.target, w }); });
      if (weighted && s.raven && this.P(s.raven) && this.P(s.raven).alive) { counts[s.raven] = (counts[s.raven] || 0) + 2; votes.push({ from: 'corbeau', to: s.raven, w: 2 }); }
      const max = Math.max(0, ...Object.values(counts));
      const top = max > 0 ? Object.keys(counts).filter(k => counts[k] === max) : [];
      return { counts, votes, top, max };
    }
    resolveVote(st) {
      const s = this.s; const res = this.tally(st.actors, true);
      s.raven = null;
      const data = { kind: 'vote', votes: res.votes, counts: res.counts };
      let elim = null, why = '';
      if (res.top.length === 1) elim = res.top[0];
      else if (res.top.length > 1) {
        const bouc = this.alive().find(p => p.role === 'bouc-emissaire');
        if (bouc) { elim = bouc.id; why = 'bouc'; } else why = 'egalite';
      } else why = 'personne';
      data.why = why; data.elim = elim;
      if (elim) {
        const p = this.P(elim);
        if (p.role === 'idiot' && !p.idiotRevealed && why !== 'bouc' && !s.powersLost) {
          p.idiotRevealed = true; p.canVote = false; data.why = 'idiot';
          this.log(`Jour ${s.n}`, `Le village vote contre ${p.name}… c’est le fou du village : il est gracié mais ne votera plus.`, [p.id]);
          this.ins.push({ k: 'verdict', title: `${p.name} est le fou du village`, sub: 'Gracié, mais il ne votera plus', data });
        } else {
          this.log(`Jour ${s.n}`, `${why === 'bouc' ? 'Égalité : le chevrier' : 'Le village élimine'} ${p.name} (${ROLES[p.role].nom})${why === 'bouc' ? ' paie' : ''}.`, [p.id]);
          this.ins.push({ k: 'verdict', title: why === 'bouc' ? `Égalité : ${p.name}, le chevrier, est sacrifié` : `${p.name} est éliminé`, sub: s.settings.reveal ? ROLES[p.role].nom : '', data });
          this.ins.push({ k: 'paroles', actors: [p.id], title: `Dernières paroles de ${p.name}`, sub: '', data: { id: p.id } });
          data.morts = this.killDiff(p.id, why === 'bouc' ? 'bouc' : 'vote');
          if (data.morts.length > 1) data.chagrin = true;
        }
      } else {
        this.log(`Jour ${s.n}`, why === 'egalite' ? 'Égalité au vote : personne n’est éliminé.' : 'Personne n’a voté.');
        this.ins.push({ k: 'verdict', title: why === 'egalite' ? 'Égalité' : 'Aucun vote', sub: 'Personne ne quitte le village', data });
      }
    }

    /* ---------------- nuit ---------------- */
    attackLands() {
      const s = this.s, t = s.night.wolfTarget; if (!t) return false;
      const p = this.P(t); if (!p || !p.alive) return false;
      if (s.night.protect === t) return false;
      if (p.role === 'ancien' && !s.ancienHit && !s.powersLost) return false;
      return true;
    }
    witchVictim() { return this.attackLands() && !this.s.night.infect ? this.s.night.wolfTarget : null; }
    resolveNight(st) {
      const s = this.s, N = s.night; const morts = [];
      const t = N.wolfTarget;
      if (t) {
        const p = this.P(t);
        if (N.protect === t) this.log(`Nuit ${s.n}`, `${p.name} est sauvé par le gardien.`, [t]);
        else if (p.role === 'ancien' && !s.ancienHit && !s.powersLost) { s.ancienHit = true; this.log(`Nuit ${s.n}`, `Le doyen ${p.name} résiste à l’attaque des loups.`, [t]); }
        else if (N.infect) {
          p.camp = 'loups'; p.infected = true; s.know[p.id].push({ n: s.n, k: 'infect', txt: 'Tu as été mordu : tu es désormais un loup-garou. Tu gardes ton pouvoir, mais tu joues avec la meute.' });
          this.log(`Nuit ${s.n}`, `Le loup maudit transforme ${p.name} en loup-garou.`, [t]);
        }
        else if (N.saved) { /* déjà journalisé */ }
        else morts.push([t, 'loups']);
      }
      if (N.gmlTarget) {
        const p = this.P(N.gmlTarget);
        if (p && p.alive) {
          if (N.protect === p.id) this.log(`Nuit ${s.n}`, `${p.name} est sauvé par le gardien.`, [p.id]);
          else if (p.role === 'ancien' && !s.ancienHit && !s.powersLost) { s.ancienHit = true; this.log(`Nuit ${s.n}`, `Le doyen ${p.name} résiste à l’attaque.`, [p.id]); }
          else morts.push([p.id, 'loups']);
        }
      }
      if (N.witchKill) morts.push([N.witchKill, 'sorciere']);
      if (N.lbTarget) morts.push([N.lbTarget, 'loup-blanc']);
      const avant = new Set(this.alive().map(p => p.id));
      for (const [id, c] of morts) this.kill(id, c);
      const tous = [...avant].filter(id => !this.P(id).alive);
      st.data.morts = tous.map(id => ({ id, cause: this.P(id).death.cause }));
      st.voice = tous.length ? ['aube', 'aube_morts'] : ['aube', 'aube_rien'];
      if (tous.some(id => this.P(id).death.cause === 'chagrin')) st.voice.push('chagrin');
      st.sub = tous.length ? (tous.length === 1 ? 'Le village a perdu l’un des siens' : `Le village a perdu ${tous.length} des siens`) : 'Personne n’est mort cette nuit';
      if (!tous.length) this.log(`Nuit ${s.n}`, 'Personne n’est mort cette nuit.');
    }
    killDiff(id, cause) {
      const avant = this.alive().map(p => p.id); this.kill(id, cause);
      return avant.filter(x => !this.P(x).alive);
    }
    kill(id, cause) {
      const s = this.s; const p = this.P(id); if (!p || !p.alive) return;
      p.alive = false; p.death = { cause, q: this.lbl() }; p.canVote = false;
      if (cause !== 'vote' && cause !== 'bouc' && cause !== 'chasseur') this.log(this.lbl(), `${p.name} meurt (${ROLES[p.role].nom})${cause === 'chagrin' ? ', de chagrin' : ''}.`, [id]);
      if (this.isWolf(p)) s.wolfDied = true;
      if (p.role === 'ancien' && ['vote', 'chasseur', 'sorciere', 'bouc'].includes(cause) && !s.powersLost) {
        s.powersLost = true; this.log(this.lbl(), 'Le doyen a été tué par le village : les habitants perdent leurs pouvoirs.');
      }
      if (p.role === 'chasseur' && !s.powersLost && this.alive().length > 0) this.ins.push({ k: 'chasseur', actors: [p.id] });
      if (p.mayor && this.alive().length > 0) { p.mayor = false; this.ins.push({ k: 'successeur', actors: [p.id] }); }
      if (p.lover) { const l = this.P(p.lover); if (l && l.alive) this.kill(l.id, 'chagrin'); }
    }

    /* ---------------- victoire ---------------- */
    winner() {
      const al = this.alive(); if (this.s.phase !== 'jeu') return null;
      if (al.length === 0) return 'personne';
      if (al.length === 2 && al[0].lover === al[1].id && (this.isWolf(al[0]) !== this.isWolf(al[1]) || al[0].role === 'loup-blanc' || al[1].role === 'loup-blanc')) return 'amoureux';
      const wolves = al.filter(p => p.camp === 'loups'); const lbs = al.filter(p => p.role === 'loup-blanc');
      const others = al.filter(p => p.camp !== 'loups' && p.role !== 'loup-blanc');
      if (al.length === 1 && lbs.length === 1) return 'loup-blanc';
      if (wolves.length === 0 && lbs.length === 0) return 'village';
      if (others.length === 0) { if (lbs.length && wolves.length) return null; if (!lbs.length) return 'loups'; }
      return null;
    }
    finish(w) {
      const s = this.s; s.winner = w; s.done = true; s.phase = 'fin';
      this.log('Fin', { village: 'Les villageois gagnent.', loups: 'Les loups-garous gagnent.', amoureux: 'Les amoureux gagnent.', 'loup-blanc': 'Le loup des neiges gagne seul.', personne: 'Personne ne survit.' }[w]);
      const st = { k: 'fin', id: ++s.seq, data: { winner: w }, actors: [], title: 'Fin de la partie', sub: '', voice: ['v_' + w] };
      s.step = st; s.timer = null; s.queue = [];
      this.emit({ type: 'step', step: st }); this.touch();
    }
    won(p) {
      const w = this.s.winner; if (!w) return false;
      if (w === 'amoureux') return p.alive;
      if (w === 'loup-blanc') return p.role === 'loup-blanc';
      if (w === 'loups') return p.camp === 'loups';
      if (w === 'village') return p.camp === 'village';
      return false;
    }

    /* ---------------- vues ---------------- */
    left() { const t = this.s.timer; if (!t) return null; return t.paused != null ? t.paused : Math.max(0, t.end - this.now()); }
    publicView() {
      const s = this.s, st = s.step; const fin = s.phase === 'fin';
      const pub = {
        v: 1, rev: s.rev, phase: s.phase, mode: s.mode, n: s.n, cycle: s.cycle, meneur: !!s.meneur, winner: s.winner,
        settings: { debat: s.settings.debat, vote: s.settings.vote, reveal: s.settings.reveal, maire: s.settings.maire, packs: s.settings.packs, espion: s.settings.espion, action: s.settings.action, loups: s.settings.loups, paroles: s.settings.paroles, compVisible: s.settings.compVisible, auto: !s.settings.comp },
        comp: s.phase === 'lobby' ? this.comp() : (s.settings.compVisible || fin ? s.compUsed : null),
        players: s.players.map(p => ({ id: p.id, name: p.name, seat: p.seat, alive: p.alive, conn: p.conn, mayor: p.mayor, ready: p.ready, canVote: p.canVote,
          idiot: p.idiotRevealed, death: p.death, role: (fin || (!p.alive && s.settings.reveal) || p.idiotRevealed) ? p.role : null,
          lover: fin ? p.lover : null, infected: fin ? p.infected : false })),
        timer: s.timer ? { left: this.left(), dur: s.timer.dur, paused: s.timer.paused != null } : null,
        step: st ? { k: st.k, id: st.id, title: st.title, sub: st.sub, done: !!st.doneAt, voice: st.voice } : null,
        canStart: s.phase === 'lobby' ? this.canStart() : null
      };
      if (st) {
        const d = st.data || {};
        if (st.k === 'aube') pub.step.morts = d.morts;
        if (st.k === 'verdict') pub.step.verdict = d;
        if (st.k === 'paroles') pub.step.who = d.id;
        if (st.k === 'chasseur' || st.k === 'successeur') pub.step.who = st.actors[0];
        if (st.k === 'debat') { pub.accus = s.accus; pub.prets = Object.keys(s.acts).filter(k => s.acts[k].pret).length; }
        if (st.k === 'vote' || st.k === 'maire') { pub.nbVotes = Object.keys(s.acts).length; pub.nbVotants = st.actors.length; pub.raven = st.k === 'vote' ? d.raven : null; }
        if (st.k === 'distrib') { pub.nbPrets = s.players.filter(p => p.ready).length; }
        if (st.k === 'debat' || st.k === 'vote') pub.raven = pub.raven || s.raven;
      }
      if (fin) { pub.log = s.log; pub.bets = s.bets; pub.won = s.players.filter(p => this.won(p)).map(p => p.id); }
      return pub;
    }
    privateView(pid) {
      const s = this.s; const p = this.P(pid);
      if (pid === s.meneur) return this.meneurView();
      if (!p) return { none: true };
      const out = { id: pid, name: p.name, phase: s.phase, mode: s.mode, first: this.isFirst(pid) };
      if (s.phase === 'lobby') return out;
      const r = ROLES[p.role] || {};
      out.you = { role: p.role, nom: r.nom, carte: r.nomCarte || r.nom, img: r.img, desc: r.desc, camp: p.camp, infected: p.infected, alive: p.alive, canVote: p.canVote, mayor: p.mayor,
        lover: p.lover ? { id: p.lover, name: this.nm(p.lover) } : null,
        soeurs: p.role === 'soeur' ? s.players.filter(x => x.role === 'soeur' && x.id !== pid).map(x => x.id) : [],
        meute: this.isWolf(p) ? s.players.filter(x => this.isWolf(x) && x.id !== pid).map(x => ({ id: x.id, alive: x.alive })) : [],
        powersLost: s.powersLost && r.camp === 'village' && p.role !== 'villageois' };
      out.know = s.know[pid] || [];
      if (p.role === 'sorciere') out.potions = { vie: s.witch.vie, mort: s.witch.mort };
      if (p.role === 'salvateur') out.salvLast = s.salvLast;
      if (s.phase === 'fin') { out.first = this.isFirst(pid); out.ui = { screen: 'fin', winner: s.winner, won: this.won(p) }; return out; }
      if (!p.alive) {
        out.ghost = { roles: s.players.map(x => ({ id: x.id, role: x.role, alive: x.alive, lover: x.lover, infected: x.infected })), bet: s.bets[pid] || null };
      }
      out.ui = this.uiFor(p);
      const canal = this.canalOf(pid);
      if (canal && s.cycle === 'night' && !this.dayish(s.step)) out.chat = { canal, msgs: s.chats[canal].map(m => ({ from: m.from, txt: m.txt })) };
      return out;
    }
    uiFor(p) {
      const s = this.s, st = s.step; if (!st) return { screen: 'wait' };
      const isActor = (st.actors || []).includes(p.id); const mine = s.acts[p.id] || null;
      const base = { step: st.id, k: st.k, done: !!mine };
      if (st.k === 'distrib') return Object.assign(base, { screen: 'role', ready: p.ready });
      if (st.k === 'chasseur' && isActor) return Object.assign(base, { screen: 'pick', title: 'Ta dernière balle', sub: 'Choisis qui tu emportes avec toi.', options: this.options(st, p), max: 1, mine });
      if (st.k === 'successeur' && isActor) return Object.assign(base, { screen: 'pick', title: 'Ton successeur', sub: 'Choisis le prochain maire.', options: this.options(st, p), max: 1, mine });
      if (st.k === 'paroles') return Object.assign(base, { screen: 'day', who: st.data.id });
      if (!p.alive) return Object.assign(base, { screen: 'ghost' });
      if (s.cycle === 'night' && !this.dayish(st)) {
        if (isActor) {
          const o = this.options(st, p);
          switch (st.k) {
            case 'cupidon': return Object.assign(base, { screen: 'pick', title: 'Qui tombe amoureux ?', sub: 'Choisis deux joueurs (toi compris si tu veux).', options: o, max: 2, min: 2, mine });
            case 'amoureux': return Object.assign(base, { screen: 'info', title: 'Tu es amoureux', sub: `Ton âme sœur : ${this.nm(p.lover)}. Si l’un de vous meurt, l’autre le suit.`, who: p.lover, ack: true });
            case 'soeurs': { const o2 = s.players.find(x => x.role === 'soeur' && x.id !== p.id); return Object.assign(base, { screen: 'info', title: 'Ta jumelle', sub: `${o2 ? o2.name : '?'} est ta jumelle. Vous pourrez vous chuchoter des messages chaque nuit.`, who: o2 && o2.id, ack: true }); }
            case 'voyante': return Object.assign(base, { screen: 'pick', title: 'Qui veux-tu sonder ?', sub: 'Tu découvriras son vrai rôle.', options: o, max: 1, mine, result: mine ? s.know[p.id].slice(-1)[0] : null });
            case 'renard': return Object.assign(base, { screen: 'pick', title: 'Qui veux-tu flairer ?', sub: 'Tu sauras s’il y a un loup parmi lui et ses deux voisins.', options: o, max: 1, mine, result: mine ? s.know[p.id].slice(-1)[0] : null });
            case 'salvateur': return Object.assign(base, { screen: 'pick', title: 'Qui protéger cette nuit ?', sub: s.salvLast ? `Pas ${this.nm(s.salvLast)}, déjà protégé la nuit dernière.` : 'Tu peux te protéger toi-même.', options: o, max: 1, mine, none: 'Personne' });
            case 'loups': {
              const picks = {}; st.actors.forEach(id => { if (s.acts[id]) picks[id] = s.acts[id].target; });
              return Object.assign(base, { screen: 'loups', title: 'Qui dévorer cette nuit ?', sub: st.actors.length > 1 ? 'Mettez-vous d’accord : votre choix doit être le même.' : 'Choisis ta victime.', options: o, max: 1, mine, picks, pfCaught: s.night.pfCaught || null });
            }
            case 'infect': return Object.assign(base, { screen: 'yesno', title: `Mordre ${this.nm(s.night.wolfTarget)} ?`, sub: 'Au lieu de mourir, la victime deviendra un loup-garou. Une seule fois par partie.', who: s.night.wolfTarget, mine });
            case 'gml': return Object.assign(base, { screen: 'pick', title: 'Une seconde victime ?', sub: 'Tu dévores seul ce joueur.', options: o, max: 1, mine });
            case 'loup-blanc': return Object.assign(base, { screen: 'pick', title: 'Trahir la meute ?', sub: 'Tu peux dévorer un loup cette nuit.', options: o, max: 1, mine, none: 'Personne cette nuit' });
            case 'sorciere': return Object.assign(base, { screen: 'sorciere', title: 'Tes fioles', victim: st.data.victim || null, vie: s.witch.vie, mort: s.witch.mort, options: o, mine });
            case 'corbeau': return Object.assign(base, { screen: 'pick', title: 'Qui désigner ?', sub: 'Il partira avec deux voix contre lui au prochain vote.', options: o, max: 1, mine, none: 'Personne' });
          }
        }
        if (st.k === 'loups' && p.role === 'petite-fille' && st.data.spyOk) {
          const sp = !!s.spy[p.id];
          return Object.assign(base, { screen: 'spy', spying: sp, caught: s.night.pfCaught === p.id, msgs: sp ? s.chats.loups.map(m => ({ txt: m.txt, sys: !m.from })) : [] });
        }
        return Object.assign(base, { screen: 'sleep', role: st.k });
      }
      // jour
      if (st.k === 'maire') return Object.assign(base, { screen: 'vote', title: 'Qui élire maire ?', sub: 'Sa voix comptera double.', options: this.options(st, p), mine });
      if (st.k === 'vote') {
        if (!isActor) return Object.assign(base, { screen: 'day', msg: p.idiotRevealed ? 'Tu ne votes plus : tu es le fou du village.' : 'Tu ne votes pas.' });
        return Object.assign(base, { screen: 'vote', title: 'Qui doit quitter le village ?', sub: p.mayor ? 'Tu es maire : ta voix compte double.' : 'Ton vote sera révélé à l’écran.', options: this.options(st, p), mine });
      }
      if (st.k === 'debat') return Object.assign(base, { screen: 'debat', options: this.alive().filter(x => x.id !== p.id).map(x => x.id), accuse: s.accus[p.id] || null, pret: !!(mine && mine.pret) });
      return Object.assign(base, { screen: 'day' });
    }
    dayish(st) { return !!st && ['aube', 'chasseur', 'successeur', 'verdict', 'paroles'].includes(st.k); }
    meneurView() {
      const s = this.s, st = s.step;
      const v = { meneur: true, phase: s.phase, n: s.n, cycle: s.cycle, roles: s.players.map(p => ({ id: p.id, name: p.name, role: p.role, alive: p.alive, lover: p.lover, mayor: p.mayor, infected: p.infected })) };
      if (st) {
        v.step = { k: st.k, id: st.id, title: st.title, sub: st.sub, fake: st.fake, voice: st.voice, actors: (st.actors || []).map(id => ({ id, name: this.nm(id), done: !!s.acts[id] })), done: !!st.doneAt };
        const d = st.data || {};
        v.detail = [];
        if (st.k === 'sorciere' && d.victim) v.detail.push(`Victime des loups : ${this.nm(d.victim)}`);
        if (st.k === 'aube') v.detail = (d.morts || []).map(m => `${this.nm(m.id)} meurt (${this.rn(m.id)})`);
        if (st.k === 'loups') v.detail = st.actors.map(id => `${this.nm(id)} → ${s.acts[id] ? this.nm(s.acts[id].target) : '…'}`);
        if (st.k === 'vote' || st.k === 'maire') v.detail = Object.keys(s.acts).map(id => `${this.nm(id)} → ${this.nm(s.acts[id].target)}`);
      }
      v.log = s.log.slice(-12);
      return v;
    }
  }

  const api = { Game, DEF, TITRES };
  root.LG_ENGINE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
