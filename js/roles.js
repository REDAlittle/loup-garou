/* Hurlune — définition des rôles, des packs et des compositions. */
(function (root) {
  'use strict';

  // camp : village | loups | solo
  const ROLES = {
    'loup-garou': {
      nom: 'Loup-garou', pack: 'base', camp: 'loups', img: 'loup-garou',
      court: 'Chaque nuit, la meute choisit sa proie.',
      desc: 'Chaque nuit, avec la meute, choisis qui dévorer. Le jour, joue les innocents et détourne les soupçons.'
    },
    'villageois': {
      nom: 'Habitant', pack: 'base', camp: 'village', img: 'villageois',
      court: 'Pas de pouvoir : ton flair et ta voix.',
      desc: 'Tu n’as aucun pouvoir, seulement ton instinct. Le jour, démasque les loups et vote pour les chasser de Hurlune.'
    },
    'voyante': {
      nom: 'Médium', pack: 'base', camp: 'village', img: 'voyante',
      court: 'Chaque nuit, lis le vrai visage d’un joueur.',
      desc: 'Chaque nuit, ta boule de cristal te révèle le vrai rôle d’un joueur. Guide le village… sans te faire repérer par les loups.'
    },
    'sorciere': {
      nom: 'Apothicaire', pack: 'base', camp: 'village', img: 'sorciere',
      court: 'Un antidote et un poison, une fois chacun.',
      desc: 'Tu as deux fioles, une seule fois chacune : l’antidote sauve la victime des loups, le poison élimine le joueur de ton choix.'
    },
    'chasseur': {
      nom: 'Braconnier', pack: 'base', camp: 'village', img: 'chasseur',
      court: 'En tombant, tu tires une dernière balle.',
      desc: 'Si tu meurs, de nuit comme de jour, tu tires une dernière balle : le joueur de ton choix tombe avec toi.'
    },
    'cupidon': {
      nom: 'Archer', pack: 'base', camp: 'village', img: 'cupidon',
      court: 'La première nuit, ta flèche lie deux cœurs.',
      desc: 'La première nuit, ta flèche lie deux joueurs (toi compris si tu veux) : ils tombent amoureux. Si l’un meurt, l’autre meurt de chagrin. Un loup et un habitant amoureux gagnent ensemble s’ils restent seuls.'
    },
    'petite-fille': {
      nom: 'Curieuse', pack: 'base', camp: 'village', img: 'petite-fille',
      court: 'La nuit, épie la meute… à tes risques.',
      desc: 'Pendant que les loups délibèrent, tu peux lire leurs messages, sans savoir qui les écrit. Mais à chaque fois, tu as une chance sur cinq d’être vue.'
    },
    'salvateur': {
      nom: 'Gardien', pack: 'plus', camp: 'village', img: 'salvateur',
      court: 'Chaque nuit, protège un joueur des loups.',
      desc: 'Chaque nuit, protège un joueur (toi compris) de l’attaque des loups. Jamais la même personne deux nuits de suite.'
    },
    'ancien': {
      nom: 'Doyen', pack: 'plus', camp: 'village', img: 'ancien',
      court: 'Tu survis à la première morsure.',
      desc: 'Tu résistes à la première attaque des loups. Mais si le village te condamne, tous les habitants perdent leurs pouvoirs.'
    },
    'idiot': {
      nom: 'Fou', pack: 'plus', camp: 'village', img: 'idiot',
      court: 'Condamné par le village, tu es gracié.',
      desc: 'Si le village vote contre toi, ta carte est révélée et on te gracie : tu restes en jeu, mais tu ne votes plus.'
    },
    'bouc-emissaire': {
      nom: 'Chevrier', pack: 'plus', camp: 'village', img: 'bouc-emissaire',
      court: 'En cas d’égalité au vote, c’est toi qu’on sacrifie.',
      desc: 'En cas d’égalité au vote du village, c’est toi qui es sacrifié à la place des autres.'
    },
    'corbeau': {
      nom: 'Délateur', pack: 'plus', camp: 'village', img: 'corbeau',
      court: 'Chaque nuit, charge un suspect de deux voix.',
      desc: 'Chaque nuit, dénonce un suspect : au vote du lendemain, il partira avec deux voix contre lui.'
    },
    'renard': {
      nom: 'Pisteuse', pack: 'plus', camp: 'village', img: 'renard',
      court: 'Chaque nuit, flaire trois joueurs côte à côte.',
      desc: 'Chaque nuit, désigne un joueur : tu apprends si lui ou l’un de ses deux voisins sur le cercle de l’écran est un loup. Si aucun ne l’est, tu perds la piste pour de bon.'
    },
    'soeur': {
      nom: 'Jumelle', pack: 'plus', camp: 'village', img: 'deux-soeurs', nomCarte: 'Les Jumelles',
      court: 'Tu connais ta jumelle et tu peux lui parler la nuit.',
      desc: 'Vous êtes jumelles : vous vous connaissez et pouvez vous chuchoter des messages chaque nuit. Faites-vous confiance.'
    },
    'infect': {
      nom: 'Loup maudit', pack: 'speciaux', camp: 'loups', img: 'infect',
      court: 'Une fois, ta morsure change la victime en loup.',
      desc: 'Tu chasses avec la meute. Une seule fois dans la partie, au lieu de tuer la victime, tu peux la mordre : elle devient secrètement un loup-garou.'
    },
    'grand-mechant-loup': {
      nom: 'Loup affamé', pack: 'speciaux', camp: 'loups', img: 'grand-mechant-loup',
      court: 'Tant qu’aucun loup n’est mort, tu dévores une 2ᵉ proie.',
      desc: 'Tu chasses avec la meute. Tant qu’aucun loup n’est mort, tu dévores seul une seconde victime chaque nuit.'
    },
    'loup-blanc': {
      nom: 'Loup des neiges', pack: 'speciaux', camp: 'solo', img: 'loup-blanc',
      court: 'Tu chasses avec la meute, mais tu gagnes seul.',
      desc: 'Les loups te croient des leurs. Une nuit sur deux, tu peux dévorer un loup. Tu ne gagnes que si tu es le dernier survivant.'
    }
  };

  const PACKS = {
    base: { nom: 'Base', roles: ['loup-garou', 'villageois', 'voyante', 'sorciere', 'chasseur', 'cupidon', 'petite-fille'] },
    plus: { nom: 'Classiques +', roles: ['salvateur', 'ancien', 'idiot', 'bouc-emissaire', 'corbeau', 'renard', 'soeur'] },
    speciaux: { nom: 'Loups spéciaux', roles: ['infect', 'grand-mechant-loup', 'loup-blanc'] }
  };

  // rôles dont le pouvoir est rendu au camp "loups" (ils voient la meute)
  const LOUPS = ['loup-garou', 'infect', 'grand-mechant-loup', 'loup-blanc'];

  // Ordre de priorité des rôles spéciaux du village
  const PRIORITE = ['voyante', 'sorciere', 'chasseur', 'cupidon', 'salvateur', 'petite-fille', 'renard', 'ancien', 'idiot', 'corbeau', 'bouc-emissaire', 'soeur'];

  function composition(n, packs) {
    packs = packs || { base: true, plus: true, speciaux: true };
    const ok = r => packs[ROLES[r].pack];
    const c = {};
    const add = (r, k) => { c[r] = (c[r] || 0) + (k || 1); };
    let loups = n <= 6 ? 1 : n <= 9 ? 2 : 3;
    // loups spéciaux
    if (packs.speciaux) {
      if (n >= 10) { add('loup-blanc'); loups--; }
      if (n >= 9) { add('infect'); loups--; }
      else if (n >= 7) { add('grand-mechant-loup'); loups--; }
    }
    if (loups > 0) add('loup-garou', loups);
    const nbLoups = Object.values(c).reduce((a, b) => a + b, 0);
    let villageois = n <= 6 ? 1 : n <= 8 ? 1 : 2;
    let reste = n - nbLoups - villageois;
    for (const r of PRIORITE) {
      if (reste <= 0) break;
      if (!ok(r)) continue;
      if (r === 'soeur') { if (reste >= 2) { add('soeur', 2); reste -= 2; } continue; }
      add(r); reste--;
    }
    villageois += Math.max(0, reste);
    add('villageois', villageois);
    return c;
  }

  function totalComp(c) { return Object.values(c).reduce((a, b) => a + (b || 0), 0); }

  const api = { ROLES, PACKS, LOUPS, PRIORITE, composition, totalComp };
  root.LG_ROLES = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
