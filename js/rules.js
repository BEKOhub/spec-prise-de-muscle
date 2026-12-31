// Règles de la section 4 et calculs de calendrier. Uniquement des fonctions pures :
// aucune lecture du DOM, de l'heure ou du stockage ici.

import { FOCUS, PROGRAMS, RHYTHMS, WEEK_COUNT, WEEKS, exerciseName } from "../data/program.js";
import { KCAL_LIMITS, KCAL_STEP, MEAL_IDS } from "../data/nutrition.js";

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

/* ---------- Calendrier du programme ---------- */

// Les semaines partent du jour de début. dayIndex : 0 = premier jour … 6 = dernier jour, celui du bilan.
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

// Semaine dont on fait le bilan : la semaine en cours le dernier jour, sinon la précédente.
// 0 = pas encore de bilan.
export function reviewWeek(startDate, today) {
  const { phase, week, dayIndex } = programPosition(startDate, today);
  if (phase === "avant") return 0;
  if (phase === "apres") return WEEK_COUNT;
  return dayIndex === 6 ? week : week - 1;
}

/* ---------- Programme de la personne ---------- */

// planned = exercice d'origine, pour pouvoir revenir en arrière.
const swapped = (e) => ({ ...e, planned: e.id, id: e.swapId, name: exerciseName(e.swapId), gear: e.swapGear, swapId: e.id, swap: e.name, swapGear: e.gear });

/**
 * Les séances de la semaine, adaptées aux réglages. day = jour de la semaine du programme (0 = jour du début).
 * @param training { days: jours d'entraînement (0 = dimanche), focus, rhythm, swaps: exercices remplacés pour de bon }
 */
export function programFor({ days, focus, rhythm, swaps }, startDate) {
  const first = parseKey(startDate).getDay();
  const offsets = [0, 1, 2, 3, 4, 5, 6].filter((i) => days.includes((first + i) % 7));
  return PROGRAMS[offsets.length].workouts.map((workout, i) => ({
    ...workout,
    day: offsets[i],
    exercises: workout.exercises.map((e) => {
      const sets = e.sets + RHYTHMS[rhythm].setsDelta + (FOCUS[focus].ids.includes(e.id) ? 1 : 0);
      return { ...(swaps.includes(e.id) ? swapped(e) : e), sets };
    }),
  }));
}

// Durée estimée, arrondie à 5 min : 10 min d'échauffement, 40 s par série et son repos, 2 min pour changer de machine.
export function sessionMinutes({ exercises }, week) {
  const work = exercises.reduce((total, e) => total + plannedSets(e, week) * (40 + e.restSec) + 120, 0);
  return Math.round((10 + work / 60) / 5) * 5;
}

const clampWeek = (week) => Math.min(Math.max(week, 1), WEEK_COUNT);

export function plannedSets(exercise, week) {
  return Math.max(exercise.sets + WEEKS[clampWeek(week) - 1].setsDelta, 2);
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

// « Protéines OK » = au moins 3 repas cochés sur 4 (le shake compte pour un repas).
export function proteinOk(day) {
  return MEAL_IDS.filter((id) => day?.meals?.[id]).length >= 3;
}

export function followedDays(days, startDate, week) {
  return weekDates(startDate, week).filter((date) => proteinOk(days[date])).length;
}

export function goodNights(days, startDate, week) {
  return weekDates(startDate, week).filter((date) => days[date]?.sleepOk).length;
}

const grade = (value, green, orange) => (value >= green ? "vert" : value >= orange ? "orange" : "rouge");

// goal = nombre de séances prévues par semaine.
export function weekScore({ startDate, days, sessions, goal }, week) {
  const count = sessionsOfWeek(sessions, startDate, week).length;
  const protein = followedDays(days, startDate, week);
  const nights = goodNights(days, startDate, week);
  return {
    sessions: { value: count, max: goal, color: grade(count, goal, Math.ceil(goal * 0.6)) },
    protein: { value: protein, max: 7, color: grade(protein, 6, 4) },
    sleep: { value: nights, max: 7, color: grade(nights, 5, 3) },
  };
}

/* ---------- Bilan final et calculs du profil ---------- */

/**
 * Bilan d'une séance : chaque exercice noté, comparé à la fois d'avant (à nombre de séries égal).
 * up = en hausse ; record = charge jamais atteinte sur cet exercice ; first = pas encore de comparaison.
 */
export function sessionRecap(session, { sessions, workouts, startDate }) {
  const place = sessions.indexOf(session);
  const earlier = sessions.filter((s, i) => s.date < session.date || (s.date === session.date && i < place));
  const top = (sets) => Math.max(...sets.map((set) => set.kg));
  const done = session.exercises.filter((entry) => entry.sets.length);
  return {
    sets: done.reduce((total, entry) => total + entry.sets.length, 0),
    exercises: done.map((entry) => {
      const past = performancesOf(entry.id, { sessions: earlier, workouts, startDate });
      const max = top(entry.sets);
      if (!past.length) return { id: entry.id, kg: 0, reps: 0, max, first: true, up: false, record: false };
      const diff = comparePerformances(past.at(-1), entry);
      return { id: entry.id, ...diff, max, first: false, up: diff.kg > 0 || (diff.kg === 0 && diff.reps > 0), record: max > Math.max(...past.map((p) => top(p.sets))) };
    }),
  };
}

export function hasImproved(performances) {
  const diff = comparePerformances(performances[0], performances.at(-1));
  return diff.kg > 0 || (diff.kg === 0 && diff.reps > 0);
}

// Dépense estimée : Mifflin-St Jeor × activité, selon le nombre de séances par semaine.
const ACTIVITY = { 3: 1.5, 4: 1.55, 5: 1.55, 6: 1.6 };
export function estimatedExpenditure({ heightCm, startWeightKg, age, sex }, sessionsPerWeek) {
  return (10 * startWeightKg + 6.25 * heightCm - 5 * age + (sex === "femme" ? -161 : 5)) * ACTIVITY[sessionsPerWeek];
}

export const SURPLUS = 280; // kcal par jour en plus de la dépense, comme dans la spec

// Cibles par jour : protéines 2,2 g par kg, lipides 25 % des calories, glucides pour le reste.
export function targetsFor(profile, sessionsPerWeek) {
  const round = (value, step) => Math.round(value / step) * step;
  const zone = (value, below, above = below) => ({ value, min: value - below, max: value + above });
  const kcal = round(estimatedExpenditure(profile, sessionsPerWeek) + SURPLUS, 50);
  const prot = round(profile.startWeightKg * 2.2, 10);
  const lip = round((kcal * 0.25) / 9, 5);
  const gluc = round((kcal - prot * 4 - lip * 9) / 4, 5);
  return { kcal: zone(kcal, 150), prot: zone(prot, 30), gluc: zone(gluc, 50), lip: zone(lip, 20), water: { value: 2.5, min: 2, max: 3 } };
}
