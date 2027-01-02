// Synchronisation entre appareils, par iCloud, dans l'appli iOS. Fonctions pures : aucun lien avec la page ni avec iOS.
//
// Le suivi est découpé en éléments : "d/2027-01-05/weightKg" → 73.1, "s/2027-01-05/pull-a/0/leg-curl" → séries…
// Le registre garde, pour chacun, l'heure de son dernier changement et sa valeur : [heure, valeur].
// Quand deux registres se rencontrent, le changement le plus récent gagne, élément par élément. Un élément retiré
// reste dans le registre, sans valeur : [heure]. Sinon, il reviendrait de l'autre appareil.

import { workoutNamed } from "../data/program.js";
import { MEAL_IDS } from "../data/nutrition.js";
import { isDateKey } from "./rules.js";
import { MEASURES, TICKS, defaultState, emptyDay, isNew, normalizeState } from "./store.js";

export const RECORD_KEY = "muscle-5-semaines-icloud";
const FORMAT = 1; // à augmenter si les éléments changent de forme
const PROFILE = ["age", "sex", "heightCm", "startWeightKg", "health", "confirmed"];

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- Suivi ↔ éléments ---------- */

/** Une nouvelle personne n'a aucun élément : un appareil neuf ne change rien sur les autres. */
export function itemsOf(state) {
  if (isNew(state)) return {};
  const items = {};
  for (const key of PROFILE) items[`p/${key}`] = state.profile[key];
  if (state.profile.startChosen) items["p/startDate"] = state.profile.startDate;
  for (const [key, value] of Object.entries(state.plan)) if (value !== null) items[`r/${key}`] = value;

  const extra = state.kcalAdjustment - state.adjustments.reduce((total, a) => total + a.delta, 0);
  if (extra) items["k/extra"] = extra;
  for (const { week, date, delta } of state.adjustments) items[`k/${week}`] = { date, delta };

  for (const [date, day] of Object.entries(state.days)) {
    if (day.weightKg !== null) items[`d/${date}/weightKg`] = day.weightKg;
    for (const key of TICKS) if (day[key]) items[`d/${date}/${key}`] = true;
    for (const id of MEAL_IDS) if (day.meals[id]) items[`d/${date}/repas-${id}`] = true;
  }
  for (const { date, workoutId, completed, exercises } of state.sessions) {
    let rank = 0; // la même séance notée deux fois le même jour
    while (`s/${date}/${workoutId}/${rank}` in items) rank += 1;
    const path = `s/${date}/${workoutId}/${rank}`;
    items[path] = true;
    if (completed) items[`${path}/finie`] = true;
    // Un exercice ouvert sans série n'est pas partagé : il effacerait les séries notées sur l'autre appareil.
    for (const { id, sets, replaces } of exercises) {
      if (sets.length) items[`${path}/${id}`] = { sets: sets.map(({ kg, reps }) => [kg, reps]), ...(replaces && { replaces }) };
    }
  }
  for (const entry of state.measurements) {
    for (const key of MEASURES) if (entry[key] !== null) items[`m/${entry.date}/${key}`] = entry[key];
  }
  for (const food of Object.keys(state.shopping)) items[`c/${food}`] = true;
  return items;
}

// Ordre du programme ; un exercice inconnu passe à la fin.
function inOrder(workoutId, exercises) {
  const order = workoutNamed(workoutId)?.exercises.map((e) => e.id) ?? [];
  const place = (e) => (order.indexOf(e.replaces ?? e.id) + order.length + 1) % (order.length + 1);
  return exercises.sort((a, b) => place(a) - place(b));
}

/** @param local suivi affiché sur cet appareil : sa séance en cours reste au même endroit. */
export function stateFrom(items, local = null) {
  const raw = defaultState();
  const sessions = new Map();
  let extra = 0;
  for (const path of Object.keys(items).sort()) {
    const value = items[path];
    const [kind, a, b, rank, detail] = path.split("/");
    if (kind === "p") {
      raw.profile[a] = value;
      if (a === "startDate") raw.profile.startChosen = true;
    } else if (kind === "r") raw.plan[a] = value;
    else if (path === "k/extra") extra = value;
    else if (kind === "k" && isObject(value)) raw.adjustments.push({ week: Number(a), ...value });
    else if (kind === "d" && isDateKey(a)) {
      const day = (raw.days[a] ??= emptyDay());
      if (b.startsWith("repas-")) day.meals[b.slice(6)] = value;
      else day[b] = value;
    } else if (kind === "s" && detail === undefined) sessions.set(path, { date: a, workoutId: b, completed: false, exercises: [] });
    else if (kind === "s") {
      const session = sessions.get(`s/${a}/${b}/${rank}`); // absente : supprimée sur un autre appareil
      if (session && detail === "finie") session.completed = true;
      else if (session && Array.isArray(value?.sets)) {
        session.exercises.push({ id: detail, sets: value.sets.map(([kg, reps]) => ({ kg, reps })), ...(value.replaces && { replaces: value.replaces }) });
      }
    } else if (kind === "m") {
      let entry = raw.measurements.find((m) => m.date === a);
      if (!entry) raw.measurements.push(entry = { date: a });
      entry[b] = value;
    } else if (kind === "c") raw.shopping[a] = value;
  }
  raw.sessions = [...sessions.values()].map((s) => ({ ...s, exercises: inOrder(s.workoutId, s.exercises) }));
  raw.adjustments.sort((x, y) => x.week - y.week);
  raw.kcalAdjustment = raw.adjustments.reduce((total, x) => total + x.delta, extra);
  const state = normalizeState(raw);

  const unfinished = (s) => s?.sessions.findLast((session) => !session.completed);
  const [open, mine] = [unfinished(state), unfinished(local)];
  if (open && mine && open.date === mine.date && open.workoutId === mine.workoutId) {
    const slot = (e) => e.replaces ?? e.id;
    const sets = (session) => session.exercises.filter((e) => e.sets.length).map((e) => JSON.stringify(e)).sort();
    const untouched = same(sets(open), sets(mine));
    open.exercises.push(...mine.exercises.filter((e) => !e.sets.length && !open.exercises.some((o) => slot(o) === slot(e))));
    state.active = untouched ? local.active : { ...local.active, edit: null };
  }
  return state;
}

/* ---------- Registre ---------- */

const valuesOf = ({ items }) => Object.fromEntries(Object.entries(items).filter(([, entry]) => entry.length === 2).map(([path, [, value]]) => [path, value]));
const sameItems = (a, b) => {
  const paths = Object.keys(a);
  return paths.length === Object.keys(b).length && paths.every((path) => path in b && same(a[path], b[path]));
};

// Premier registre d'un appareil : les heures des changements passés sont inconnues, la date de chaque élément en tient lieu.
function firstItems(state) {
  const time = (path) => (isDateKey(path.split("/")[1]) ? Date.parse(`${path.split("/")[1]}T12:00Z`) : 1);
  return Object.fromEntries(Object.entries(itemsOf(state)).map(([path, value]) => [path, [time(path), value]]));
}

/**
 * Registre de cet appareil. on : synchronisation voulue ; known : appareils dont les changements sont déjà réunis ici ;
 * seen : dernier changement reçu d'un autre appareil.
 * Sans suivi lisible sur l'appareil, l'ancien registre ne compte plus : il ferait croire que tout a été effacé ici.
 */
export function loadRecord(storage, state, readable) {
  let saved = null;
  try { saved = JSON.parse(storage.getItem(RECORD_KEY)); } catch { /* illisible : on repart du suivi */ }
  const usable = isObject(saved?.items) && saved.format === FORMAT && readable;
  const device = usable ? saved.device : crypto.randomUUID();
  return {
    device, on: saved?.on !== false, seen: saved?.seen ?? null,
    known: usable && Array.isArray(saved.known) ? saved.known : [device], items: usable ? readItems(saved.items) : firstItems(state),
  };
}

/** Oublie les autres appareils : la prochaine rencontre sera traitée comme la première. */
export const unlink = (record) => ({ ...record, on: false, known: [record.device] });

export const saveRecord = (record, storage) => storage.setItem(RECORD_KEY, JSON.stringify({ format: FORMAT, ...record }));

const readItems = (items) => Object.fromEntries(Object.entries(items).filter(([, entry]) => Array.isArray(entry) && Number.isFinite(entry[0]) && entry.length <= 2));

/** Note dans le registre ce qui a changé dans le suivi. Renvoie le même registre si rien n'a changé. */
export function stampChanges(record, state, now) {
  const next = itemsOf(state);
  // Seulement les éléments que cette version comprend : ceux d'une version plus récente restent tels quels.
  const before = itemsOf(stateFrom(valuesOf(record)));
  const items = { ...record.items };
  let changed = false;
  for (const path of new Set([...Object.keys(before), ...Object.keys(next)])) {
    if (same(before[path], next[path])) continue;
    const time = Math.max(now, (items[path]?.[0] ?? 0) + 1); // même si l'heure de cet appareil retarde
    items[path] = path in next ? [time, next[path]] : [time];
    changed = true;
  }
  return changed ? { ...record, items } : record;
}

// À la même heure : une valeur gagne sur un retrait, puis l'exercice qui a le plus de séries, puis un ordre fixe.
function newest(a, b) {
  if (!a || !b) return a ?? b;
  if (a[0] !== b[0]) return a[0] > b[0] ? a : b;
  if (a.length !== b.length) return a.length > b.length ? a : b;
  const more = (a[1]?.sets?.length ?? 0) - (b[1]?.sets?.length ?? 0);
  if (more !== 0) return more > 0 ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

const isNoted = (path) => /^[dsm]\//.test(path);
const isSetting = (path) => /^[pr]\//.test(path);
const areRelated = (a, b) => a.known.some((device) => b.known.includes(device));
const noted = ({ items }) => Object.keys(items).filter((path) => isNoted(path) && items[path].length === 2).length;

/**
 * Réunit le registre de cet appareil et celui d'iCloud.
 * À la première rencontre de deux suivis, rien de noté ici ne se perd, et le profil vient de l'appareil qui a le plus de choses notées :
 * confirmer le profil sur un iPad neuf ne change pas la date de début de l'iPhone.
 */
export function mergeRecords(record, remote, now) {
  const items = {};
  const first = !areRelated(record, remote);
  const lead = first ? noted(record) - noted(remote) : 0;
  for (const path of new Set([...Object.keys(record.items), ...Object.keys(remote.items)])) {
    const [mine, theirs] = [record.items[path], remote.items[path]];
    items[path] = newest(mine, theirs);
    if (first && isNoted(path) && mine?.length === 2 && theirs?.length === 1) items[path] = [Math.max(now, theirs[0] + 1), mine[1]];
    if (lead > 0 && isSetting(path)) items[path] = [Math.max(now, (theirs?.[0] ?? 0) + 1), ...(mine ?? [0]).slice(1)];
    if (lead < 0 && isSetting(path)) items[path] = theirs ?? [now];
  }
  return { ...record, known: [...new Set([...record.known, ...remote.known])].sort(), items };
}

/* ---------- Échange avec iCloud ---------- */

export const cloudText = ({ device, known, items }) => JSON.stringify({ format: FORMAT, device, known, items });

/** @returns {{ device: string, known: string[], items: object } | { newer: true } | null} null : rien de lisible dans iCloud. */
export function readCloud(text) {
  let raw = null;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!isObject(raw)) return null;
  if (raw.format > FORMAT) return { newer: true };
  return isObject(raw.items) && Array.isArray(raw.known) ? { device: raw.device, known: raw.known, items: readItems(raw.items) } : null;
}

/**
 * Ce que cet appareil fait de ce qui arrive d'iCloud.
 * Déjà relié à d'autres appareils, il ne réunit pas un suivi qui n'en connaît aucun : c'est sans doute celui d'un autre compte.
 * @returns {{ record: object, state: object | null, send: boolean, stranger?: true }}
 *   state : null si rien ne change à l'écran ; send : iCloud n'a pas tout ; stranger : suivi étranger, laissé de côté.
 */
export function receive(record, state, remote, now) {
  if (!remote) return { record, state: null, send: Object.keys(record.items).length > 0 };
  if (record.known.length > 1 && !areRelated(record, remote)) return { record, state: null, send: false, stranger: true };
  const merged = mergeRecords(record, remote, now);
  if (remote.device !== record.device && !sameItems(merged.items, record.items)) merged.seen = now;
  const next = stateFrom(valuesOf(merged), state);
  return { record: merged, state: sameItems(itemsOf(next), itemsOf(state)) ? null : next, send: !sameItems(merged.items, remote.items) || !same(merged.known, remote.known) };
}
