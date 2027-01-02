# Prise de muscle, 5 semaines

Appli web personnelle, pour téléphone et iPad (plein écran, à la verticale comme à l'horizontale) : séances, repas, poids et conseils, sur 5 semaines (au départ, du dimanche 27 décembre 2026 au samedi 30 janvier 2027).

HTML, CSS et JavaScript simples. Aucune étape de build, aucun serveur. Une seule bibliothèque, three.js pour la 3D, déjà copiée dans le dépôt.

## Mettre en ligne (GitHub Pages)

1. Rendre le dépôt public (**Settings → General → Change visibility**) : avec un compte GitHub gratuit, Pages ne marche pas sur un dépôt privé.
2. **Settings → Pages → Deploy from a branch**, puis `main` et `/ (root)`, et enregistrer.
3. Attendre quelques minutes, puis ouvrir `https://<utilisateur>.github.io/spec-prise-de-muscle/` sur le téléphone.
4. Installer l'appli : dans Safari, **Partager → Sur l'écran d'accueil → Ajouter**, puis **toujours l'ouvrir par son icône**. Sur iPhone, l'icône et Safari n'ont pas les mêmes données : si des choses sont déjà notées dans Safari, les exporter avant, puis les importer dans l'appli installée. Ces étapes sont aussi dans l'écran Aujourd'hui, quand l'appli est ouverte dans Safari.

## Mettre à jour

À chaque changement, modifier `VERSION` en haut de `sw.js` (`"v1"` → `"v2"`…). Sur le téléphone, la nouvelle version apparaît à la deuxième ouverture. Les données sont gardées.

## Appli iOS

Le dossier `ios/` contient une vraie appli pour iPhone et iPad (iOS 17 ou plus). Elle embarque les mêmes fichiers que le site, copiés à la construction, et ajoute :

- l'alerte de fin de repos, même quand l'iPhone est verrouillé ;
- l'écran qui reste allumé pendant une séance (10 min au plus sans y toucher) ;
- le suivi dans un fichier de l'appli (`Application Support/Suivi`), compris dans la sauvegarde de l'iPhone, au lieu du `localStorage` ;
- l'export par la feuille de partage d'iOS ;
- le même suivi sur tous les appareils du même compte Apple, par iCloud (voir plus bas).

Le suivi ne passe pas tout seul du site à l'appli : l'exporter depuis le site, puis l'importer dans l'appli.

**Avec TestFlight, sans Mac.** GitHub construit l'appli et l'envoie à Apple. À préparer une fois :

1. [developer.apple.com](https://developer.apple.com/account/resources/identifiers/list) → **Identifiers → + → App IDs → App** : Bundle ID explicite `io.github.bekohub.muscle`, case **iCloud** cochée. Aucun conteneur à créer : l'appli n'utilise que le petit stockage clé-valeur. Si l'App ID existe déjà, l'ouvrir, cocher **iCloud**, puis **Save** et **Confirm**.
2. [App Store Connect](https://appstoreconnect.apple.com/apps) → **Apps → + → New App** : iOS, langue française, ce Bundle ID, un nom encore libre, et un SKU au choix.
3. App Store Connect → **Users and Access → Integrations → App Store Connect API → Team Keys** : créer une clé avec le rôle **Admin** (nécessaire pour la signature) et télécharger le fichier `.p8`, proposé une seule fois.
4. Sur GitHub, **Settings → Secrets and variables → Actions → New repository secret**, quatre fois :

| Secret | Valeur |
|---|---|
| `APPLE_TEAM_ID` | Team ID (developer.apple.com → Membership details) |
| `ASC_KEY_ID` | Key ID de la clé |
| `ASC_ISSUER_ID` | Issuer ID, au-dessus de la liste des clés |
| `ASC_KEY_P8` | tout le contenu du fichier `.p8` |

Ne jamais mettre le fichier `.p8` dans le dépôt : il est public.

Pour chaque envoi : **Actions → Appli iOS → Run workflow**. Quelques minutes plus tard, l'appli apparaît dans App Store Connect → **TestFlight**. La première fois, y créer un groupe de test interne et s'y ajouter, puis installer l'appli TestFlight sur l'iPhone. Une version TestFlight marche 90 jours. Si iCloud n'est pas coché dans l'App ID, l'envoi s'arrête avec un message, avant d'arriver chez Apple.

**Avec un Mac.** Ouvrir `ios/Muscle.xcodeproj` dans Xcode, choisir son équipe dans **Signing & Capabilities**, brancher l'iPhone, puis Run.

## Essayer sur un ordinateur

```
python3 -m http.server     # puis http://localhost:8000
node --test                # tests des règles, des données et du mode hors ligne
```

Ouvrir `index.html` directement ne marche pas : il faut passer par un serveur.

## Mouvements en 3D

Chaque exercice et chaque remplacement a son animation : en séance (toucher l'image pour l'agrandir) et dans la liste des séances (**Voir**). Les muscles principaux sont en bleu foncé, ceux qui aident en bleu clair.

- Les 48 mouvements sont dans `data/moves.js`, le squelette dans `js/pose.js`, le mannequin et la vue dans `js/figure.js`.
- Le moteur 3D est [three.js](https://threejs.org) 0.180.0 (licence MIT), copié tel quel dans `vendor/` : rien n'est chargé depuis un autre site, et tout marche hors ligne.
- Sans 3D sur l'appareil, l'appli marche normalement et les boutons « Voir » disparaissent.

Les animations montrent le geste général. Pour les réglages d'une machine ou un doute sur la technique, demander à un coach de la salle.

## Première ouverture

Tant que rien n'est noté et que le profil n'est pas confirmé, l'écran « Bienvenue » demande **Tu commences quand ?**, avec « Aujourd'hui » déjà choisi : une nouvelle personne commence toujours en semaine 1. Au premier geste noté ou au profil confirmé, la date ne bouge plus. Elle se change ensuite dans **Réglages → Date de début**. Un suivi déjà commencé garde sa date.

## Taille du texte

- Sur iPhone et iPad, dans l'appli comme sur le site, le texte suit la taille choisie dans iOS (**Réglages → Luminosité et affichage → Taille du texte**), jusqu'au double, même si elle change pendant que l'appli est ouverte.
- Il ne descend jamais sous la taille normale, pour garder des boutons faciles à toucher.
- La mise en page dépend de la place qui reste : `fitLayout` dans `js/app.js` pose les classes `large`, `etroit`, `serre`, `court` et `tres-court`, utilisées dans `style.css`.

## Rattraper un oubli

- **Aujourd'hui → ‹ Hier** : repas, compléments, sommeil et poids d'un jour passé, jusqu'au début du programme. Le lendemain des 5 semaines, le dernier jour reste ouvert.
- **Corriger** une séance finie : dans le bilan affiché après la séance, dans le jour passé, ou dans **Séances** pour la semaine en cours. On peut changer une charge ou des reps, ajouter ou retirer une série, ajouter un exercice oublié, ou supprimer la séance.
- Les scores, les moyennes et les conseils se recalculent tout seuls.
- Le bilan de séance compare chaque exercice à la fois d'avant. « Record » : charge jamais atteinte sur cet exercice.

## Utiliser deux appareils

**Avec l'appli iOS**, sur les deux et avec le même compte Apple : le suivi est le même partout, par iCloud, sans rien faire. Ça se coupe dans **Progrès → Réglages → Synchroniser avec iCloud**.

- Le suivi est découpé en petits éléments (un poids, un repas, un exercice d'une séance). Pour chacun, le changement le plus récent gagne : deux appareils modifiés en même temps, même sans réseau, ne s'écrasent pas.
- À la première rencontre de deux appareils, rien de noté ne se perd ; le profil et la date de début viennent de celui qui a le plus de choses notées.
- La séance en cours se voit sur les deux, mais le chrono, l'alerte de repos et l'exercice affiché restent sur l'appareil qui fait la séance.
- Une erreur se synchronise aussi, et **Tout effacer** vaut pour tous les appareils reliés : un export de temps en temps reste utile.
- Si le compte iCloud change, la synchronisation s'arrête au lieu de mélanger deux suivis.

**Avec le site web**, chaque appareil a ses propres données. Pour les réunir : **Progrès → Réglages → Exporter** sur le premier, envoyer le fichier au second, puis **Importer → Fusionner**. Refaire dans l'autre sens pour que les deux soient identiques.

- Séances, repas, cases, pesées, mensurations et ajustements de calories des deux côtés sont gardés.
- La même séance notée des deux côtés : l'appli garde celle qui a le plus de séries.
- Deux valeurs différentes pour la même chose (poids du même jour ou réglage, par exemple) : l'appli les montre et demande laquelle garder.
- Une case cochée d'un côté reste cochée. Une case décochée après une fusion peut donc revenir si l'autre appareil l'a encore.
- La liste de courses n'est pas fusionnée.

« Tout remplacer » sert à restaurer une sauvegarde.

## Vie privée

Site web : poids, mesures et séances restent dans le navigateur (`localStorage`). Effacer ses données efface le suivi : exporter chaque semaine (Progrès → Réglages).

Appli iOS : le suivi est sur l'appareil et, sauf si c'est coupé dans Réglages, dans l'espace iCloud de la personne. Il ne passe par aucun autre serveur, et jamais par ce dépôt.

Ne jamais mettre un export dans ce dépôt ; `*-export.json` est dans le `.gitignore`.

## Où sont les choses

| Fichier | Rôle |
|---|---|
| `SPEC-prise-de-muscle.md` | La spec d'origine |
| `data/program.js` | Exercices, programmes, priorités, semaines |
| `data/nutrition.js` | Aliments, menu, courses, compléments |
| `docs/AUDIT-UX-UI.md` | Audit UX / UI : points forts, problèmes, plan |
| `js/rules.js` | Règles de conseil, fonctions pures |
| `js/store.js` | Enregistrement, export, import |
| `js/sync.js` | Synchronisation iCloud : découpage du suivi et réunion des changements, fonctions pures |
| `js/chart.js` | Courbe du poids en SVG |
| `js/app.js` | Navigation et écrans |
| `data/moves.js` | Mouvements 3D des exercices |
| `js/pose.js` | Squelette et rythme des mouvements, fonctions pures |
| `js/figure.js` | Mannequin 3D et affichage |
| `vendor/` | three.js, copié sans changement |

## Programme

Les jours d'entraînement choisis dans **Réglages → Mon entraînement** donnent le programme (`PROGRAMS` dans `data/program.js`) :

| Jours | Programme |
|---|---|
| 6 (prévu, repos le lundi) | Push / Pull × 3, jambes comprises |
| 5 | Push / Pull / Legs / Push / Pull |
| 4 | Push / Pull × 2, jambes comprises |
| 3 | Corps entier × 3 |

- À 6 jours : 6 exercices en push, 7 en pull, 1 h à 1 h 15 par séance. L'avant des cuisses et les mollets sont en push, l'arrière des cuisses, les fessiers et les avant-bras en pull. Chaque muscle travaille 2 à 3 fois par semaine, les épaules à chaque séance.
- Les semaines partent du jour de début : avec un départ le dimanche, le bilan tombe le samedi. Les semaines 1 à 5 évoluent comme dans la section 2.6 de la spec.
- Dos : un tirage vertical en Pull A et B, un pull-over à la poulie en Pull C, et un rowing à chaque pull.
- Avant-bras : un exercice à chaque pull, toujours en dernier, pour garder une bonne prise pendant les tirages.
- **Muscle prioritaire** (épaules au départ) : 1 série de plus sur les exercices de ce muscle. **Rythme léger** : 1 série de moins partout, jamais sous 2.
- Remplacer un exercice pour de bon : **Séances → Voir → Voir le remplacement → Toujours faire**.
- Score des séances : vert si toutes sont faites, orange à partir de 60 %, rouge en dessous.
- Après les 5 semaines, le bilan final propose de repartir pour 5 semaines, au même rythme ou en plus léger.
- Une séance notée avec un ancien programme reste dans l'historique. `push-a`, `pull-a`, `push-b` et `pull-b` gardent le même identifiant d'un programme à l'autre : une séance déjà faite compte dans la semaine en cours.

Ce découpage remplace les 4 séances Haut / Bas de la section 2 de la spec, qui est gardée telle quelle.

## Repas

3 repas et un shake le soir, au lieu des 5 repas de la section 3 de la spec : environ 2 940 kcal et 181 g de protéines pour 72 kg et 6 séances. Tout est dans `data/nutrition.js`.

- Les macros se calculent à partir des aliments (`FOODS`, valeurs moyennes pour 100 g) et des quantités.
- Les portions conseillées suivent le profil : dépense estimée (Mifflin-St Jeor × 1,5 à 1,6 selon le nombre de séances) + 280 kcal. Le riz rattrape les arrondis.
- Le deuxième repas copie le déjeuner : on cuisine une fois pour deux boîtes. Tant que les deux sont identiques, sa liste est repliée (**Voir ou modifier**). **Modifier** change les aliments et les quantités ; les courses suivent.
- L'ajustement du bilan de poids (150 kcal) se fait sur l'avoine du shake.
- Compléments : l'appli rappelle ceux qui sont cochés dans **Repas → Compléments**, avec le repas qui convient.

## Choix faits quand la spec laissait un doute

- **Comparer deux séances** : sur le même nombre de séries. Sinon, passer de 3 à 4 séries (semaine 1 → 2, ou une séance arrêtée une série plus tôt) compterait comme un progrès.
- **« Aucun progrès sur 3 séances »** : les 3 dernières séances de l'exercice, sans hausse de charge ni de reps de l'une à l'autre. Une baisse de charge conseillée par l'appli ne compte pas comme un échec.
- **« Augmente la charge »** : seulement si toutes les séries prévues ont été faites.
- **Repas suivis** : même définition que « protéines OK » (3 repas sur 4, le shake compris).
- **Trop vite deux semaines de suite** : l'écart semaine 1 → 2 ne compte pas, à cause de l'eau. Le premier -150 kcal possible arrive donc au bilan de la semaine 4.
- **Bilan** : il porte sur la semaine en cours le dernier jour de la semaine, et sur la semaine précédente les autres jours.
- **Champs ajoutés aux données** : `adjustments` (un seul changement par semaine), `active` (reprise de séance), `shopping` (courses cochées), `plan` (jours, priorité, rythme, remplacements, compléments, menu modifié), `morningPills` et `noonPills` par jour, `profile.sex`, `profile.health` et `profile.confirmed`.
