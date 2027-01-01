// Programmes d'entraînement. Le nombre de jours choisis dans Réglages donne le programme :
// 3 jours = corps entier, 4 et 6 = push / pull avec les jambes dedans, 5 = push / pull / legs / push / pull.
// Ils remplacent les 4 séances Haut / Bas de la section 2 de la spec ; le reste de cette section est inchangé.

export const DEFAULT_START = "2026-12-27"; // dimanche
export const FORMER_START = "2026-12-28"; // ancienne date prévue, encore enregistrée sur certains appareils
export const WEEK_COUNT = 5;

// gear = type de matériel. Il décide du pas des boutons - et +, du libellé de la
// charge et, en semaine 5, des reps en réserve (machines et poulies : 0 à 1).
export const GEAR = {
  haltere: { step: 1, unit: "kg par haltère" },
  machine: { step: 2.5, unit: "kg" },
  libre: { step: 2.5, unit: "kg" },
  corps: { step: 1, unit: "kg ajoutés" },
};

/* ---------- Exercices ---------- */

// id: [nom, matériel, remplacement, reps min, reps max, repos en secondes].
// Sans reps ni repos : exercice utilisé seulement comme remplacement, il prend ceux de l'exercice prévu.
const EXERCISES = {
  "dc-halteres": ["Développé couché haltères", "haltere", "machine-pectoraux", 6, 10, 150],
  "machine-pectoraux": ["Machine pectoraux", "machine", "dc-halteres", 8, 12, 120],
  "dev-incline-halteres": ["Développé incliné haltères", "haltere", "machine-inclinee", 8, 12, 150],
  "machine-inclinee": ["Machine inclinée", "machine", "dev-incline-halteres"],
  "ecarte-machine": ["Écarté à la machine", "machine", "ecarte-poulie", 12, 15, 90],
  "ecarte-poulie": ["Écarté à la poulie", "machine", "ecarte-machine"],
  "dev-epaules-halteres": ["Développé épaules haltères", "haltere", "machine-epaules", 8, 12, 120],
  "machine-epaules": ["Machine épaules", "machine", "dev-epaules-halteres", 8, 12, 120],
  "elevations-laterales": ["Élévations latérales", "haltere", "elevations-poulie", 12, 20, 60],
  "elevations-poulie": ["Élévations latérales (poulie)", "machine", "elevations-laterales"],
  "extension-triceps-poulie": ["Extension triceps à la poulie", "machine", "machine-triceps", 10, 15, 75],
  "machine-triceps": ["Machine triceps", "machine", "extension-triceps-poulie"],
  "extension-triceps-tete": ["Extension triceps au-dessus de la tête", "haltere", "extension-triceps-poulie", 10, 15, 75],
  "tirage-vertical": ["Tirage vertical", "machine", "tractions-assistees", 8, 12, 120],
  "tirage-prise-neutre": ["Tirage vertical prise neutre", "machine", "tractions-assistees", 8, 12, 120],
  "tractions-assistees": ["Tractions assistées", "machine", "tirage-vertical"],
  "rowing-assis-poulie": ["Rowing assis à la poulie", "machine", "rowing-haltere", 8, 12, 120],
  "rowing-haltere": ["Rowing haltère", "haltere", "rowing-assis-poulie"],
  "rowing-poitrine-appuyee": ["Rowing poitrine appuyée", "libre", "rowing-assis-poulie", 8, 12, 120],
  "pull-over-poulie": ["Pull-over à la poulie", "machine", "pull-over-haltere", 10, 15, 90],
  "pull-over-haltere": ["Pull-over haltère", "haltere", "pull-over-poulie"],
  "tirage-visage": ["Tirage visage à la poulie", "machine", "oiseau-halteres", 12, 20, 75],
  "oiseau-halteres": ["Oiseau haltères", "haltere", "tirage-visage", 12, 20, 75],
  "curl-halteres": ["Curl haltères", "haltere", "curl-poulie", 10, 15, 75],
  "curl-poulie": ["Curl à la poulie", "machine", "curl-halteres"],
  "curl-marteau": ["Curl marteau", "haltere", "curl-pupitre", 10, 15, 75],
  "curl-pupitre": ["Curl au pupitre", "libre", "curl-marteau"],
  "curl-poignets": ["Curl poignets (paumes en haut)", "haltere", "curl-poignets-poulie", 12, 20, 60],
  "curl-poignets-poulie": ["Curl poignets à la poulie", "machine", "curl-poignets"],
  "extension-poignets": ["Extension poignets (paumes en bas)", "haltere", "curl-inverse", 12, 20, 60],
  "curl-inverse": ["Curl inversé (barre, paumes en bas)", "libre", "curl-marteau", 10, 15, 60],
  "crunch-poulie": ["Crunch à la poulie", "machine", "releve-genoux", 10, 15, 60],
  "releve-genoux": ["Relevé de genoux", "corps", "crunch-poulie", 10, 15, 60],
  "squat": ["Squat (barre, guidé ou goblet)", "libre", "hack-squat", 6, 10, 150],
  "hack-squat": ["Hack squat", "machine", "squat"],
  "presse-cuisses": ["Presse à cuisses", "machine", "fentes-bulgares", 8, 12, 150],
  "fentes-bulgares": ["Fentes bulgares (par jambe)", "haltere", "presse-cuisses"],
  "leg-extension": ["Leg extension", "machine", "fentes-marchees", 12, 15, 90],
  "fentes-marchees": ["Fentes marchées", "haltere", "leg-extension"],
  "leg-curl": ["Leg curl", "machine", "leg-curl-ballon", 10, 15, 90],
  "leg-curl-ballon": ["Leg curl au ballon", "corps", "leg-curl"],
  "sdt-roumain-halteres": ["Soulevé de terre roumain haltères", "haltere", "extension-lombaire", 8, 12, 120],
  "extension-lombaire": ["Extension lombaire", "corps", "sdt-roumain-halteres"],
  "hip-thrust": ["Hip thrust", "libre", "pont-fessier", 8, 12, 120],
  "pont-fessier": ["Pont fessier", "libre", "hip-thrust"],
  "mollets-debout": ["Mollets debout", "machine", "mollets-presse", 10, 15, 60],
  "mollets-presse": ["Mollets à la presse", "machine", "mollets-debout"],
  "mollets-assis": ["Mollets assis", "machine", "mollets-debout", 10, 15, 60],
};

export const exerciseName = (id) => EXERCISES[id]?.[0] ?? id;
export const knownExerciseIds = () => Object.keys(EXERCISES);

function exercise(id, sets) {
  const [name, gear, swapId, repMin, repMax, restSec] = EXERCISES[id];
  return { id, name, sets, repMin, repMax, restSec, gear, swapId, swap: exerciseName(swapId), swapGear: EXERCISES[swapId][1] };
}

// « exercice:séries », dans l'ordre de la séance.
const workout = (id, name, focus, list) => ({
  id, name, focus, exercises: list.trim().split(/\s+/).map((item) => { const [key, sets] = item.split(":"); return exercise(key, Number(sets)); }),
});

/* ---------- Programmes ---------- */

// Push et pull avec les jambes : l'avant des cuisses et les mollets en push, l'arrière des cuisses et les
// fessiers en pull. Les épaules travaillent à chaque séance : côté et avant en push, arrière en pull.
// Les avant-bras passent toujours en dernier : fatigués plus tôt, ils lâcheraient pendant les tirages.
const PUSH_A = workout("push-a", "Push A", "Pectoraux, épaules, cuisses, triceps, mollets", `
  dc-halteres:3 dev-epaules-halteres:3 presse-cuisses:3 elevations-laterales:3 extension-triceps-poulie:3 mollets-debout:3`);
const PULL_A = workout("pull-a", "Pull A", "Dos, arrière des cuisses, arrière des épaules, biceps, abdos, avant-bras", `
  tirage-vertical:3 rowing-assis-poulie:3 leg-curl:3 tirage-visage:3 curl-halteres:3 crunch-poulie:3 curl-poignets:3`);
const PUSH_B = workout("push-b", "Push B", "Épaules, haut des pectoraux, cuisses, triceps, mollets", `
  machine-epaules:3 dev-incline-halteres:3 elevations-laterales:3 leg-extension:3 extension-triceps-tete:3 mollets-assis:3`);
const PULL_B = workout("pull-b", "Pull B", "Dos, arrière des cuisses, fessiers, arrière des épaules, biceps, abdos, avant-bras", `
  rowing-poitrine-appuyee:3 sdt-roumain-halteres:3 tirage-prise-neutre:3 oiseau-halteres:3 curl-marteau:3 releve-genoux:3 extension-poignets:3`);
const PUSH_C = workout("push-c", "Push C", "Cuisses, pectoraux, épaules, triceps, mollets", `
  squat:3 machine-pectoraux:3 elevations-laterales:3 ecarte-machine:3 extension-triceps-poulie:3 mollets-debout:3`);
const PULL_C = workout("pull-c", "Pull C", "Fessiers, dos, arrière des cuisses, arrière des épaules, biceps, avant-bras", `
  hip-thrust:3 rowing-assis-poulie:3 pull-over-poulie:3 leg-curl:3 tirage-visage:3 curl-halteres:3 curl-inverse:3`);

export const PROGRAMS = {
  3: {
    name: "Corps entier × 3",
    workouts: [
      workout("corps-a", "Corps entier A", "Cuisses, pectoraux, dos, épaules, biceps, abdos", `
        squat:3 dc-halteres:3 tirage-vertical:3 elevations-laterales:3 curl-halteres:3 crunch-poulie:3`),
      workout("corps-b", "Corps entier B", "Arrière des cuisses, épaules, dos, triceps, mollets, avant-bras", `
        sdt-roumain-halteres:3 machine-epaules:3 rowing-assis-poulie:3 leg-extension:3 extension-triceps-tete:3 mollets-debout:3 curl-inverse:3`),
      workout("corps-c", "Corps entier C", "Cuisses, haut des pectoraux, dos, épaules, bras", `
        presse-cuisses:3 dev-incline-halteres:3 rowing-poitrine-appuyee:3 leg-curl:3 elevations-laterales:3 curl-marteau:3`),
    ],
  },
  4: { name: "Push / Pull × 2, jambes comprises", workouts: [PUSH_A, PULL_A, PUSH_B, PULL_B] },
  5: {
    name: "Push / Pull / Legs / Push / Pull",
    workouts: [
      workout("push-a", "Push A", "Pectoraux, épaules, triceps", `
        dc-halteres:4 dev-epaules-halteres:3 ecarte-machine:3 elevations-laterales:3 extension-triceps-poulie:3`),
      workout("pull-a", "Pull A", "Dos, arrière des épaules, biceps, abdos, avant-bras", `
        tirage-vertical:4 rowing-assis-poulie:4 tirage-visage:3 curl-halteres:3 crunch-poulie:3 curl-poignets:3`),
      workout("legs", "Legs", "Cuisses, fessiers, mollets", `
        squat:4 presse-cuisses:3 leg-curl:4 hip-thrust:3 leg-extension:3 mollets-debout:4`),
      workout("push-b", "Push B", "Haut des pectoraux, épaules, triceps, mollets", `
        dev-incline-halteres:4 machine-pectoraux:3 elevations-laterales:3 extension-triceps-tete:3 mollets-assis:3`),
      workout("pull-b", "Pull B", "Dos, arrière des cuisses, biceps, abdos, avant-bras", `
        rowing-poitrine-appuyee:4 sdt-roumain-halteres:3 tirage-prise-neutre:3 curl-marteau:3 releve-genoux:3 extension-poignets:3`),
    ],
  },
  6: { name: "Push / Pull × 3, jambes comprises", workouts: [PUSH_A, PULL_A, PUSH_B, PULL_B, PUSH_C, PULL_C] },
};

export const TRAINING_DAYS = { min: 3, max: 6 };

// Une séance notée garde son nom même si le programme a changé depuis.
export const workoutNamed = (id) => Object.values(PROGRAMS).flatMap((program) => program.workouts).find((item) => item.id === id) ?? null;

/* ---------- Ce que chacun peut adapter ---------- */

// Muscle prioritaire : une série de plus sur ces exercices, à chaque séance où ils sont.
export const FOCUS = {
  epaules: { name: "Épaules", ids: ["elevations-laterales", "machine-epaules"] },
  pectoraux: { name: "Pectoraux", ids: ["dc-halteres", "dev-incline-halteres", "machine-pectoraux"] },
  dos: { name: "Dos", ids: ["tirage-vertical", "rowing-poitrine-appuyee", "tirage-prise-neutre", "pull-over-poulie"] },
  bras: { name: "Bras", ids: ["curl-halteres", "curl-marteau", "extension-triceps-poulie", "extension-triceps-tete"] },
  "avant-bras": { name: "Avant-bras", ids: ["curl-poignets", "extension-poignets", "curl-inverse"] },
  jambes: { name: "Jambes", ids: ["squat", "presse-cuisses", "leg-curl", "hip-thrust"] },
  aucune: { name: "Aucune, tout pareil", ids: [] },
};

export const RHYTHMS = {
  normal: { name: "Normal", setsDelta: 0 },
  leger: { name: "Léger", setsDelta: -1 },
};

// Jours de la semaine : 0 = dimanche … 6 = samedi. Par défaut : tous les jours sauf le lundi.
export const DEFAULT_TRAINING = { days: [0, 2, 3, 4, 5, 6], focus: "epaules", rhythm: "normal", swaps: [] };

/* ---------- Évolution et textes ---------- */

// Évolution sur 5 semaines. rir = reps en réserve ; rirMachine seulement si différent.
export const WEEKS = [
  { setsDelta: -1, sets: "1 série de moins par exercice", rir: "3", goal: "Trouver les charges, apprendre les gestes" },
  { setsDelta: 0, sets: "Programme complet", rir: "2", goal: "Installer le rythme" },
  { setsDelta: 0, sets: "Programme complet", rir: "1 à 2", goal: "Progresser" },
  { setsDelta: 0, sets: "Programme complet", rir: "1 à 2", goal: "Progresser" },
  { setsDelta: 0, sets: "Programme complet", rir: "1 à 2", rirMachine: "0 à 1", goal: "Pousser fort, puis bilan final" },
];

export const TEXTS = {
  rest: "Marche 30 min",
  rir: "« Reps en réserve » = le nombre de répétitions encore possibles quand tu t'arrêtes.",
  warmup: "5 min de cardio léger, puis 2 à 3 séries légères et progressives sur le premier exercice.",
  pain: "Une douleur vive ou dans une articulation : arrête l'exercice et prends le remplacement.",
  danger: "Douleur dans la poitrine, malaise ou essoufflement anormal : arrête la séance et demande une aide médicale.",
  progression: [
    "Choisis une charge qui te permet d'être dans la fourchette de reps.",
    "À chaque séance, essaie de faire 1 rep de plus qu'avant.",
    "Quand toutes les séries atteignent le haut de la fourchette, augmente la charge à la séance suivante, avec le plus petit cran disponible.",
    "Si la charge est trop lourde pour atteindre le bas de la fourchette sur 2 séries ou plus, baisse d'environ 5 à 10 %.",
  ],
  stepUp: "Prends le plus petit cran : +1 à 2 kg par haltère, +2,5 à 5 kg sur machine.",
  stepDown: "Baisse d'environ 5 à 10 %.",
  holiday: "1er janvier férié : si la salle est fermée, fais cette séance demain.",
  medical: "En cas de maladie des reins, de traitement en cours ou de blessure : prends un avis médical avant de commencer, surtout pour la créatine et les protéines.",
  creatineWater: "La créatine fait souvent monter le poids de 0,5 à 1,5 kg au début, si tu n'en prenais pas déjà. C'est surtout de l'eau dans le muscle, pas du gras.",
};

// Cible à la fin des 5 semaines (section 1), en kg à ajouter au poids de départ de 72 kg :
// 73,5 à 74,5 kg.
export const TARGET_GAIN = { min: 1.5, max: 2.5 };
