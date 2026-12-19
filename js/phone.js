/* Hurlune — téléphone d'un joueur (ou du meneur humain). */
(() => {
  'use strict';
  const N = LG_NET, R = LG_ROLES, NARR = LG_NARR;
  const $ = s => document.querySelector(s);
  const app = $('#app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const H = new URLSearchParams(location.hash.slice(1));
  const room = H.get('r'), rk = H.get('k'), hp = H.get('p'), bi = Number(H.get('b') || 0), cu = H.get('u');
  if (!room || !rk || !hp) { app.innerHTML = '<h1 class="t">Hurlune</h1><p class="sub">Scanne le QR code affiché sur la télé pour rejoindre la partie.</p>'; return; }

  const SK = 'lg-j-' + room;
  const load = () => { try { return JSON.parse(localStorage.getItem(SK)); } catch (e) { return null; } };
  const save = () => { try { localStorage.setItem(SK, JSON.stringify(me)); } catch (e) {} };
  let me = load(), client, roomKey, myKey, pub = null, priv = null, pubAt = 0; const avatars = {};
  let sel = { step: null, ids: [] }, witch = { step: null, save: false, kill: null }, revealed = false, lastStepSeen = null, regOuvert = false;

  const IMG = r => `img/cards/m/${(R.ROLES[r] || {}).img || 'villageois'}.jpg`;
  const PL = id => (pub && pub.players.find(p => p.id === id)) || null;
  const name = id => { const p = PL(id); return p ? p.name : (priv && priv.roles ? ((priv.roles.find(x => x.id === id) || {}).name || '?') : '?'); };
  function avatar(id) { const src = avatars[id] || (id === me.pid && me.selfie); if (src) return `<img class="av" src="${esc(src)}" alt="">`; return `<div class="ini">${esc((name(id) || '?').charAt(0).toUpperCase())}</div>`; }
  function toast(t) { const el = $('#toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => el.style.display = 'none', 2600); }

  /* ---------- réseau ---------- */
  async function init() {
    roomKey = await N.aesKey(N.b64u.dec(rk));
    if (!me || !me.jwk) { const e = await N.ecdh(); me = { pid: N.rid(12), jwk: e.jwk, pub: e.pub }; save(); }
    myKey = await N.derive(await N.privFromJwk(me.jwk), hp);
    const url = cu || N.BROKERS[bi] || N.BROKERS[0];
    try { client = await N.connect([url]); }
    catch (e) { app.innerHTML = `<h1 class="t">Connexion impossible</h1><p class="sub">Le relais de la partie ne répond pas. Vérifie ta connexion internet (Wi-Fi ou 4G).</p><button class="btn" onclick="location.reload()">Réessayer</button>`; return; }
    client.subscribe([`lgx/${room}/s`, `lgx/${room}/p/${me.pid}`, `lgx/${room}/a/+`], { qos: 1 });
    client.on('message', onMsg);
    client.on('connect', () => { if (me.name || me.meneur) hello(); });
    if (me.name || me.meneur) { hello(); render(true); } else renderJoin();
    setInterval(() => { if (me.name || me.meneur) send({ t: 'ping' }); }, 8000);
    setInterval(tickTimer, 250);
  }
  async function send(m) {
    if (!client) return; m.mid = N.rid(10);
    const c = await N.enc(myKey, m);
    client.publish(`lgx/${room}/u/${me.pid}`, JSON.stringify({ k: me.pub, c: N.b64u.enc(c) }), { qos: 1 });
  }
  function hello() { send({ t: 'hello', name: me.name || '', selfie: me.selfie || null, meneur: !!me.meneur }); }
  let rt = null;
  async function onMsg(topic, buf) {
    const parts = topic.split('/');
    try {
      if (parts[2] === 's') { pub = await N.dec(roomKey, buf); pubAt = Date.now(); }
      else if (parts[2] === 'p') { priv = await N.dec(myKey, buf); }
      else if (parts[2] === 'a') { const a = await N.dec(roomKey, buf); if (a && a.id && /^data:image\//.test(a.img)) avatars[a.id] = a.img; }
    } catch (e) { return; }
    clearTimeout(rt); rt = setTimeout(() => render(), 40);
  }

  /* ---------- rendu ---------- */
  let lastSig = '';
  function render(force) {
    if (!me.name && !me.meneur) { updateJoinMeneur(); return; }
    const sig = JSON.stringify([priv, pub && [pub.phase, pub.step && pub.step.id, pub.step && pub.step.done, pub.players.map(p => [p.id, p.name, p.alive, p.role, p.mayor]), pub.canStart, pub.mode, pub.settings, pub.phase === 'lobby' && pub.comp, regOuvert, pub.meneur, pub.accus, pub.raven, pub.nbVotes, pub.cycle], Object.keys(avatars).length, sel, witch, revealed]);
    if (sig === lastSig && !force) return; lastSig = sig;
    const ci = $('#ci'); const cv = ci ? ci.value : null; const cf = document.activeElement === ci;
    draw();
    const c2 = $('#ci'); if (c2 && cv != null) { c2.value = cv; if (cf) c2.focus(); }
    const box = $('.chat .msgs'); if (box) box.scrollTop = box.scrollHeight;
    buzz();
  }
  function buzz() {
    if (!pub || !pub.step) return; const id = pub.step.id; if (id === lastStepSeen) return; lastStepSeen = id;
    // la nuit, tous les téléphones vibrent pareil à chaque étape : personne ne se trahit
    if (navigator.vibrate) { if (pub.cycle === 'night') navigator.vibrate(70); else if (['vote', 'maire'].includes(pub.step.k)) navigator.vibrate([60, 50, 60]); }
  }
  function header() {
    const l = $('#hdL');
    if (!pub || !priv || priv.meneur || pub.phase === 'lobby') l.innerHTML = `Hurlune${me.name ? ' · <b>' + esc(me.name) + '</b>' : ''}${priv && priv.meneur ? ' · <b>Meneur</b>' : ''}`;
    else l.innerHTML = `<span class="ph">${pub.phase === 'fin' ? 'Fin de partie' : pub.step && pub.step.k === 'distrib' ? 'Distribution' : (pub.cycle === 'night' && !['aube', 'chasseur', 'successeur', 'verdict', 'paroles'].includes(pub.step && pub.step.k) ? 'Nuit ' + pub.n : 'Jour ' + pub.n)}</span><b>${esc(me.name)}</b>`;
    const y = priv && priv.you; $('#bPeek').style.display = y ? '' : 'none'; $('#bInfos').style.display = y ? '' : 'none';
    $('#bStop').style.display = pub && pub.phase === 'jeu' && priv && (priv.first || priv.meneur) ? '' : 'none';
    if ((!pub || pub.phase !== 'jeu') && $('#infos').dataset.v === 'stop') $('#infos').classList.remove('on');
  }
  function draw() {
    header();
    if (priv && priv.refus) { app.innerHTML = `<h1 class="t">Oups</h1><p class="sub">${esc(priv.refus)}</p><button class="btn gh" data-a="edit">Changer de prénom</button>`; return; }
    if (priv && priv.attente) return drawAttente();
    if (!priv || !pub) { app.innerHTML = `<h1 class="t">Connexion…</h1><p class="sub">On prévient la télé de ton arrivée. Si rien ne se passe, vérifie que la télé affiche l’écran d’accueil de la partie.</p>`; return; }
    if (priv.meneur) return drawMeneur();
    if (priv.none) { app.innerHTML = `<h1 class="t">Connexion…</h1><p class="sub">La télé enregistre ton arrivée.</p>`; return; }
    if (pub.phase === 'lobby' || priv.phase === 'lobby') return drawLobby();
    const ui = priv.ui || { screen: 'wait' };
    if (sel.step !== ui.step) { sel = { step: ui.step, ids: [] }; witch = { step: ui.step, save: false, kill: null }; }
    const f = SCREENS[ui.screen] || SCREENS.day;
    app.innerHTML = f(ui) + (priv.chat && !['loups'].includes(ui.screen) ? chatBox() : '');
  }

  const tile = (id, on, extra) => `<button class="tile${on ? ' on' : ''}" data-a="sel" data-id="${id}">${avatar(id)}<span>${esc(name(id))}</span>${extra || ''}</button>`;
  function chatBox(title) {
    const c = priv.chat; if (!c) return '';
    const T = { loups: 'La meute chuchote', soeurs: 'Messages entre jumelles', amoureux: 'Messages d’amoureux' }[c.canal];
    return `<div class="box chat"><h3>${title || T}</h3><div class="msgs" style="max-height:220px;overflow:auto">${c.msgs.length ? c.msgs.map(m => m.from ? `<div class="m">${avatar(m.from)}<div><b>${m.from === me.pid ? 'Toi' : esc(name(m.from))}</b>${esc(m.txt)}</div></div>` : `<div class="m sys">${esc(m.txt)}</div>`).join('') : '<p class="sub" style="margin:0">Aucun message pour l’instant.</p>'}</div><form id="cf"><input id="ci" maxlength="160" placeholder="Écris en silence…" autocomplete="off"><button class="btn" type="submit">Envoyer</button></form></div>`;
  }
  const CAMP = { village: 'Camp du village', loups: 'Camp des loups', solo: 'Tu joues seul' };
  function roleCard(y, small) {
    return `<div class="card"${small ? ' style="max-width:260px;margin:0 auto"' : ''}><img src="${IMG(y.role)}" alt=""><div class="lb"><small>${esc(y.infected ? 'Mordu : camp des loups' : CAMP[R.ROLES[y.role].camp])}</small><div class="t">${esc(y.nom)}</div></div></div>`;
  }
  function extras(y) {
    let h = '';
    if (y.meute && y.meute.length) h += `<div class="box"><h3>Ta meute</h3><div class="lst">${y.meute.map(m => `<div class="${m.alive ? '' : 'dead'}">${avatar(m.id)}<b>${esc(name(m.id))}</b></div>`).join('')}</div></div>`;
    if (y.soeurs && y.soeurs.length) h += `<div class="box"><h3>Ta jumelle</h3><div class="lst">${y.soeurs.map(id => `<div>${avatar(id)}<b>${esc(name(id))}</b></div>`).join('')}</div></div>`;
    if (y.lover) h += `<div class="box"><h3>Ton amour</h3><div class="lst"><div>${avatar(y.lover.id)}<b>${esc(y.lover.name)}</b></div></div></div>`;
    return h;
  }

  const SCREENS = {
    role(ui) {
      const y = priv.you;
      if (ui.ready) return `<h1 class="t">Rôle caché</h1><p class="sub">Garde-le secret. Tu peux le revoir à tout moment avec « Mon rôle », en haut. Regarde la télé.</p><div class="card dos"><div class="t">Secret</div><p class="sub" style="margin:0">La nuit va tomber.</p></div>`;
      if (!revealed) return `<h1 class="t">Ton rôle</h1><p class="sub">Cache ton écran, puis touche la carte.</p><button class="card dos" data-a="reveal" style="width:100%"><div class="t">Touche pour découvrir</div><p class="sub" style="margin:0">Personne ne regarde ?</p></button>`;
      return `<h1 class="t">${esc(y.nom)}</h1>${roleCard(y)}<p class="sub" style="margin-top:14px;color:var(--ink)">${esc(y.desc)}</p>${extras(y)}<button class="btn" data-a="ready">J’ai compris, je cache mon rôle</button>`;
    },
    sleep() {
      return `<h1 class="t">La nuit</h1><p class="sub">Garde ton écran pour toi. La nuit, tout le monde tapote son téléphone : attrape des lucioles pour brouiller les pistes.</p><div id="lucioles"><span class="sc">${luc.n} luciole${luc.n > 1 ? 's' : ''}</span></div>`;
    },
    pick(ui) {
      const chosen = ui.mine ? (ui.mine.targets || [ui.mine.target]) : sel.ids;
      let h = `<h1 class="t">${esc(ui.title)}</h1><p class="sub">${esc(ui.sub || '')}</p>`;
      if (ui.result) h += `<div class="res">${esc(ui.result.txt)}</div>${ui.result.role ? `<div style="max-width:200px;margin:0 auto 12px">${roleCard({ role: ui.result.role, nom: R.ROLES[ui.result.role].nom }, true)}</div>` : ''}`;
      if (ui.done) return h + (ui.result ? '' : `<div class="res">C’est noté${chosen[0] ? ' : ' + esc(chosen.filter(Boolean).map(name).join(' et ')) : ' : personne'}.</div>`) + `<p class="sub">Attends la suite en silence.</p>`;
      h += `<div class="grid">${ui.options.map(id => tile(id, chosen.includes(id))).join('')}</div>`;
      const need = ui.max === 2 ? 2 : 1;
      h += `<button class="btn" data-a="valider" ${sel.ids.length === need ? '' : 'disabled'}>Valider${sel.ids.length === need ? ' : ' + esc(sel.ids.map(name).join(' et ')) : ''}</button>`;
      if (ui.none) h += `<button class="btn gh" data-a="none" style="margin-top:10px">${esc(ui.none)}</button>`;
      return h;
    },
    loups(ui) {
      const by = {}; Object.entries(ui.picks || {}).forEach(([w, t]) => { (by[t] = by[t] || []).push(w); });
      let h = `<h1 class="t">${esc(ui.title)}</h1><p class="sub">${esc(ui.sub)} Touche un joueur pour voter, tu peux changer.</p>`;
      const meute = (priv.you.meute || []).filter(m => m.alive).map(m => name(m.id));
      h += `<p class="sub" style="margin-top:-8px">${meute.length ? 'Ta meute : <b style="color:var(--ink)">' + esc(meute.join(', ')) + '</b>' : 'Tu chasses seul cette nuit.'}</p>`;
      if (ui.pfCaught) h += `<div class="res">La curieuse vous épie : c’est ${esc(name(ui.pfCaught))} !</div>`;
      h += `<div class="grid">${ui.options.map(id => tile(id, ui.mine && ui.mine.target === id, by[id] ? `<em>${esc(by[id].map(w => w === me.pid ? 'toi' : name(w)).join(', '))}</em>` : '')).join('')}</div>`;
      return h + chatBox('La meute chuchote');
    },
    spy(ui) {
      if (!ui.spying) return `<h1 class="t">Les loups délibèrent</h1><p class="sub">Tu peux les espionner : tu verras leurs messages, sans savoir qui les écrit. Mais tu as une chance sur cinq de te faire repérer.</p><button class="btn" data-a="spy">Espionner les loups</button><p class="sub" style="margin-top:14px">Sinon, fais comme les autres :</p>${SCREENS.sleep()}`;
      return `<h1 class="t">Tu espionnes…</h1>${ui.caught ? '<div class="res">Les loups t’ont repérée !</div>' : ''}<div class="box chat"><h3>Ce que tu entends</h3>${ui.msgs.length ? ui.msgs.map(m => `<div class="m${m.sys ? ' sys' : ''}">${esc(m.txt)}</div>`).join('') : '<p class="sub" style="margin:0">Silence pour l’instant…</p>'}</div>`;
    },
    yesno(ui) {
      if (ui.done) return `<h1 class="t">C’est noté</h1><p class="sub">${ui.mine && ui.mine.yes ? 'La victime sera mordue.' : 'La victime ne sera pas mordue.'}</p>`;
      return `<h1 class="t">${esc(ui.title)}</h1><p class="sub">${esc(ui.sub)}</p><div class="big">${avatar(ui.who)}<b style="font-size:22px">${esc(name(ui.who))}</b></div><div class="row" style="margin-top:20px"><button class="btn" data-a="yes">Mordre</button><button class="btn gh" data-a="no">Laisser mourir</button></div>`;
    },
    sorciere(ui) {
      if (ui.done) return `<h1 class="t">C’est noté</h1><p class="sub">${ui.mine && ui.mine.save ? 'Tu sauves la victime. ' : ''}${ui.mine && ui.mine.kill ? 'Tu empoisonnes ' + esc(name(ui.mine.kill)) + '.' : ''}${ui.mine && !ui.mine.save && !ui.mine.kill ? 'Tu gardes tes fioles.' : ''}</p>`;
      let h = `<h1 class="t">Tes fioles</h1>`;
      h += ui.victim ? `<div class="vote-ok" style="margin:6px 0 4px">${avatar(ui.victim)}<div><b style="font-size:18px">${esc(name(ui.victim))}</b><p class="sub" style="margin:0">${ui.victim === me.pid ? 'C’est toi que les loups ont attaqué !' : 'a été attaqué par les loups.'}</p></div></div>` : `<p class="sub">Aucune victime à sauver cette nuit.</p>`;
      if (ui.vie && ui.victim) h += `<button class="potion${witch.save ? ' on' : ''}" data-a="pvie"><span class="p" style="background:#9fd3ff"></span><span>Antidote : sauver ${esc(name(ui.victim))}${witch.save ? ' ✓' : ''}</span></button>`;
      else if (!ui.vie) h += `<p class="sub">Antidote déjà utilisé.</p>`;
      if (ui.mort) h += `<div class="box"><h3>Poison (facultatif)</h3><div class="grid">${ui.options.map(id => `<button class="tile${witch.kill === id ? ' on' : ''}" data-a="pmort" data-id="${id}">${avatar(id)}<span>${esc(name(id))}</span></button>`).join('')}</div></div>`;
      else h += `<p class="sub">Poison déjà utilisé.</p>`;
      return h + `<button class="btn" data-a="sorc">${witch.save || witch.kill ? 'Valider' : 'Ne rien faire cette nuit'}</button>`;
    },
    info(ui) {
      return `<h1 class="t">${esc(ui.title)}</h1><div class="big">${ui.who ? avatar(ui.who) : ''}<p class="sub" style="color:var(--ink);font-size:18px">${esc(ui.sub)}</p></div>${ui.done ? '<p class="sub" style="text-align:center">Rendors-toi…</p>' : '<button class="btn" data-a="ack" style="margin-top:16px">Compris</button>'}`;
    },
    vote(ui) {
      const cur = sel.ids[0] || (ui.mine && ui.mine.target) || null;
      let h = `<h1 class="t">${esc(ui.title)}</h1><p class="sub">${esc(ui.sub || '')}</p>`;
      if (pub.raven && ui.k === 'vote') h += `<div class="res">Le délateur a dénoncé ${esc(name(pub.raven))} : deux voix contre lui.</div>`;
      if (ui.mine && !sel.ids.length) h += `<div class="res">Ton vote : ${esc(name(ui.mine.target))}. Tu peux encore changer.</div>`;
      h += `<div class="grid">${ui.options.map(id => tile(id, cur === id)).join('')}</div>`;
      return h + `<button class="btn" data-a="voter" ${sel.ids.length ? '' : 'disabled'}>${sel.ids.length ? 'Voter contre ' + esc(name(sel.ids[0])) : 'Choisis un joueur'}</button>`;
    },
    debat(ui) {
      const n = {}; Object.values(pub.accus || {}).forEach(t => n[t] = (n[t] || 0) + 1);
      let h = `<h1 class="t">Le débat</h1><p class="sub">Touche un joueur pour l’accuser devant tout le monde. Touche-le encore pour retirer.</p>`;
      h += `<div class="grid">${ui.options.map(id => tile(id, ui.accuse === id, n[id] ? `<i>${n[id]}</i>` : '')).join('')}</div>`;
      return h + `<button class="btn${ui.pret ? '' : ' gh'}" data-a="pret">${ui.pret ? 'Prêt à voter ✓' : 'Je suis prêt à voter'}</button>`;
    },
    ghost() {
      const g = priv.ghost || { roles: [] };
      let h = `<h1 class="t">Tu es un fantôme</h1><p class="sub">Tu vois maintenant le rôle de chacun. Pas un mot aux vivants !</p>`;
      if (!g.bet) {
        const opts = [['village', 'Le village'], ['loups', 'Les loups']];
        if (g.roles.some(r => r.lover)) opts.push(['amoureux', 'Les amoureux']);
        if (g.roles.some(r => r.role === 'loup-blanc')) opts.push(['loup-blanc', 'Le loup des neiges']);
        h += `<div class="box"><h3>Qui va gagner ? Ton pari s’affichera à la fin.</h3><div class="row" style="flex-wrap:wrap">${opts.map(([k, l]) => `<button class="btn gh" data-a="bet" data-c="${k}" style="flex:1 1 40%">${l}</button>`).join('')}</div></div>`;
      } else h += `<div class="res">Ton pari : ${esc({ village: 'le village', loups: 'les loups', amoureux: 'les amoureux', 'loup-blanc': 'le loup des neiges' }[g.bet])}.</div>`;
      h += `<div class="box lst"><h3>Les rôles</h3>${g.roles.map(r => `<div class="${r.alive ? '' : 'dead'}">${avatar(r.id)}<div><b>${esc(name(r.id))}</b><small>${esc(R.ROLES[r.role].nom)}${r.infected ? ' (mordu)' : ''}${r.lover ? ' · amoureux' : ''}${r.alive ? '' : ' · mort'}</small></div></div>`).join('')}</div>`;
      return h;
    },
    day(ui) {
      const k = pub.step && pub.step.k;
      if (k === 'paroles') return ui.who === me.pid ? `<h1 class="t">À toi</h1><p class="sub">Tes dernières paroles : tout le monde t’écoute. Tu peux dire ce que tu veux… sauf montrer ton téléphone.</p>` : `<h1 class="t">Dernières paroles</h1><div class="big">${avatar(ui.who)}<p class="sub">Écoute ${esc(name(ui.who))}.</p></div>`;
      if (ui.msg) return `<h1 class="t">Le vote</h1><p class="sub">${esc(ui.msg)}</p>`;
      const T = { aube: ['Le jour se lève', 'Regarde la télé : qui n’a pas survécu à la nuit ?'], verdict: ['Le village a tranché', 'Regarde la télé.'], chasseur: ['Le braconnier tire', 'Regarde la télé.'], successeur: ['Un nouveau maire', 'Le maire désigne son successeur.'] }[k] || ['Regarde la télé', ''];
      return `<h1 class="t">${T[0]}</h1><p class="sub">${T[1]}</p>${priv.you && !priv.you.alive ? SCREENS.ghost() : ''}`;
    },
    fin(ui) {
      const W = { village: 'Les villageois ont gagné', loups: 'Les loups-garous ont gagné', amoureux: 'Les amoureux ont gagné', 'loup-blanc': 'Le loup des neiges a gagné', personne: 'Personne ne survit' }[ui.winner];
      return `<h1 class="t">${ui.won ? 'Victoire !' : 'Défaite…'}</h1><p class="sub">${esc(W)}. Tu étais ${esc(priv.you.nom)}${priv.you.infected ? ' (mordu)' : ''}.</p>${roleCard(priv.you, true)}<p class="sub" style="margin-top:14px">Regarde la télé pour le récap de la partie. ${priv.first ? 'Tu es l’organisateur : « Rejouer » garde le même code, les joueurs restent et les nouveaux peuvent rejoindre.' : 'Pour rejouer, garde cette page ouverte.'}</p>${priv.first ? '<button class="btn" data-a="rejouer">Rejouer</button>' : ''}<button class="btn gh" data-a="inviter" style="margin-top:10px">Inviter quelqu’un pour la prochaine</button>`;
    },
    wait() { return `<h1 class="t">Patience</h1><p class="sub">Regarde la télé.</p>`; }
  };

  /* retardataire : la partie est en cours, il entrera automatiquement dans la suivante */
  function drawAttente() {
    const moi = me.selfie ? `<img class="av" src="${esc(me.selfie)}" alt="">` : `<div class="ini">${esc((me.name || '?').charAt(0).toUpperCase())}</div>`;
    app.innerHTML = `<h1 class="t">Partie en cours</h1><div class="big">${moi}<h1 class="t" style="margin:0">${esc(me.name)}</h1></div>
      <p class="sub">Tu es sur la liste d’attente : tu entreras automatiquement dans la prochaine partie, sans rien refaire. Garde cette page ouverte et profite du spectacle sur la télé.</p>
      <button class="btn gh" data-a="inviter">Inviter quelqu’un</button>
      <button class="btn gh" data-a="edit" style="margin-top:10px">Modifier mon prénom ou ma photo</button>`;
  }
  /* inviter : le code d'entrée s'affiche sur ce téléphone (même partie, même code que la télé) */
  function inviter() {
    const url = location.origin + location.pathname + location.hash, enCours = pub && pub.phase !== 'lobby';
    let svg = ''; try { const q = qrcode(0, 'L'); q.addData(url); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch (e) {}
    const box = $('#infos'); box.dataset.v = 'inviter';
    box.innerHTML = `<h1 class="t">Inviter quelqu’un</h1><p class="sub">Fais scanner ce code avec l’appareil photo de son téléphone. ${enCours ? 'La partie est en cours : il entrera dans la prochaine.' : 'Il arrive directement dans la partie.'}</p>
      <div class="qrinv">${svg}</div>
      <button class="btn gh" id="bPartage">${navigator.share ? 'Envoyer le lien' : 'Copier le lien'}</button>
      <button class="btn" id="bFermeInv" style="margin-top:10px">Fermer</button>`;
    box.classList.add('on');
    if (window.HL_STATS) HL_STATS.suivre('inviter-ouvert', { phase: pub ? pub.phase : 'inconnue' });
    $('#bFermeInv').onclick = () => box.classList.remove('on');
    $('#bPartage').onclick = async () => {
      try {
        if (navigator.share) await navigator.share({ title: 'Hurlune', text: 'Rejoins la partie de loup-garou :', url });
        else { await navigator.clipboard.writeText(url); toast('Lien copié'); }
      } catch (e) {}
    };
  }
  /* réglages avancés de l'organisateur : les mêmes que le bouton « Réglages » de la télé */
  const DUREES = [['debat', 'Débat', [[90, '1 min 30'], [180, '3 min'], [300, '5 min'], [480, '8 min']]], ['vote', 'Vote', [[30, '30 s'], [45, '45 s'], [60, '1 min']]],
    ['action', 'Actions de nuit', [[20, '20 s'], [30, '30 s'], [45, '45 s']]], ['loups', 'Délibération des loups', [[45, '45 s'], [60, '1 min'], [90, '1 min 30']]]];
  const OPTIONS = [['maire', 'Élection du maire'], ['reveal', 'Révéler le rôle des morts'], ['espion', 'La Curieuse peut espionner'], ['compVisible', 'Composition visible pendant la partie']];
  function reglagesAvances() {
    const st = pub.settings || {}, on = c => c ? ' on' : '', c = pub.comp || {}, auto = st.auto !== false, n = pub.players.length;
    let h = '<div class="avance"><h4>Durées</h4>' + DUREES.map(([k, lab, ch]) => `<div class="opt"><small>${lab}</small><div class="seg">${ch.map(([v, t]) => `<button class="${on(st[k] === v)}" data-a="cfgset" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('');
    h += '<h4>Options</h4>' + OPTIONS.map(([k, lab]) => `<div class="opt"><small>${lab}</small><div class="seg"><button class="${on(st[k] === true)}" data-a="cfgset" data-k="${k}" data-v="1">Oui</button><button class="${on(st[k] === false)}" data-a="cfgset" data-k="${k}" data-v="0">Non</button></div></div>`).join('');
    h += `<h4>Composition</h4><div class="seg"><button class="${on(auto)}" data-a="cfgauto" data-v="1">Automatique</button><button class="${on(!auto)}" data-a="cfgauto" data-v="0">Sur mesure</button></div><div class="compo">`;
    for (const pk of ['base', 'plus', 'speciaux']) {
      if (pk !== 'base' && !(st.packs || {})[pk]) continue;
      for (const r of R.PACKS[pk].roles) {
        const ro = R.ROLES[r], k = c[r] || 0; if (auto && !k) continue;
        h += `<div class="cr${ro.camp !== 'village' ? ' loup' : ''}"><img src="${IMG(r)}" alt=""><span>${esc(ro.nom)}</span>${auto ? `<b>${k}</b>` : `<button data-a="cfgcomp" data-r="${r}" data-d="-1" aria-label="Un ${esc(ro.nom)} de moins" ${k ? '' : 'disabled'}>−</button><b>${k}</b><button data-a="cfgcomp" data-r="${r}" data-d="1" aria-label="Un ${esc(ro.nom)} de plus">+</button>`}</div>`;
      }
    }
    const tot = R.totalComp(c), dif = tot - n, pl = k => k > 1 ? 's' : '';
    h += `</div><p class="sub compt${!auto && dif ? ' err' : ''}">${tot} rôle${pl(tot)} pour ${n} joueur${pl(n)}${auto ? ', ajustés automatiquement au nombre de joueurs.' : dif > 0 ? ` : retire ${dif} rôle${pl(dif)} pour pouvoir lancer.` : dif < 0 ? ` : ajoute ${-dif} rôle${pl(-dif)} pour pouvoir lancer.` : '.'}</p>`;
    return h + '</div>';
  }
  function drawLobby() {
    const n = pub.players.length;
    let h = `<div class="big">${avatar(me.pid)}<h1 class="t" style="margin:0">${esc(me.name)}</h1><p class="sub" style="margin:0">Tu es dans la partie ! ${n} joueur${n > 1 ? 's' : ''} connecté${n > 1 ? 's' : ''}. Regarde la télé.</p></div>`;
    if (priv.first) {
      const pk = (pub.settings && pub.settings.packs) || {}, md = pub.mode;
      const on = c => c ? ' on' : '';
      h += `<div class="box"><h3>Tu es l’organisateur</h3><p class="sub" style="margin:0 0 12px">Tu règles et lances la partie d’ici.</p>`
        + `<div class="opt"><small>Qui raconte ?</small><div class="seg"><button class="${on(md === 'auto')}" data-a="cfgmode" data-v="auto">La télé</button><button class="${on(md === 'humain')}" data-a="cfgmode" data-v="humain">Un meneur</button></div></div>`
        + `<div class="opt"><small>Rôles en jeu</small><div class="seg"><button class="on" disabled>Base</button><button class="${on(pk.plus)}" data-a="cfgpack" data-v="plus">Classiques&nbsp;+</button><button class="${on(pk.speciaux)}" data-a="cfgpack" data-v="speciaux">Loups spéciaux</button></div></div>`
        + `<button class="btn gh" data-a="regtoggle" style="margin-top:6px" aria-expanded="${regOuvert}">${regOuvert ? 'Masquer les réglages avancés' : 'Réglages avancés : durées, options, composition'}</button>${regOuvert ? reglagesAvances() : ''}`
        + `${regOuvert && /^La composition compte/.test(pub.canStart || '') ? '<div style="height:12px"></div>' : `<p class="sub" style="margin:12px 0">${esc(pub.canStart || 'Tout le monde est là ? Lance la partie.')}</p>`}<button class="btn" data-a="start" ${pub.canStart ? 'disabled' : ''}>Lancer la partie</button></div>`;
    }
    h += `<button class="btn gh" data-a="inviter" style="margin-top:14px">Inviter quelqu’un</button><button class="btn gh" data-a="edit" style="margin-top:10px">Modifier mon prénom ou ma photo</button>`;
    app.innerHTML = h;
  }
  function drawMeneur() {
    const v = priv; const st = v.step;
    let h = `<h1 class="t">Meneur</h1>`;
    if (!st || v.phase === 'lobby') { app.innerHTML = h + `<p class="sub">Tu mènes la partie sans jouer. Le premier inscrit la lance depuis son téléphone (ou depuis la télé) quand tout le monde est là. Ici, tu verras le texte à lire et tous les rôles.</p>`; return; }
    h += `<div class="box"><h3>${esc(st.title)}${st.fake ? ' · rôle absent ou mort : fais semblant' : ''}</h3><p style="font-size:18px;line-height:1.5">${esc((st.voice || []).map(id => NARR[id]).filter(Boolean).join(' ')) || esc(st.sub || '')}</p></div>`;
    if (st.actors && st.actors.length) h += `<div class="box lst"><h3>Qui doit agir</h3>${st.actors.map(a => `<div>${avatar(a.id)}<b>${esc(a.name)}</b><small style="margin-left:auto">${a.done ? '✓ fait' : 'en attente'}</small></div>`).join('')}</div>`;
    if (v.detail && v.detail.length) h += `<div class="box"><h3>Détails (secret)</h3>${v.detail.map(d => `<div>${esc(d)}</div>`).join('')}</div>`;
    h += `<button class="btn" data-a="mnext" style="margin:6px 0 10px">${st.k === 'fin' ? 'Partie terminée' : 'Étape suivante'}</button><div class="row"><button class="btn gh" data-a="mplus">+30 s</button><button class="btn gh" data-a="mpause">Pause / reprise</button></div>`;
    h += `<div class="box lst"><h3>Les rôles</h3>${v.roles.map(r => `<div class="${r.alive ? '' : 'dead'}">${avatar(r.id)}<div><b>${esc(r.name)}</b><small>${esc(R.ROLES[r.role] ? R.ROLES[r.role].nom : '')}${r.mayor ? ' · maire' : ''}${r.lover ? ' · amoureux' : ''}${r.infected ? ' · mordu' : ''}</small></div></div>`).join('')}</div>`;
    h += `<div class="box"><h3>Journal</h3>${(v.log || []).map(e => `<div style="font-size:14px;margin:4px 0"><b>${esc(e.q)}</b> · ${esc(e.txt)}</div>`).join('')}</div>`;
    app.innerHTML = h;
  }

  /* ---------- actions ---------- */
  app.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    const a = b.dataset.a, ui = (priv && priv.ui) || {}, step = ui.step;
    switch (a) {
      case 'reveal': revealed = true; if (navigator.vibrate) navigator.vibrate(30); render(true); break;
      case 'ready': revealed = false; send({ t: 'ready', step }); break;
      case 'sel': {
        const id = b.dataset.id;
        if (ui.screen === 'loups') { send({ t: 'pick', step, target: id }); break; }
        if (ui.screen === 'debat') { send({ t: 'accuse', step, target: ui.accuse === id ? null : id }); break; }
        const max = ui.max || 1;
        if (sel.ids.includes(id)) sel.ids = sel.ids.filter(x => x !== id);
        else { sel.ids.push(id); if (sel.ids.length > max) sel.ids.shift(); }
        render(true); break;
      }
      case 'valider': if (ui.max === 2) send({ t: 'pick', step, targets: sel.ids.slice(0, 2) }); else send({ t: 'pick', step, target: sel.ids[0] }); break;
      case 'none': send({ t: 'pick', step, target: null }); break;
      case 'voter': send({ t: 'pick', step, target: sel.ids[0] }); sel.ids = []; toast('Vote envoyé'); break;
      case 'ack': send({ t: 'ack', step }); break;
      case 'yes': send({ t: 'yesno', step, yes: true }); break;
      case 'no': send({ t: 'yesno', step, yes: false }); break;
      case 'pvie': witch.save = !witch.save; render(true); break;
      case 'pmort': witch.kill = witch.kill === b.dataset.id ? null : b.dataset.id; render(true); break;
      case 'sorc': send({ t: 'sorciere', step, save: witch.save, kill: witch.kill }); break;
      case 'spy': send({ t: 'spy', step }); break;
      case 'pret': send({ t: 'pret', step, on: !ui.pret }); break;
      case 'bet': send({ t: 'bet', camp: b.dataset.c }); break;
      case 'start': send({ t: 'start' }); break;
      case 'cfgmode': send({ t: 'config', mode: b.dataset.v }); break;
      case 'cfgpack': { const p = Object.assign({}, (pub.settings && pub.settings.packs) || {}); p[b.dataset.v] = !p[b.dataset.v]; send({ t: 'config', packs: p }); break; }
      case 'rejouer': send({ t: 'rejouer' }); break;
      case 'inviter': inviter(); break;
      case 'regtoggle': regOuvert = !regOuvert; render(true); break;
      case 'cfgset': { const k = b.dataset.k; send({ t: 'config', set: { [k]: OPTIONS.some(o => o[0] === k) ? b.dataset.v === '1' : Number(b.dataset.v) } }); break; }
      case 'cfgauto': send({ t: 'config', compAuto: b.dataset.v === '1' }); break;
      case 'cfgcomp': send({ t: 'config', compDelta: { r: b.dataset.r, d: Number(b.dataset.d) } }); break;
      case 'edit': me.name = null; me.meneur = false; save(); priv = null; renderJoin(); break;
      case 'mnext': send({ t: 'next' }); break;
      case 'mplus': send({ t: 'plus30' }); break;
      case 'mpause': send({ t: 'pause' }); break;
    }
    wake();
  });
  app.addEventListener('submit', e => {
    if (e.target.id !== 'cf') return; e.preventDefault();
    const i = $('#ci'); const txt = i.value.trim(); if (!txt) return; i.value = ''; send({ t: 'chat', txt, step: priv.ui && priv.ui.step });
  });

  /* ---------- lucioles (leurre nocturne) ---------- */
  const luc = { n: 0 };
  setInterval(() => {
    const z = $('#lucioles'); if (!z) return;
    const f = document.createElement('button'); f.className = 'f'; f.setAttribute('aria-label', 'luciole');
    f.style.left = (10 + Math.random() * 80) + '%'; f.style.top = (18 + Math.random() * 70) + '%';
    f.onclick = () => { luc.n++; f.remove(); const sc = z.querySelector('.sc'); if (sc) sc.textContent = `${luc.n} luciole${luc.n > 1 ? 's' : ''}`; if (navigator.vibrate) navigator.vibrate(12); };
    z.appendChild(f); setTimeout(() => f.remove(), 1700);
  }, 750);

  /* ---------- mon rôle (appui long) et mes infos ---------- */
  const peek = $('#peek');
  const showPeek = e => { e.preventDefault(); if (!priv || !priv.you) return; peek.innerHTML = roleCard(priv.you); peek.classList.add('on'); };
  const hidePeek = () => peek.classList.remove('on');
  $('#bPeek').addEventListener('pointerdown', showPeek); ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('#bPeek').addEventListener(ev, hidePeek));
  peek.addEventListener('pointerup', hidePeek);
  $('#bPeek').addEventListener('contextmenu', e => e.preventDefault());
  /* arrêter la partie (premier inscrit ou meneur) : tout le monde revient à l'accueil, mêmes joueurs, même code */
  $('#bStop').onclick = () => {
    const box = $('#infos'); box.dataset.v = 'stop';
    box.innerHTML = `<h1 class="t">Arrêter la partie ?</h1><p class="sub">Tout le monde revient à l’accueil, avec le même code. Les joueurs restent inscrits : tu pourras en ajouter ou en retirer avant de relancer.</p>
      <button class="btn" id="bStopOui">Arrêter la partie</button><button class="btn gh" id="bStopNon" style="margin-top:10px">Continuer la partie</button>`;
    box.classList.add('on');
    $('#bStopNon').onclick = () => box.classList.remove('on');
    $('#bStopOui').onclick = () => { box.classList.remove('on'); send({ t: 'arreter' }); toast('Partie arrêtée'); };
  };
  $('#bInfos').onclick = () => {
    $('#infos').dataset.v = 'infos';
    const y = priv.you; const k = priv.know || [];
    let h = `<h1 class="t">Mes infos</h1><p class="sub">Tu es ${esc(y.nom)}. ${esc(y.desc)}</p>`;
    if (y.powersLost) h += `<div class="res">Tu as perdu ton pouvoir : le doyen a été tué par le village.</div>`;
    if (priv.potions) h += `<div class="box"><h3>Tes fioles</h3>Antidote : ${priv.potions.vie ? 'disponible' : 'utilisé'} · Poison : ${priv.potions.mort ? 'disponible' : 'utilisé'}</div>`;
    h += extras(y);
    h += k.length ? `<div class="box"><h3>Ce que tu as découvert</h3>${k.map(x => `<div style="margin:6px 0"><b>Nuit ${x.n}</b> · ${esc(x.txt)}</div>`).join('')}</div>` : '';
    h += `<button class="btn gh" id="bInvInfos">Inviter quelqu’un pour la prochaine partie</button><button class="btn gh" id="bFerme" style="margin-top:10px">Fermer</button>`;
    $('#infos').innerHTML = h; $('#infos').classList.add('on'); $('#bFerme').onclick = () => $('#infos').classList.remove('on'); $('#bInvInfos').onclick = inviter;
  };

  /* ---------- minuterie ---------- */
  function tickTimer() {
    const el = $('#chr'); if (!pub || !pub.timer || pub.phase !== 'jeu') { el.textContent = ''; return; }
    if (pub.timer.paused) { el.textContent = 'pause'; return; }
    const left = Math.max(0, pub.timer.left - (Date.now() - pubAt)); const s = Math.ceil(left / 1000);
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  let wl = null; async function wake() { try { if (!wl && navigator.wakeLock) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => wl = null); } } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wl = null; wake(); if (client && !client.connected) client.reconnect(); } });

  /* ---------- rejoindre ---------- */
  let stream = null, shot = null;
  function renderJoin() {
    header();
    shot = me.selfie || null;
    app.innerHTML = `<h1 class="t">Rejoindre la partie</h1><p class="sub">Ton prénom, et un selfie si tu veux : ils s’afficheront sur la télé.</p>
      <div class="selfie" id="sf">${shot ? `<img class="pris" src="${esc(shot)}" alt="">` : '<span>Pas encore de photo</span>'}</div>
      <div class="row" style="margin-bottom:14px"><button class="btn gh" id="bCam">${shot ? 'Reprendre la photo' : 'Activer la caméra'}</button></div>
      <input id="nom" maxlength="16" placeholder="Ton prénom" autocomplete="given-name" enterkeyhint="go" value="${esc(me.name || me.lastName || '')}">
      <button class="btn" id="bJoin" style="margin-top:12px">Rejoindre la partie</button>
      <p class="sub" id="mnr" style="margin-top:18px"></p>
      <p class="sub" style="margin-top:22px;font-size:13px"><a href="confidentialite.html" target="_blank" rel="noopener" style="color:inherit">Confidentialité</a></p>
      <input type="file" accept="image/*" capture="user" id="fi" hidden>`;
    $('#bCam').onclick = camera;
    $('#fi').onchange = () => { const f = $('#fi').files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => takeFrom(im, im.naturalWidth, im.naturalHeight, false); im.src = r.result; }; r.readAsDataURL(f); };
    $('#bJoin').onclick = join;
    $('#nom').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
    updateJoinMeneur();
  }
  function updateJoinMeneur() {
    const el = $('#mnr'); if (!el) return;
    if (pub && pub.mode === 'humain' && !pub.meneur) { el.innerHTML = `Tu mènes la partie sans jouer ? <button id="bMen" style="text-decoration:underline;font-weight:700">Je suis le meneur</button>`; $('#bMen').onclick = () => { stopCam(); me.meneur = true; me.name = null; save(); hello(); render(true); }; }
    else if (pub && pub.phase && pub.phase !== 'lobby') el.textContent = 'La partie est en cours : tu pourras rejoindre la suivante.';
    else el.textContent = '';
  }
  async function camera() {
    if (stream) { const v = $('#sf video'); if (v) takeFrom(v, v.videoWidth, v.videoHeight, true); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
      $('#sf').innerHTML = '<video autoplay playsinline muted></video>'; const v = $('#sf video'); v.srcObject = stream; await v.play();
      $('#bCam').textContent = 'Prendre la photo';
    } catch (e) { stream = null; $('#fi').click(); }
  }
  function takeFrom(src, w, h, mirror) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const s = Math.min(w, h); if (mirror) { x.translate(256, 0); x.scale(-1, 1); }
    x.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 256, 256);
    shot = c.toDataURL('image/jpeg', 0.74); stopCam();
    $('#sf').innerHTML = `<img class="pris" src="${shot}" alt="">`; $('#bCam').textContent = 'Reprendre la photo';
  }
  function stopCam() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
  function join() {
    const n = $('#nom').value.trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!n) { toast('Entre ton prénom'); $('#nom').focus(); return; }
    me.name = n; me.lastName = n; me.selfie = shot; me.meneur = false; save(); stopCam(); hello(); if (window.HL_STATS) HL_STATS.suivre('joueur-rejoint', { selfie: shot ? 'oui' : 'non' }); priv = null; lastSig = ''; render(true); wake();
  }

  window.__lgp = { send: m => send(m), get priv() { return priv; }, get pub() { return pub; }, get me() { return me; } };
  init();
})();
