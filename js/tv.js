/* Hurlune — écran de la télé : héberge la partie, publie l'état, met en scène. */
(() => {
  'use strict';
  const N = LG_NET, E = LG_ENGINE, R = LG_ROLES, AU = LG_AUDIO;
  const $ = s => document.querySelector(s);
  const qs = new URLSearchParams(location.search);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const td = new TextDecoder(), te = new TextEncoder();
  const CAST = window.HL_CAST || { rx: false, ready: Promise.resolve(), rxSend() {} };

  /* ---------- mise à l'échelle 1920×1080 ---------- */
  function fit() { const s = Math.min(innerWidth / 1920, innerHeight / 1080); $('#stage').style.transform = `translate(${(innerWidth - 1920 * s) / 2}px,${(innerHeight - 1080 * s) / 2}px) scale(${s})`; }
  addEventListener('resize', fit); fit();

  /* ---------- session ---------- */
  const KEY = 'lg-tv-v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
  let sess, game, client, roomKey, hostPriv; const keys = {}; let avatars = {};
  const lastSeen = {}; let lastRev = -1, lastPriv = {}, lastPub = 0, saveT = 0;
  const save = () => { try { sess.t = Date.now(); localStorage.setItem(KEY, JSON.stringify(sess)); } catch (e) {} };

  const IMG = r => `img/cards/${(R.ROLES[r] || {}).img || 'villageois'}.jpg`;
  const SCN = k => `img/scenes/${k}.jpg`;
  const P = id => game.P(id);
  function avatar(id, cls) {
    const p = P(id); const src = avatars[id];
    if (src) return `<img class="av ${cls || ''}" src="${esc(src)}" alt="">`;
    const ini = p ? p.name.trim().charAt(0).toUpperCase() : '?';
    return `<div class="ini ${cls || ''}" style="background:${teinte(id)}">${esc(ini)}</div>`;
  }
  /* sans selfie : initiale sur une couleur propre à chaque joueur */
  const TEINTES = ['#1f5fbf', '#b03a2e', '#1e7f4f', '#6c3fb5', '#0f7480', '#a8326b', '#9a5b13', '#3d5a80'];
  function teinte(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TEINTES[h % TEINTES.length]; }

  async function init() {
    sess = qs.has('nouvelle') ? null : load();
    if (sess && sess.v !== 1) sess = null;
    // via Google Cast : on ne reprend qu'une partie en cours et récente, sinon nouvelle salle
    if (sess && CAST.rx && !(sess.state && sess.state.phase === 'jeu' && Date.now() - (sess.t || 0) < 3 * 3600e3)) sess = null;
    if (CAST.rx) { document.body.classList.add('cast'); AU.unlock(); }
    if (!sess) {
      const k = new Uint8Array(16); crypto.getRandomValues(k); const h = await N.ecdh();
      sess = { v: 1, room: N.rid(10), rk: N.b64u.enc(k), hj: h.jwk, hp: h.pub, pubs: {}, state: null, av: {}, broker: null };
      save(); stat('tele-ouverte', { ecran: CAST.rx ? 'chromecast' : 'navigateur' });
      if (qs.has('nouvelle')) { qs.delete('nouvelle'); history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : '')); }
    }
    if (!sess.att) sess.att = {};                                        // retardataires : entrent à la prochaine partie
    roomKey = await N.aesKey(N.b64u.dec(sess.rk)); hostPriv = await N.privFromJwk(sess.hj);
    avatars = sess.av || {};
    game = new E.Game({ state: sess.state || undefined, onEvent });
    for (const pid in sess.pubs) { try { keys[pid] = await N.derive(hostPriv, sess.pubs[pid]); } catch (e) {} }
    const t0 = Date.now(); game.s.players.forEach(p => lastSeen[p.id] = t0); if (game.s.meneur) lastSeen[game.s.meneur] = t0;
    show('cnx');
    const custom = qs.get('u');
    const list = custom ? [custom] : (sess.broker && N.BROKERS.includes(sess.broker) ? [sess.broker, ...N.BROKERS.filter(b => b !== sess.broker)] : N.BROKERS);
    try { client = await N.connect(list); }
    catch (e) { $('#cnxTxt').textContent = 'Impossible de joindre le relais. Vérifiez la connexion internet, puis rechargez la page.'; return; }
    sess.broker = client.__url; save();
    client.subscribe(`lgx/${sess.room}/u/+`, { qos: 1 });
    client.on('message', onMsg);
    client.on('connect', () => { lastRev = -1; lastPriv = {}; republishAvatars(); });
    republishAvatars();
    buildQR();
    CAST.rxSend({ join: joinUrl() });
    AU.preload(Object.keys(LG_NARR));
    setInterval(loop, 250); setInterval(battement, 20000);
    render(true);
  }

  /* ---------- réseau ---------- */
  const seen = new Set();
  async function onMsg(topic, buf) {
    const pid = topic.split('/')[3]; if (!pid || !/^[a-z0-9]{6,24}$/.test(pid)) return;
    let env; try { env = JSON.parse(td.decode(buf)); } catch (e) { return; }
    if (!env || typeof env.k !== 'string' || typeof env.c !== 'string') return;
    if (sess.pubs[pid] && sess.pubs[pid] !== env.k) return;              // identité déjà liée à une autre clé
    let key = keys[pid];
    if (!key) { try { key = await N.derive(hostPriv, env.k); } catch (e) { return; } }
    let m; try { m = await N.dec(key, N.b64u.dec(env.c)); } catch (e) { return; }
    if (!sess.pubs[pid]) { sess.pubs[pid] = env.k; keys[pid] = key; save(); }
    if (m.mid) { if (seen.has(m.mid)) return; seen.add(m.mid); if (seen.size > 3000) seen.clear(); }
    lastSeen[pid] = Date.now(); game.setConn(pid, true);
    if (m.t === 'hello') {
      if (m.meneur) { if (!game.setMeneur(pid)) publishPriv(pid, { refus: 'Un meneur est déjà connecté, ou la partie est en mode automatique.' }); }
      else if (pid !== game.s.meneur) {
        const p = game.addPlayer(pid, m.name);
        if (!p) {
          const att = sess.att, nom = String(m.name || '').trim().slice(0, 16) || 'Joueur';
          if (game.s.phase !== 'lobby' && (att[pid] || game.s.players.length + Object.keys(att).length < 18)) {
            if (!att[pid]) stat('joueur-en-attente', { phase: game.s.phase });
            att[pid] = { name: nom, t: (att[pid] && att[pid].t) || Date.now() }; save();
            publishPriv(pid, { attente: true, name: nom, phase: game.s.phase }); majAttente();
          } else { publishPriv(pid, { refus: game.s.phase === 'lobby' ? 'La partie est complète.' : 'La prochaine partie est déjà complète (18 joueurs).' }); return; }
        }
      }
      if (typeof m.selfie === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(m.selfie) && m.selfie.length < 150000) {
        avatars[pid] = m.selfie; sess.av = avatars; save(); publishAvatar(pid);
      }
      lastPriv[pid] = null; return;
    }
    if (m.t === 'ping') return;
    if (m.t === 'quitter') { if (sess.att[pid]) { delete sess.att[pid]; save(); majAttente(); } game.removePlayer(pid); delete avatars[pid]; return; }
    game.act(pid, m);
  }
  async function publish(topic, payload, retain) { if (!client) return; client.publish(topic, payload, { qos: 1, retain: !!retain }); }
  async function publishPub() { lastPub = Date.now(); const v = game.publicView(); v.at = Date.now(); publish(`lgx/${sess.room}/s`, await N.enc(roomKey, v), true); }
  async function publishPriv(pid, v) { const k = keys[pid]; if (!k) return; publish(`lgx/${sess.room}/p/${pid}`, await N.enc(k, v), true); }
  async function publishAvatar(pid) { if (avatars[pid]) publish(`lgx/${sess.room}/a/${pid}`, await N.enc(roomKey, { id: pid, img: avatars[pid] }), true); }
  function republishAvatars() { Object.keys(avatars).forEach(publishAvatar); }
  async function publishAll() {
    await publishPub();
    const ids = game.s.players.map(p => p.id); if (game.s.meneur) ids.push(game.s.meneur);
    for (const id of ids) { const v = game.privateView(id); const s = JSON.stringify(v); if (s !== lastPriv[id]) { lastPriv[id] = s; publishPriv(id, v); } }
  }

  /* ---------- boucle ---------- */
  function loop() {
    if (!game) return;
    const now = Date.now();
    game.tick();
    for (const p of game.s.players) if (p.conn && now - (lastSeen[p.id] || 0) > 25000) game.setConn(p.id, false);
    if (game.s.rev !== lastRev && now - lastPub > 350) {
      lastRev = game.s.rev; sess.state = game.s;
      if (now - saveT > 800) { saveT = now; save(); } else setTimeout(save, 900);
      publishAll(); render();
    } else if (now - lastPub > 4000) publishPub();
    renderTimer();
  }

  /* ---------- son ---------- */
  const AMB = { nuit: 'nuit', cupidon: 'nuit', amoureux: 'nuit', soeurs: 'nuit', voyante: 'nuit', renard: 'nuit', salvateur: 'nuit', loups: 'nuit', infect: 'nuit', gml: 'nuit', 'loup-blanc': 'nuit', sorciere: 'nuit', corbeau: 'nuit', aube: 'jour', debat: 'jour', chasseur: 'jour', successeur: 'jour', paroles: 'jour', maire: 'vote', vote: 'vote', verdict: 'vote', distrib: 'nuit' };
  function onEvent(e) {
    if (e.type !== 'step') return; const st = e.step;
    AU.ambience(st.k === 'fin' ? null : AMB[st.k] || null);
    AU.whoosh();
    if (game.s.mode === 'auto') AU.say(st.voice || []); else AU.stopVoice();
  }
  let wl = null;
  document.addEventListener('pointerdown', async () => { AU.unlock(); $('#son').style.display = 'none'; try { if (!wl && navigator.wakeLock) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } } catch (e) {} }, { capture: true });
  $('#bFull').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
  $('#bMute').onclick = () => { AU.setMuted(!AU.muted); $('#bMute').textContent = 'Son : ' + (AU.muted ? 'coupé' : 'activé'); };

  /* ---------- QR ---------- */
  function joinUrl() {
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    let h = `r=${sess.room}&k=${sess.rk}&p=${sess.hp}&b=${Math.max(0, N.BROKERS.indexOf(sess.broker))}`;
    if (qs.get('u')) h += '&u=' + encodeURIComponent(qs.get('u'));
    return `${base}j.html#${h}`;
  }
  function buildQR() {
    const q = qrcode(0, 'L'); q.addData(joinUrl()); q.make();
    $('#qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
    $('#url').innerHTML = `<button id="bCopie" style="color:#ccc;text-decoration:underline;font-size:22px">Copier le lien d’invitation</button>`;
    $('#bCopie').onclick = async () => { try { await navigator.clipboard.writeText(joinUrl()); $('#bCopie').textContent = 'Lien copié'; } catch (e) { $('#bCopie').textContent = 'Copie impossible'; } };
  }

  /* ---------- rendu ---------- */
  let curScr = null, curStep = null, bgCur = null, bgFlip = false;
  function show(id) { if (curScr === id) return; curScr = id; document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === id)); $('#stage').classList.toggle('cine', id === 'jeu' || id === 'fin'); }
  function bg(k) {
    if (bgCur === k) return; bgCur = k; bgFlip = !bgFlip;
    const on = bgFlip ? $('#bgA') : $('#bgB'), off = bgFlip ? $('#bgB') : $('#bgA');
    on.style.backgroundImage = `url(${SCN(k)})`; on.classList.add('on'); off.classList.remove('on');
  }
  const BG = { distrib: 'titre', aube: 'aube', debat: 'aube', chasseur: 'aube', successeur: 'aube', paroles: 'aube', maire: 'vote', vote: 'vote', verdict: 'vote' };

  /* statistiques anonymes : passages lobby → partie → fin (aucun prénom) */
  const stat = (n, d) => { if (window.HL_STATS) window.HL_STATS.suivre(n, d); };
  let phPrev = null, nPrev = 0;
  function suiviPhase(s) {
    if (phPrev && phPrev !== s.phase) {
      const ecran = CAST.rx ? 'chromecast' : 'navigateur', joueurs = s.players.length;
      if (phPrev === 'lobby') { sess.debut = Date.now(); sess.battu = Date.now(); save(); stat('partie-lancee', { joueurs, meneur: s.mode === 'auto' ? 'tele' : 'humain', ecran }); }
      if (s.phase === 'fin') stat('partie-finie', Object.assign({ gagnant: s.winner || 'personne', joueurs, nuits: s.n }, duree()));
      if (phPrev === 'fin' && s.phase === 'lobby') stat('rejouer', { joueurs, ecran });
      /* partie arrêtée en cours (télé ou téléphone de l'organisateur) : on coupe le son */
      if (phPrev === 'jeu' && s.phase === 'lobby') { AU.stopVoice(); AU.ambience(null); stat('partie-arretee', Object.assign({ joueurs, nuits: nPrev, ecran }, duree())); }
      if (phPrev === 'jeu') { sess.debut = null; save(); }
    }
    $('#bStop').style.display = s.phase === 'jeu' ? '' : 'none';
    $('#finAide').textContent = CAST.rx ? 'L’organisateur relance depuis son téléphone : même code, et les nouveaux peuvent rejoindre.' : '« Rejouer » garde le même code : les joueurs restent, et les nouveaux peuvent rejoindre.';
    if (confirmKind === 'stop' && s.phase !== 'jeu' || confirmKind === 'nouvelle' && s.phase !== 'fin') fermerConfirm();
    if (s.phase === 'lobby') admettre();
    phPrev = s.phase; nPrev = s.n;
  }
  /* durée d'une partie (minutes + tranche lisible dans Umami) */
  function duree() {
    if (!sess.debut) return {};
    const minutes = Math.max(0, Math.round((Date.now() - sess.debut) / 60000));
    const tranche = minutes < 15 ? 'moins de 15 min' : minutes < 30 ? '15 à 30 min' : minutes < 45 ? '30 à 45 min' : minutes < 60 ? '45 min à 1 h' : 'plus d’1 h';
    return { minutes, duree: tranche };
  }
  /* signal toutes les 5 minutes pendant une partie : les parties en cours restent visibles en direct */
  function battement() {
    if (!game || game.s.phase !== 'jeu' || !sess.debut) return;
    if (Date.now() - (sess.battu || sess.debut) < 5 * 60000) return;
    sess.battu = Date.now(); save();
    stat('partie-en-cours', Object.assign({ joueurs: game.s.players.length, en_vie: game.alive().length, ecran: CAST.rx ? 'chromecast' : 'navigateur' }, duree()));
  }
  /* retardataires : en attente pendant la partie, ajoutés dès le retour à l'accueil (même code) */
  function admettre() {
    const att = sess.att || {}, ids = Object.keys(att).sort((a, b) => att[a].t - att[b].t);
    if (!ids.length) return;
    for (const pid of ids) {
      const p = game.addPlayer(pid, att[pid].name);
      if (!p) publishPriv(pid, { refus: 'La partie est complète.' });
      else game.setConn(pid, Date.now() - (lastSeen[pid] || 0) < 25000);
      delete att[pid]; lastPriv[pid] = null;
    }
    save(); majAttente();
  }
  function majAttente() {
    const noms = Object.values(sess.att || {}).sort((a, b) => a.t - b.t).map(a => a.name), n = noms.length;
    const ch = $('#attChip'); ch.style.display = n ? '' : 'none'; ch.textContent = `+${n} à la prochaine partie`;
    const liste = n === 1 ? noms[0] : noms.slice(0, -1).join(', ') + ' et ' + noms[n - 1];
    $('#finAtt').textContent = !n ? '' : `${liste} ${n > 1 ? 'sont' : 'est'} en attente : entrée automatique à la prochaine partie.`;
  }
  function render(force) {
    const s = game.s;
    suiviPhase(s);
    if (s.phase === 'lobby') { $('#recap').classList.remove('on'); show('lobby'); bg('affiche'); $('#vg').className = 'vg aucun'; renderLobby(); curStep = null; return; }
    if (s.phase === 'fin') { show('fin'); $('#vg').className = 'vg'; if (curStep !== 'fin' + s.step.id || force) { curStep = 'fin' + s.step.id; renderFin(); } else renderParis(); return; }
    show('jeu'); $('#vg').className = 'vg';
    const st = s.step; if (!st) return;
    bg(BG[st.k] || 'nuit');
    if (curStep !== st.id || force) { curStep = st.id; renderStep(st); }
    updateStep(st);
  }

  /* ----- accueil ----- */
  let kick = null;
  function renderLobby() {
    const s = game.s, ps = s.players, n = ps.length;
    const slots = n < 10 ? 10 : Math.min(18, n + 1);
    const gap = slots > 10 ? 16 : 28, sz = Math.min(126, Math.floor((1704 - (slots - 1) * gap) / slots));
    const known = renderLobby.known || (renderLobby.known = new Set());
    let h = '';
    for (let i = 0; i < slots; i++) {
      const p = ps[i];
      if (p) { const nv = !known.has(p.id); known.add(p.id); h += `<div class="slot${nv ? ' nouveau' : ''}${kick === p.id ? ' kick' : ''}" data-id="${p.id}" title="Cliquer deux fois pour retirer">${avatar(p.id)}<span>${esc(kick === p.id ? 'Retirer ?' : p.name)}</span></div>`; }
      else h += `<div class="slot vide"><div class="ini">${i + 1}</div><span>Libre</span></div>`;
    }
    const g = $('#grid'); g.style.cssText = `--sz:${sz}px;--gap:${gap}px;--fs:${sz >= 110 ? 22 : sz >= 95 ? 20 : 18}px`; g.innerHTML = h;
    g.querySelectorAll('.slot[data-id]').forEach(el => el.onclick = () => { const id = el.dataset.id; if (kick === id) { game.removePlayer(id); delete avatars[id]; kick = null; } else { kick = id; setTimeout(() => { if (kick === id) { kick = null; renderLobby(); } }, 3000); } renderLobby(); });
    $('#nbJ').textContent = n ? `· ${n} joueur${n > 1 ? 's' : ''}` : '· en attente des joueurs';
    const err = game.canStart();
    $('#bGo').disabled = !!err;
    const etat = err ? `<b>${esc(err)}</b>` : `<b>${n} joueurs prêts.</b> Que la nuit commence !`;
    $('#why').innerHTML = CAST.rx ? `${err ? `<b>${esc(err)}</b>` : `<b>${n} joueurs prêts.</b>`} Le premier inscrit règle et lance la partie depuis son téléphone.` : etat;
    $('#modeTxt').textContent = s.mode === 'auto' ? 'Meneur automatique : la télé raconte.' : (s.meneur ? 'Meneur humain connecté.' : 'Meneur humain : en attente de son téléphone.');
    if (!CAST.rx && (!AU.ctx || AU.ctx.state !== 'running')) $('#son').style.display = 'block';
    if ($('#reg').classList.contains('on')) renderReg();
  }
  $('#bGo').onclick = () => { AU.unlock(); const e = game.start(); if (e) $('#why').textContent = e; };
  $('#bReg').onclick = () => { $('#reg').classList.add('on'); renderReg(); };
  $('#bRegOk').onclick = () => { $('#reg').classList.remove('on'); render(true); };

  /* ----- réglages ----- */
  function renderReg() {
    const s = game.s, st = s.settings;
    const mark = (sel, fn) => document.querySelectorAll(sel + ' button').forEach(b => b.classList.toggle('on', fn(b.dataset.v)));
    mark('#sMode', v => v === s.mode);
    mark('#sPacks', v => !!st.packs[v]);
    document.querySelectorAll('#reg .seg[data-k]').forEach(seg => { const k = seg.dataset.k; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(typeof st[k] === 'boolean' ? (st[k] ? 1 : 0) : st[k]) === b.dataset.v)); });
    mark('#sAuto', v => (v === '1') === !st.comp);
    const comp = game.comp(); const n = s.players.length;
    let h = '';
    for (const pk of ['base', 'plus', 'speciaux']) for (const r of R.PACKS[pk].roles) {
      const ro = R.ROLES[r]; const off = !st.packs[pk];
      h += `<div class="ro${off ? ' off' : ''}${ro.camp !== 'village' ? ' loup' : ''}"><img src="${IMG(r)}" alt=""><b>${esc(ro.nom)}</b><div class="n">${st.comp ? `<button data-r="${r}" data-d="-1">−</button>` : ''}<span>${comp[r] || 0}</span>${st.comp ? `<button data-r="${r}" data-d="1">+</button>` : ''}</div></div>`;
    }
    $('#compo').innerHTML = h;
    $('#compo').querySelectorAll('button').forEach(b => b.onclick = () => {
      const c = Object.assign({}, game.s.settings.comp); const r = b.dataset.r; c[r] = Math.max(0, (c[r] || 0) + Number(b.dataset.d));
      if (r === 'soeur' && c[r] === 1) c[r] = Number(b.dataset.d) > 0 ? 2 : 0;
      game.configure({ comp: c }); renderReg();
    });
    const tot = R.totalComp(comp);
    $('#compTot').textContent = `${tot} rôles pour ${n} joueur${n > 1 ? 's' : ''}` + (st.comp && tot !== n ? ' : ajustez pour lancer la partie.' : (st.comp ? '' : ' (ajustée automatiquement au nombre de joueurs).'));
    $('#compTot').classList.toggle('err', !!st.comp && tot !== n);
  }
  document.querySelectorAll('#sMode button').forEach(b => b.onclick = () => { game.configure({ mode: b.dataset.v }); renderReg(); });
  document.querySelectorAll('#sPacks button').forEach(b => b.onclick = () => {
    const p = Object.assign({}, game.s.settings.packs); p[b.dataset.v] = !p[b.dataset.v]; p.base = true;
    const patch = { packs: p };
    if (game.s.settings.comp) { const c = Object.assign({}, game.s.settings.comp); for (const pk in p) if (!p[pk]) R.PACKS[pk].roles.forEach(r => delete c[r]); patch.comp = c; }
    game.configure(patch); renderReg();
  });
  document.querySelectorAll('#reg .seg[data-k] button').forEach(b => b.onclick = () => {
    const k = b.parentElement.dataset.k; const cur = game.s.settings[k];
    game.configure({ [k]: typeof cur === 'boolean' ? b.dataset.v === '1' : Number(b.dataset.v) }); renderReg();
  });
  document.querySelectorAll('#sAuto button').forEach(b => b.onclick = () => {
    game.configure({ comp: b.dataset.v === '1' ? null : Object.assign({}, game.comp()) }); renderReg();
  });

  /* ----- jeu ----- */
  const NOM_ROLE_ETAPE = { cupidon: 'cupidon', voyante: 'voyante', renard: 'renard', salvateur: 'salvateur', loups: 'loup-garou', infect: 'infect', gml: 'grand-mechant-loup', 'loup-blanc': 'loup-blanc', sorciere: 'sorciere', corbeau: 'corbeau', amoureux: 'cupidon', soeurs: 'soeur', chasseur: 'chasseur' };
  const CAUSE = { loups: 'Dévoré par les loups', sorciere: 'Empoisonné par l’apothicaire', 'loup-blanc': 'Trahi par le loup des neiges', chagrin: 'Mort de chagrin', vote: 'Éliminé par le village', chasseur: 'Abattu par le braconnier', bouc: 'Sacrifié, en chevrier' };

  function renderStep(st) {
    const s = game.s, pub = game.publicView();
    const night = s.cycle === 'night' && !game.dayish(st);
    $('#cyc span:last-child').textContent = st.k === 'distrib' ? 'Distribution' : (night ? `Nuit ${s.n}` : `Jour ${s.n}`);
    $('#meneurChip').style.display = s.mode === 'humain' ? '' : 'none'; $('#meneurChip').textContent = 'Meneur humain';
    const role = NOM_ROLE_ETAPE[st.k];
    const carte = $('#carte');
    if (role && st.k !== 'chasseur') { carte.querySelector('img').src = IMG(role); carte.classList.add('on'); $('#ttl').classList.add('side'); }
    else { carte.classList.remove('on'); $('#ttl').classList.remove('side'); }
    $('#ttl h1').textContent = st.title || ''; $('#ttl p').textContent = st.sub || '';
    const z = $('#zone'); z.innerHTML = ''; z.style.top = role ? '560px' : '540px';
    const focus = ['verdict', 'paroles', 'chasseur', 'successeur'].includes(st.k) || (st.k === 'aube' && (st.data.morts || []).length > 0);
    $('#jeu').classList.toggle('focus', focus);
    if (st.k === 'distrib') {
      const c = pub.comp || {};
      z.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:30px">${s.settings.compVisible ? `<div class="compo">${Object.keys(c).filter(r => c[r] > 0).map(r => `<div class="c"><img src="${IMG(r)}" alt=""><span>${esc(R.ROLES[r].nomCarte || R.ROLES[r].nom)}</span>${c[r] > 1 ? `<i>×${c[r]}</i>` : ''}</div>`).join('')}</div>` : ''}<div class="chip" id="prets"></div></div>`;
    }
    if (st.k === 'aube') {
      const m = (st.data.morts || []);
      if (m.length) {
        z.innerHTML = m.map((d, i) => `<div class="rev" data-i="${i}"><div class="fl"><div class="fa">${avatars[d.id] ? `<img src="${esc(avatars[d.id])}" alt="">` : `<div class="ini" style="width:200px;height:200px;font-size:90px">${esc(P(d.id).name.charAt(0))}</div>`}</div><div class="fb"><img src="${IMG(P(d.id).role)}" alt=""><div class="lb t">${esc(s.settings.reveal ? R.ROLES[P(d.id).role].nom : '')}</div></div></div><h3 class="t">${esc(P(d.id).name)}</h3><p>${esc(CAUSE[d.cause] || '')}</p></div>`).join('');
        m.forEach((d, i) => setTimeout(() => { const el = z.querySelector(`.rev[data-i="${i}"]`); if (el && s.settings.reveal) el.classList.add('flip'); AU.boom(); }, 2600 + i * 2200));
      } else z.innerHTML = '';
    }
    if (st.k === 'chasseur' || st.k === 'successeur') {
      const id = st.actors[0];
      z.innerHTML = `<div class="gros">${avatar(id)}<h3 class="t">${esc(P(id).name)}</h3></div>`;
    }
    if (st.k === 'paroles') { const id = st.data.id; z.innerHTML = `<div class="gros">${avatar(id)}<h3 class="t" id="parolesT"></h3></div>`; }
    if (st.k === 'maire' || st.k === 'vote') z.innerHTML = `<div class="grand" id="nbv"></div>`;
    if (st.k === 'debat') z.innerHTML = `<div class="grand" id="dchrono"></div><div class="liste" id="accus"></div>`;
    if (st.k === 'verdict') renderVerdict(st, z);
    renderRow(st);
  }
  function renderVerdict(st, z) {
    const d = st.data || {}; const s = game.s;
    if (d.kind === 'maire') { z.innerHTML = `<div class="gros">${avatar(d.elu)}<h3 class="t">${esc(P(d.elu).name)}</h3></div>`; return; }
    if (d.kind === 'chasseur') {
      const id = d.elim; z.innerHTML = `<div class="rev"><div class="fl"><div class="fa">${avatars[id] ? `<img src="${esc(avatars[id])}" alt="">` : ''}</div><div class="fb"><img src="${IMG(P(id).role)}" alt=""><div class="lb t">${esc(s.settings.reveal ? R.ROLES[P(id).role].nom : '')}</div></div></div><h3 class="t">${esc(P(id).name)}</h3></div>`;
      setTimeout(() => { const el = z.querySelector('.rev'); if (el && s.settings.reveal) el.classList.add('flip'); AU.boom(); }, 1800); return;
    }
    const votes = d.votes || [];
    const counts = d.counts || {}; const max = Math.max(1, ...Object.values(counts));
    const tri = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 5);
    z.innerHTML = `<div class="liste" id="vl"></div><div class="barres">${tri.map(id => `<div class="l"><span>${esc(P(id).name)}</span><div class="g"><i data-w="${counts[id] / max * 100}"></i></div><b data-n="${counts[id]}">0</b></div>`).join('')}</div>`;
    const vl = z.querySelector('#vl');
    votes.slice(0, 12).forEach((v, i) => setTimeout(() => {
      if (!vl.isConnected) return;
      const from = v.from === 'corbeau' ? `<div class="ini" style="width:48px;height:48px;border:2px solid var(--red2);color:var(--red2);font-size:14px">DÉL</div><b>Le délateur</b>` : `${avatar(v.from)}<b>${esc(P(v.from).name)}</b>`;
      const el = document.createElement('div'); el.innerHTML = `${from}<span class="fl">→</span>${avatar(v.to)}<b>${esc(P(v.to).name)}</b>${v.w > 1 ? `<span class="w">×${v.w}</span>` : ''}`; vl.appendChild(el); AU.tick(i % 2);
      if (vl.children.length > 7) vl.removeChild(vl.firstChild);
    }, 400 + i * 450));
    setTimeout(() => { z.querySelectorAll('.barres i').forEach(i => i.style.width = i.dataset.w + '%'); z.querySelectorAll('.barres b').forEach(b => b.textContent = b.dataset.n); }, 600 + Math.min(12, votes.length) * 450);
    if (d.elim && d.why !== 'idiot') setTimeout(() => AU.boom(), 900 + Math.min(12, votes.length) * 450);
  }
  function renderRow(st) {
    const s = game.s; const pub = game.publicView();
    const accN = {}; if (pub.accus) Object.values(pub.accus).forEach(t => accN[t] = (accN[t] || 0) + 1);
    $('#rangee').innerHTML = s.players.map(p => {
      const pp = pub.players.find(x => x.id === p.id);
      const role = pp.role && !p.alive ? `<span class="rl">${esc(R.ROLES[pp.role].nom)}</span>` : (p.idiotRevealed ? `<span class="rl">Fou</span>` : '');
      return `<div class="pj${p.alive ? '' : ' mort'}">${avatar(p.id)}${p.mayor ? '<span class="mb">MAIRE</span>' : ''}${!p.conn ? '<span class="off" title="déconnecté"></span>' : ''}${accN[p.id] ? `<span class="acc">${accN[p.id]}</span>` : ''}${pub.raven === p.id ? '<span class="crb">+2</span>' : ''}${st.k === 'distrib' && p.ready ? '<span class="ok">✓</span>' : ''}<b>${esc(p.name)}</b>${role}</div>`;
    }).join('');
    $('#vivants').textContent = `${game.alive().length} en vie`;
  }
  function updateStep(st) {
    const pub = game.publicView();
    if (st.k === 'distrib' && $('#prets')) $('#prets').textContent = `${pub.nbPrets} / ${pub.players.length} ont découvert leur rôle`;
    if ((st.k === 'vote' || st.k === 'maire') && $('#nbv')) $('#nbv').textContent = `${pub.nbVotes} / ${pub.nbVotants}`;
    if (st.k === 'debat' && $('#accus')) {
      const a = pub.accus || {}; const ent = Object.keys(a).slice(-3);
      $('#accus').innerHTML = ent.length ? ent.map(f => `<div>${avatar(f)}<b>${esc(P(f).name)}</b><span class="fl">accuse</span>${avatar(a[f])}<b>${esc(P(a[f]).name)}</b></div>`).join('') + (pub.prets ? `<div><b>${pub.prets} prêt${pub.prets > 1 ? 's' : ''} à voter</b></div>` : '') : `<div><b style="color:var(--mute);font-weight:500">Accusez depuis votre téléphone : vos accusations s’affichent ici.</b></div>`;
    }
    renderRow(st);
  }
  let warned = {}, lastSec = null;
  function renderTimer() {
    const s = game.s; if (s.phase !== 'jeu' || !s.step) return;
    const left = game.left(); const t = s.timer;
    const sec = left == null ? null : Math.ceil(left / 1000);
    const txt = sec == null ? '' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    $('#chrono').textContent = t && t.paused != null ? 'En pause' : txt;
    $('#prog').style.width = t ? `${100 - (left / (t.dur * 1000)) * 100}%` : '0';
    const k = s.step.k;
    if (k === 'debat' && $('#dchrono')) $('#dchrono').textContent = txt;
    if (k === 'paroles' && $('#parolesT')) $('#parolesT').textContent = `${P(s.step.data.id).name} · ${txt}`;
    if (k === 'debat' && sec === 30 && !warned[s.step.id] && s.mode === 'auto') { warned[s.step.id] = 1; AU.say(['debat_fin']); }
    if (['debat', 'vote', 'maire', 'paroles'].includes(k) && sec != null && sec <= 10 && sec > 0 && sec !== lastSec) AU.tick(sec % 2);
    lastSec = sec;
  }

  /* ----- fin ----- */
  const VICT = { village: ['Les villageois ont gagné', 'victoire-village'], loups: ['Les loups-garous ont gagné', 'victoire-loups'], amoureux: ['Les amoureux ont gagné', 'victoire-village'], 'loup-blanc': ['Le loup des neiges a gagné', 'victoire-loups'], personne: ['Personne ne survit', 'cimetiere'] };
  function renderFin() {
    const s = game.s, pub = game.publicView(); const w = VICT[s.winner] || VICT.personne;
    bg(w[1]);
    $('#fin .ti h1').textContent = w[0];
    $('#fin .ti p').textContent = `Après ${s.n} nuit${s.n > 1 ? 's' : ''}. Voici qui était qui.`;
    $('#roles').innerHTML = s.players.map(p => `<div class="rc${pub.won.includes(p.id) ? ' gagne' : ''}${p.alive ? '' : ' mort'}"><div class="cd"><img src="${IMG(p.role)}" alt="">${avatar(p.id)}</div><b>${esc(p.name)}</b><span>${esc(R.ROLES[p.role].nom)}${p.infected ? ' (mordu)' : ''}${p.lover ? ' · amoureux' : ''}</span></div>`).join('');
    renderParis();
  }
  function renderParis() {
    const s = game.s; const b = s.bets; const ids = Object.keys(b);
    if (!ids.length) { $('#paris').textContent = ''; return; }
    const ok = ids.filter(id => b[id] === s.winner).map(id => P(id).name);
    $('#paris').textContent = `Paris des fantômes : ${ok.length ? ok.join(', ') + ' avai' + (ok.length > 1 ? 'ent' : 't') + ' vu juste.' : 'aucun fantôme n’avait vu juste.'}`;
  }
  $('#bRejouer').onclick = () => { game.restart(); $('#recap').classList.remove('on'); render(true); };
  /* arrêter la partie à tout moment : même salle, mêmes joueurs, retour à l'accueil */
  let confirmKind = null, confirmAction = null;
  function confirmer(kind, o, f) {
    confirmKind = kind; confirmAction = f;
    $('#stopT').innerHTML = o.titre; $('#stopP').textContent = o.texte; $('#stopNon').textContent = o.non; $('#stopOui').textContent = o.oui;
    $('#stopBox').classList.add('on'); $('#stopNon').focus();
  }
  function fermerConfirm() { $('#stopBox').classList.remove('on'); confirmKind = null; confirmAction = null; }
  $('#stopNon').onclick = fermerConfirm;
  $('#stopOui').onclick = () => { const f = confirmAction; fermerConfirm(); if (f) f(); };
  $('#stopBox').onclick = e => { if (e.target.id === 'stopBox') fermerConfirm(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') fermerConfirm(); });
  $('#bStop').onclick = () => confirmer('stop', { titre: 'Arrêter la partie&nbsp;?', texte: 'Tout le monde revient à l’accueil, avec le même code. Les joueurs restent inscrits : vous pourrez en ajouter ou en retirer avant de relancer.', non: 'Continuer la partie', oui: 'Arrêter la partie' },
    () => { if (game.s.phase !== 'lobby') { game.restart(); $('#recap').classList.remove('on'); render(true); } });
  $('#bNouvelle').onclick = () => confirmer('nouvelle', { titre: 'Tout recommencer&nbsp;?', texte: 'Un nouveau code sera créé : tous les joueurs devront scanner à nouveau. Pour garder les mêmes joueurs (et en ajouter), choisissez plutôt « Rejouer ».', non: 'Annuler', oui: 'Tout recommencer' }, toutRecommencer);
  const toutRecommencer = () => { stat('tout-recommencer'); localStorage.removeItem(KEY); location.href = location.pathname + '?nouvelle' + (qs.get('u') ? '&u=' + encodeURIComponent(qs.get('u')) : ''); };

  // récapitulatif animé, nuit par nuit
  let rc = { i: 0, groups: [], t: null };
  $('#bRecap').onclick = () => {
    const log = game.s.log; const groups = [];
    log.forEach(e => { let g = groups[groups.length - 1]; if (!g || g.q !== e.q) { g = { q: e.q, ev: [] }; groups.push(g); } g.ev.push(e); });
    rc = { i: 0, groups, t: null }; $('#recap').classList.add('on'); if (game.s.mode === 'auto') AU.say(['recap']); showRecap();
  };
  function showRecap() {
    clearTimeout(rc.t); const g = rc.groups[rc.i]; if (!g) return;
    $('#recap .q').textContent = g.q;
    const ev = $('#recap .ev'); ev.innerHTML = g.ev.slice(0, 7).map(e => `<div>${(e.ids || []).slice(0, 2).map(id => avatar(id)).join('')}<span>${esc(e.txt)}</span></div>`).join('');
    [...ev.children].forEach((el, i) => setTimeout(() => el.classList.add('on'), 300 + i * 700));
    rc.t = setTimeout(() => { if (rc.i < rc.groups.length - 1) { rc.i++; showRecap(); } }, 2200 + g.ev.length * 1300);
  }
  $('#rNext').onclick = () => { if (rc.i < rc.groups.length - 1) { rc.i++; showRecap(); } };
  $('#rPrev').onclick = () => { if (rc.i > 0) { rc.i--; showRecap(); } };
  $('#rClose').onclick = () => { clearTimeout(rc.t); $('#recap').classList.remove('on'); };

  // raccourcis clavier pour l'animateur : P = pause, N = étape suivante (mode humain)
  addEventListener('keydown', e => {
    if (!game || game.s.phase !== 'jeu') return;
    if (e.key === 'p' || e.key === 'P') game.pause(game.s.timer && game.s.timer.paused == null);
    if (e.key === 's' || e.key === 'S') { if (game.s.step) game.end(); }
    if (e.key === '+') { const t = game.s.timer; if (t) { if (t.paused != null) t.paused += 30000; else t.end += 30000; t.dur += 30; game.touch(); } }
  });

  window.__lg = { get game() { return game; }, joinUrl: () => joinUrl() };
  CAST.ready.then(init);
})();
