# Loup-garou — grand écran et téléphones

Le jeu du loup-garou pour 5 à 10 joueurs réunis dans la même pièce : la télé met en scène et raconte la partie, chacun joue avec son téléphone.

## Lancer une partie
1. Sur l’ordinateur branché à la télé, ouvrez **https://redalittle.github.io/loup-garou/** dans Chrome, puis « Plein écran ».
2. Chaque joueur scanne le QR code, entre son prénom et prend un selfie.
3. « Réglages » : meneur automatique (la télé raconte avec la voix off) ou meneur humain (il rejoint avec son téléphone via « Je suis le meneur »), packs de rôles, durées, options.
4. « Lancer la partie » (ou le bouton du premier joueur sur son téléphone).

Raccourcis clavier de la télé : **P** pause / reprise, **S** passer l’étape, **+** ajouter 30 secondes.
Si la page de la télé est rechargée, la partie reprend où elle en était.

## Rôles
- **Base** : loup-garou, villageois, voyante, sorcière, chasseur, Cupidon, petite fille
- **Classiques +** : salvateur, ancien, idiot du village, bouc émissaire, corbeau, renard, deux sœurs
- **Loups spéciaux** : infect père des loups, grand méchant loup, loup blanc

Bonus : chat secret des loups, accusations en direct, élection du maire, fantômes qui parient sur le camp gagnant, récapitulatif animé de la partie.

## Technique
Pages statiques (aucun serveur). La télé fait autorité ; les téléphones lui parlent via un relais MQTT public (EMQX, puis HiveMQ ou Mosquitto en secours).
Tout est chiffré de bout en bout : clé de salle transmise par le QR code, et une clé propre à chaque téléphone (ECDH P-256 → AES-GCM), si bien que personne ne peut lire le rôle d’un autre joueur, même en écoutant le relais.
