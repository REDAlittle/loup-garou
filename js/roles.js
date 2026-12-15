/* Loup-garou — définition des rôles, des packs et des compositions. */
(function (root) {
  'use strict';

  // camp : village | loups | solo
  const ROLES = {
    'loup-garou': {
      nom: 'Loup-garou', pack: 'base', camp: 'loups', img: 'loup-garou',
      court: 'Chaque nuit, dévore un villageois avec ta meute.',
      desc: 'Chaque nuit, avec ta meute, choisis un villageois à dévorer. Le jour, fais-toi passer pour un innocent.'
    },
    'villageois': {
      nom: 'Villageois', pack: 'base', camp: 'village', img: 'villageois',
      court: 'Aucun pouvoir, sauf ton flair et ta voix.',
      desc: 'Tu n’as aucun pouvoir, seulement ton instinct. Le jour, démasque les loups et vote pour les éliminer.'
    },
    'voyante': {
      nom: 'Voyante', pack: 'base', camp: 'village', img: 'voyante',
      court: 'Chaque nuit, découvre le rôle d’un joueur.',
      desc: 'Chaque nuit, découvre le véritable rôle d’un joueur. Guide le village… sans te faire repérer par les loups.'
    },
    'sorciere': {
      nom: 'Sorcière', pack: 'base', camp: 'village', img: 'sorciere',
      court: 'Une potion de vie, une potion de mort.',
      desc: 'Tu possèdes deux potions, utilisables une seule fois chacune : la potion de vie sauve la victime des loups, la potion de mort élimine le joueur de ton choix.'
    },
    'chasseur': {
      nom: 'Chasseur', pack: 'base', camp: 'village', img: 'chasseur',
      court: 'En mourant, tu emportes quelqu’un avec toi.',
      desc: 'Si tu meurs, de nuit comme de jour, tu tires une dernière balle : le joueur de ton choix meurt avec toi.'
    },
    'cupidon': {
      nom: 'Cupidon', pack: 'base', camp: 'village', img: 'cupidon',
      court: 'La première nuit, rends deux joueurs amoureux.',
      desc: 'La première nuit, désigne deux joueurs (toi compris si tu veux) qui tombent amoureux. Si l’un meurt, l’autre meurt de chagrin. Un loup et un villageois amoureux gagnent ensemble s’ils restent seuls.'
    },
    'petite-fille': {
      nom: 'Petite fille', pack: 'base', camp: 'village', img: 'petite-fille',
      court: 'La nuit, espionne les loups… à tes risques.',
      desc: 'Pendant que les loups délibèrent, tu peux espionner leurs messages, sans voir qui les écrit. Mais à chaque fois, tu as une chance sur cinq de te faire repérer.'
    },
    'salvateur': {
      nom: 'Salvateur', pack: 'plus', camp: 'village', img: 'salvateur',
      court: 'Chaque nuit, protège un joueur des loups.',
      desc: 'Chaque nuit, protège un joueur (toi compris) de l’attaque des loups. Tu ne peux pas protéger la même personne deux nuits de suite.'
    },
    'ancien': {
      nom: 'Ancien', pack: 'plus', camp: 'village', img: 'ancien',
      court: 'Tu survis à la première attaque des loups.',
      desc: 'Tu résistes à la première attaque des loups. Mais si le village t’élimine, tous les villageois perdent leurs pouvoirs.'
    },
    'idiot': {
      nom: 'Idiot du village', pack: 'plus', camp: 'village', img: 'idiot',
      court: 'Si le village vote contre toi, tu es épargné.',
      desc: 'Si le village vote contre toi, ta carte est révélée et on t’épargne : tu restes en jeu, mais tu ne votes plus.'
    },
    'bouc-emissaire': {
      nom: 'Bouc émissaire', pack: 'plus', camp: 'village', img: 'bouc-emissaire',
      court: 'En cas d’égalité au vote, c’est toi qui meurs.',
      desc: 'En cas d’égalité au vote du village, c’est toi qui es éliminé à la place des autres.'
    },
    'corbeau': {
      nom: 'Corbeau', pack: 'plus', camp: 'village', img: 'corbeau',
      court: 'Chaque nuit, ajoute deux voix contre un suspect.',
      desc: 'Chaque nuit, désigne un suspect : au vote du lendemain, il partira avec deux voix contre lui.'
    },
    'renard': {
      nom: 'Renard', pack: 'plus', camp: 'village', img: 'renard',
      court: 'Chaque nuit, flaire un groupe de trois joueurs.',
      desc: 'Chaque nuit, désigne un joueur : tu apprends si lui ou l’un de ses deux voisins sur le cercle de l’écran est un loup. Si aucun ne l’est, tu perds ton flair.'
    },
    'soeur': {
      nom: 'Sœur', pack: 'plus', camp: 'village', img: 'deux-soeurs', nomCarte: 'Deux sœurs',
      court: 'Tu connais ta sœur et tu peux lui parler la nuit.',
      desc: 'Vous êtes deux sœurs : vous vous connaissez et pouvez vous chuchoter des messages chaque nuit. Faites-vous confiance.'
    },
    'infect': {
      nom: 'Infect père des loups', pack: 'speciaux', camp: 'loups', img: 'infect',
      court: 'Une fois, transforme la victime en loup.',
      desc: 'Tu chasses avec la meute. Une seule fois dans la partie, au lieu de tuer la victime, tu peux l’infecter : elle devient secrètement un loup-garou.'
    },
    'grand-mechant-loup': {
      nom: 'Grand méchant loup', pack: 'speciaux', camp: 'loups', img: 'grand-mechant-loup',
      court: 'Tant qu’aucun loup n’est mort, tu dévores une 2ᵉ victime.',
      desc: 'Tu chasses avec la meute. Tant qu’aucun loup n’est mort, tu dévores seul une seconde victime chaque nuit.'
    },
    'loup-blanc': {
      nom: 'Loup blanc', pack: 'speciaux', camp: 'solo', img: 'loup-blanc',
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
