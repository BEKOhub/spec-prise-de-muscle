// Lecture, écriture, export et import. Tout reste dans le localStorage du téléphone.

import { DEFAULT_START } from "../data/program.js";
import { KCAL_LIMITS, KCAL_STEP, MEAL_IDS } from "../data/nutrition.js";
import { isDateKey, nextMonday } from "./rules.js";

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
    profile: { heightCm: 173, startWeightKg: 72, age: 30, startDate: DEFAULT_START, health: "aucun", confirmed: false },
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
  return [{ date: session.date, workoutId: session.workoutId, completed: session.completed === true, exercises }];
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
  if (isDateKey(profile.startDate)) state.profile.startDate = nextMonday(profile.startDate);
  if (profile.health === "oui") state.profile.health = "oui";
  state.profile.confirmed = profile.confirmed === true;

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
    for (const key of ["creatine", "water", "sleepOk"]) day[key] = value[key] === true;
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

/* ---------- Stockage ---------- */

export function loadState(storage = globalThis.localStorage) {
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

export function saveState(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(storage = globalThis.localStorage) {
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
