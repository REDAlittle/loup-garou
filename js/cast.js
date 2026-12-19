/* Hurlune — Google Cast.
   1. Récepteur : la page télé s'ouvre sur la télé via Google Cast (index.html?cast).
   2. Accueil téléphone : sur un téléphone, index.html propose d'afficher le jeu sur la télé
      (bouton Diffuser, adresse courte à taper sur la télé, ou cet écran comme télé). */
(function (root) {
  'use strict';
  const APP_ID = '8FC2157B';               // identifiant de l'appli récepteur (console Google Cast, compte de Reda)
  const NS = 'urn:x-cast:fr.hurlune';
  // adresse à taper sur la télé : hurlune.fr une fois le domaine branché, sinon l'adresse actuelle du site
  const DOMAINE = /(^|\.)hurlune\.fr$/.test(location.hostname) ? 'hurlune.fr' : location.host + location.pathname.replace(/[^/]*$/, '');
  const qs = new URLSearchParams(location.search);
  const rx = qs.has('cast');
  const phone = !rx && !qs.has('tv') && !!root.matchMedia && root.matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
  const HL = { APP_ID, NS, rx, phone, ready: Promise.resolve(), rxSend() {} };
  root.HL_CAST = HL;
  const load = src => { const s = document.createElement('script'); s.src = src; s.async = true; document.head.appendChild(s); return s; };

  /* ---------- récepteur : la télé ---------- */
  const stat = (n, d) => { if (root.HL_STATS) root.HL_STATS.suivre(n, d); };
  if (rx) {
    root.HL_PAGE = '/chromecast';
    let ctx = null, last = null;
    HL.rxSend = msg => { last = msg; if (ctx) { try { ctx.sendCustomMessage(NS, undefined, msg); } catch (e) {} } };
    load('https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js').onload = () => {
      try {
        const F = root.cast.framework; ctx = F.CastReceiverContext.getInstance();
        const o = new F.CastReceiverOptions();
        o.disableIdleTimeout = true; o.skipPlayersLoad = true; o.customNamespaces = { [NS]: F.system.MessageType.JSON };
        ctx.addCustomMessageListener(NS, () => { if (last) HL.rxSend(last); });
        ctx.addEventListener(F.system.EventType.SENDER_CONNECTED, () => setTimeout(() => { if (last) HL.rxSend(last); }, 400));
        ctx.start(o);
        if (last) HL.rxSend(last);
      } catch (e) {}
    };
    return;
  }

  /* ---------- accueil sur un téléphone (mise en page façon Netflix) ---------- */
  if (!phone) return;
  const HERO = { src: 'img/scenes/accueil-mobile.jpg', pos: '50% 30%' };
  root.HL_PAGE = '/accueil-mobile';
  HL.ready = new Promise(resolve => {
    document.documentElement.classList.add('tel');
    const R = root.LG_ROLES;
    const roles = R ? Object.keys(R.PACKS).reduce((a, k) => a.concat(R.PACKS[k].roles), []) : [];
    const ico = {
      tv: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11.04-6.86a1 1 0 0 0 0-1.72L9.5 4.28A1 1 0 0 0 8 5.14"/></svg>',
      plus: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/></svg>',
      x: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/></svg>'
    };
    const st = document.createElement('style');
    st.textContent = `html.tel #stage{display:none}
#tel{position:fixed;inset:0;z-index:100;overflow-y:auto;overflow-x:hidden;background:#000;color:#f3f1ee;font:16px/1.45 'Inter Tight',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
#tel *{box-sizing:border-box}
#tel button,#tel a{font:inherit;color:inherit;border:0;background:none;text-decoration:none;cursor:pointer}
#tel .hero{position:relative;height:min(74svh,680px);min-height:460px;overflow:hidden}
#tel .hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${HERO.pos};animation:telkb 26s ease-in-out infinite alternate}
@keyframes telkb{from{transform:scale(1.04)}to{transform:scale(1.14)}}
#tel .hero::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.55) 0,rgba(0,0,0,0) 22%,rgba(0,0,0,0) 45%,rgba(0,0,0,.72) 74%,#000 100%)}
#tel .top{position:absolute;left:0;right:0;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:max(16px,env(safe-area-inset-top)) 18px 0}
#tel .logo{display:flex;align-items:center;gap:9px;font-family:Anton,Impact,sans-serif;font-size:20px;letter-spacing:.06em;text-transform:uppercase}
#tel .logo i{width:22px;height:22px;border-radius:50%;background:#e3262e;box-shadow:0 0 18px rgba(227,38,46,.55)}
#tel .top a{font-size:14px;font-weight:700;color:rgba(243,241,238,.85)}
#tel .info{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:0 20px 18px;text-align:center}
#tel .kicker{font-size:12px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#ff4a50}
#tel h1{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:clamp(64px,22vw,96px);line-height:.92;letter-spacing:.01em;margin:6px 0 10px;text-shadow:0 8px 40px rgba(0,0,0,.7)}
#tel .tags{display:flex;justify-content:center;flex-wrap:wrap;gap:6px 10px;font-size:14px;font-weight:600;color:#e6e2de}
#tel .tags span+span::before{content:'•';margin-right:10px;color:#e3262e}
#tel .cta{position:relative;z-index:2;display:flex;gap:10px;padding:2px 16px 0}
#tel .b{flex:1;display:flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 12px;border-radius:6px;font-size:16px;font-weight:800;white-space:nowrap}
#tel .b.w{background:#fff;color:#000}
#tel .b.g{background:rgba(109,109,110,.7);color:#fff}
#tel .b.r{background:#e3262e;color:#fff}
#tel .b.gh{border:1px solid rgba(255,255,255,.22);color:#f3f1ee;font-weight:700}
#tel .b[hidden]{display:none}
#tel .st{min-height:20px;margin:12px 20px 0;text-align:center;font-size:14px;color:#a19c97}
#tel .st b{color:#f3f1ee}
#tel .row{margin-top:30px}
#tel .row h2{font-size:18px;font-weight:800;margin:0 16px 10px}
#tel .sc{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding:0 16px;padding:0 16px 4px;scrollbar-width:none}
#tel .sc::after{content:'';flex:none;width:6px}
#tel .sc::-webkit-scrollbar{display:none}
#tel .top10{flex:none;width:206px;scroll-snap-align:start}
#tel .top10 .pic{display:flex;align-items:flex-end;height:172px}
#tel .top10 b{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:150px;line-height:.74;color:#000;-webkit-text-stroke:3px rgba(255,255,255,.8);margin-right:-20px;flex:none;width:84px;text-align:right}
#tel .top10 img{position:relative;z-index:1;width:122px;height:172px;object-fit:cover;border-radius:5px;display:block;flex:none;box-shadow:-6px 0 14px rgba(0,0,0,.55)}
#tel .top10 p{font-size:13px;line-height:1.3;color:#cfcac5;margin:8px 0 0 64px}
#tel .top10 p strong{display:block;color:#fff;font-size:14px;margin-bottom:2px}
#tel .po{flex:none;width:112px;scroll-snap-align:start}
#tel .po img{width:112px;height:168px;object-fit:cover;border-radius:5px;display:block;background:#151515}
#tel .po span{display:block;font-size:13px;font-weight:700;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tel .po small{display:block;font-size:12px;color:#8f8a86}
#tel .foot{padding:30px 16px max(30px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px;align-items:center}
#tel .foot small{color:#77726e;font-size:12px}
#tel .sh{position:fixed;inset:0;z-index:110;display:flex;align-items:flex-end;background:rgba(0,0,0,.6);opacity:0;pointer-events:none;transition:opacity .25s}
#tel .sh.on{opacity:1;pointer-events:auto}
#tel .sh .pn{width:100%;max-height:88svh;overflow:auto;background:#181818;border-radius:14px 14px 0 0;padding:18px 20px max(24px,env(safe-area-inset-bottom));transform:translateY(24px);transition:transform .25s}
#tel .sh.on .pn{transform:none}
#tel .sh .hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
#tel .sh h3{font-size:20px;font-weight:800}
#tel .sh .ferme{width:40px;height:40px;border-radius:50%;background:#2a2a2a;display:flex;align-items:center;justify-content:center}
#tel .sh ol{list-style:none;counter-reset:e;margin:6px 0 16px;padding:0}
#tel .sh li{counter-increment:e;position:relative;padding:12px 0 12px 44px;border-top:1px solid rgba(255,255,255,.08);color:#cfcac5}
#tel .sh li::before{content:counter(e);position:absolute;left:0;top:12px;width:30px;height:30px;border-radius:50%;background:#e3262e;color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center}
#tel .sh li strong{color:#fff}
#tel .dom{display:block;font-family:Anton,Impact,sans-serif;font-size:40px;color:#fff;margin-top:4px;letter-spacing:.01em}
#tel .dom.long{font-family:'Inter Tight',system-ui,sans-serif;font-weight:800;font-size:18px;word-break:break-all}
@media (prefers-reduced-motion:reduce){#tel .hero img{animation:none}#tel .sh,#tel .sh .pn{transition:none}}`;
    document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'tel';
    const top10 = [
      ['nuit', 'La télé raconte', 'Une voix off mène la partie. Pas besoin de meneur.'],
      ['vote', 'Chacun scanne le code', 'Ton prénom (et un selfie si tu veux), puis ton rôle arrive en secret.'],
      ['cimetiere', 'La nuit tombe', 'Les loups chassent, le village enquête et vote.']
    ];
    el.innerHTML = `
      <section class="hero">
        <img src="${HERO.src}" alt="" fetchpriority="high">
        <div class="top"><span class="logo"><i></i>Hurlune</span><a href="#tRow1">Comment jouer</a></div>
        <div class="info">
          <div class="kicker">Le loup-garou sur grand écran</div>
          <h1>Hurlune</h1>
          <div class="tags"><span>Bluff</span><span>Enquête</span><span>5 à 18 joueurs</span></div>
        </div>
      </section>
      <div class="cta">
        <button class="b w" id="tCastBtn">${ico.tv}<span>Lancer sur la télé</span></button>
        <a class="b w" id="tJoin" hidden>${ico.tv}<span>Rejoindre la partie</span></a>
        <button class="b g" id="tScan">${ico.plus}<span>Rejoindre</span></button>
      </div>
      <p class="st" id="tCastSt">La partie s’affiche sur la télé, ton téléphone sert de carte secrète.</p>
      <section class="row" id="tRow1"><h2>Comment ça marche</h2><div class="sc">${top10.map((t, i) => `<div class="top10"><div class="pic"><b>${i + 1}</b><img src="img/scenes/${t[0]}.jpg" alt="" loading="lazy"></div><p><strong>${t[1]}</strong>${t[2]}</p></div>`).join('')}</div></section>
      ${roles.length ? `<section class="row"><h2>Les rôles de Hurlune</h2><div class="sc">${roles.map(k => { const r = R.ROLES[k]; return `<div class="po"><img src="img/cards/m/${r.img}.jpg" alt="" loading="lazy"><span>${r.nom}</span><small>${r.camp === 'loups' ? 'Meute' : 'Village'}</small></div>`; }).join('')}</div></section>` : ''}
      <div class="foot"><button class="b gh" id="tUse" style="width:100%">Utiliser cet écran comme télé</button><small>Tablette ou ordinateur branché à la télé</small><small><a href="confidentialite.html" style="color:inherit">Confidentialité</a></small></div>
      <div class="sh" id="sTv" role="dialog" aria-modal="true" aria-labelledby="sTvH"><div class="pn">
        <div class="hd"><h3 id="sTvH">Lancer sur la télé</h3><button class="ferme" data-close aria-label="Fermer">${ico.x}</button></div>
        <ol>
          <li><strong>Sur la télé</strong>, ouvre le navigateur internet et tape :<span class="dom${DOMAINE.length > 14 ? ' long' : ''}">${DOMAINE}</span>Le code à scanner s’affiche aussitôt.</li>
          <li><strong>Ou avec un ordinateur</strong> branché à la télé (câble HDMI ou AirPlay) : ouvre la même adresse et mets-la en plein écran.</li>
        </ol>
        <button class="b r" id="tUse2" style="width:100%">Utiliser cet écran comme télé</button>
      </div></div>
      <div class="sh" id="sJoin" role="dialog" aria-modal="true" aria-labelledby="sJoinH"><div class="pn">
        <div class="hd"><h3 id="sJoinH">Rejoindre une partie</h3><button class="ferme" data-close aria-label="Fermer">${ico.x}</button></div>
        <ol>
          <li><strong>Regarde la télé</strong> : elle affiche un grand code carré.</li>
          <li><strong>Ouvre l’appareil photo</strong> de ton téléphone et vise ce code, puis touche le lien qui apparaît.</li>
          <li><strong>Entre ton prénom</strong>, et un selfie si tu veux : tu es dans la partie.</li>
        </ol>
      </div></div>`;
    const $t = q => el.querySelector(q);
    const sheet = (id, on) => $t(id).classList.toggle('on', on);
    const use = () => { stat('accueil-ecran-tele'); el.remove(); document.documentElement.classList.remove('tel'); resolve(); };
    const go = () => {
      document.body.appendChild(el);
      $t('#tUse').onclick = use; $t('#tUse2').onclick = use;
      $t('#tScan').onclick = () => { stat('accueil-rejoindre'); sheet('#sJoin', true); };
      $t('#tCastBtn').onclick = () => { stat('accueil-lancer-tele'); if (HL.cast) HL.cast(); else sheet('#sTv', true); };
      el.querySelectorAll('.sh').forEach(sh => sh.addEventListener('click', e => { if (e.target === sh || e.target.closest('[data-close]')) sh.classList.remove('on'); }));
      $t('a[href="#tRow1"]').onclick = e => { e.preventDefault(); $t('#tRow1').scrollIntoView({ behavior: 'smooth' }); };
    };
    if (document.body) go(); else addEventListener('DOMContentLoaded', go);
    if (!APP_ID) return;
    root.__onGCastApiAvailable = ok => { if (ok) { try { sender(el); } catch (e) {} } };
    load('https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1');
  });

  function sender(el) {
    const F = root.cast.framework, ctx = F.CastContext.getInstance();
    ctx.setOptions({ receiverApplicationId: APP_ID, autoJoinPolicy: root.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
    const btn = el.querySelector('#tCastBtn'), txt = el.querySelector('#tCastSt'), join = el.querySelector('#tJoin');
    const dispo = () => ctx.getCastState() !== F.CastState.NO_DEVICES_AVAILABLE;
    HL.cast = () => { if (!dispo()) { el.querySelector('#sTv').classList.add('on'); return; } ctx.requestSession().catch(() => {}); };
    ctx.addEventListener(F.CastContextEventType.CAST_STATE_CHANGED, () => {
      if (ctx.getCastState() === F.CastState.CONNECTING) txt.textContent = 'Connexion à la télé…';
    });
    ctx.addEventListener(F.CastContextEventType.SESSION_STATE_CHANGED, e => {
      if (e.sessionState !== F.SessionState.SESSION_STARTED && e.sessionState !== F.SessionState.SESSION_RESUMED) return;
      const s = ctx.getCurrentSession(); if (!s) return;
      txt.textContent = 'La télé ouvre Hurlune…'; stat('chromecast-connecte');
      s.addMessageListener(NS, (ns, m) => {
        try { m = typeof m === 'string' ? JSON.parse(m) : m; } catch (x) { return; }
        const u = m && m.join;
        if (typeof u !== 'string' || !u.startsWith(location.origin + '/')) return;
        join.href = u; join.hidden = false; btn.hidden = true;
        txt.innerHTML = '<b>C’est prêt.</b> Le code s’affiche sur la télé pour les autres joueurs.';
      });
      s.sendMessage(NS, { hello: 1 }).catch(() => {});
    });
  }
})(window);
