/* Hurlune — textes du narrateur (voix off et script du meneur humain). */
(function (root) {
  'use strict';
  const NARR = {
    intro: 'Bienvenue à Hurlune. Cette nuit, des loups-garous se cachent parmi vous, sous des visages amis. Découvrez votre rôle sur votre téléphone… et ne le montrez à personne.',
    nuit: 'La nuit tombe sur le village. Gardez votre écran pour vous… et faites silence.',
    cupidon: 'L’archer se réveille. D’une flèche, il lie deux âmes qui tomberont éperdument amoureuses.',
    amoureux: 'Les amoureux découvrent leur âme sœur. Si l’un meurt, l’autre le suivra dans la tombe.',
    soeurs: 'Les jumelles se reconnaissent, en silence.',
    voyante: 'La médium se réveille. Elle peut percer le secret d’un joueur.',
    renard: 'La pisteuse se réveille, et flaire les environs.',
    salvateur: 'Le gardien se réveille. Qui protégera-t-il cette nuit ?',
    loups: 'Les loups-garous se réveillent. Ils se reconnaissent… et choisissent leur victime.',
    infect: 'Le loup maudit peut, une seule fois, transmettre sa malédiction à sa proie.',
    gml: 'Le loup affamé n’est pas rassasié. Il peut dévorer une seconde victime.',
    'loup-blanc': 'Le loup des neiges se réveille. Cette nuit, il peut trahir la meute.',
    sorciere: 'L’apothicaire se réveille. Elle découvre la victime de la nuit… et prépare ses fioles.',
    corbeau: 'Le délateur se réveille. Il dénonce un suspect, qui partira avec deux voix contre lui.',
    aube: 'Le jour se lève sur le village.',
    aube_rien: 'Miracle : personne n’est mort cette nuit.',
    aube_morts: 'Cette nuit, le village pleure ses morts.',
    maire: 'Avant toute chose, le village doit élire son maire. Sa voix comptera double.',
    debat: 'Le débat est ouvert. Accusez, défendez-vous, mentez s’il le faut… le temps presse.',
    debat_fin: 'Plus que trente secondes.',
    vote: 'L’heure du vote a sonné. Chacun désigne, sur son téléphone, qui doit quitter le village.',
    verdict: 'Le village a tranché.',
    egalite: 'Égalité. Le village n’arrive pas à se décider.',
    bouc: 'Le village ne sait pas trancher… c’est le chevrier qui paie.',
    idiot: 'C’est le fou du village ! On le gracie… mais il ne votera plus.',
    paroles: 'Avant de partir, quelques dernières paroles.',
    chasseur: 'Le braconnier, dans un dernier souffle, emporte quelqu’un avec lui.',
    chagrin: 'Brisé de chagrin, l’amoureux survivant rejoint l’être aimé dans la mort.',
    successeur: 'Avant de mourir, le maire désigne son successeur.',
    v_village: 'Le soleil se lève sur un village enfin libéré. Les villageois ont gagné !',
    v_loups: 'La lune rougit sur un village désert. Les loups-garous ont gagné.',
    v_amoureux: 'Contre le monde entier, les amoureux ont gagné.',
    'v_loup-blanc': 'Seul sous la lune, le loup des neiges a gagné.',
    v_personne: 'Plus personne… La nuit a tout emporté.',
    recap: 'Revivons cette partie, nuit après nuit.'
  };
  // durée (s) de chaque réplique enregistrée, pour laisser la voix finir
  root.LG_NARR_DUR = {"amoureux": 9.76, "aube": 3.78, "aube_morts": 4.05, "aube_rien": 5.01, "bouc": 5.62, "chagrin": 8.44, "chasseur": 6.22, "corbeau": 9.67, "cupidon": 9.98, "debat": 8.97, "debat_fin": 2.2, "egalite": 5.41, "gml": 8.2, "idiot": 6.35, "infect": 7.71, "intro": 15.28, "loup-blanc": 7.37, "loups": 8.92, "maire": 8.79, "nuit": 6.83, "paroles": 4.4, "recap": 5.17, "renard": 4.39, "salvateur": 5.07, "soeurs": 4.05, "sorciere": 8.86, "successeur": 6.39, "v_amoureux": 4.48, "v_loup-blanc": 5.43, "v_loups": 7.27, "v_personne": 4.23, "v_village": 8.14, "verdict": 2.81, "vote": 11.01, "voyante": 7.31};
  root.LG_NARR = NARR;
  if (typeof module !== 'undefined' && module.exports) module.exports = NARR;
})(typeof window !== 'undefined' ? window : globalThis);
