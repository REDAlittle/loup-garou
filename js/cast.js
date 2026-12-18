/* Hurlune — Google Cast.
   1. Récepteur : la page télé s'ouvre sur la télé via Google Cast (index.html?cast).
   2. Accueil téléphone : sur un téléphone, index.html propose d'afficher le jeu sur la télé
      (bouton Diffuser, adresse courte à taper sur la télé, ou cet écran comme télé). */
(function (root) {
  'use strict';
  const APP_ID = '';                       // identifiant de l'appli récepteur (console Google Cast) — vide : bouton masqué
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
  if (rx) {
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

  /* ---------- accueil sur un téléphone ---------- */
  if (!phone) return;
  HL.ready = new Promise(resolve => {
    document.documentElement.classList.add('tel');
    const st = document.createElement('style');
    st.textContent = `html.tel #stage{display:none}
#tel{position:fixed;inset:0;z-index:100;overflow:auto;background:#050505;color:#f3f1ee;font:16px/1.45 'Inter Tight',system-ui,sans-serif;padding:max(28px,env(safe-area-inset-top)) 20px max(28px,env(safe-area-inset-bottom))}
#tel .in{max-width:460px;margin:0 auto;display:flex;flex-direction:column;gap:16px}
#tel h1{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:64px;line-height:1;margin-top:8px}
#tel .lead{color:#a19c97;font-size:17px;margin-top:-6px}
#tel .bx{border:1px solid rgba(255,255,255,.16);border-radius:8px;padding:16px;background:#101010}
#tel .bx h2{font-size:13px;font-weight:800;color:#a19c97;text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px}
#tel .dom{font-family:Anton,Impact,sans-serif;font-size:44px;letter-spacing:.01em;margin-top:4px}
#tel .dom.long{font-family:'Inter Tight',system-ui,sans-serif;font-weight:800;font-size:20px;word-break:break-all}
#tel .b{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:56px;padding:0 18px;border-radius:6px;background:#e3262e;color:#fff;font:700 18px 'Inter Tight',system-ui,sans-serif;border:0;text-decoration:none}
#tel .b.gh{background:transparent;border:1px solid rgba(255,255,255,.16);color:#f3f1ee;font-size:16px;min-height:48px}
#tel .st{color:#a19c97;font-size:15px;margin-top:10px;min-height:1em}
#tel [hidden]{display:none!important}`;
    document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'tel';
    el.innerHTML = `<div class="in">
      <h1>Hurlune</h1>
      <p class="lead">Le loup-garou sur grand écran. La partie s’affiche sur la télé, chaque téléphone sert de carte secrète.</p>
      <div class="bx" id="tCast" hidden><h2>Le plus simple</h2>
        <button class="b" id="tCastBtn"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M1 18v3h3a3 3 0 0 0-3-3m0-4v2a5 5 0 0 1 5 5h2a7 7 0 0 0-7-7m0-4v2a9 9 0 0 1 9 9h2A11 11 0 0 0 1 10m20-7H3a2 2 0 0 0-2 2v3h2V5h18v14h-7v2h7a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2"/></svg>Afficher sur la télé</button>
        <p class="st" id="tCastSt">Choisis ta télé dans la liste.</p>
        <a class="b" id="tJoin" hidden>Rejoindre la partie</a>
      </div>
      <div class="bx"><h2 id="tTvH">Sur la télé</h2><p>Ouvre le navigateur internet de la télé et tape :</p><p class="dom${DOMAINE.length > 14 ? ' long' : ''}">${DOMAINE}</p><p class="st">Le code à scanner s’affiche aussitôt.</p></div>
      <div class="bx"><h2>Un ami a déjà lancé la partie ?</h2><p>Scanne le code affiché sur la télé avec l’appareil photo de ton téléphone.</p></div>
      <button class="b gh" id="tUse">Utiliser cet écran comme télé</button>
    </div>`;
    const go = () => { document.body.appendChild(el); el.querySelector('#tUse').onclick = () => { el.remove(); document.documentElement.classList.remove('tel'); resolve(); }; };
    if (document.body) go(); else addEventListener('DOMContentLoaded', go);
    if (!APP_ID) return;
    root.__onGCastApiAvailable = ok => { if (ok) { try { sender(el); } catch (e) {} } };
    load('https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1');
  });

  function sender(el) {
    const F = root.cast.framework, ctx = F.CastContext.getInstance();
    ctx.setOptions({ receiverApplicationId: APP_ID, autoJoinPolicy: root.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
    const box = el.querySelector('#tCast'), btn = el.querySelector('#tCastBtn'), txt = el.querySelector('#tCastSt'), join = el.querySelector('#tJoin');
    const upd = () => {
      const cs = ctx.getCastState();
      box.hidden = cs === F.CastState.NO_DEVICES_AVAILABLE;
      el.querySelector('#tTvH').textContent = box.hidden ? 'Sur la télé' : 'Ta télé n’apparaît pas ?';
      if (cs === F.CastState.CONNECTING) txt.textContent = 'Connexion à la télé…';
    };
    ctx.addEventListener(F.CastContextEventType.CAST_STATE_CHANGED, upd); upd();
    btn.onclick = () => { ctx.requestSession().catch(() => {}); };
    ctx.addEventListener(F.CastContextEventType.SESSION_STATE_CHANGED, e => {
      if (e.sessionState !== F.SessionState.SESSION_STARTED && e.sessionState !== F.SessionState.SESSION_RESUMED) return;
      const s = ctx.getCurrentSession(); if (!s) return;
      txt.textContent = 'La télé ouvre Hurlune…';
      s.addMessageListener(NS, (ns, m) => {
        try { m = typeof m === 'string' ? JSON.parse(m) : m; } catch (x) { return; }
        const u = m && m.join;
        if (typeof u !== 'string' || !u.startsWith(location.origin + '/')) return;
        join.href = u; join.hidden = false; btn.hidden = true;
        txt.textContent = 'C’est prêt : le code s’affiche sur la télé pour les autres joueurs.';
      });
      s.sendMessage(NS, { hello: 1 }).catch(() => {});
    });
  }
})(window);
