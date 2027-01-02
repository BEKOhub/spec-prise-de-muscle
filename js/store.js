// Lecture, écriture, export et import sur l'appareil. Entre appareils : js/sync.js.

import { DEFAULT_START, DEFAULT_TRAINING, FOCUS, FORMER_START, RHYTHMS, TRAINING_DAYS, knownExerciseIds, workoutNamed } from "../data/program.js";
import { FOODS, KCAL_LIMITS, KCAL_STEP, MEAL_IDS, SUPPLEMENT_IDS } from "../data/nutrition.js";
import { isDateKey, programPosition } from "./rules.js";

// Clé préfixée : tous les sites d'un même compte github.io partagent le même localStorage.
export const STORAGE_KEY = "muscle-5-semaines";
export const MEASURES = ["armCm", "chestCm", "waistCm", "thighCm"];
export const LIMITS = {
  weightKg: [30, 250],
  heightCm: [120, 230],
  age: [16, 99],
  measureCm: [10, 250],
  kg: [0, 600],
  reps: [1, 100],
};

export function defaultState() {
  return {
    version: 1,
    profile: { heightCm: 173, startWeightKg: 72, age: 30, sex: "homme", startDate: DEFAULT_START, startChosen: false, health: "aucun", confirmed: false },
    plan: { ...structuredClone(DEFAULT_TRAINING), supplements: [...SUPPLEMENT_IDS], menu: null }, // réglages de la personne
    kcalAdjustment: 0,
    adjustments: [], // { week, date, delta } : un seul changement validé par semaine
    days: {},
    sessions: [],
    measurements: [],
    shopping: {},
    active: null, // séance en cours : exercice affiché, saisie non validée, chrono
  };
}

export function emptyDay() {
  return {
    weightKg: null,
    meals: Object.fromEntries(MEAL_IDS.map((id) => [id, false])),
    creatine: false,
    morningPills: false, // compléments du matin
    noonPills: false, // compléments de midi
    water: false,
    sleepOk: false,
  };
}

export function newActive() {
  return { slot: 0, draft: null, edit: null, restEndsAt: null, restSec: 0 };
}

/* ---------- Contrôle des données lues ou importées ---------- */

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const within = (value, [min, max]) => typeof value === "number" && value >= min && value <= max;
const pick = (value, limits, fallback) => (within(value, limits) ? value : fallback);
const isId = (value) => typeof value === "string" && /^[a-z0-9-]{1,60}$/.test(value);

export const TICKS = ["creatine", "morningPills", "noonPills", "water", "sleepOk"];

function cleanSet(set) {
  return isObject(set) && within(set.kg, LIMITS.kg) && within(set.reps, LIMITS.reps)
    ? [{ kg: set.kg, reps: set.reps }]
    : [];
}

function cleanSession(session) {
  if (!isObject(session) || !isDateKey(session.date) || !isId(session.workoutId) || !Array.isArray(session.exercises)) return [];
  const exercises = session.exercises.flatMap((entry) => {
    if (!isObject(entry) || !isId(entry.id) || !Array.isArray(entry.sets)) return [];
    const clean = { id: entry.id, sets: entry.sets.flatMap(cleanSet) };
    if (isId(entry.replaces)) clean.replaces = entry.replaces;
    return [clean];
  });
  // Séance d'un ancien programme : elle reste dans l'historique, mais ne peut plus être continuée.
  const current = workoutNamed(session.workoutId) !== null;
  if (!current && !exercises.some((entry) => entry.sets.length)) return [];
  return [{ date: session.date, workoutId: session.workoutId, completed: session.completed === true || !current, exercises }];
}

function cleanActive(active) {
  const base = newActive();
  if (!isObject(active)) return base;
  const index = (value) => Number.isInteger(value) && value >= 0;
  if (index(active.slot)) base.slot = active.slot;
  if (index(active.edit)) base.edit = active.edit;
  if (isObject(active.draft)) {
    base.draft = { kg: pick(active.draft.kg, LIMITS.kg, 0), reps: pick(active.draft.reps, LIMITS.reps, 1) };
  }
  if (typeof active.restEndsAt === "number") base.restEndsAt = active.restEndsAt;
  if (typeof active.restSec === "number") base.restSec = active.restSec;
  return base;
}

// Repas modifiés : { matin: [{ food, qty }], … }. Un repas absent suit le menu conseillé.
function cleanMenu(menu) {
  if (!isObject(menu)) return null;
  const clean = {};
  for (const id of MEAL_IDS) {
    if (!Array.isArray(menu[id])) continue;
    const seen = new Set();
    clean[id] = menu[id].flatMap((item) => {
      const known = isObject(item) && Object.hasOwn(FOODS, item.food) && !seen.has(item.food) && within(item.qty, [0.5, FOODS[item.food].max]);
      if (!known) return [];
      seen.add(item.food);
      return [{ food: item.food, qty: item.qty }];
    });
  }
  return Object.keys(clean).length ? clean : null;
}

function cleanPlan(plan, base) {
  if (!isObject(plan)) return base;
  const subset = (value, allowed, fallback) => (Array.isArray(value) ? allowed.filter((item) => value.includes(item)) : fallback);
  const days = subset(plan.days, [0, 1, 2, 3, 4, 5, 6], base.days);
  return {
    days: within(days.length, [TRAINING_DAYS.min, TRAINING_DAYS.max]) ? days : base.days,
    focus: Object.hasOwn(FOCUS, plan.focus) ? plan.focus : base.focus,
    rhythm: Object.hasOwn(RHYTHMS, plan.rhythm) ? plan.rhythm : base.rhythm,
    swaps: subset(plan.swaps, knownExerciseIds(), base.swaps),
    supplements: subset(plan.supplements, SUPPLEMENT_IDS, base.supplements),
    menu: cleanMenu(plan.menu),
  };
}

// Ne garde que les champs connus et valides. Lève une erreur si ce n'est pas un fichier de l'appli.
export function normalizeState(raw) {
  if (!isObject(raw) || raw.version !== 1 || !isObject(raw.days) || !Array.isArray(raw.sessions)) {
    throw new Error("Ce fichier n'est pas un export de l'appli.");
  }
  const state = defaultState();

  const profile = isObject(raw.profile) ? raw.profile : {};
  state.profile.heightCm = pick(profile.heightCm, LIMITS.heightCm, state.profile.heightCm);
  state.profile.startWeightKg = pick(profile.startWeightKg, LIMITS.weightKg, state.profile.startWeightKg);
  state.profile.age = pick(profile.age, LIMITS.age, state.profile.age);
  // Sans date choisie dans Réglages, l'appareil suit la date prévue, même si elle a changé depuis.
  if (isDateKey(profile.startDate) && (profile.startChosen ?? profile.startDate !== FORMER_START) === true) {
    Object.assign(state.profile, { startDate: profile.startDate, startChosen: true });
  }
  if (profile.sex === "femme") state.profile.sex = "femme";
  if (profile.health === "oui") state.profile.health = "oui";
  state.profile.confirmed = profile.confirmed === true;

  state.plan = cleanPlan(raw.plan, state.plan);

  if (within(raw.kcalAdjustment, [KCAL_LIMITS.min, KCAL_LIMITS.max]) && raw.kcalAdjustment % KCAL_STEP === 0) {
    state.kcalAdjustment = raw.kcalAdjustment;
  }
  if (Array.isArray(raw.adjustments)) {
    state.adjustments = raw.adjustments
      .filter((a) => isObject(a) && Number.isInteger(a.week) && isDateKey(a.date) && Math.abs(a.delta) === KCAL_STEP)
      .map(({ week, date, delta }) => ({ week, date, delta }));
  }

  for (const [date, value] of Object.entries(raw.days)) {
    if (!isDateKey(date) || !isObject(value)) continue;
    const day = emptyDay();
    day.weightKg = pick(value.weightKg, LIMITS.weightKg, null);
    for (const id of MEAL_IDS) day.meals[id] = value.meals?.[id] === true;
    for (const key of TICKS) day[key] = value[key] === true;
    state.days[date] = day;
  }

  state.sessions = raw.sessions.flatMap(cleanSession);

  if (Array.isArray(raw.measurements)) {
    state.measurements = raw.measurements
      .filter((m) => isObject(m) && isDateKey(m.date))
      .map((m) => ({ date: m.date, ...Object.fromEntries(MEASURES.map((key) => [key, pick(m[key], LIMITS.measureCm, null)])) }));
  }
  if (isObject(raw.shopping)) {
    for (const [id, checked] of Object.entries(raw.shopping)) if (isId(id) && checked === true) state.shopping[id] = true;
  }
  if (state.sessions.some((s) => !s.completed)) state.active = cleanActive(raw.active);
  return state;
}

/* ---------- Fusion de deux appareils ---------- */

const PROFILE_KEYS = ["age", "sex", "heightCm", "startWeightKg", "startDate", "health"];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const setCount = (session) => session.exercises.reduce((total, entry) => total + entry.sets.length, 0);
const isBlankDay = (day) => same(day, emptyDay());

export const isBlank = (state) => same(normalizeState(state), defaultState());

// Nouvelle personne : profil pas encore confirmé et rien de noté.
export const isNew = ({ profile, days, sessions, measurements }) =>
  !profile.confirmed && !sessions.length && !measurements.length && Object.values(days).every(isBlankDay);

/** Une nouvelle personne commence aujourd'hui, sauf si elle choisit un autre jour. Au premier geste noté, la date ne bouge plus. */
export function settleStart(state, today) {
  const { profile } = state;
  if (profile.startChosen) return;
  if (isNew(state)) profile.startDate = today;
  else if (profile.startDate !== DEFAULT_START) profile.startChosen = true;
}

// Repère une séance par date, séance et rang (au cas où la même serait notée deux fois le même jour).
function sessionMap(sessions) {
  const map = new Map();
  for (const session of sessions) {
    let rank = 0;
    while (map.has(`${session.date} ${session.workoutId} ${rank}`)) rank += 1;
    map.set(`${session.date} ${session.workoutId} ${rank}`, session);
  }
  return map;
}

/**
 * Réunit les données de cet appareil et celles d'un fichier exporté par l'autre.
 * - Une case cochée d'un côté reste cochée.
 * - La même séance des deux côtés : on garde celle qui a le plus de séries.
 * - Deux valeurs différentes pour la même chose : c'est un conflit, tranché par `prefer`.
 * - La liste de courses n'est pas fusionnée : chaque appareil garde la sienne.
 * @param prefer "here" ou "file"
 * @returns {{ state: object, conflicts: object[], changed: { days: number, sessions: number } }}
 */
export function mergeStates(local, imported, prefer = "here") {
  const here = normalizeState(local);
  const file = normalizeState(imported);
  const state = defaultState();
  const conflicts = [];
  const choose = (conflict) => {
    conflicts.push(conflict);
    return conflict[prefer];
  };
  // Une valeur absente d'un côté se prend de l'autre ; sinon, conflit si elles diffèrent.
  const join = (a, b, about) => (b === null || a === b ? a : a === null ? b : choose({ ...about, here: a, file: b }));

  // Profil : celui qui a été confirmé l'emporte sur les valeurs par défaut.
  const trusted = here.profile.confirmed === file.profile.confirmed ? null : here.profile.confirmed ? here : file;
  for (const key of PROFILE_KEYS) {
    state.profile[key] = trusted ? trusted.profile[key] : join(here.profile[key], file.profile[key], { type: "profil", key });
  }
  for (const key of Object.keys(state.plan)) {
    const [a, b] = [here.plan[key], file.plan[key]];
    state.plan[key] = trusted ? trusted.plan[key] : same(a, b) ? a : choose({ type: "reglage", key, here: a, file: b });
  }
  state.profile.startChosen = trusted ? trusted.profile.startChosen : here.profile.startChosen || file.profile.startChosen;
  state.profile.confirmed = here.profile.confirmed || file.profile.confirmed;

  const changed = { days: 0, sessions: 0 };
  for (const date of [...new Set([...Object.keys(here.days), ...Object.keys(file.days)])].sort()) {
    const a = here.days[date] ?? emptyDay();
    const b = file.days[date] ?? emptyDay();
    const day = emptyDay();
    day.weightKg = join(a.weightKg, b.weightKg, { type: "poids", date });
    for (const id of MEAL_IDS) day.meals[id] = a.meals[id] || b.meals[id];
    for (const key of TICKS) day[key] = a[key] || b[key];
    state.days[date] = day;
    if (!same(day, a) && !isBlankDay(day)) changed.days += 1;
  }

  const [mine, theirs] = [sessionMap(here.sessions), sessionMap(file.sessions)];
  for (const [key, session] of theirs) {
    const own = mine.get(key);
    let kept = own ?? session;
    if (!own && !session.completed && setCount(session) === 0) continue; // séance ouverte puis laissée vide
    if (own && !same(own, session)) {
      const more = setCount(session) - setCount(own);
      if (more !== 0) kept = more > 0 ? session : own;
      else if (same(own.exercises, session.exercises)) kept = own.completed ? own : session;
      else {
        kept = choose({ type: "seance", date: session.date, workoutId: session.workoutId, here: own, file: session });
        if (own.completed || session.completed) kept = { ...kept, completed: true };
      }
    }
    if (kept !== own) changed.sessions += 1;
    mine.set(key, kept);
  }
  state.sessions = [...mine.values()].sort((a, b) => a.date.localeCompare(b.date));

  // La séance en cours sur cet appareil reste au même endroit, sauf si le fichier en a une version plus avancée.
  const open = state.sessions.findLast((session) => !session.completed);
  if (open) state.active = here.sessions.includes(open) && here.sessions.findLast((s) => !s.completed) === open ? here.active : newActive();

  // Mensurations : une ligne par semaine du programme.
  const { startDate } = state.profile;
  const period = (date) => (date < startDate ? date : programPosition(startDate, date).week);
  state.measurements = here.measurements.map((m) => ({ ...m }));
  for (const entry of file.measurements) {
    const own = state.measurements.find((m) => period(m.date) === period(entry.date));
    if (!own) state.measurements.push({ ...entry });
    else {
      for (const key of MEASURES) own[key] = join(own[key], entry[key], { type: "mesure", key, week: period(entry.date) });
      if (entry.date < own.date) own.date = entry.date;
    }
  }
  state.measurements.sort((a, b) => a.date.localeCompare(b.date));

  // Calories : le même changement validé des deux côtés ne compte qu'une fois.
  const extra = (s) => s.kcalAdjustment - s.adjustments.reduce((total, a) => total + a.delta, 0);
  const byWeek = new Map(here.adjustments.map((a) => [a.week, a]));
  for (const item of file.adjustments) {
    const own = byWeek.get(item.week);
    if (!own) byWeek.set(item.week, item);
    else byWeek.set(item.week, { ...own, delta: join(own.delta, item.delta, { type: "calories", week: item.week }) });
  }
  state.kcalAdjustment = extra(here) || extra(file);
  for (const item of [...byWeek.values()].sort((a, b) => a.week - b.week)) {
    const total = state.kcalAdjustment + item.delta;
    if (total > KCAL_LIMITS.max || total < KCAL_LIMITS.min) continue;
    state.kcalAdjustment = total;
    state.adjustments.push(item);
  }

  state.shopping = here.shopping;
  return { state, conflicts, changed };
}

/* ---------- Stockage ---------- */

// Appli iOS : le suivi est dans un fichier de l'appli (ios/Muscle/pont.js). Ailleurs : le localStorage.
const deviceStorage = () => globalThis.muscleNative ?? globalThis.localStorage;

export function loadState(storage = deviceStorage()) {
  let text = null;
  try {
    text = storage.getItem(STORAGE_KEY);
    if (text === null) return { state: defaultState(), problem: null };
    return { state: normalizeState(JSON.parse(text)), problem: null };
  } catch {
    // Données illisibles : on en garde une copie au lieu de les écraser.
    try {
      if (text !== null) storage.setItem(`${STORAGE_KEY}-illisible`, text);
    } catch { /* stockage indisponible : signalé à l'enregistrement */ }
    return { state: defaultState(), problem: text === null ? "stockage" : "illisible" };
  }
}

export function saveState(state, storage = deviceStorage()) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(storage = deviceStorage()) {
  storage.removeItem(STORAGE_KEY);
  storage.removeItem(`${STORAGE_KEY}-illisible`);
}

export function exportText(state) {
  return JSON.stringify(state, null, 2);
}

export function importText(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Ce fichier n'est pas un export de l'appli.");
  }
  return normalizeState(raw);
}
