/* Loup-garou — réseau : relais MQTT public + chiffrement de bout en bout (WebCrypto).
   La télé fait autorité ; chaque téléphone a sa propre clé (ECDH P-256 → AES-GCM),
   l'état public est chiffré avec la clé de salle contenue dans le QR code. */
(function (root) {
  'use strict';
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  const te = new TextEncoder(), td = new TextDecoder();
  const C = root.crypto.subtle;

  const b64u = {
    enc(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec(str) { str = String(str).replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  };
  const rid = (n) => { const a = new Uint8Array(n); root.crypto.getRandomValues(a); return Array.from(a, x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); };

  async function aesKey(raw) { return C.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async function enc(key, obj) {
    const iv = root.crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await C.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
  }
  async function dec(key, bytes) {
    bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const pt = await C.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
    return JSON.parse(td.decode(pt));
  }
  async function ecdh() {
    const pair = await C.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
    const pub = b64u.enc(await C.exportKey('raw', pair.publicKey));
    const jwk = await C.exportKey('jwk', pair.privateKey);
    return { priv: pair.privateKey, pub, jwk };
  }
  async function privFromJwk(jwk) { return C.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']); }
  async function derive(priv, pubB64) {
    const pub = await C.importKey('raw', b64u.dec(pubB64), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    return C.deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  function connect(urls, onState) {
    // essaie les relais dans l'ordre et garde le premier qui répond
    urls = Array.isArray(urls) ? urls : [urls];
    return new Promise((resolve, reject) => {
      let i = 0;
      const tryNext = () => {
        if (i >= urls.length) return reject(new Error('Aucun relais joignable'));
        const url = urls[i++]; onState && onState('connexion', url);
        const cl = root.mqtt.connect(url, { clientId: 'lg_' + rid(10), clean: true, keepalive: 25, reconnectPeriod: 2000, connectTimeout: 7000, protocolVersion: 4 });
        let settled = false;
        const to = setTimeout(() => { if (!settled) { settled = true; cl.end(true); tryNext(); } }, 8000);
        cl.once('connect', () => { if (settled) return; settled = true; clearTimeout(to); cl.__url = url; resolve(cl); });
        cl.once('error', () => { if (settled) return; settled = true; clearTimeout(to); cl.end(true); tryNext(); });
      };
      tryNext();
    });
  }

  root.LG_NET = { BROKERS, b64u, rid, aesKey, enc, dec, ecdh, privFromJwk, derive, connect };
})(window);
