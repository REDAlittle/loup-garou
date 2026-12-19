/* Hurlune — statistiques de fréquentation anonymes (Umami Cloud, sans cookie).
   Ne part jamais : la partie après « # » (clé secrète de la salle), les paramètres
   de l'adresse, un prénom, un selfie ou le contenu d'une partie.
   Seulement : la page vue (nom fixe) et des compteurs d'événements.
   Pour ne pas compter ses propres essais sur un appareil : ouvrir hurlune.fr/?stats=non
   (et ?stats=oui pour réactiver). */
(function (root) {
  'use strict';
  const ID = 'be2e351b-3207-46b7-93fb-19dcedb70fbf'; // site « Hurlune » dans Umami (région UE)
  const DOMAINE = 'hurlune.fr';
  const S = root.HL_STATS = { suivre() {} };
  try {
    const q = new URLSearchParams(location.search).get('stats');
    if (q === 'non') localStorage.setItem('umami.disabled', '1');
    if (q === 'oui') localStorage.removeItem('umami.disabled');
  } catch (e) {}
  if (!ID || location.hostname !== DOMAINE) return;

  const sansSecret = u => String(u || '').split('#')[0].split('?')[0];
  root.hlAvantEnvoi = (type, p) => {
    if (p && typeof p === 'object') {
      p.url = root.HL_PAGE || location.pathname;
      if ('referrer' in p) p.referrer = sansSecret(p.referrer);
    }
    return p;
  };
  const file = [];
  S.suivre = (nom, data) => {
    try { if (root.umami) root.umami.track(nom, data); else if (file.length < 30) file.push([nom, data]); } catch (e) {}
  };
  const s = document.createElement('script');
  s.async = true; s.src = 'https://cloud.umami.is/script.js';
  s.setAttribute('data-website-id', ID);
  s.setAttribute('data-domains', DOMAINE);
  s.setAttribute('data-exclude-hash', 'true');
  s.setAttribute('data-exclude-search', 'true');
  s.setAttribute('data-before-send', 'hlAvantEnvoi');
  s.onload = () => { while (file.length) { const [n, d] = file.shift(); try { root.umami.track(n, d); } catch (e) {} } };
  (document.head || document.documentElement).appendChild(s);
})(window);
