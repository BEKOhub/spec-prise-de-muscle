// Programme d'entraînement : Push, Pull, Legs, Push, Pull, puis 2 jours de repos.
// Il remplace les 4 séances Haut / Bas de la section 2 de la spec ; le reste de cette section est inchangé.
//
// gear = type de matériel. Il décide du pas des boutons - et +, du libellé de la
// charge et, en semaine 5, des reps en réserve (machines et poulies : 0 à 1).
// swapId = identifiant du remplacement. Quand le remplacement est déjà un exercice
// du programme, l'identifiant est le même : l'historique est donc partagé.

export const DEFAULT_START = "2026-12-27"; // dimanche ; day: 0 plus bas = le jour du début
export const FORMER_START = "2026-12-28"; // ancienne date prévue, encore enregistrée sur certains appareils
export const WEEK_COUNT = 5;

export const GEAR = {
  haltere: { step: 1, unit: "kg par haltère" },
  machine: { step: 2.5, unit: "kg" },
  libre: { step: 2.5, unit: "kg" },
  corps: { step: 1, unit: "kg ajoutés" },
};

export const WORKOUTS = [
  {
    id: "push-a", name: "Push A", focus: "Pectoraux, épaules, triceps", day: 0, duration: "50 à 60 min",
    exercises: [
      { id: "dc-halteres", name: "Développé couché haltères", sets: 4, repMin: 6, repMax: 10, restSec: 150, gear: "haltere", swap: "Machine pectoraux", swapId: "machine-pectoraux", swapGear: "machine" },
      { id: "dev-epaules-halteres", name: "Développé épaules haltères", sets: 3, repMin: 8, repMax: 12, restSec: 120, gear: "haltere", swap: "Machine épaules", swapId: "machine-epaules", swapGear: "machine" },
      { id: "ecarte-machine", name: "Écarté à la machine", sets: 3, repMin: 12, repMax: 15, restSec: 90, gear: "machine", swap: "Écarté poulie", swapId: "ecarte-poulie", swapGear: "machine" },
      { id: "elevations-laterales", name: "Élévations latérales", sets: 4, repMin: 12, repMax: 20, restSec: 60, gear: "haltere", swap: "Poulie", swapId: "elevations-poulie", swapGear: "machine", swapName: "Élévations latérales (poulie)" },
      { id: "extension-triceps-poulie", name: "Extension triceps à la poulie", sets: 3, repMin: 10, repMax: 15, restSec: 75, gear: "machine", swap: "Machine triceps", swapId: "machine-triceps", swapGear: "machine" },
    ],
  },
  {
    id: "pull-a", name: "Pull A", focus: "Dos, arrière des épaules, biceps, abdos", day: 1, duration: "50 à 60 min",
    exercises: [
      { id: "tirage-vertical", name: "Tirage vertical", sets: 4, repMin: 8, repMax: 12, restSec: 120, gear: "machine", swap: "Tractions assistées", swapId: "tractions-assistees", swapGear: "machine" },
      { id: "rowing-assis-poulie", name: "Rowing assis à la poulie", sets: 4, repMin: 8, repMax: 12, restSec: 120, gear: "machine", swap: "Rowing haltère", swapId: "rowing-haltere", swapGear: "haltere" },
      { id: "tirage-visage", name: "Tirage visage à la poulie", sets: 3, repMin: 12, repMax: 20, restSec: 75, gear: "machine", swap: "Oiseau haltères", swapId: "oiseau-halteres", swapGear: "haltere" },
      { id: "curl-halteres", name: "Curl haltères", sets: 3, repMin: 10, repMax: 15, restSec: 75, gear: "haltere", swap: "Curl poulie", swapId: "curl-poulie", swapGear: "machine" },
      { id: "crunch-poulie", name: "Crunch à la poulie", sets: 3, repMin: 10, repMax: 15, restSec: 60, gear: "machine", swap: "Relevé de genoux", swapId: "releve-genoux", swapGear: "corps" },
    ],
  },
  {
    id: "legs", name: "Legs", focus: "Cuisses, fessiers, mollets", day: 2, duration: "65 à 75 min",
    exercises: [
      { id: "squat", name: "Squat (barre, guidé ou goblet)", sets: 4, repMin: 6, repMax: 10, restSec: 150, gear: "libre", swap: "Hack squat", swapId: "hack-squat", swapGear: "machine" },
      { id: "presse-cuisses", name: "Presse à cuisses", sets: 3, repMin: 8, repMax: 12, restSec: 150, gear: "machine", swap: "Fentes bulgares (par jambe)", swapId: "fentes-bulgares", swapGear: "haltere" },
      { id: "leg-curl", name: "Leg curl", sets: 4, repMin: 10, repMax: 15, restSec: 90, gear: "machine", swap: "Leg curl au ballon", swapId: "leg-curl-ballon", swapGear: "corps" },
      { id: "hip-thrust", name: "Hip thrust", sets: 3, repMin: 8, repMax: 12, restSec: 120, gear: "libre", swap: "Pont fessier", swapId: "pont-fessier", swapGear: "libre" },
      { id: "leg-extension", name: "Leg extension", sets: 3, repMin: 12, repMax: 15, restSec: 90, gear: "machine", swap: "Fentes marchées", swapId: "fentes-marchees", swapGear: "haltere" },
      { id: "mollets-debout", name: "Mollets debout", sets: 4, repMin: 10, repMax: 15, restSec: 60, gear: "machine", swap: "Mollets à la presse", swapId: "mollets-presse", swapGear: "machine" },
    ],
  },
  {
    id: "push-b", name: "Push B", focus: "Haut des pectoraux, épaules, triceps, mollets", day: 3, duration: "50 à 60 min",
    exercises: [
      { id: "dev-incline-halteres", name: "Développé incliné haltères", sets: 4, repMin: 8, repMax: 12, restSec: 150, gear: "haltere", swap: "Machine inclinée", swapId: "machine-inclinee", swapGear: "machine" },
      { id: "machine-pectoraux", name: "Machine pectoraux", sets: 3, repMin: 8, repMax: 12, restSec: 120, gear: "machine", swap: "Développé couché haltères", swapId: "dc-halteres", swapGear: "haltere" },
      { id: "elevations-laterales", name: "Élévations latérales", sets: 4, repMin: 12, repMax: 20, restSec: 60, gear: "haltere", swap: "Poulie", swapId: "elevations-poulie", swapGear: "machine", swapName: "Élévations latérales (poulie)" },
      { id: "extension-triceps-tete", name: "Extension triceps au-dessus de la tête", sets: 3, repMin: 10, repMax: 15, restSec: 75, gear: "haltere", swap: "Extension poulie", swapId: "extension-triceps-poulie", swapGear: "machine" },
      { id: "mollets-assis", name: "Mollets assis", sets: 3, repMin: 10, repMax: 15, restSec: 60, gear: "machine", swap: "Mollets debout", swapId: "mollets-debout", swapGear: "machine" },
    ],
  },
  {
    id: "pull-b", name: "Pull B", focus: "Dos, arrière des cuisses, biceps, abdos", day: 4, duration: "50 à 60 min",
    exercises: [
      { id: "rowing-poitrine-appuyee", name: "Rowing poitrine appuyée", sets: 4, repMin: 8, repMax: 12, restSec: 120, gear: "libre", swap: "Rowing assis poulie", swapId: "rowing-assis-poulie", swapGear: "machine" },
      { id: "sdt-roumain-halteres", name: "Soulevé de terre roumain haltères", sets: 3, repMin: 8, repMax: 12, restSec: 120, gear: "haltere", swap: "Extension lombaire", swapId: "extension-lombaire", swapGear: "corps" },
      { id: "tirage-prise-neutre", name: "Tirage vertical prise neutre", sets: 3, repMin: 8, repMax: 12, restSec: 120, gear: "machine", swap: "Tractions assistées", swapId: "tractions-assistees", swapGear: "machine" },
      { id: "curl-marteau", name: "Curl marteau", sets: 3, repMin: 10, repMax: 15, restSec: 75, gear: "haltere", swap: "Curl pupitre", swapId: "curl-pupitre", swapGear: "libre" },
      { id: "releve-genoux", name: "Relevé de genoux", sets: 3, repMin: 10, repMax: 15, restSec: 60, gear: "corps", swap: "Crunch poulie", swapId: "crunch-poulie", swapGear: "machine" },
    ],
  },
];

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

const NAMES = new Map();
for (const workout of WORKOUTS) {
  for (const exercise of workout.exercises) NAMES.set(exercise.id, exercise.name);
}
for (const workout of WORKOUTS) {
  for (const exercise of workout.exercises) {
    if (!NAMES.has(exercise.swapId)) NAMES.set(exercise.swapId, exercise.swapName ?? exercise.swap);
  }
}

export function exerciseName(id) {
  return NAMES.get(id) ?? id;
}

export function knownExerciseIds() {
  return [...NAMES.keys()];
}
