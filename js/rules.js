// Règles de la section 4 et calculs de calendrier. Uniquement des fonctions pures :
// aucune lecture du DOM, de l'heure ou du stockage ici.

import { WEEK_COUNT, WEEKS, WORKOUTS } from "../data/program.js";
import { KCAL_LIMITS, KCAL_STEP } from "../data/nutrition.js";

/* ---------- Dates : texte « AAAA-MM-JJ », toujours en heure locale ---------- */

export function toKey(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function isDateKey(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && toKey(parseKey(value)) === value;
}

export function addDays(key, count) {
  const date = parseKey(key);
  date.setDate(date.getDate() + count);
  return toKey(date);
}

// Math.round absorbe l'heure en plus ou en moins des changements d'heure.
export function daysBetween(from, to) {
  return Math.round((parseKey(to) - parseKey(from)) / 86400000);
}

// Le programme commence un lundi : renvoie la date si c'en est un, sinon le lundi suivant.
export function nextMonday(key) {
  return addDays(key, (8 - parseKey(key).getDay()) % 7);
}

/* ---------- Calendrier du programme ---------- */

// dayIndex : 0 = lundi … 6 = dimanche.
export function programPosition(startDate, today) {
  const offset = daysBetween(startDate, today);
  if (offset < 0) return { phase: "avant", daysLeft: -offset, week: 0, dayIndex: -1 };
  if (offset >= WEEK_COUNT * 7) return { phase: "apres", daysLeft: 0, week: WEEK_COUNT, dayIndex: -1 };
  return { phase: "pendant", daysLeft: 0, week: Math.floor(offset / 7) + 1, dayIndex: offset % 7 };
}

export function weekDates(startDate, week) {
  return Array.from({ length: 7 }, (_, i) => addDays(startDate, (week - 1) * 7 + i));
}

export function endDate(startDate) {
  return addDays(startDate, WEEK_COUNT * 7 - 1);
}

// Semaine dont on fait le bilan : la semaine en cours le dimanche, sinon la précédente.
// 0 = pas encore de bilan.
export function reviewWeek(startDate, today) {
  const { phase, week, dayIndex } = programPosition(startDate, today);
  if (phase === "avant") return 0;
  if (phase === "apres") return WEEK_COUNT;
  return dayIndex === 6 ? week : week - 1;
}

const clampWeek = (week) => Math.min(Math.max(week, 1), WEEK_COUNT);

export function plannedSets(exercise, week) {
  return exercise.sets + WEEKS[clampWeek(week) - 1].setsDelta;
}

export function repsInReserve(gear, week) {
  const plan = WEEKS[clampWeek(week) - 1];
  return gear === "machine" && plan.rirMachine ? plan.rirMachine : plan.rir;
}

export function sessionsOfWeek(sessions, startDate, week) {
  const [first, last] = [addDays(startDate, (week - 1) * 7), addDays(startDate, week * 7 - 1)];
  return sessions.filter((s) => s.completed && s.date >= first && s.date <= last);
}

// Séance du jour. Une séance ratée se décale au lendemain, dans la même semaine :
// on propose toujours la première séance de la semaine pas encore faite, si son jour est venu.
export function workoutOfDay({ startDate, today, sessions, workouts }) {
  const { phase, week, dayIndex } = programPosition(startDate, today);
  if (phase !== "pendant") return { status: phase, workout: null, next: null, late: false };

  const done = sessionsOfWeek(sessions, startDate, week);
  const doneToday = done.filter((s) => s.date === today).at(-1);
  const doneIds = new Set(done.map((s) => s.workoutId));
  const next = workouts.find((w) => !doneIds.has(w.id)) ?? null;

  if (doneToday) {
    return { status: "fait", workout: workouts.find((w) => w.id === doneToday.workoutId) ?? null, next, late: false };
  }
  if (next && next.day <= dayIndex) {
    return { status: "a-faire", workout: next, next, late: next.day < dayIndex };
  }
  return { status: "repos", workout: null, next, late: false };
}

/* ---------- 4.1 Poids ---------- */

const round2 = (n) => Math.round(n * 100) / 100;

export function weekWeights(days, startDate, week) {
  return weekDates(startDate, week)
    .filter((date) => typeof days[date]?.weightKg === "number")
    .map((date) => ({ date, kg: days[date].weightKg }));
}

export function average(numbers) {
  return numbers.length ? numbers.reduce((sum, n) => sum + n, 0) / numbers.length : null;
}

export function weekAverage(days, startDate, week) {
  return average(weekWeights(days, startDate, week).map((w) => w.kg));
}

export const MIN_WEIGHINGS = 3;
export const MIN_FOLLOWED_DAYS = 5;

// Évolution entre la moyenne d'une semaine et celle d'avant ; null si trop peu de pesées.
export function weeklyChange(days, startDate, week) {
  if (week < 2) return null;
  const current = weekWeights(days, startDate, week);
  const previous = weekWeights(days, startDate, week - 1);
  if (current.length < MIN_WEIGHINGS || previous.length < MIN_WEIGHINGS) return null;
  return round2(average(current.map((w) => w.kg)) - average(previous.map((w) => w.kg)));
}

export const WEIGHT_MESSAGES = {
  attente: "Pas encore de bilan.",
  "pas-assez": "Pas assez de pesées pour conclure",
  depart: "Première moyenne enregistrée.",
  eau: "Ne change pas les calories : c'est surtout l'effet de l'eau et de la créatine.",
  lent: "Tu ne manges pas assez pour grossir.",
  parfait: "Parfait, ne change rien.",
  rapide: "Tu montes un peu vite.",
};

export const FOLLOW_MENU = "Suis le menu avant de changer les calories.";

const LOW = 0.15;
const HIGH = 0.5;

/**
 * Bilan de poids d'une semaine.
 * @returns {{
 *   code: string, color: "vert"|"orange"|"neutre", message: string,
 *   change: number|null, average: number|null,
 *   menuFirst: boolean,            // afficher d'abord « Suis le menu… »
 *   action: null | "attendre" | "limite" | { delta: number, applied: boolean }
 * }}
 */
export function weightReview({ startDate, days, kcalAdjustment = 0, adjustments = [] }, week) {
  const result = (code, color, extra = {}) => ({
    code, color, message: WEIGHT_MESSAGES[code],
    change: null, average: week >= 1 ? weekAverage(days, startDate, week) : null,
    menuFirst: false, action: null, ...extra,
  });

  if (week < 1) return result("attente", "neutre");
  if (weekWeights(days, startDate, week).length < MIN_WEIGHINGS) return result("pas-assez", "neutre");
  if (week === 1) return result("depart", "neutre");

  const change = weeklyChange(days, startDate, week);
  if (change === null) return result("pas-assez", "neutre");
  if (week === 2) return result("eau", "neutre", { change });
  if (change >= LOW && change <= HIGH) return result("parfait", "vert", { change });

  const code = change < LOW ? "lent" : "rapide";

  // Un seul changement par semaine : s'il est déjà validé, on le montre tel quel.
  const applied = adjustments.find((a) => a.week === week);
  if (applied) return result(code, "orange", { change, action: { delta: applied.delta, applied: true } });

  let delta = KCAL_STEP;
  if (code === "rapide") {
    // Il faut deux semaines de suite trop rapides. L'écart semaine 1 → 2 ne compte pas (eau).
    const before = week - 1 >= 3 ? weeklyChange(days, startDate, week - 1) : null;
    if (before === null || before <= HIGH) return result(code, "orange", { change, action: "attendre" });
    delta = -KCAL_STEP;
  }

  if (followedDays(days, startDate, week) < MIN_FOLLOWED_DAYS) {
    return result(code, "orange", { change, menuFirst: true });
  }
  const total = kcalAdjustment + delta;
  if (total > KCAL_LIMITS.max || total < KCAL_LIMITS.min) {
    return result(code, "orange", { change, action: "limite" });
  }
  return result(code, "orange", { change, action: { delta, applied: false } });
}

/* ---------- 4.2 Exercices ---------- */

// Une performance = { date, sets: [{ kg, reps }], complete }, de la plus ancienne à la plus
// récente. complete = false si la séance a été arrêtée avant toutes les séries prévues.

export const ADVICE = {
  debut: "Choisis une charge confortable, garde 3 reps en réserve.",
  augmenter: "Augmente la charge la prochaine fois.",
  baisser: "Baisse un peu la charge.",
  progres: "Tu progresses, garde cette charge.",
  stagne: "Vérifie sommeil et repas, puis essaie le remplacement.",
  continuer: "Garde cette charge, vise 1 rep de plus.",
};

// Compare deux performances sur le même nombre de séries. Sans cela, passer de 3 à 4 séries
// (semaine 1 → 2, ou une séance arrêtée une série plus tôt) ressemblerait à un progrès.
export function comparePerformances(previous, current) {
  const n = Math.min(previous.sets.length, current.sets.length);
  const sum = (sets, key) => sets.slice(0, n).reduce((total, set) => total + set[key], 0);
  return {
    kg: round2((sum(current.sets, "kg") - sum(previous.sets, "kg")) / n),
    reps: sum(current.sets, "reps") - sum(previous.sets, "reps"),
  };
}

const tooHeavy = (range, perf) => perf.sets.filter((set) => set.reps < range.repMin).length >= 2;

function noProgress(range, previous, current) {
  const diff = comparePerformances(previous, current);
  if (diff.kg > 0) return false;
  if (diff.kg < 0) return !tooHeavy(range, previous); // une baisse conseillée n'est pas un échec
  return diff.reps <= 0;
}

export function adviceFor(range, performances) {
  const pick = (code) => ({ code, message: ADVICE[code] });
  if (!performances.length) return pick("debut");

  const last = performances.at(-1);
  if (last.complete !== false && last.sets.every((set) => set.reps >= range.repMax)) return pick("augmenter");
  if (tooHeavy(range, last)) return pick("baisser");

  const previous = performances.at(-2);
  if (previous) {
    const diff = comparePerformances(previous, last);
    if (diff.kg === 0 && diff.reps > 0) return pick("progres");
  }
  const recent = performances.slice(-3);
  if (recent.length === 3 && noProgress(range, recent[0], recent[1]) && noProgress(range, recent[1], recent[2])) {
    return pick("stagne");
  }
  return pick("continuer");
}

// Les saisies d'un exercice prévu : l'exercice lui-même et/ou son remplacement.
export function slotEntries(session, plannedId) {
  return session.exercises.filter((entry) => (entry.replaces ?? entry.id) === plannedId);
}

export function slotSetCount(session, plannedId) {
  return slotEntries(session, plannedId).reduce((total, entry) => total + entry.sets.length, 0);
}

// Historique d'un exercice, toutes séances confondues, de la plus ancienne à la plus récente.
export function performancesOf(exerciseId, { sessions, workouts, startDate, except = null }) {
  const list = [];
  const ordered = sessions.filter((s) => s !== except).sort((a, b) => a.date.localeCompare(b.date));
  for (const session of ordered) {
    for (const entry of session.exercises) {
      if (entry.id !== exerciseId || !entry.sets.length) continue;
      const plannedId = entry.replaces ?? entry.id;
      const planned = workouts.find((w) => w.id === session.workoutId)?.exercises.find((e) => e.id === plannedId);
      const week = Math.floor(daysBetween(startDate, session.date) / 7) + 1;
      const complete = !planned || slotSetCount(session, plannedId) >= plannedSets(planned, week);
      list.push({ date: session.date, sets: entry.sets, complete });
    }
  }
  return list;
}

/* ---------- 4.3 Score de la semaine ---------- */

// « Protéines OK » = au moins 4 repas cochés sur 5, dont midi et soir.
export function proteinOk(day) {
  const meals = day?.meals;
  if (!meals) return false;
  return Boolean(meals.midi && meals.soir) && Object.values(meals).filter(Boolean).length >= 4;
}

export function followedDays(days, startDate, week) {
  return weekDates(startDate, week).filter((date) => proteinOk(days[date])).length;
}

export function goodNights(days, startDate, week) {
  return weekDates(startDate, week).filter((date) => days[date]?.sleepOk).length;
}

const grade = (value, green, orange) => (value >= green ? "vert" : value >= orange ? "orange" : "rouge");

export function weekScore({ startDate, days, sessions }, week) {
  const count = sessionsOfWeek(sessions, startDate, week).length;
  const protein = followedDays(days, startDate, week);
  const nights = goodNights(days, startDate, week);
  return {
    sessions: { value: count, max: WORKOUTS.length, color: grade(count, WORKOUTS.length, WORKOUTS.length - 2) },
    protein: { value: protein, max: 7, color: grade(protein, 6, 4) },
    sleep: { value: nights, max: 7, color: grade(nights, 5, 3) },
  };
}

/* ---------- Bilan final et calculs du profil ---------- */

export function hasImproved(performances) {
  const diff = comparePerformances(performances[0], performances.at(-1));
  return diff.kg > 0 || (diff.kg === 0 && diff.reps > 0);
}

// Dépense estimée : Mifflin-St Jeor (homme) × 1,55 d'activité.
export function estimatedExpenditure({ heightCm, startWeightKg, age }) {
  return (10 * startWeightKg + 6.25 * heightCm - 5 * age + 5) * 1.55;
}
