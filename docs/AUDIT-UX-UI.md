# Audit UX / UI de HMuscle

31 décembre 2026, version 1.1. Audit fait sur les vrais écrans de l'appli (téléphone et iPad, clair et sombre) avec des données d'exemple.

> **Suivi :** les 17 points, en 4 lots, sont faits dans la version 1.2. Sur un téléphone de 390 × 785, Progrès passe de 5 à 2,9 écrans et le menu de 3,1 à 2,8. Seul écart : Progrès montre 6 exercices au lieu de 5, pour remplir 2 ou 3 colonnes sur iPad. Deux défauts trouvés en route sont corrigés aussi : une charge à 3 chiffres dépassait de la case de sa série, et les boutons des jours faisaient 42 px de large sur un iPad vertical. Le reste du document décrit la version 1.1.

## Verdict

**La séance, le cœur de l'appli, est très réussie. Les points faibles sont autour : commencer, corriger, retrouver.**

- **À garder tel quel :** l'écran de séance. Une séance de 18 séries se note en 25 touches si les charges et les reps proposées conviennent.
- **À corriger d'abord :** 5 problèmes qui faussent le suivi ou gênent à la salle (n° 1 à 5).
- **Le plus gros frein si tu partages l'appli :** une personne qui l'installe le 10 janvier commence directement en semaine 3, sans la semaine 1 plus légère.

![Aujourd'hui, une série validée, puis le conseil après la dernière série](audit/telephone.png)

## Ce qui marche

| Point | Constat |
|---|---|
| Action principale | « Commencer la séance » est visible sans défiler, même sur un petit iPhone (375 × 667) |
| Saisie à la salle | Charge et reps déjà remplies, gros boutons, une seule action principale à la fois |
| Zones à toucher | 679 mesurées sur 31 vues : toutes font au moins 44 × 44 px |
| Lisibilité | Contraste du texte d'au moins 4,5 en clair ; un seul texte en dessous en sombre (n° 14) |
| Conseil après l'exercice | Une phrase claire : « Garde cette charge, vise 1 rep de plus. » |
| Couleurs | Un bleu pour agir, le vert et le rouge réservés aux résultats, toujours avec une icône ou un mot |
| iPad | Vraie mise en page à deux colonnes, pas un téléphone agrandi |

## Les problèmes, par priorité

![Une nouvelle personne en semaine 3, « Adapter » qui ramène à Progrès, le texte agrandi qui touche le bord](audit/problemes.png)

### Priorité haute

**1. Une nouvelle personne commence au milieu du programme**
- **Constat :** la date de début est fixée au 27 décembre. Installée le 10 janvier, l'appli affiche « Semaine 3 / 5 » ; le 5 février, elle affiche « Bilan final ». La carte « Vérifie ton profil » ne demande pas la date.
- **Effet :** la personne saute la semaine 1, plus légère, ou croit que l'appli est finie.
- **Solution :** demander « Tu commences quand ? » au premier lancement, avec « aujourd'hui » déjà choisi.

**2. On ne peut pas rattraper un oubli**
- **Constat :** repas, compléments, sommeil et poids se notent seulement pour aujourd'hui. Une série se corrige pendant la séance, plus après « Terminer la séance ».
- **Effet :** un shake bu à 23 h 30 et noté après minuit compte pour le mauvais jour. Une faute de frappe sur une charge reste dans l'historique.
- **Solution :** des flèches « ‹ Hier » dans Aujourd'hui et un bouton « Corriger » sur les séances faites.

**3. Le poids du matin est tout en bas**
- **Constat :** le champ commence à 1 336 px, pour une zone visible de 781 px. C'est pourtant le premier geste de la journée.
- **Effet :** on l'oublie, or l'appli a besoin de 3 pesées par semaine pour dire si tu manges assez.
- **Solution :** le remonter juste sous l'affiche bleue tant qu'il n'est pas noté, puis le réduire à une ligne.

**4. Machine prise : changer d'exercice est long**
- **Constat :** on passe d'un exercice à l'autre avec « Suivant » seulement. Aller du 1er au 5e demande 4 touches, et la barre de progression en haut ne se touche pas.
- **Effet :** à une heure chargée, on perd le fil ou on saute l'exercice.
- **Solution :** toucher la barre ouvre la liste des 6 exercices, avec ce qui est fait et ce qui reste.

**5. L'iPhone peut se verrouiller pendant la séance**
- **Constat :** rien dans l'appli ne garde l'écran allumé. L'alerte de fin de repos est prévue même verrouillé, mais il faut ensuite déverrouiller pour noter.
- **Effet :** selon le réglage de l'iPhone, un déverrouillage à presque chaque série.
- **Solution :** garder l'écran allumé pendant une séance en cours, et seulement là.

### Priorité moyenne

| N° | Où | Constat | Solution |
|---|---|---|---|
| 6 | Tous les écrans | L'appli iPhone ignore la taille de texte choisie dans iOS. À 150 %, 4 vues débordent (de 12 à 46 px) ; à 200 %, les 7 vues testées débordent | Suivre le réglage iOS et passer les lignes serrées sur une colonne |
| 7 | Séances → Adapter | L'onglet actif devient Progrès et le bouton retour dit « ‹ Progrès » : on ne revient pas d'où on vient | Revenir à Séances |
| 8 | Progrès | 4,3 écrans de haut : 27 exercices à la suite, les mensurations tout en bas | Montrer les 5 derniers et « Voir tout » ; remonter les mensurations |
| 9 | Fin de séance | Seulement « Pull A : fait ✓ ». Le moment le plus motivant passe inaperçu | Un petit bilan : charges en hausse, records, prochaine séance |
| 10 | Repos | Un seul choix : « Passer » | Ajouter « + 30 s » |
| 11 | Repas → Menu | 2,8 écrans. Le deuxième repas répète la même liste que le déjeuner | Écrire « Même boîte qu'à midi » et replier la liste |
| 12 | Aujourd'hui, iPad | Les barres Calories et Protéines ont des longueurs différentes (161 et 290 px) : pleines toutes les deux, elles semblent dire autre chose | Deux colonnes égales (`.jauges` dans `style.css`) |

![Sur iPad, deux barres pleines de longueurs différentes](audit/ipad-jauges.png)

### Finitions

| N° | Où | Constat | Solution |
|---|---|---|---|
| 13 | Aujourd'hui et Séances | But, séries et reps en réserve sont écrits deux fois à l'identique | Les garder dans Séances, une ligne dans Aujourd'hui |
| 14 | Réglages, sombre | « Tout effacer » : contraste de 3,87 pour 4,5 demandés | Éclaircir ce rouge |
| 15 | Navigation | L'onglet dit « Séance », la page dit « Séances » | Un seul mot |
| 16 | Séance | Le cadre des séries à venir se voit à peine (contraste de 1,22) | Un trait plus foncé |
| 17 | VoiceOver | Le titre principal lu dans Aujourd'hui est « Semaine 4 / 5 », pas la séance du jour | Faire de la séance le titre principal |

## Plan proposé

| Lot | Contenu | Pourquoi dans cet ordre |
|---|---|---|
| **1. À la salle (fait, version 1.2)** | 4, 5, 10, 7, 12 | Petites corrections, utiles dès la prochaine séance |
| **2. Un suivi juste (fait, version 1.2)** | 2, 3, 9 | Le conseil sur les calories dépend de ces données |
| **3. Pour tout le monde (fait, version 1.2)** | 1, 6, 17, 14 | À finir avant de donner l'appli à quelqu'un d'autre |
| **4. Alléger (fait, version 1.2)** | 8, 11, 13, 15, 16 | Du confort, sans urgence |

**À ne pas ajouter :** un réseau social, des badges ou une base de milliers d'aliments. L'appli est bonne parce qu'elle dit quoi faire aujourd'hui et rien de plus.

## Méthode et limites

- **Vérifié :** 10 vues sur téléphone (390 × 844, clair et sombre) et iPad (1194 × 834), plus le premier lancement, soit 31 vues. Contrastes, zones à toucher, hauteur des pages et texte agrandi sont mesurés ; les constats sur les parcours ont été rejoués dans l'appli ou lus dans le code.
- **Repères :** WCAG 2.2 niveau AA pour les contrastes (4,5 pour le texte) et le texte agrandi à 200 % ; 44 × 44 pour les zones à toucher, comme le conseille Apple.
- **Pas vérifié :** un vrai iPhone à la salle, VoiceOver en écoute réelle et l'avis d'autres personnes. Les priorités sont un jugement de designer, pas le résultat d'un test avec des utilisateurs.
- **Prochain test utile :** regarder une personne qui ne connaît pas l'appli l'installer et noter son premier exercice, sans l'aider.
