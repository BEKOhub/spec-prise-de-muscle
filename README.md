# Prise de muscle, 5 semaines

Appli web personnelle, pour téléphone et iPad (plein écran, à la verticale comme à l'horizontale) : séances, repas, poids et conseils, du dimanche 27 décembre 2026 au samedi 30 janvier 2027.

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
- le suivi dans un fichier de l'appli (`Application Support/Suivi`), compris dans la sauvegarde de l'iPhone, au lieu du `localStorage` ;
- l'export par la feuille de partage d'iOS.

Le suivi ne passe pas tout seul du site à l'appli : l'exporter depuis le site, puis l'importer dans l'appli.

**Avec TestFlight, sans Mac.** GitHub construit l'appli et l'envoie à Apple. À préparer une fois :

1. [developer.apple.com](https://developer.apple.com/account/resources/identifiers/list) → **Identifiers → + → App IDs → App** : Bundle ID explicite `io.github.bekohub.muscle`. Aucune option à cocher.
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

Pour chaque envoi : **Actions → Appli iOS → Run workflow**. Quelques minutes plus tard, l'appli apparaît dans App Store Connect → **TestFlight**. La première fois, y créer un groupe de test interne et s'y ajouter, puis installer l'appli TestFlight sur l'iPhone. Une version TestFlight marche 90 jours.

**Avec un Mac.** Ouvrir `ios/Muscle.xcodeproj` dans Xcode, choisir son équipe dans **Signing & Capabilities**, brancher l'iPhone, puis Run.

## Essayer sur un ordinateur

```
python3 -m http.server     # puis http://localhost:8000
node --test                # tests des règles, des données et du mode hors ligne
```

Ouvrir `index.html` directement ne marche pas : il faut passer par un serveur.

## Mouvements en 3D

Chaque exercice et chaque remplacement a son animation : en séance (toucher l'image pour l'agrandir) et dans la liste des séances (**Voir**). Les muscles principaux sont en bleu foncé, ceux qui aident en bleu clair.

- Les 42 mouvements sont dans `data/moves.js`, le squelette dans `js/pose.js`, le mannequin et la vue dans `js/figure.js`.
- Le moteur 3D est [three.js](https://threejs.org) 0.180.0 (licence MIT), copié tel quel dans `vendor/` : rien n'est chargé depuis un autre site, et tout marche hors ligne.
- Sans 3D sur l'appareil, l'appli marche normalement et les boutons « Voir » disparaissent.

Les animations montrent le geste général. Pour les réglages d'une machine ou un doute sur la technique, demander à un coach de la salle.

## Utiliser deux appareils

Chaque appareil a ses propres données. Pour les réunir : **Progrès → Réglages → Exporter** sur le premier, envoyer le fichier au second, puis **Importer → Fusionner**. Refaire dans l'autre sens pour que les deux soient identiques.

- Séances, repas, cases, pesées, mensurations et ajustements de calories des deux côtés sont gardés.
- La même séance notée des deux côtés : l'appli garde celle qui a le plus de séries.
- Deux valeurs différentes pour la même chose (poids du même jour, par exemple) : l'appli les montre et demande laquelle garder.
- Une case cochée d'un côté reste cochée. Une case décochée après une fusion peut donc revenir si l'autre appareil l'a encore.
- La liste de courses n'est pas fusionnée.

« Tout remplacer » sert à restaurer une sauvegarde.

## Vie privée

Poids, mesures et séances restent dans le téléphone (`localStorage`). Effacer les données du navigateur efface le suivi : exporter chaque semaine (Progrès → Réglages). Ne jamais mettre un export dans ce dépôt ; `*-export.json` est dans le `.gitignore`.

## Où sont les choses

| Fichier | Rôle |
|---|---|
| `SPEC-prise-de-muscle.md` | La spec d'origine |
| `data/program.js` | Exercices, séries, repos, remplacements, semaines |
| `data/nutrition.js` | Repas, cibles, échanges, courses |
| `js/rules.js` | Règles de conseil, fonctions pures |
| `js/store.js` | Enregistrement, export, import |
| `js/chart.js` | Courbe du poids en SVG |
| `js/app.js` | Navigation et écrans |
| `data/moves.js` | Mouvements 3D des exercices |
| `js/pose.js` | Squelette et rythme des mouvements, fonctions pures |
| `js/figure.js` | Mannequin 3D et affichage |
| `vendor/` | three.js, copié sans changement |

## Programme

Push A, Pull A, Legs, Push B, Pull B, puis 2 jours de repos. Les semaines partent du jour de début (`DEFAULT_START`, ou la date choisie dans Réglages) : avec un départ le dimanche, les séances vont du dimanche au jeudi et le bilan tombe le samedi. Tout est dans `data/program.js`. Ce découpage remplace les 4 séances Haut / Bas de la section 2 de la spec, qui est gardée telle quelle.

- 88 séries par semaine (87 avant), dont 21 le jour des jambes. Le soulevé de terre roumain est dans Pull B : l'arrière des cuisses travaille donc deux fois.
- Score des séances : vert à 5, orange à 3 ou 4, rouge de 0 à 2.
- Une séance notée avec l'ancien programme reste dans l'historique.

## Choix faits quand la spec laissait un doute

- **Comparer deux séances** : sur le même nombre de séries. Sinon, passer de 3 à 4 séries (semaine 1 → 2, ou une séance arrêtée une série plus tôt) compterait comme un progrès.
- **« Aucun progrès sur 3 séances »** : les 3 dernières séances de l'exercice, sans hausse de charge ni de reps de l'une à l'autre. Une baisse de charge conseillée par l'appli ne compte pas comme un échec.
- **« Augmente la charge »** : seulement si toutes les séries prévues ont été faites.
- **Repas suivis** : même définition que « protéines OK » (4 repas sur 5, dont midi et soir).
- **Trop vite deux semaines de suite** : l'écart semaine 1 → 2 ne compte pas, à cause de l'eau. Le premier -150 kcal possible arrive donc au bilan de la semaine 4.
- **Bilan** : il porte sur la semaine en cours le dernier jour de la semaine, et sur la semaine précédente les autres jours.
- **Macros de 40 g d'avoine** : 5 g de protéines, 24 g de glucides, 3 g de lipides (la spec ne donne que les 150 kcal).
- **Champs ajoutés aux données** : `adjustments` (un seul changement par semaine), `active` (reprise de séance), `shopping` (courses cochées), `profile.health` et `profile.confirmed`.
