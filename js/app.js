// Navigation et écrans.

import {
  FOCUS, GEAR, PROGRAMS, RHYTHMS, TARGET_GAIN, TEXTS, TRAINING_DAYS, WEEKS, WEEK_COUNT, exerciseName, knownExerciseIds, workoutNamed,
} from "../data/program.js";
import { MOVES, MUSCLES } from "../data/moves.js";
import {
  FOODS, GROUPS, NOTES, SUPPLEMENTS, SUPPLEMENT_NOTES, alternativesTo, cookingFor, equivalent, menuFor, shoppingFor, totalsOf,
} from "../data/nutrition.js";
import {
  FOLLOW_MENU, MIN_WEIGHINGS, addDays, adviceFor, comparePerformances, endDate, estimatedExpenditure, followedDays, goodNights, hasImproved,
  performancesOf, plannedSets, programFor, programPosition, repsInReserve, reviewWeek, sessionMinutes, sessionRecap, sessionsOfWeek, slotEntries, slotSetCount,
  targetsFor, toKey, weekAverage, weekScore, weekWeights, weeklyChange, weightReview, workoutOfDay,
} from "./rules.js";
import {
  LIMITS, MEASURES, clearState, defaultState, emptyDay, exportText, importText, isBlank, isNew, loadState, mergeStates, newActive, saveState, settleStart,
  STORAGE_KEY,
} from "./store.js";
import { cloudText, loadRecord, readCloud, receive, saveRecord, stampChanges, unlink } from "./sync.js";
import { fr, longDate, shortDate, svg, weekLabel, weightChart } from "./chart.js";

const $ = (id) => document.getElementById(id);
const todayKey = () => toKey(new Date());

const native = globalThis.muscleNative ?? null; // présent dans l'appli iOS seulement (ios/Muscle/pont.js)
let { state, problem } = loadState();
let shownDay = todayKey();
// day = jour passé affiché dans Aujourd'hui ; fix = séance finie à corriger ; recap = séance qui vient de finir.
const ui = { tab: "aujourdhui", food: "menu", editMeal: null, settings: false, day: null, fix: null, recap: null, open: new Set(), kgError: false };

// Sur iPad il y a la place : le détail des séances est ouvert d'office.
if (matchMedia("(min-width: 740px) and (min-height: 500px)").matches) Object.values(PROGRAMS).flatMap((p) => p.workouts).forEach((workout) => ui.open.add(`seance-${workout.id}`));

/* ---------- Outils ---------- */

// Espaces insécables du français : « : », « ? » ou une unité ne passent jamais seuls à la ligne.
const nbsp = (text) => text
  .replace(/ (?=[:;?!%»×])/g, "\u00a0")
  .replace(/« /g, "«\u00a0")
  .replace(/(?<=\d) (?=(?:kcal|kg|mg|µg|g|ml|L|cm|h|min|reps?|séries?)(?![\p{L}\d]))/gu, "\u00a0");

// Crée un élément. Le texte passe toujours par des nœuds texte : rien n'est interprété comme du HTML.
function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else element.setAttribute(name, value === true ? "" : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    element.append(typeof child === "string" ? nbsp(child) : child);
  }
  return element;
}

const signed = (number, unit, digits = 1, min = 0) => `${number > 0 ? "+" : number < 0 ? "−" : ""}${fr(Math.abs(number), digits, min)} ${unit}`;
const plural = (count, word) => `${count} ${word}${count > 1 ? "s" : ""}`;
const restText = (seconds) => {
  const [min, sec] = [Math.floor(seconds / 60), seconds % 60];
  return min ? `${min} min${sec ? ` ${sec}` : ""}` : `${sec} s`;
};

const durationText = (minutes) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}`);

function save() {
  settleStart(state, todayKey());
  if (!saveState(state)) problem = "stockage";
  shareChanges();
}

function update(change, options) {
  change(state);
  save();
  render(options);
}

function day(date) {
  return state.days[date] ?? emptyDay();
}

function editDay(date, change) {
  state.days[date] ??= emptyDay();
  change(state.days[date]);
}

function go(tab, options = {}) {
  Object.assign(ui, { tab, settings: false, day: null, fix: null, recap: null, kgError: false }, options);
  render({ top: true });
}

let toastTimer = 0;
function toast(text) {
  $("annonce").textContent = nbsp(text);
  $("annonce").classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("annonce").classList.remove("visible"), 3500);
}

// Boîte de dialogue : renvoie la valeur du bouton touché, ou null si elle est fermée autrement.
function openDialog({ title, body, buttons, layout }) {
  return new Promise((resolve) => {
    let answer = null;
    const dialog = h("dialog", { "aria-labelledby": "question" },
      h("h2", { id: "question" }, title),
      body,
      h("div", { class: layout }, buttons.map(({ label, value, kind = "", id }) => h("button", {
        class: `bouton ${kind}`, id, onclick: () => { answer = value; dialog.close(); },
      }, label))));
    dialog.addEventListener("close", () => { dialog.remove(); resolve(answer); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

function ask({ title, text, ok, danger = false }) {
  return openDialog({
    title, body: text && h("p", {}, text), layout: "duo",
    buttons: [{ label: "Annuler", value: false, kind: "secondaire" }, { label: ok, value: true, kind: danger ? "danger" : "" }],
  });
}

/* ---------- iCloud (appli iOS) : le même suivi sur tous les appareils, voir js/sync.js ---------- */

const cloud = native?.cloud ?? null;
const cloudOn = () => Boolean(cloud && record.on);
let record = cloud && loadRecord(native, state, problem === null && native.getItem(STORAGE_KEY) !== null);
let cloudProblem = null;
let waiting = null; // reçu au mauvais moment : appliqué juste après
let sendTimer = 0;

const CLOUD_PROBLEMS = {
  version: "Ton autre appareil a une version plus récente de HMuscle. Mets celui-ci à jour dans TestFlight pour reprendre la synchronisation.",
  compte: "iCloud contient un autre suivi que le tien : le compte Apple a sans doute changé. La synchronisation s'est arrêtée, rien n'a été mélangé. Coche la case seulement si tu veux réunir les deux.",
  place: "iCloud refuse d'enregistrer ton suivi, par manque de place. Il reste complet sur cet appareil.",
};

function shareChanges() {
  if (!cloud) return;
  const next = stampChanges(record, state, Date.now());
  if (next === record) return;
  record = next;
  saveRecord(record, native);
  clearTimeout(sendTimer);
  sendTimer = setTimeout(sendToCloud, 2000);
}

function sendToCloud() {
  clearTimeout(sendTimer);
  sendTimer = 0;
  if (cloudOn() && cloudProblem !== "version") cloud.write(cloudText(record));
}

// Ne change rien sous les doigts : ni pendant une saisie ou un appui, ni derrière une question.
const isBusy = () => document.activeElement?.type === "text" || document.querySelector("dialog") !== null || Date.now() - lastTouch < 1000;

// Renvoie true si le suivi affiché a changé.
function takeFromCloud(text) {
  if (!cloudOn()) return false;
  const remote = readCloud(text);
  cloudProblem = remote?.newer ? "version" : null;
  if (remote?.newer) return false;
  // D'abord noter ce qui a changé ici, même si l'appli a été fermée entre les deux enregistrements.
  const result = receive(stampChanges(record, state, Date.now()), state, remote, Date.now());
  if (result.stranger) {
    pauseCloud();
    return false;
  }
  record = result.record;
  if (result.state) {
    state = result.state;
    if (problem === "illisible") problem = null;
    if (!saveState(state)) problem = "stockage";
  }
  saveRecord(record, native);
  if (result.send) sendToCloud();
  return result.state !== null;
}

function pauseCloud() {
  cloudProblem = "compte";
  record = unlink(record);
  saveRecord(record, native);
}

function cloudChanged({ detail }) {
  cloud.text = detail.texte;
  if (detail.raison === "compte" && record.on) pauseCloud();
  waiting = isBusy() ? detail : null;
  if (waiting) return;
  const changed = !detail.raison && takeFromCloud(detail.texte);
  if (detail.raison === "place") cloudProblem = "place";
  if (changed || ui.settings) render();
  if (changed) toast("Suivi mis à jour par iCloud.");
}

function cloudSwitch() {
  const seen = record.seen && new Date(record.seen);
  return [
    h("div", { class: "liste" }, checkRow({
      id: "icloud", checked: record.on, title: "Synchroniser avec iCloud", detail: "Le même suivi sur ton iPhone et ton iPad, avec le même compte Apple.",
      onchange: (event) => {
        record.on = event.target.checked;
        cloudProblem = null;
        saveRecord(record, native);
        takeFromCloud(cloud.text);
        render();
      },
    })),
    cloudProblem ? h("p", { class: "note orange" }, mark("orange"), h("span", {}, CLOUD_PROBLEMS[cloudProblem]))
      : record.on && h("p", { class: "discret" }, seen
        ? `Dernier changement reçu de ton autre appareil : ${longDate(toKey(seen))} à ${seen.getHours()} h ${String(seen.getMinutes()).padStart(2, "0")}.`
        : "Rien reçu d'un autre appareil pour l'instant."),
  ];
}

/* ---------- Programme et repas de la personne ---------- */

const program = () => programFor(state.plan, state.profile.startDate);
const targets = () => targetsFor(state.profile, state.plan.days.length);
const menu = (adjustment = state.kcalAdjustment) => menuFor({ kcal: targets().kcal.value, custom: state.plan.menu, adjustment });

const amount = (qty, unit) => {
  if ((unit === "g" || unit === "ml") && qty >= 1000) return `${fr(qty / 1000, 2)} ${unit === "g" ? "kg" : "L"}`;
  return unit ? `${fr(qty, 0)} ${unit}` : fr(qty, 1);
};
// « 150 g de blanc de poulet », « 3 œufs », « 1 dose de whey ».
const foodText = ({ food, qty }) => {
  const { of, unit } = FOODS[food];
  return `${amount(qty, unit)} ${Array.isArray(of) ? of[qty >= 2 ? 1 : 0] : of}`;
};

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const small = (text) => text[0].toLowerCase() + text.slice(1);
const listText = (items) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} et ${items.at(-1)}` : items.join(""));
const restDays = (days) => listText(WEEK_ORDER.filter((d) => !days.includes(d)).map((d) => WEEKDAYS[d]));

/* ---------- Mouvement 3D ---------- */

const movie = h("canvas", { role: "img" }); // une seule image 3D, déplacée là où il faut
let player = null;
let loading = null;

function loadPlayer() {
  loading ??= import("./figure.js").then(({ createPlayer }) => {
    player = createPlayer(movie);
    const dark = matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", () => player.setDark(dark.matches));
    player.setDark(dark.matches);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) Object.assign(player, { still: true, playing: false });
    mountMove();
  }).catch(() => {
    // Appareil sans 3D : l'appli marche comme avant, sans les animations.
    document.documentElement.classList.add("sans-3d");
  });
}

// Met l'animation dans la fenêtre ouverte, sinon dans l'écran affiché.
function mountMove() {
  const spot = document.querySelector("dialog [data-mouvement]") ?? document.querySelector("#ecran [data-mouvement]");
  if (!spot) return;
  if (!player) {
    loadPlayer();
    return;
  }
  const id = spot.dataset.mouvement;
  spot.prepend(movie);
  movie.setAttribute("aria-label", `Animation 3D : ${exerciseName(id)}`);
  player.show(id);
}

// planned : propose aussi de garder le remplacement pour de bon, à la place de cet exercice du programme.
function openMove(id, swapId, planned = null) {
  let shown = id;
  let grab = null;
  const view = h("div", {
    class: "mouvement-vue", "data-mouvement": id,
    onpointerdown: (event) => { grab = event.clientX; view.setPointerCapture(event.pointerId); },
    onpointermove: (event) => {
      if (grab === null) return;
      player?.rotate(((grab - event.clientX) * 220) / view.clientWidth);
      grab = event.clientX;
    },
    onpointerup: () => { grab = null; },
    onpointercancel: () => { grab = null; },
  });
  const title = h("h2", { id: "question" });
  const facts = h("ul", { class: "muscles" });
  const pause = h("button", { class: "bouton secondaire", id: "mouvement-pause", onclick: () => { player.playing = !player.playing; fill(); } });
  const other = h("button", { class: "bouton lien", id: "mouvement-autre", onclick: () => { shown = shown === id ? swapId : id; fill(); } });
  const always = h("button", {
    class: "bouton lien", id: "mouvement-toujours",
    onclick: () => { dialog.close(); changePlan((plan) => { plan.swaps = plan.swaps.includes(planned) ? plan.swaps.filter((x) => x !== planned) : [...plan.swaps, planned]; }); },
  });
  const dialog = h("dialog", { class: "mouvement-grand", "aria-labelledby": "question" },
    title, view, h("p", { class: "discret" }, "Fais glisser le doigt sur l'image pour tourner autour."), facts,
    h("div", { class: "duo" }, pause, h("button", { class: "bouton", id: "mouvement-fermer", onclick: () => dialog.close() }, "Fermer")), other, planned && always);

  function fill() {
    const { main, also = [] } = MOVES[shown];
    const names = (list) => list.map((muscle) => MUSCLES[muscle]).join(", ");
    title.textContent = nbsp(exerciseName(shown));
    view.dataset.mouvement = shown;
    facts.replaceChildren(
      h("li", { class: "principal" }, h("strong", {}, "Travaille surtout : "), names(main)),
      ...(also.length ? [h("li", {}, h("strong", {}, "Aide : "), names(also))] : []));
    pause.textContent = player?.playing === false ? "Lire" : "Pause";
    other.textContent = nbsp(shown === id ? `Voir le remplacement : ${exerciseName(swapId)}` : `Revenir à : ${exerciseName(id)}`);
    always.hidden = shown === id;
    always.textContent = nbsp(`Toujours faire : ${exerciseName(swapId)}`);
    mountMove();
  }
  const before = player?.playing;
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (player && before !== undefined) player.playing = before;
    mountMove();
  });
  document.body.append(dialog);
  dialog.showModal();
  if (player && !matchMedia("(prefers-reduced-motion: reduce)").matches) player.playing = true;
  fill();
}

/* ---------- Mise en page ---------- */

// Deux colonnes sur iPad, une seule sur téléphone (gauche puis droite). Une colonne vide disparaît.
function columns(left, right) {
  const keep = (list) => [list].flat(Infinity).filter(Boolean);
  const [a, b] = [keep(left), keep(right)];
  if (!a.length || !b.length) return [...a, ...b];
  return h("div", { class: "colonnes" }, h("div", { class: "colonne" }, a), h("div", { class: "colonne" }, b));
}

function fold(id, summary, ...children) {
  return h("details", {
    class: "pli", open: ui.open.has(id),
    ontoggle: (event) => ui.open[event.currentTarget.open ? "add" : "delete"](id),
  }, h("summary", {}, summary), h("div", { class: "pli-corps" }, children));
}

function parseNumber(text) {
  const clean = text.trim().replace(",", ".");
  return /^\d+(\.\d*)?$/.test(clean) ? Number(clean) : NaN;
}

// Champ numérique enregistré pendant la frappe, sans redessiner l'écran : sinon le bouton
// touché juste après la saisie serait remplacé avant de recevoir le clic.
function numberField({ id, label, value, limits, unit, optional = false, whole = false, placeholder, bare = false, onsave }) {
  const [min, max] = limits;
  const isValid = (number) => number >= min && number <= max && (!whole || Number.isInteger(number));
  const error = h("span", { class: "erreur", id: `${id}-erreur` });
  const input = h("input", {
    id, type: "text", inputmode: "decimal", autocomplete: "off", placeholder,
    value: value === null ? "" : fr(value, 2), "aria-describedby": `${id}-erreur`, "aria-label": bare ? label : null,
    onfocus: () => input.select(),
    onkeydown: (event) => { if (event.key === "Enter") input.blur(); },
    oninput: () => {
      const number = parseNumber(input.value);
      const empty = input.value.trim() === "";
      const valid = isValid(number);
      if (valid || (empty && optional)) {
        error.textContent = "";
        input.removeAttribute("aria-invalid");
      }
      if (valid) onsave(number);
      else if (optional) onsave(null);
      save();
    },
    onchange: () => {
      const number = parseNumber(input.value);
      if ((input.value.trim() === "" && optional) || isValid(number)) return;
      error.textContent = `Entre un nombre ${whole ? "entier " : ""}de ${min} à ${max}.`;
      input.setAttribute("aria-invalid", "true");
    },
  });
  const box = h("span", { class: "champ-boite" }, input, unit && h("span", { class: "unite" }, unit));
  return bare ? h("div", { class: "champ-nu" }, box, error) : h("div", { class: "champ" }, h("label", { for: id }, label), box, error);
}

function checkRow({ id, checked, title, detail, side, onchange }) {
  return h("label", { class: "case", for: id },
    h("input", { type: "checkbox", id, checked, onchange }),
    h("span", { class: "case-texte" }, h("span", { class: "case-titre" }, title), detail && h("span", { class: "discret" }, detail)),
    side && h("span", { class: "case-cote" }, side));
}

const MARKS = { vert: ["✓", "Bien"], orange: ["–", "Moyen"], rouge: ["!", "À améliorer"], neutre: ["i", ""] };
const mark = (color) => h("span", { class: `pastille ${color}`, "aria-hidden": "true" }, MARKS[color][0]);

// La barre se charge d'un disque par semaine.
function barbell(week) {
  const drawing = svg("svg", { viewBox: "0 0 132 56", class: "barre", "aria-hidden": "true" });
  drawing.append(svg("rect", { x: 0, y: 25, width: 132, height: 6, rx: 3, class: "tige" }), svg("rect", { x: 18, y: 18, width: 7, height: 20, rx: 2, class: "tige" }));
  for (let i = 1; i <= WEEK_COUNT; i += 1) {
    const height = 60 - i * 7;
    drawing.append(svg("rect", { x: 14 + i * 16, y: 28 - height / 2, width: 12, height, rx: 3.5, class: i <= week ? "disque charge" : "disque" }));
  }
  return drawing;
}

/* ---------- Données de la séance en cours ---------- */

const activeSession = () => state.sessions.findLast((session) => !session.completed) ?? null;
const workoutById = (id) => program().find((workout) => workout.id === id) ?? workoutNamed(id);
const weekOf = (date) => Math.max(programPosition(state.profile.startDate, date).week, 1);
const history = (id, except = null) =>
  performancesOf(id, { sessions: state.sessions, workouts: program(), startDate: state.profile.startDate, except });

function setsText(sets) {
  const groups = [];
  for (const { kg, reps } of sets) {
    if (groups.at(-1)?.kg === kg) groups.at(-1).reps.push(reps);
    else groups.push({ kg, reps: [reps] });
  }
  return groups.map((g) => `${g.kg ? `${fr(g.kg, 2)} kg` : "sans charge"} × ${g.reps.join(", ")}`).join(" puis ");
}

function startWorkout(workoutId) {
  update((s) => {
    s.sessions.push({ date: todayKey(), workoutId, completed: false, exercises: [] });
    s.active = newActive();
    ui.tab = "seance";
  }, { top: true });
}

async function finishWorkout() {
  const session = activeSession();
  const { exercises, name } = workoutById(session.workoutId);
  const week = weekOf(session.date);
  const missing = exercises.reduce((n, e) => n + Math.max(plannedSets(e, week) - slotSetCount(session, e.id), 0), 0);
  const empty = session.exercises.every((entry) => !entry.sets.length);
  if (empty) {
    if (!await ask({ title: "Quitter la séance ?", text: "Aucune série notée : la séance ne sera pas enregistrée.", ok: "Quitter" })) return;
  } else if (missing) {
    if (!await ask({ title: "Terminer la séance ?", text: `Il reste ${plural(missing, "série")} à faire. Ce que tu as noté sera gardé.`, ok: "Terminer" })) return;
  }
  update((s) => {
    if (empty) s.sessions = s.sessions.filter((item) => item !== session);
    else {
      session.exercises = session.exercises.filter((entry) => entry.sets.length);
      session.completed = true;
    }
    s.active = null;
    Object.assign(ui, { tab: "aujourdhui", recap: empty ? null : session });
  }, { top: true });
  if (!empty) toast(`${name} enregistrée.`);
}

/* ---------- Séance finie : bilan et correction ---------- */

const trendText = ({ kg, reps }) => [kg && signed(kg, "kg", 2), reps && signed(reps, Math.abs(reps) > 1 ? "reps" : "rep", 0)].filter(Boolean).join(", ") || "Stable";
const sessionName = (session) => workoutById(session.workoutId)?.name ?? "Séance";
const openFix = ({ date, workoutId }) => { ui.fix = { date, workoutId }; render({ top: true }); };

// Ce qui a monté depuis la fois d'avant. Rien sur les baisses : elles arrivent, et le conseil de l'exercice s'en occupe.
function recapCard(session) {
  const { sets, exercises } = sessionRecap(session, { sessions: state.sessions, workouts: program(), startDate: state.profile.startDate });
  const better = exercises.filter((e) => e.up || e.record);
  const text = better.length ? `${plural(better.length, "exercice")} en hausse depuis la fois d'avant.`
    : exercises.every((e) => e.first) ? "Ces charges servent de départ. La prochaine fois, essaie 1 rep de plus."
    : "Pas de hausse cette fois, c'est normal. Ce qui compte, c'est de revenir.";
  return h("section", { class: "carte", id: "bilan-seance" },
    h("div", { class: "ligne" }, h("h2", {}, `Bilan de ${workoutById(session.workoutId)?.name ?? "la séance"}`),
      h("button", { class: "bouton secondaire petit", id: "corriger", onclick: () => openFix(session) }, "Corriger")),
    h("p", {}, h("strong", {}, `${plural(sets, "série")} ${sets > 1 ? "notées" : "notée"}. `), text),
    better.length > 0 && h("ul", { class: "hausses" }, better.map((e) => h("li", {},
      h("span", {}, exerciseName(e.id)),
      h("span", { class: "hausse" }, h("strong", {}, e.up ? trendText(e) : `${fr(e.max, 2)} kg`), e.record && h("span", { class: "record" }, "Record"))))));
}

// Corrige une séance finie : charges, reps, séries en trop ou oubliées. Chaque changement est enregistré tout de suite.
function viewFix() {
  const session = state.sessions.find((s) => s.completed && s.date === ui.fix.date && s.workoutId === ui.fix.workoutId);
  const close = () => { ui.fix = null; render({ top: true }); };
  if (!session) {
    ui.fix = null;
    return TABS[ui.tab][1]();
  }
  const total = session.exercises.reduce((n, entry) => n + entry.sets.length, 0);
  const missing = (workoutById(session.workoutId)?.exercises ?? []).filter((e) => !slotEntries(session, e.id).length);
  const label = `${sessionName(session)}, ${longDate(session.date)}`;

  const remove = async () => {
    if (!await ask({ title: "Supprimer cette séance ?", text: `${label} : ${plural(total, "série")}. Elle sera effacée de ton historique.`, ok: "Supprimer", danger: true })) return;
    update((s) => { s.sessions = s.sessions.filter((item) => item !== session); ui.fix = null; }, { top: true });
    toast("Séance supprimée.");
  };
  const addExercise = (id) => {
    const { repMin } = missing.find((e) => e.id === id);
    const { kg, reps } = history(id, session).at(-1)?.sets[0] ?? { kg: 0, reps: repMin };
    update(() => session.exercises.push({ id, sets: [{ kg, reps }] }));
  };

  return [
    h("header", { class: "titre" },
      h("div", { class: "ligne" }, h("h1", {}, "Corriger"), h("button", { class: "bouton secondaire petit", id: "fini-corriger", onclick: close }, "‹ Retour")),
      h("p", {}, `${label}.`), h("p", { class: "discret" }, "Chaque changement est enregistré tout de suite.")),
    h("div", { class: "corrections" }, session.exercises.map((entry, i) => h("section", { class: "carte" },
      h("h2", {}, exerciseName(entry.id)),
      h("ol", { class: "correction" }, entry.sets.map((set, k) => h("li", {},
        h("span", { class: "discret", "aria-hidden": "true" }, String(k + 1)),
        numberField({ id: `kg-${i}-${k}`, label: `Série ${k + 1}, charge en kg`, bare: true, unit: "kg", value: set.kg, limits: LIMITS.kg, onsave: (kg) => { set.kg = kg; } }),
        numberField({ id: `reps-${i}-${k}`, label: `Série ${k + 1}, reps`, bare: true, unit: "reps", value: set.reps, limits: LIMITS.reps, whole: true, onsave: (reps) => { set.reps = reps; } }),
        h("button", {
          class: "rond", id: `retirer-${i}-${k}`, "aria-label": `Retirer la série ${k + 1}`, disabled: total === 1,
          onclick: () => update(() => {
            entry.sets.splice(k, 1);
            session.exercises = session.exercises.filter((item) => item.sets.length);
          }),
        }, "×")))),
      h("button", { class: "bouton lien", id: `serie-en-plus-${i}`, onclick: () => update(() => entry.sets.push({ ...entry.sets.at(-1) })) }, "+ Ajouter une série")))),
    missing.length > 0 && h("section", { class: "carte" },
      h("h2", {}, "Un exercice oublié ?"),
      h("span", { class: "champ-boite" }, h("select", { id: "exercice-en-plus", "aria-label": "Ajouter un exercice", onchange: (event) => addExercise(event.target.value) },
        h("option", { value: "", selected: true, disabled: true }, "Ajouter un exercice…"),
        missing.map((e) => h("option", { value: e.id }, e.name))))),
    h("button", { class: "bouton danger-lien", id: "supprimer-seance", onclick: remove }, "Supprimer cette séance"),
  ];
}

/* ---------- Écran 1 : Aujourd'hui ---------- */

function weekPlan(week) {
  const plan = WEEKS[week - 1];
  const rir = plan.rirMachine ? `${plan.rirMachine} sur machines et poulies, ${plan.rir} ailleurs` : plan.rir;
  return h("dl", { class: "faits" },
    h("div", {}, h("dt", {}, "But"), h("dd", {}, plan.goal)),
    h("div", {}, h("dt", {}, "Séries"), h("dd", {}, plan.sets)),
    h("div", {}, h("dt", {}, "Reps en réserve"), h("dd", {}, rir)));
}

// Nom du jour, compté depuis le début du programme : 0 = premier jour de la semaine.
const dayName = (offset) => longDate(addDays(state.profile.startDate, offset)).split(" ")[0];

// Date de l'affiche, avec un accès à hier pour noter un oubli.
function posterDate(today) {
  const yesterday = addDays(today, -1);
  const open = yesterday >= state.profile.startDate && yesterday <= endDate(state.profile.startDate);
  return h("div", { class: "affiche-jour" },
    h("p", { class: "affiche-date" }, longDate(today)),
    open && h("button", { class: "bouton petit voile", id: "hier", "aria-label": "Hier : noter un oubli", onclick: () => { ui.day = yesterday; render({ top: true }); } }, "‹ Hier"));
}

function todayPoster(today, position) {
  const { startDate } = state.profile;
  const running = activeSession();
  const plan = workoutOfDay({ startDate, today, sessions: state.sessions, workouts: program() });
  const lastDay = position.dayIndex === 6;

  let body;
  if (running) {
    const workout = workoutById(running.workoutId);
    body = [
      h("div", {},
        h("h1", { class: "affiche-titre" }, workout.name),
        h("p", {}, running.date === today ? "Séance en cours" : `Séance commencée ${longDate(running.date)}, pas encore terminée`)),
      h("div", {}, h("button", { class: "bouton clair", id: "reprendre", onclick: () => go("seance") }, "Reprendre la séance")),
    ];
  } else if (plan.status === "a-faire") {
    const { workout } = plan;
    body = [
      h("div", {},
        h("h1", { class: "affiche-titre" }, workout.name),
        h("p", {}, `${workout.focus}.`),
        h("p", {}, `Environ ${durationText(sessionMinutes(workout, position.week))}, ${workout.exercises.length} exercices`),
        h("p", {}, `But de la semaine : ${small(WEEKS[position.week - 1].goal)}.`),
        plan.late && h("p", {}, `Prévue ${dayName(workout.day)}, décalée à aujourd'hui.`),
        today.endsWith("-01-01") && h("p", {}, TEXTS.holiday)),
      h("div", {}, h("button", { class: "bouton clair", id: "commencer", onclick: () => startWorkout(workout.id) }, "Commencer la séance")),
    ];
  } else if (plan.status === "fait") {
    body = h("div", {},
      h("h1", { class: "affiche-titre" }, `${plan.workout?.name ?? "Séance"} : fait ✓`),
      h("p", {}, plan.next ? `Prochaine séance : ${plan.next.name}.` : `Les ${state.plan.days.length} séances de la semaine sont faites.`));
  } else {
    body = h("div", {},
      h("h1", { class: "affiche-titre" }, "Repos"),
      h("p", {}, lastDay ? "Bilan de la semaine : 5 min." : `${TEXTS.rest}.`),
      plan.next && !lastDay && h("p", {}, `Prochaine séance : ${plan.next.name}, ${dayName(plan.next.day)}.`));
  }
  return h("section", { class: "affiche" },
    posterDate(today),
    h("div", { class: "affiche-semaine" }, h("p", {}, `Semaine ${position.week} / ${WEEK_COUNT}`), barbell(position.week)),
    h("div", { class: "affiche-corps" }, body));
}

function profileFields(prefix, onsaved = () => {}) {
  const set = (key) => (value) => { state.profile[key] = value; onsaved(); };
  const { age, heightCm, startWeightKg } = state.profile;
  return h("div", { class: "trio" },
    numberField({ id: `${prefix}-age`, label: "Âge", unit: "ans", value: age, limits: LIMITS.age, onsave: set("age") }),
    numberField({ id: `${prefix}-taille`, label: "Taille", unit: "cm", value: heightCm, limits: LIMITS.heightCm, onsave: set("heightCm") }),
    numberField({ id: `${prefix}-poids`, label: "Poids de départ", unit: "kg", value: startWeightKg, limits: LIMITS.weightKg, onsave: set("startWeightKg") }),
    selectField({ id: `${prefix}-sexe`, label: "Sexe", value: state.profile.sex, options: [["homme", "Homme"], ["femme", "Femme"]], onpick: (value) => update((s) => { s.profile.sex = value; }) }));
}

function selectField({ id, label, value, options, onpick }) {
  return h("div", { class: "champ" }, h("label", { for: id }, label), h("span", { class: "champ-boite" },
    h("select", { id, onchange: (event) => onpick(event.target.value) },
      options.map(([key, name]) => h("option", { value: key, selected: key === value }, name)))));
}

// Une séance en cours garde ses exercices : le programme ne change pas pendant ce temps.
function changePlan(change) {
  if (activeSession()) {
    toast("Termine d'abord ta séance en cours.");
    render();
    return;
  }
  update((s) => change(s.plan));
}

// Les 3 réglages de l'entraînement : jours, muscle prioritaire, rythme.
function trainingFields(prefix) {
  const { days, focus, rhythm } = state.plan;
  const toggle = (d) => () => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => a - b);
    if (next.length < TRAINING_DAYS.min) toast(`Garde au moins ${TRAINING_DAYS.min} jours d'entraînement.`);
    else if (next.length > TRAINING_DAYS.max) toast("Garde au moins 1 jour de repos par semaine.");
    else changePlan((plan) => { plan.days = next; });
  };
  return [
    h("fieldset", { class: "choix" },
      h("legend", {}, "Tes jours d'entraînement"),
      h("div", { class: "jours" }, WEEK_ORDER.map((d) => h("button", {
        class: "jour", type: "button", id: `${prefix}-jour-${d}`, "aria-pressed": String(days.includes(d)), "aria-label": capital(WEEKDAYS[d]), onclick: toggle(d),
      }, capital(WEEKDAYS[d].slice(0, 3))))),
      h("p", { class: "discret" }, `${days.length} séances : ${PROGRAMS[days.length].name}. Repos : ${restDays(days)}.`)),
    h("div", { class: "duo" },
      selectField({
        id: `${prefix}-priorite`, label: "Muscle prioritaire", value: focus, options: Object.entries(FOCUS).map(([id, { name }]) => [id, name]),
        onpick: (value) => changePlan((plan) => { plan.focus = value; }),
      }),
      selectField({
        id: `${prefix}-rythme`, label: "Rythme", value: rhythm, options: Object.entries(RHYTHMS).map(([id, { name }]) => [id, name]),
        onpick: (value) => changePlan((plan) => { plan.rhythm = value; }),
      })),
    h("p", { class: "discret" }, `${FOCUS[focus].ids.length ? "Priorité : 1 série de plus sur les exercices de ce muscle. " : ""}Léger : 1 série de moins partout.`),
  ];
}

function healthChoice(prefix) {
  const option = (value, label) => h("label", { class: "option" },
    h("input", {
      type: "radio", name: `${prefix}-sante`, id: `${prefix}-sante-${value}`, checked: state.profile.health === value,
      onchange: () => update((s) => { s.profile.health = value; }),
    }), h("span", {}, label));
  return h("fieldset", { class: "choix" },
    h("legend", {}, "Allergie, blessure ou problème de santé ?"),
    h("div", { class: "duo" }, option("aucun", "Aucun"), option("oui", "Oui")),
    state.profile.health === "oui"
      ? h("p", { class: "note orange" }, TEXTS.medical, " En cas d'allergie, regarde aussi les échanges dans Repas.")
      : h("p", { class: "discret" }, TEXTS.medical));
}

// Première ouverture : la date de début d'abord, car les séances et les bilans en dépendent.
function startCard(today) {
  const { startDate, startChosen } = state.profile;
  const { phase, week } = programPosition(startDate, today);
  const option = (id, label, checked, choice) => h("label", { class: "option" },
    h("input", { type: "radio", name: "depart", id, checked, onchange: () => update((s) => { Object.assign(s.profile, choice); }) }), h("span", {}, label));
  const [first] = program();
  const firstDay = addDays(startDate, first.day);
  const when = { [today]: "aujourd'hui", [addDays(today, 1)]: "demain" }[firstDay] ?? longDate(firstDay);
  return h("section", { class: "carte" },
    h("fieldset", { class: "choix" },
      h("legend", {}, h("h2", {}, "Tu commences quand ?")),
      h("div", { class: "duo" },
        option("depart-aujourdhui", "Aujourd'hui", !startChosen, { startChosen: false }),
        option("depart-autre", "Autre jour", startChosen, { startDate: addDays(today, 1), startChosen: true }))),
    startChosen && startField("depart-date"),
    phase === "apres" ? h("p", { class: "note orange" }, "Avec cette date, les 5 semaines sont déjà finies. Choisis un jour plus récent.")
      : h("p", { class: "discret" }, startDate < today ? `Tu arriveras directement en semaine ${week} / ${WEEK_COUNT}.`
        : `Première séance ${when} : ${first.name}. Dernier jour : ${longDate(endDate(startDate))}.`));
}

function welcomeCard() {
  if (state.profile.confirmed) return null;
  return h("section", { class: "carte" },
    h("h2", {}, "Vérifie ton profil"),
    h("p", { class: "discret" }, "Le programme et les repas s'adaptent à toi. Tu peux tout changer plus tard dans Réglages."),
    profileFields("accueil"),
    trainingFields("accueil"),
    healthChoice("accueil"),
    h("button", { class: "bouton", id: "confirmer", onclick: () => update((s) => { s.profile.confirmed = true; }, { top: true }) }, "C'est bon"));
}

function meter(label, value, target, unit) {
  return h("div", { class: "jauge" },
    h("p", {}, h("strong", {}, fr(value, 0)), ` / ${fr(target, 0)} ${unit}`),
    h("div", { class: "jauge-fond", "aria-hidden": "true" }, bar(value / target)),
    h("p", { class: "discret" }, label));
}

function bar(ratio) {
  const fill = h("span", {});
  fill.style.width = `${Math.min(ratio, 1) * 100}%`;
  return fill;
}

function todayMeals(today) {
  const { meals } = day(today);
  const target = targets();
  const list = menu();
  const total = totalsOf(list, meals);
  return h("section", { class: "carte" },
    h("h2", {}, "Repas"),
    h("div", { class: "duo jauges" },
      meter("Calories", total.kcal, target.kcal.value + state.kcalAdjustment, "kcal"),
      meter("Protéines", total.prot, target.prot.value, "g")),
    h("div", { class: "liste" }, list.map((meal) => checkRow({
      id: `repas-${meal.id}`, checked: meals[meal.id], title: meal.name, side: `${meal.kcal} kcal`,
      detail: `${meal.prot} g de protéines`,
      onchange: (event) => update(() => editDay(today, (d) => { d.meals[meal.id] = event.target.checked; })),
    }))));
}

function todayHabits(today) {
  const row = (key, title, detail) => checkRow({
    id: `case-${key}`, checked: day(today)[key], title, detail,
    onchange: (event) => update(() => editDay(today, (d) => { d[key] = event.target.checked; })),
  });
  const pillsAt = (moment) => SUPPLEMENTS.filter((s) => s.moment === moment && state.plan.supplements.includes(s.id)).map((s) => s.name);
  const [morning, noon] = [pillsAt("matin"), pillsAt("midi")];
  return h("section", { class: "carte" },
    h("h2", {}, "À ne pas oublier"),
    h("div", { class: "liste" },
      morning.length > 0 && row("morningPills", "Compléments du matin", capital(listText(morning.map(small)))),
      noon.length > 0 && row("noonPills", `${listText(noon)} à midi`, "Avec le déjeuner"),
      pillsAt("soir").length > 0 && row("creatine", "Créatine", "3 à 5 g, dans le shake du soir"),
      row("water", "Eau", `${fr(targets().water.value)} L dans la journée`),
      row("sleepOk", "Sommeil", today === todayKey() ? "7 h ou plus la nuit dernière" : "7 h ou plus la nuit d'avant")));
}

function todayWeight(today, position) {
  const { startDate } = state.profile;
  const hint = h("p", { class: "discret" });
  const refresh = () => {
    const count = weekWeights(state.days, startDate, position.week).length;
    const when = today === todayKey() ? "cette semaine" : `en semaine ${position.week}`;
    hint.textContent = nbsp(count >= MIN_WEIGHINGS ? `${plural(count, "pesée")} ${when}, c'est assez.` : `À jeun. ${plural(count, "pesée")} sur ${MIN_WEIGHINGS} ${when}.`);
  };
  refresh();
  const known = Object.keys(state.days).filter((d) => d < today && state.days[d].weightKg !== null).sort();
  const previous = known.length ? state.days[known.at(-1)].weightKg : state.profile.startWeightKg;
  return h("section", { class: "carte pesee" },
    h("div", {}, h("h2", {}, "Poids du matin"), hint),
    numberField({
      id: "poids", label: "Poids du matin", bare: true, unit: "kg", value: day(today).weightKg, limits: LIMITS.weightKg,
      optional: true, placeholder: fr(previous, 1, 1),
      onsave: (value) => { editDay(today, (d) => { d.weightKg = value; }); refresh(); },
    }));
}

function exportReminder() {
  return h("section", { class: "carte" },
    h("h2", {}, "Fin de semaine"),
    h("p", {}, `Après ta séance, regarde ton bilan, puis exporte tes données : ${cloudOn() ? "ça te fait une sauvegarde en cas d'erreur" : `si ${native ? "l'appli est supprimée" : "le navigateur est effacé"}, ton suivi l'est aussi`}.`),
    h("div", { class: "duo" },
      h("button", { class: "bouton", id: "voir-bilan", onclick: () => go("progres") }, "Voir le bilan"),
      h("button", { class: "bouton secondaire", id: "rappel-export", onclick: exportData }, "Exporter")));
}

// Sur iPhone et iPad, ouvert dans Safari : comment installer l'appli, sans perdre ce qui est déjà noté.
// navigator.standalone n'existe que là : false dans Safari, true quand l'appli est ouverte par son icône.
function installCard() {
  if (native || navigator.standalone !== false) return null;
  const empty = isBlank(state);
  return h("section", { class: "groupe" }, fold("installer", "Installer l'appli sur l'écran d'accueil",
    h("p", {}, "Elle s'ouvre en plein écran, sans Safari, et marche sans réseau. Ton suivi y est aussi plus en sécurité : Safari peut effacer les données d'un site après 7 jours sans visite."),
    h("ol", { class: "texte" },
      !empty && h("li", {}, "Touche Exporter mes données ci-dessous, puis Enregistrer dans Fichiers. L'icône ne reprend pas ce que tu as noté dans Safari."),
      h("li", {}, "Dans Safari, touche Partager (il est parfois dans le menu •••), puis Sur l'écran d'accueil, puis Ajouter."),
      h("li", {}, "Ouvre l'appli par l'icône Muscle, avec du réseau la première fois."),
      !empty && h("li", {}, "Dans l'appli : Progrès, Réglages, Importer un fichier."),
      h("li", {}, "Ensuite, passe toujours par l'icône.")),
    !empty && h("button", { class: "bouton", id: "export-installer", onclick: exportData }, "Exporter mes données")));
}

// Un jour passé du programme : les mêmes cases qu'aujourd'hui, pour rattraper un oubli.
function viewPastDay(date) {
  const today = todayKey();
  const { startDate } = state.profile;
  const [previous, next] = [addDays(date, -1), addDays(date, 1)];
  const open = (target) => () => { ui.day = target; render({ top: true }); };
  const short = (d) => capital(longDate(d).split(" ").slice(0, 2).join(" "));
  const last = next >= today || next > endDate(startDate);
  return [
    h("header", { class: "titre" },
      h("div", { class: "ligne" }, h("h1", {}, next === today ? "Hier" : short(date)), h("button", { class: "bouton secondaire petit", id: "retour-aujourdhui", onclick: open(null) }, "Aujourd'hui")),
      h("p", { class: "discret" }, `${capital(longDate(date))}. Ce que tu changes ici compte dans tes bilans.`)),
    h("nav", { class: "duo", "aria-label": "Jours" },
      h("button", { class: "bouton secondaire", id: "jour-avant", disabled: previous < startDate, onclick: open(previous) }, `‹ ${short(previous)}`),
      h("button", { class: "bouton secondaire", id: "jour-apres", onclick: open(last ? null : next) }, `${last ? "Aujourd'hui" : short(next)} ›`)),
    columns(
      [todayWeight(date, programPosition(startDate, date)), todayMeals(date)],
      [state.sessions.filter((s) => s.completed && s.date === date).map(recapCard), todayHabits(date)]),
  ];
}

function viewToday() {
  if (ui.fix) return viewFix();
  const today = todayKey();
  const { startDate } = state.profile;
  const position = programPosition(startDate, today);
  if (isNew(state)) {
    return [
      h("section", { class: "affiche" },
        h("p", { class: "affiche-date" }, longDate(today)),
        h("div", { class: "affiche-semaine" }, h("h1", {}, "Bienvenue"), barbell(0)),
        h("p", {}, `${WEEK_COUNT} semaines pour prendre du muscle. Vérifie ces réglages, puis c'est parti.`)),
      installCard(),
      columns([
        cloudOn() && h("p", { class: "note" }, "Déjà un suivi sur ton autre appareil ? Attends un peu, avec du réseau : il arrive ici tout seul par iCloud."),
        startCard(today),
      ], welcomeCard()),
    ];
  }
  if (ui.day && ui.day >= startDate && ui.day < today) return viewPastDay(ui.day);
  // Séance finie aujourd'hui, ou à l'instant si elle a été commencée avant minuit.
  const finished = state.sessions.findLast((s) => s.completed && (s === ui.recap || s.date === today));

  if (position.phase === "avant") {
    return [
      h("section", { class: "affiche" },
        h("p", { class: "affiche-date" }, longDate(today)),
        h("div", { class: "affiche-semaine" },
          h("h1", {}, position.daysLeft === 1 ? "C'est demain" : `Plus que ${position.daysLeft} jours`), barbell(0)),
        h("p", {}, `Première séance ${longDate(addDays(startDate, program()[0].day))} : ${program()[0].name}.`),
        h("p", {}, "D'ici là, fais les courses de la première semaine.")),
      installCard(),
      columns(welcomeCard(), shoppingCard({ wide: state.profile.confirmed })),
    ];
  }
  if (position.phase === "apres") return finalReview(today);
  return [
    todayPoster(today, position),
    installCard(),
    columns(
      [welcomeCard(), finished && recapCard(finished), todayWeight(today, position), position.dayIndex === 6 && exportReminder(), todayMeals(today)],
      [todayHabits(today)]),
  ];
}

/* ---------- Bilan final ---------- */

function finalReview(today) {
  const { startDate, startWeightKg } = state.profile;
  const weeks = Array.from({ length: WEEK_COUNT }, (_, i) => i + 1);
  const total = (count) => weeks.reduce((sum, week) => sum + count(week), 0);
  const lastAverage = weekAverage(state.days, startDate, WEEK_COUNT);
  const target = [startWeightKg + TARGET_GAIN.min, startWeightKg + TARGET_GAIN.max];

  let weightText = "Pas de pesée en semaine 5 : impossible de conclure sur le poids.";
  if (lastAverage !== null) {
    const rounded = Math.round(lastAverage * 10) / 10;
    const place = rounded < target[0] ? "en dessous de" : rounded > target[1] ? "au-dessus de" : "dans";
    weightText = `Moyenne de la semaine 5 : ${fr(rounded, 1, 1)} kg, soit ${signed(rounded - startWeightKg, "kg", 1, 1)}. C'est ${place} la cible (${fr(target[0], 1, 1)} à ${fr(target[1], 1, 1)} kg).`;
  }

  const compared = knownExerciseIds().map((id) => history(id)).filter((list) => list.length > 1);
  const improved = compared.filter(hasImproved).length;

  return [
    h("section", { class: "affiche" },
      posterDate(today),
      h("div", { class: "affiche-semaine" }, h("h1", {}, "Bilan final"), barbell(WEEK_COUNT)),
      h("p", {}, `Les 5 semaines se sont terminées ${longDate(endDate(startDate))}.`)),
    activeSession() && h("section", { class: "carte" },
      h("h2", {}, "Une séance n'est pas terminée"),
      h("button", { class: "bouton", id: "reprendre", onclick: () => go("seance") }, "Reprendre la séance")),
    columns([
      h("section", { class: "carte" },
        h("h2", {}, "Poids"), h("p", {}, weightText), h("p", { class: "discret" }, TEXTS.creatineWater)),
      h("section", { class: "carte" },
        h("h2", {}, "Force"),
        h("p", {}, compared.length
          ? `${improved} exercices sur ${compared.length} en progrès entre la première et la dernière séance.`
          : "Pas assez de séances notées pour comparer.")),
      h("section", { class: "carte" },
        h("h2", {}, "Régularité"),
        h("dl", { class: "faits" },
          h("div", {}, h("dt", {}, "Séances"), h("dd", {}, `${total((w) => sessionsOfWeek(state.sessions, startDate, w).length)} / ${WEEK_COUNT * state.plan.days.length}`)),
          h("div", {}, h("dt", {}, "Jours avec protéines OK"), h("dd", {}, `${total((w) => followedDays(state.days, startDate, w))} / ${WEEK_COUNT * 7}`)),
          h("div", {}, h("dt", {}, "Nuits de 7 h ou plus"), h("dd", {}, `${total((w) => goodNights(state.days, startDate, w))} / ${WEEK_COUNT * 7}`)))),
    ], [
      h("section", { class: "carte" },
        h("h2", {}, "Et maintenant ?"),
        h("p", {}, "Tu peux repartir pour 5 semaines. Ton historique, tes charges et tes réglages restent."),
        h("button", { class: "bouton", id: "continuer-leger", onclick: () => newCycle("leger") }, "Continuer en plus léger"),
        h("button", { class: "bouton secondaire", id: "continuer-normal", onclick: () => newCycle("normal") }, "Continuer au même rythme"),
        h("p", { class: "discret" }, "Plus léger : 1 série de moins par exercice. Pour faire moins de jours, regarde dans Réglages.")),
      measurementsCard(today),
      h("section", { class: "carte" },
        h("h2", {}, "Garde tes données"),
        h("p", {}, "Exporte-les avant de continuer."),
        h("button", { class: "bouton", id: "export-final", onclick: exportData }, "Exporter mes données")),
    ]),
  ];
}

// Nouvelles 5 semaines à partir d'aujourd'hui. Le poids de départ devient la dernière moyenne connue.
async function newCycle(rhythm) {
  if (activeSession()) {
    toast("Termine d'abord ta séance en cours.");
    return;
  }
  if (!await ask({ title: "Repartir pour 5 semaines ?", text: "Un nouveau programme commence aujourd'hui, en semaine 1. Exporte d'abord si tu veux garder ce bilan.", ok: "Commencer" })) return;
  const weight = weekAverage(state.days, state.profile.startDate, WEEK_COUNT);
  update((s) => {
    Object.assign(s.profile, { startDate: todayKey(), startChosen: true });
    if (weight !== null) s.profile.startWeightKg = Math.round(weight * 10) / 10;
    s.plan.rhythm = rhythm;
    s.adjustments = []; // un changement par semaine : les semaines repartent à 1
  }, { top: true });
}

/* ---------- Écran 2 : Séance ---------- */

function exerciseTable(workout, week) {
  return h("ol", { class: "exercices" }, workout.exercises.map((e) => h("li", {},
    h("div", {},
      h("strong", {}, e.name),
      h("span", {}, `${plannedSets(e, week)} × ${e.repMin}-${e.repMax}, repos ${restText(e.restSec)}`),
      h("span", { class: "discret" }, `Remplacement : ${e.swap}`)),
    h("button", { class: "bouton secondaire petit voir-3d", id: `voir-${workout.id}-${e.id}`, "aria-label": `Voir le mouvement : ${e.name}`, onclick: () => openMove(e.id, e.swapId, e.planned ?? e.id) }, "Voir"))));
}

function viewWorkoutList() {
  const today = todayKey();
  const { startDate } = state.profile;
  const position = programPosition(startDate, today);
  const workouts = program();
  const plan = workoutOfDay({ startDate, today, sessions: state.sessions, workouts });
  const running = position.phase === "pendant";
  const done = running ? sessionsOfWeek(state.sessions, startDate, position.week) : [];
  const week = Math.max(position.week, 1);

  const intro = {
    avant: `Le programme commence ${longDate(startDate)}. Tu peux déjà lire les séances.`,
    apres: "Le programme est terminé. Les séances restent visibles ici.",
    "a-faire": plan.workout && `Aujourd'hui : ${plan.workout.name}.`,
    fait: plan.workout && `${plan.workout.name} est faite. Récupère bien.`,
    repos: "Aujourd'hui, c'est repos.",
  }[plan.status];

  return [
    h("header", { class: "titre" }, h("div", { class: "ligne" }, h("h1", {}, "Séances"),
      h("button", { class: "bouton secondaire petit", id: "adapter", onclick: () => go("seance", { settings: true }) }, "Adapter")),
    h("p", {}, intro), h("p", { class: "discret" }, `${PROGRAMS[workouts.length].name}. Repos : ${restDays(state.plan.days)}.`)),
    running && h("section", { class: "carte" }, h("h2", {}, `Semaine ${week} / ${WEEK_COUNT}`), weekPlan(week), h("p", { class: "discret" }, TEXTS.rir)),
    h("section", { class: "groupe tuiles" }, workouts.map((workout) => {
      const session = done.find((s) => s.workoutId === workout.id);
      const isToday = plan.status === "a-faire" && plan.workout === workout;
      const status = session ? `Faite ✓` : isToday ? "Aujourd'hui" : dayName(workout.day);
      return fold(`seance-${workout.id}`,
        h("span", { class: "ligne" }, h("strong", {}, workout.name), h("span", { class: "discret" }, status)),
        h("p", { class: "discret" }, `${workout.focus}. Environ ${durationText(sessionMinutes(workout, week))}.`),
        exerciseTable(workout, week),
        session && h("button", { class: "bouton secondaire", id: `corriger-${workout.id}`, onclick: () => openFix(session) }, "Corriger cette séance"),
        running && !session && h("button", {
          class: isToday ? "bouton" : "bouton secondaire", id: `lancer-${workout.id}`, onclick: () => startWorkout(workout.id),
        }, `Commencer ${workout.name}`));
    })),
    h("section", { class: "groupe" },
      fold("progresser", "Comment progresser", h("ol", { class: "texte" }, TEXTS.progression.map((rule) => h("li", {}, rule)))),
      fold("echauffement", "Échauffement et douleur", h("p", {}, TEXTS.warmup), h("p", {}, TEXTS.pain), h("p", {}, TEXTS.danger))),
  ];
}

// Exercice affiché pour un emplacement : le prévu, ou son remplacement s'il a été choisi.
function currentExercise(session, planned) {
  const entry = slotEntries(session, planned.id).at(-1) ?? null;
  const swapped = Boolean(entry && entry.id !== planned.id);
  return {
    entry, swapped,
    id: entry?.id ?? planned.id,
    name: swapped ? exerciseName(entry.id) : planned.name,
    gear: swapped ? planned.swapGear : planned.gear,
  };
}

function chooseExercise(session, planned, id) {
  const slot = slotEntries(session, planned.id);
  const existing = slot.find((entry) => entry.id === id);
  session.exercises = session.exercises.filter((entry) => !slot.includes(entry) || (entry !== existing && entry.sets.length));
  session.exercises.push(existing ?? (id === planned.id ? { id, sets: [] } : { id, sets: [], replaces: planned.id }));
}

function viewSession(session) {
  const workout = workoutById(session.workoutId);
  const week = weekOf(session.date);
  const { active } = state;
  active.slot = Math.min(active.slot, workout.exercises.length - 1);
  const planned = workout.exercises[active.slot];
  const current = currentExercise(session, planned);
  const target = plannedSets(planned, week);
  const isFull = (e) => slotSetCount(session, e.id) >= plannedSets(e, week);

  // Toutes les séries de l'emplacement, y compris celles faites avant un remplacement.
  const recorded = slotEntries(session, planned.id).flatMap((entry) => entry.sets.map((set, index) => ({ entry, index, set })));
  if (active.edit !== null && active.edit >= recorded.length) active.edit = null;
  const editing = active.edit !== null;
  const finished = recorded.length >= target && !editing;

  const past = history(current.id, session);
  const last = past.at(-1) ?? null;

  // Préremplissage : la saisie en cours, sinon la série à corriger, sinon la dernière valeur connue.
  const mine = current.entry?.sets ?? [];
  const base = editing ? recorded[active.edit].set : {
    kg: mine.at(-1)?.kg ?? last?.sets[0].kg ?? 0,
    reps: last?.sets[mine.length]?.reps ?? mine.at(-1)?.reps ?? last?.sets.at(-1).reps ?? planned.repMin,
  };
  const input = active.draft ?? base;
  const setDraft = (change) => { state.active.draft = { ...(state.active.draft ?? base), ...change }; };

  const moveTo = (slot) => update((s) => {
    Object.assign(s.active, { slot, draft: null, edit: null });
    ui.kgError = false;
  }, { top: true });

  const validate = () => {
    if (ui.kgError) {
      $("charge").focus();
      return;
    }
    const set = { kg: (active.draft ?? base).kg, reps: (active.draft ?? base).reps };
    update((s) => {
      if (editing) {
        const { entry, index } = recorded[active.edit];
        entry.sets[index] = set;
      } else {
        if (!current.entry) chooseExercise(session, planned, planned.id);
        slotEntries(session, planned.id).at(-1).sets.push(set);
        const over = workout.exercises.every(isFull);
        s.active.restSec = planned.restSec;
        s.active.restEndsAt = over ? null : Date.now() + planned.restSec * 1000;
        buzzed = false;
      }
      s.active.draft = null;
      s.active.edit = null;
    });
  };

  const setBoxes = h("div", { class: "series" }, Array.from({ length: Math.max(target, recorded.length) }, (_, i) => {
    const done = recorded[i];
    const now = editing ? active.edit === i : i === recorded.length;
    if (!done) return h("span", { class: `serie ${now ? "actuelle" : ""}` }, h("small", {}, `Série ${i + 1}`), h("strong", {}, now ? "…" : ""));
    return h("button", {
      class: `serie faite ${now ? "actuelle" : ""}`, id: `serie-${i}`, "aria-label": `Corriger la série ${i + 1} : ${setsText([done.set])}`,
      onclick: () => update((s) => { Object.assign(s.active, { edit: now ? null : i, draft: null }); ui.kgError = false; }),
    }, h("small", {}, `Série ${i + 1}`), h("strong", {}, `${done.set.kg ? fr(done.set.kg, 2) : "–"} × ${done.set.reps}`));
  }));

  const nextSlot = () => {
    const order = workout.exercises.map((_, i) => (active.slot + 1 + i) % workout.exercises.length);
    return order.find((i) => !isFull(workout.exercises[i])) ?? null;
  };

  // Machine prise : on choisit n'importe quel exercice de la séance.
  const chooseSlot = async () => {
    const slot = await openDialog({
      title: "Aller à quel exercice ?", layout: "aller",
      buttons: [
        ...workout.exercises.map((e, i) => {
          const [done, sets] = [slotSetCount(session, e.id), plannedSets(e, week)];
          return {
            value: i, id: `aller-${i}`, kind: `secondaire ${i === active.slot ? "ici" : ""}`,
            label: [h("span", {}, currentExercise(session, e).name), h("small", {}, isFull(e) ? "Fait ✓" : done ? `${done} / ${sets} séries` : i === active.slot ? "En cours" : "À faire")],
          };
        }),
        { label: "Fermer", value: null, kind: "lien" },
      ],
    });
    if (slot !== null && slot !== state.active?.slot) moveTo(slot);
  };

  return h("div", { class: "seance-ecran" },
    h("header", { class: "seance-tete" },
      h("button", { class: "seance-choix", id: "choisir-exercice", "aria-label": `${workout.name}, exercice ${active.slot + 1} sur ${workout.exercises.length}. Choisir un autre exercice`, onclick: chooseSlot },
        h("span", { class: "discret" }, `${workout.name}, exercice ${active.slot + 1} / ${workout.exercises.length}`),
        h("span", { class: "etapes" }, workout.exercises.map((e, i) =>
          h("span", { class: `${isFull(e) ? "pleine" : ""} ${i === active.slot ? "ici" : ""}` })))),
      h("button", { class: "bouton secondaire petit", id: "terminer", onclick: finishWorkout }, "Terminer")),

    h("section", { class: "exercice" }, h("div", { class: "infos" },
      h("div", { class: "exo-tete" },
        h("div", {},
          h("h1", {}, current.name),
          current.swapped && h("p", { class: "discret" }, `À la place de : ${planned.name}`),
          h("p", { class: "derniere" }, last ? ["La dernière fois : ", h("strong", {}, setsText(last.sets))] : "Première fois sur cet exercice.")),
        h("button", {
          class: "mouvement", id: "mouvement", "data-mouvement": current.id, "aria-label": `Voir le mouvement en grand : ${current.name}`,
          onclick: () => openMove(current.id, current.swapped ? planned.id : planned.swapId),
        }, svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" })))),
      h("dl", { class: "reperes" },
        h("div", {}, h("dt", {}, "Séries × reps"), h("dd", {}, `${target} × ${planned.repMin}-${planned.repMax}`)),
        h("div", {}, h("dt", {}, "En réserve"), h("dd", {}, `${repsInReserve(current.gear, week)} reps`)),
        h("div", {}, h("dt", {}, "Repos"), h("dd", {}, restText(planned.restSec)))),
      !mine.length && !editing && h("p", { class: "note" }, mark("neutre"), h("span", {},
        last ? "Dernier conseil : " : "", adviceFor(planned, past).message)),
      setBoxes),
      finished ? sessionAdvice() : sessionInput()),

    h("nav", { class: "duo", "aria-label": "Exercices" },
      h("button", { class: "bouton secondaire", id: "precedent", disabled: active.slot === 0, onclick: () => moveTo(active.slot - 1) }, "‹ Précédent"),
      h("button", { class: "bouton secondaire", id: "suivant", disabled: active.slot === workout.exercises.length - 1, onclick: () => moveTo(active.slot + 1) }, "Suivant ›")),

    h("section", { class: "groupe" },
      active.slot === 0 && fold("echauffement", "Échauffement", h("p", {}, TEXTS.warmup)),
      fold("douleur", "Une douleur ?", h("p", {}, TEXTS.pain), h("p", {}, TEXTS.danger)),
      fold("reserve", "C'est quoi, « en réserve » ?", h("p", {}, TEXTS.rir))));

  function sessionInput() {
    const { step, unit } = GEAR[current.gear];
    const shift = (key, amount, [min, max]) => () => {
      const value = Math.round((input[key] + amount) * 100) / 100;
      ui.kgError = false;
      update(() => setDraft({ [key]: Math.min(Math.max(value, min), max) }));
    };
    const label = editing ? `Corriger la série ${active.edit + 1}` : `Valider la série ${recorded.length + 1}`;
    const submit = h("button", { class: "bouton grand", id: "valider", onclick: validate });
    const submitText = () => {
      submit.textContent = (active.draft ?? base).kg === 0 && current.gear !== "corps" ? `${label} sans charge` : label;
    };
    submitText();
    const kgField = h("input", {
      id: "charge", type: "text", inputmode: "decimal", autocomplete: "off", value: input.kg ? fr(input.kg, 2).replace(/\s/g, "") : "", placeholder: "0",
      "aria-label": `Charge en ${unit}`,
      onfocus: () => kgField.select(),
      oninput: () => {
        const text = kgField.value.trim();
        const kg = text === "" ? 0 : parseNumber(text);
        ui.kgError = !(kg >= LIMITS.kg[0] && kg <= LIMITS.kg[1]);
        kgField.toggleAttribute("aria-invalid", ui.kgError);
        if (!ui.kgError) {
          setDraft({ kg });
          save();
          submitText();
        }
      },
    });
    const reps = Array.from({ length: planned.repMax - planned.repMin + 1 }, (_, i) => planned.repMin + i);
    return h("div", { class: "saisie" },
      h("div", { class: "reglage" },
        h("button", { class: "rond", id: "charge-moins", "aria-label": `Moins ${fr(step)} kg`, onclick: shift("kg", -step, LIMITS.kg) }, "−"),
        h("div", { class: "valeur" }, kgField, h("span", { class: "discret" }, unit)),
        h("button", { class: "rond", id: "charge-plus", "aria-label": `Plus ${fr(step)} kg`, onclick: shift("kg", step, LIMITS.kg) }, "+")),
      h("div", { class: "reglage" },
        h("button", { class: "rond", id: "reps-moins", "aria-label": "Une rep de moins", onclick: shift("reps", -1, LIMITS.reps) }, "−"),
        h("div", { class: "valeur" }, h("output", { id: "reps" }, String(input.reps)), h("span", { class: "discret" }, "reps")),
        h("button", { class: "rond", id: "reps-plus", "aria-label": "Une rep de plus", onclick: shift("reps", 1, LIMITS.reps) }, "+")),
      h("div", { class: `raccourcis ${reps.length > 6 ? "long" : ""}`, role: "group", "aria-label": "Nombre de reps" }, reps.map((n) => h("button", {
        id: `reps-${n}`, "aria-pressed": String(n === input.reps), onclick: () => { ui.kgError = false; update(() => setDraft({ reps: n })); },
      }, String(n)))),
      submit,
      editing
        ? h("button", { class: "bouton lien", id: "annuler-correction", onclick: () => update((s) => { Object.assign(s.active, { edit: null, draft: null }); ui.kgError = false; }) }, "Ne rien changer")
        : h("button", {
          class: "bouton lien", id: "remplacer",
          onclick: () => update((s) => {
            chooseExercise(session, planned, current.swapped ? planned.id : planned.swapId);
            s.active.draft = null;
            ui.kgError = false;
          }),
        }, current.swapped ? `Revenir à : ${planned.name}` : `Remplacer l'exercice : ${planned.swap}`));
  }

  function sessionAdvice() {
    const now = { date: session.date, sets: mine, complete: recorded.length >= target };
    const advice = mine.length ? adviceFor(planned, [...past, now]) : adviceFor(planned, past);
    const extra = { augmenter: TEXTS.stepUp, baisser: TEXTS.stepDown, stagne: `Remplacement : ${planned.swap}.` }[advice.code];
    const next = nextSlot();
    return h("div", { class: "conseil" },
      h("p", { class: "conseil-texte" }, advice.message),
      extra && h("p", {}, extra),
      next === null
        ? h("button", { class: "bouton grand", id: "fin", onclick: finishWorkout }, "Terminer la séance")
        : h("button", { class: "bouton grand", id: "exercice-suivant", onclick: () => moveTo(next) },
          next > active.slot ? "Exercice suivant" : `Reprendre : ${workout.exercises[next].name}`));
  }
}

function viewWorkout() {
  if (ui.settings) return viewSettings();
  if (ui.fix) return viewFix();
  const session = activeSession();
  if (!session) return viewWorkoutList();
  state.active ??= newActive();
  return viewSession(session);
}

/* ---------- Écran 3 : Repas ---------- */

function shoppingCard({ wide = false } = {}) {
  const items = shoppingFor(menu());
  const left = items.filter((item) => !state.shopping[item.food]).length;
  return h("section", { class: "carte" },
    h("h2", {}, "Courses de la semaine"),
    h("p", { class: "discret" }, left ? `Encore ${plural(left, "article")} à prendre.` : "Tout est pris."),
    h("div", { class: wide ? "liste deux" : "liste" }, items.map(({ food, qty }) => checkRow({
      id: `course-${food}`, checked: Boolean(state.shopping[food]), title: FOODS[food].name, side: food.endsWith("whey") ? `${fr(qty)} doses` : amount(qty, FOODS[food].unit),
      onchange: (event) => update((s) => {
        if (event.target.checked) s.shopping[food] = true;
        else delete s.shopping[food];
      }),
    }))),
    left < items.length && h("button", { class: "bouton secondaire", id: "tout-decocher", onclick: () => update((s) => { s.shopping = {}; }) }, "Tout décocher"),
    h("p", { class: "discret" }, NOTES.freeze));
}

const macros = (m) => `Protéines ${m.prot} g, glucides ${m.gluc} g, lipides ${m.lip} g`;

// Change les aliments d'un repas. Au premier changement, le menu conseillé devient le menu de la personne.
function editMenu(mealId, change) {
  const { items } = menu(0).find((meal) => meal.id === mealId);
  update((s) => { s.plan.menu = { ...s.plan.menu, [mealId]: change(items) }; });
}

function mealEditor(meal) {
  const rows = meal.items.map((item) => {
    const info = FOODS[item.food];
    const setQty = (qty) => () => editMenu(meal.id, (items) => items.map((i) => (i === item || i.food === item.food ? { ...i, qty } : i)));
    const pick = (value) => editMenu(meal.id, (items) => items.flatMap((i) => (i.food !== item.food ? [i] : value === "retirer" ? [] : [equivalent(i, value)])));
    const free = alternativesTo(item.food).filter((id) => !meal.items.some((i) => i.food === id));
    return h("li", {},
      h("span", { class: "champ-boite" }, h("select", { id: `aliment-${meal.id}-${item.food}`, "aria-label": `Changer ${info.name}`, onchange: (event) => pick(event.target.value) },
        h("option", { value: item.food, selected: true }, info.name),
        free.map((id) => h("option", { value: id }, FOODS[id].name)),
        h("option", { value: "retirer" }, "Retirer"))),
      h("button", { class: "rond", id: `moins-${meal.id}-${item.food}`, "aria-label": `Moins de ${info.name}`, disabled: item.qty <= info.step, onclick: setQty(item.qty - info.step) }, "−"),
      h("output", {}, amount(item.qty, info.unit)),
      h("button", { class: "rond", id: `plus-${meal.id}-${item.food}`, "aria-label": `Plus de ${info.name}`, disabled: item.qty >= info.max, onclick: setQty(item.qty + info.step) }, "+"));
  });
  const unused = Object.keys(FOODS).filter((id) => !meal.items.some((item) => item.food === id));
  const start = (id) => ({ food: id, qty: FOODS[id].unit ? Math.max(FOODS[id].step, FOODS[id].group === "gras" ? 10 : 50) : 1 });
  return [
    h("ul", { class: "aliments" }, rows),
    h("span", { class: "champ-boite" }, h("select", { id: `ajouter-${meal.id}`, "aria-label": "Ajouter un aliment", onchange: (event) => editMenu(meal.id, (items) => [...items, start(event.target.value)]) },
      h("option", { value: "", selected: true, disabled: true }, "Ajouter un aliment…"),
      Object.entries(GROUPS).map(([group, label]) => {
        const ids = unused.filter((id) => FOODS[id].group === group);
        return ids.length > 0 && h("optgroup", { label }, ids.map((id) => h("option", { value: id }, FOODS[id].name)));
      }))),
    state.plan.menu?.[meal.id] && h("button", {
      class: "bouton lien", id: `conseille-${meal.id}`,
      onclick: () => update((s) => {
        delete s.plan.menu[meal.id];
        if (!Object.keys(s.plan.menu).length) s.plan.menu = null;
      }),
    }, meal.id === "collation" ? "Remettre le même plat que le déjeuner" : "Remettre le repas conseillé"),
  ];
}

// `same` : ce repas est la même boîte que le déjeuner, sa liste est repliée.
function mealCard(meal, base, same) {
  const editing = ui.editMeal === meal.id;
  const pills = SUPPLEMENTS.filter((s) => s.moment === meal.id && state.plan.supplements.includes(s.id)).map((s) => small(s.name));
  const note = [same && "Même boîte qu'à midi", meal.note].filter(Boolean).join(". ");
  const content = [
    editing ? mealEditor(base) : h("ul", {}, meal.items.map((item) => h("li", {}, foodText(item)))),
    pills.length > 0 && !editing && h("p", { class: "avec" }, h("strong", {}, "Avec : "), `${listText(pills)}.`),
    h("div", { class: "ligne" }, h("p", { class: "discret" }, macros(meal)),
      h("button", { class: `bouton petit ${editing ? "" : "secondaire"}`, id: `modifier-${meal.id}`, onclick: () => { ui.editMeal = editing ? null : meal.id; render(); } }, editing ? "Terminé" : "Modifier")),
  ];
  return h("article", { class: "repas" },
    h("div", { class: "ligne" }, h("h2", {}, meal.name), h("strong", {}, `${meal.kcal} kcal`)),
    note && h("p", { class: "discret" }, note, "."),
    same && !editing ? fold("meme-boite", "Voir ou modifier", content) : content);
}

function menuView() {
  const adjustment = state.kcalAdjustment;
  const list = menu();
  const base = menu(0);
  const total = totalsOf(list);
  const target = targets();
  const goal = target.kcal.value + adjustment;
  const gap = total.kcal - goal;
  const cooking = cookingFor(list);
  const lunch = list.find((meal) => meal.id === "midi");
  const sameAsLunch = (meal) => meal.id === "collation" && JSON.stringify(meal.items) === JSON.stringify(lunch.items);
  const rows = [["Calories", target.kcal, "kcal"], ["Protéines", target.prot, "g"], ["Glucides", target.gluc, "g"], ["Lipides", target.lip, "g"], ["Eau", target.water, "L"]];
  const shift = (key) => (key === "Calories" ? adjustment : key === "Glucides" ? Math.round((adjustment / 4) / 5) * 5 : 0);
  return [
    adjustment !== 0 && h("p", { class: "note" }, mark("neutre"),
      h("span", {}, `Ajustement validé : ${signed(adjustment, "kcal", 0)} par jour, sur l'avoine du shake.`)),
    h("section", { class: "carte total" },
      h("div", { class: "ligne" }, h("h2", {}, "Ta journée"), h("strong", {}, `${fr(total.kcal, 0)} kcal`)),
      h("p", { class: "discret" }, macros(total)),
      Math.abs(gap) > 150 && h("p", { class: "note orange" }, gap < 0
        ? `Il manque environ ${fr(-gap, 0)} kcal pour atteindre ta cible de ${fr(goal, 0)} kcal. Ajoute des féculents ou de l'avoine.`
        : `Environ ${fr(gap, 0)} kcal de plus que ta cible de ${fr(goal, 0)} kcal : tu risques de prendre du gras.`),
      total.prot < target.prot.min && h("p", { class: "note orange" }, `Pas assez de protéines : vise au moins ${target.prot.min} g.`),
      cooking.length > 0 && [h("h3", {}, "Cuisine une seule fois"), h("p", {}, `${capital(listText(cooking.map(foodText)))}.`), h("p", { class: "discret" }, NOTES.boxes)]),
    h("section", { class: "groupe tuiles" }, list.map((meal, i) => mealCard(meal, base[i], sameAsLunch(meal)))),
    h("p", { class: "discret" }, NOTES.raw, " ", NOTES.restDays),
    h("section", { class: "groupe" }, fold("echanges", "Si je n'ai pas…",
      h("dl", { class: "echanges" }, [...new Set(list.flatMap((meal) => meal.items.map((item) => item.food)))].map((id) => {
        const item = list.flatMap((meal) => meal.items).find((i) => i.food === id);
        const others = alternativesTo(id).slice(0, 5).map((other) => foodText(equivalent(item, other)));
        return others.length > 0 && h("div", {}, h("dt", {}, foodText(item)), h("dd", {}, others.join(", ")));
      })),
      h("p", { class: "discret" }, NOTES.allergy))),
    columns(
      h("section", { class: "carte" },
        h("h2", {}, "Cibles par jour"),
        h("table", {},
          h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", {}, "Cible"), h("th", {}, "Zone correcte"))),
          h("tbody", {}, rows.map(([name, t, unit]) => h("tr", {},
            h("th", { scope: "row" }, name),
            h("td", {}, `${fr(t.value + shift(name))} ${unit}`),
            h("td", {}, `${fr(t.min + shift(name))} à ${fr(t.max + shift(name))}`)))))),
      h("section", { class: "carte" }, h("h2", {}, "Sommeil"), h("p", {}, NOTES.sleep))),
  ];
}

const MOMENTS = { matin: "Au petit-déjeuner", midi: "Au déjeuner", soir: "Dans le shake du soir" };

function supplementsView() {
  return columns(
    h("section", { class: "carte" },
      h("h2", {}, "Tes compléments"),
      h("p", { class: "discret" }, "Coche ceux que tu prends : l'appli te les rappelle au bon moment."),
      h("div", { class: "liste" }, SUPPLEMENTS.map((s) => checkRow({
        id: `complement-${s.id}`, checked: state.plan.supplements.includes(s.id), title: s.name, detail: `${MOMENTS[s.moment]}. ${s.dose}. ${s.why}`,
        onchange: (event) => update(({ plan }) => {
          plan.supplements = SUPPLEMENTS.map((item) => item.id).filter((id) => (id === s.id ? event.target.checked : plan.supplements.includes(id)));
        }),
      })))),
    h("section", { class: "carte" }, h("h2", {}, "À savoir"), h("ul", { class: "texte" }, SUPPLEMENT_NOTES.map((note) => h("li", {}, note)))));
}

function viewFood() {
  const views = { menu: ["Menu", menuView], courses: ["Courses", () => shoppingCard({ wide: true })], complements: ["Compléments", supplementsView] };
  return [
    h("header", { class: "titre" }, h("h1", {}, "Repas")),
    h("div", { class: "segments", role: "group", "aria-label": "Partie des repas" }, Object.entries(views).map(([id, [label]]) => h("button", {
      id: `repas-vue-${id}`, "aria-pressed": String(ui.food === id), onclick: () => { ui.food = id; render({ top: true }); },
    }, label))),
    views[ui.food][1](),
  ];
}

/* ---------- Écran 4 : Progrès ---------- */

function applyAdjustment(week, delta) {
  update((s) => {
    s.kcalAdjustment += delta;
    s.adjustments.push({ week, date: todayKey(), delta });
  });
  toast("Menu et courses mis à jour.");
}

function undoAdjustment(week) {
  update((s) => {
    s.kcalAdjustment -= s.adjustments.find((a) => a.week === week).delta;
    s.adjustments = s.adjustments.filter((a) => a.week !== week);
  });
}

function weightMessage(week) {
  const { startDate } = state.profile;
  const review = weightReview({ startDate, days: state.days, kcalAdjustment: state.kcalAdjustment, adjustments: state.adjustments }, week);
  const { action, change } = review;
  const oats = (delta) => `${signed(delta, "kcal", 0)} par jour (40 g d'avoine en ${delta > 0 ? "plus" : "moins"})`;

  const details = [];
  if (change !== null) details.push(`${signed(change, "kg", 2, 2)} entre la moyenne de la semaine ${week - 1} et celle de la semaine ${week}.`);
  else if (review.average !== null) details.push(`Moyenne de la semaine ${week} : ${fr(review.average, 1, 1)} kg.`);
  if (review.code === "pas-assez") details.push(`Il faut au moins ${MIN_WEIGHINGS} pesées par semaine, le matin à jeun.`);
  if (review.code === "attente") details.push(`Le premier arrive ${longDate(addDays(startDate, 6))}. D'ici là, pèse-toi au moins ${MIN_WEIGHINGS} matins par semaine.`);
  if (action === "attendre" && week < WEEK_COUNT) details.push("Attends une semaine. Si c'est pareil au prochain bilan, l'appli te proposera de baisser un peu.");
  if (action === "limite") details.push("Tu es déjà à la limite prévue : ne change plus les calories.");

  return h("section", { class: `carte verdict ${review.color}` },
    h("p", { class: "discret" }, week ? `Bilan de la semaine ${week}` : "Bilan"),
    review.menuFirst && h("p", { class: "verdict-texte" }, mark("orange"), h("span", {}, FOLLOW_MENU)),
    h("p", { class: review.menuFirst ? "" : "verdict-texte" }, !review.menuFirst && mark(review.color), h("span", {}, review.message)),
    details.map((text) => h("p", {}, text)),
    action?.delta && !action.applied && h("button", { class: "bouton", id: "ajuster", onclick: () => applyAdjustment(week, action.delta) }, `Valider ${oats(action.delta)}`),
    action?.applied && [
      h("p", {}, `C'est validé : ${oats(action.delta)}.`),
      h("button", { class: "bouton lien", id: "annuler-ajustement", onclick: () => undoAdjustment(week) }, "Annuler ce changement"),
    ]);
}

let drawChart = null;

function chartCard(position) {
  const { startDate, startWeightKg } = state.profile;
  const readout = h("p", { class: "lecture", "aria-live": "polite" });
  const hasData = Object.values(state.days).some((d) => d.weightKg !== null);
  readout.textContent = hasData ? "Touche la courbe pour lire un jour." : "Ta première pesée apparaîtra ici.";
  // La courbe est dessinée une fois la carte à l'écran, à sa largeur réelle (voir drawChart).
  const chart = h("div", { class: "courbe-boite" });
  drawChart = () => {
    // Très grand texte : la courbe garde au moins 240 unités de large, pour que ses étiquettes tiennent.
    const scale = Math.min(parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, chart.clientWidth / 240);
    const width = Math.round(chart.clientWidth / scale);
    if (width < 100) return; // page pas encore affichée : redessinée au prochain changement de taille
    chart.replaceChildren(weightChart({
      startDate, days: state.days, startWeight: startWeightKg, gain: TARGET_GAIN, currentWeek: position.phase === "pendant" ? position.week : 0,
      width, height: width > 420 ? 300 : 232,
      onRead: ({ date, kg, week, average }) => {
        readout.replaceChildren(h("strong", {}, `${fr(kg, 1, 1)} kg`), ` ${longDate(date)}, moyenne S${week} : ${fr(average, 1, 1)} kg`);
      },
    }));
  };
  const key = (kind, text) => h("span", {}, h("i", { class: `cle ${kind}`, "aria-hidden": "true" }), text);
  const weeks = Array.from({ length: WEEK_COUNT }, (_, i) => i + 1);
  return h("section", { class: "carte" },
    h("h2", {}, "Poids"),
    h("p", { class: "legende" }, key("cle-pesee", "Pesée"), key("cle-moyenne", "Moyenne de la semaine"), key("cle-zone", "Zone cible")),
    readout,
    chart,
    fold("chiffres", "Voir les chiffres", h("table", {},
      h("thead", {}, h("tr", {}, ["Semaine", "Pesées", "Moyenne", "Écart"].map((t) => h("th", {}, t)))),
      h("tbody", {}, weeks.map((week) => {
        const average = weekAverage(state.days, startDate, week);
        const change = weeklyChange(state.days, startDate, week);
        return h("tr", {},
          h("th", { scope: "row" }, `S${week}`),
          h("td", {}, String(weekWeights(state.days, startDate, week).length)),
          h("td", {}, average === null ? "–" : `${fr(average, 1, 1)} kg`),
          h("td", {}, change === null ? "–" : signed(change, "kg", 2, 2)));
      })))),
    h("p", { class: "discret" }, `Cible : ${fr(startWeightKg + TARGET_GAIN.min, 1, 1)} à ${fr(startWeightKg + TARGET_GAIN.max, 1, 1)} kg ${longDate(endDate(startDate))}. ${TEXTS.creatineWater}`));
}

function scoreCard(week, position) {
  const { startDate } = state.profile;
  const names = { sessions: "Séances", protein: "Jours avec protéines OK", sleep: "Nuits de 7 h ou plus" };
  const inProgress = position.phase === "pendant" && position.week !== week;
  const now = inProgress && weekScore({ startDate, days: state.days, sessions: state.sessions, goal: state.plan.days.length }, position.week);
  const score = week > 0 && weekScore({ startDate, days: state.days, sessions: state.sessions, goal: state.plan.days.length }, week);
  return h("section", { class: "carte" },
    h("h2", {}, "Score de la semaine"),
    score && h("p", { class: "discret" }, `Semaine ${week}, ${weekLabel(startDate, week)}`),
    score && h("ul", { class: "score" }, Object.entries(names).map(([key, name]) => h("li", {},
      mark(score[key].color),
      h("span", {}, name),
      h("strong", {}, `${score[key].value} / ${score[key].max}`),
      h("span", { class: "discret" }, MARKS[score[key].color][1])))),
    now && h("p", { class: score ? "discret" : "" },
      `Semaine ${position.week} en cours : ${plural(now.sessions.value, "séance")}, ${plural(now.protein.value, "jour")} avec protéines OK, ${plural(now.sleep.value, "bonne")} ${now.sleep.value > 1 ? "nuits" : "nuit"}. Les couleurs arrivent ${dayName(6)}.`),
    position.phase === "avant" && h("p", {}, "Le premier score arrive à la fin de la semaine 1."),
    fold("proteines", "C'est quoi, « protéines OK » ?", h("p", {}, "Au moins 3 repas cochés sur 4. Le shake du soir compte pour un repas.")));
}

const RECENT = 6; // exercices montrés d'emblée : 2 ou 3 colonnes pleines sur iPad

function strengthCard() {
  const running = activeSession();
  const rows = knownExerciseIds()
    .map((id) => ({ id, list: history(id, running) }))
    .filter(({ list }) => list.length)
    .sort((a, b) => b.list.at(-1).date.localeCompare(a.list.at(-1).date))
    .map(({ id, list }) => {
      const trend = list.length > 1 ? trendText(comparePerformances(list[0], list.at(-1))) : "1 séance";
      return h("li", {},
        h("div", { class: "ligne" }, h("strong", {}, exerciseName(id)), h("span", {}, trend)),
        h("span", { class: "discret" }, `${shortDate(list.at(-1).date)} : ${setsText(list.at(-1).sets)}`));
    });
  return h("section", { class: "carte" },
    h("h2", {}, "Progression par exercice"),
    rows.length
      ? [
        h("p", { class: "discret" }, "Les derniers travaillés d'abord. Écart depuis ta première séance, à nombre de séries égal."),
        h("ul", { class: "force" }, rows.slice(0, RECENT)),
        rows.length > RECENT && fold("exercices", `Voir les autres (${rows.length - RECENT})`, h("ul", { class: "force" }, rows.slice(RECENT))),
      ]
      : h("p", { class: "discret" }, "Tes exercices apparaîtront ici après ta première séance."));
}

const MEASURE_NAMES = { armCm: "Bras", chestCm: "Poitrine", waistCm: "Taille", thighCm: "Cuisse" };
const MEASURE_WEEKS = [1, 3, 5];

function measurementsCard(today) {
  const { startDate } = state.profile;
  const { phase, week } = programPosition(startDate, today);
  const editable = phase !== "avant" && MEASURE_WEEKS.includes(week) ? week : null;
  // Deux appareils ont pu mesurer la même semaine à deux dates : la ligne qui a la valeur d'abord.
  const entryOf = (w, key) => {
    const entries = state.measurements.filter((m) => m.date >= startDate && programPosition(startDate, m.date).week === w);
    return entries.find((m) => m[key] !== null) ?? entries[0];
  };
  const write = (key) => (value) => {
    let entry = entryOf(editable, key);
    if (!entry) {
      entry = { date: today, ...Object.fromEntries(MEASURES.map((k) => [k, null])) };
      state.measurements.push(entry);
    }
    entry[key] = value;
    if (MEASURES.every((k) => entry[k] === null)) state.measurements = state.measurements.filter((m) => m !== entry);
  };
  return h("section", { class: "carte" },
    h("h2", {}, "Mensurations"),
    h("p", { class: "discret" }, editable
      ? `Facultatif, en cm. Mesure-toi cette semaine, et prends une photo.`
      : `Facultatif, en cm. À faire en semaines 1, 3 et 5.`),
    h("table", { class: "mesures" },
      h("thead", {}, h("tr", {}, h("th", {}, ""), MEASURE_WEEKS.map((w) => h("th", {}, `S${w}`)))),
      h("tbody", {}, MEASURES.map((key) => h("tr", {},
        h("th", { scope: "row" }, MEASURE_NAMES[key]),
        MEASURE_WEEKS.map((w) => {
          const value = entryOf(w, key)?.[key] ?? null;
          return h("td", {}, w === editable
            ? numberField({ id: `mesure-${key}`, label: `${MEASURE_NAMES[key]} en cm, semaine ${w}`, bare: true, value, limits: LIMITS.measureCm, optional: true, onsave: write(key) })
            : value === null ? "–" : fr(value));
        }))))));
}

function viewProgress() {
  if (ui.settings) return viewSettings();
  const today = todayKey();
  const position = programPosition(state.profile.startDate, today);
  const week = reviewWeek(state.profile.startDate, today);
  return [
    h("header", { class: "titre ligne" }, h("h1", {}, "Progrès"),
      h("button", { class: "bouton secondaire petit", id: "reglages", onclick: () => { ui.settings = true; render({ top: true }); } }, "Réglages")),
    columns([weightMessage(week), chartCard(position)], [scoreCard(week, position), measurementsCard(today)]),
    strengthCard(),
  ];
}

/* ---------- Réglages ---------- */

async function exportData() {
  const name = `muscle-${todayKey()}-export.json`;
  if (native) {
    native.share(name, exportText(state)).catch(() => toast("Le fichier n'a pas pu être créé."));
    return;
  }
  const file = new File([exportText(state)], name, { type: "application/json" });
  // iPhone : la feuille de partage permet « Enregistrer dans Fichiers ».
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = h("a", { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(`Fichier ${name} créé.`);
}

async function importData(event) {
  const input = event.currentTarget;
  const file = input.files[0];
  input.value = "";
  if (!file) return;
  let imported;
  try {
    imported = importText(await file.text());
  } catch (error) {
    toast(error.message);
    return;
  }
  const content = `Le fichier contient ${plural(Object.keys(imported.days).length, "jour")} et ${plural(imported.sessions.length, "séance")}.`;
  if (isBlank(state)) {
    if (!await ask({ title: "Importer ce fichier ?", text: content, ok: "Importer" })) return;
    replaceWith(imported);
    return;
  }
  const choice = await openDialog({
    title: "Importer ce fichier ?", layout: "pile",
    body: [
      h("p", {}, content),
      h("p", {}, h("strong", {}, "Fusionner"), " garde ce qui est noté sur tes deux appareils."),
      h("p", {}, h("strong", {}, "Tout remplacer"), ` efface ce qui est sur ${cloudOn() ? "tes appareils" : "cet appareil"}, puis met le fichier à la place.`),
    ],
    buttons: [
      { label: "Fusionner", value: "fusion", id: "fusionner" },
      { label: "Tout remplacer", value: "remplacer", kind: "secondaire", id: "remplacer-tout" },
      { label: "Annuler", value: null, kind: "lien" },
    ],
  });
  if (choice === "remplacer") replaceWith(imported);
  if (choice === "fusion") await mergeWith(imported);
}

function replaceWith(imported) {
  update(() => { state = imported; });
  toast("Données importées.");
}

async function mergeWith(imported) {
  let merged = mergeStates(state, imported);
  if (merged.conflicts.length) {
    const prefer = await askConflicts(merged.conflicts);
    if (!prefer) return;
    merged = mergeStates(state, imported, prefer);
  }
  update(() => { state = merged.state; });
  const { sessions, days } = merged.changed;
  const parts = [sessions && plural(sessions, "séance"), days && plural(days, "jour")].filter(Boolean);
  toast(parts.length ? `Fusion faite : ${parts.join(" et ")} mis à jour.` : "Fusion faite.");
}

const PROFILE_NAMES = {
  sex: ["Sexe", (v) => v],
  age: ["Âge", (v) => `${fr(v)} ans`], heightCm: ["Taille", (v) => `${fr(v)} cm`], startWeightKg: ["Poids de départ", (v) => `${fr(v)} kg`],
  startDate: ["Date de début", (v) => longDate(v)], health: ["Allergie, blessure ou problème de santé", (v) => (v === "oui" ? "oui" : "aucun")],
};

const listOr = (items, empty) => (items.length ? listText(items) : empty);
const PLAN_NAMES = {
  days: ["Jours d'entraînement", (v) => listText(WEEK_ORDER.filter((d) => v.includes(d)).map((d) => WEEKDAYS[d].slice(0, 3)))],
  focus: ["Muscle prioritaire", (v) => FOCUS[v].name],
  rhythm: ["Rythme", (v) => RHYTHMS[v].name],
  swaps: ["Exercices remplacés", (v) => listOr(v.map(exerciseName), "aucun")],
  supplements: ["Compléments", (v) => listOr(SUPPLEMENTS.filter((s) => v.includes(s.id)).map((s) => s.name), "aucun")],
  menu: ["Menu", (v) => { const own = menuFor({ kcal: targets().kcal.value, custom: v }); return `${v ? "modifié" : "conseillé"}, ${fr(totalsOf(own).kcal, 0)} kcal`; }],
};

// Titre et texte lisible des deux valeurs d'un conflit.
function describeConflict(conflict) {
  const { type, key, date, week, here, file } = conflict;
  if (type === "profil") return [PROFILE_NAMES[key][0], PROFILE_NAMES[key][1](here), PROFILE_NAMES[key][1](file)];
  if (type === "reglage") return [PLAN_NAMES[key][0], PLAN_NAMES[key][1](here), PLAN_NAMES[key][1](file)];
  if (type === "poids") return [`Poids du ${longDate(date)}`, `${fr(here, 2)} kg`, `${fr(file, 2)} kg`];
  if (type === "mesure") return [`${MEASURE_NAMES[key]}, semaine ${week}`, `${fr(here, 2)} cm`, `${fr(file, 2)} cm`];
  if (type === "calories") return [`Calories, bilan de la semaine ${week}`, signed(here, "kcal", 0), signed(file, "kcal", 0)];
  // Séance : on montre le premier exercice noté différemment.
  const text = (session, id) => {
    const sets = session.exercises.filter((entry) => entry.id === id).flatMap((entry) => entry.sets);
    return sets.length ? setsText(sets) : "pas noté";
  };
  const ids = [...here.exercises, ...file.exercises].map((entry) => entry.id);
  const id = ids.find((i) => text(here, i) !== text(file, i)) ?? ids[0];
  return [`${workoutById(conflict.workoutId)?.name ?? "Séance"} du ${longDate(date)}, ${exerciseName(id)}`, text(here, id), text(file, id)];
}

function askConflicts(conflicts) {
  const shown = conflicts.slice(0, 6);
  return openDialog({
    title: conflicts.length > 1 ? `${conflicts.length} valeurs différentes` : "Une valeur différente", layout: "pile",
    body: [
      h("p", {}, "Tes deux appareils ne disent pas la même chose. Lequel garder ? Le reste est fusionné dans tous les cas."),
      h("ul", { class: "conflits" }, shown.map((conflict) => {
        const [name, here, file] = describeConflict(conflict);
        return h("li", {}, h("strong", {}, name), h("span", {}, `Cet appareil : ${here}`), h("span", {}, `Le fichier : ${file}`));
      })),
      conflicts.length > shown.length && h("p", { class: "discret" }, `Et ${conflicts.length - shown.length} de plus.`),
    ],
    buttons: [
      { label: "Garder le fichier", value: "file", id: "garder-fichier" },
      { label: "Garder cet appareil", value: "here", id: "garder-ici" },
      { label: "Annuler", value: null, kind: "lien" },
    ],
  });
}

async function eraseAll() {
  if (!await ask({ title: "Tout effacer ?", text: `Poids, repas, séances et mesures seront perdus${cloudOn() ? ", sur tous tes appareils reliés à iCloud" : ""}. Exporte d'abord si tu veux les garder.`, ok: "Tout effacer", danger: true })) return;
  clearState();
  state = defaultState();
  shareChanges();
  sendToCloud();
  go("aujourdhui");
  toast("Tout est effacé.");
}

const startField = (id) => h("div", { class: "champ" },
  h("label", { for: id }, "Premier jour du programme"),
  h("span", { class: "champ-boite" }, h("input", { id, type: "date", value: state.profile.startDate, onchange: changeStart })));

function changeStart(event) {
  const chosen = event.target.value;
  if (!chosen) return render();
  update((s) => { Object.assign(s.profile, { startDate: chosen, startChosen: true }); });
  toast(`Début : ${longDate(chosen)}.`);
}

function viewSettings() {
  const needs = h("p", { class: "discret" });
  const showNeeds = () => {
    const need = Math.round(estimatedExpenditure(state.profile, state.plan.days.length) / 10) * 10;
    needs.textContent = nbsp(`Dépense estimée : environ ${fr(need, 0)} kcal par jour. Le menu conseillé vise ${fr(targets().kcal.value + state.kcalAdjustment, 0)} kcal, puis la balance décide.`);
  };
  showNeeds();
  return [
    h("header", { class: "titre ligne" }, h("h1", {}, "Réglages"),
      h("button", { class: "bouton secondaire petit", id: "retour", onclick: () => go(ui.tab) }, ui.tab === "seance" ? "‹ Séances" : "‹ Progrès")),
    columns(
      [
        h("section", { class: "carte" },
          h("h2", {}, "Mon entraînement"),
          trainingFields("reglage"),
          h("p", { class: "discret" }, "Un exercice ne te convient pas ? Dans Séances, touche Voir, puis « Voir le remplacement » et « Toujours faire ».")),
        h("section", { class: "carte" },
          h("h2", {}, "Profil"),
          profileFields("profil", showNeeds),
          needs,
          healthChoice("profil")),
      ], [
        h("section", { class: "carte" },
          h("h2", {}, "Mes repas"),
          h("p", {}, "Quantités, aliments et compléments se changent dans Repas."),
          h("button", { class: "bouton secondaire", id: "vers-repas", onclick: () => go("repas", { food: "menu" }) }, "Ouvrir Repas")),
        h("section", { class: "carte" },
          h("h2", {}, "Date de début"),
          startField("debut")),
        h("section", { class: "carte" },
          h("h2", {}, "Données"),
          cloud && cloudSwitch(),
          h("p", { class: "discret" }, cloudOn() ? "Une erreur se synchronise aussi : un export de temps en temps reste ta meilleure sauvegarde."
            : "Tout reste sur cet appareil. Exporte chaque semaine pour ne rien perdre."),
          h("button", { class: "bouton", id: "exporter", onclick: exportData }, "Exporter mes données"),
          h("label", { class: "bouton secondaire fichier" }, "Importer un fichier",
            h("input", { type: "file", id: "importer", accept: ".json,application/json", onchange: importData })),
          cloudOn() ? fold("deux-appareils", "Utiliser deux appareils", h("ol", { class: "texte" },
            h("li", {}, "Installe HMuscle sur l'autre appareil avec TestFlight, avec le même compte Apple."),
            h("li", {}, "Ouvre l'appli avec du réseau : ton suivi arrive tout seul. Ça peut prendre un petit moment."),
            h("li", {}, "Ensuite, chaque changement passe d'un appareil à l'autre. Sans réseau, il part dès que la connexion revient."),
            h("li", {}, "Si rien n'arrive, vérifie dans les réglages de l'appareil qu'iCloud est activé pour HMuscle."),
            h("li", {}, "Le site web garde son propre suivi : pour lui, utilise l'export et l'import.")))
            : fold("deux-appareils", "Utiliser deux appareils", h("ol", { class: "texte" },
            h("li", {}, "Sur le premier appareil, touche Exporter mes données et envoie le fichier à l'autre (AirDrop, par exemple)."),
            h("li", {}, "Sur le deuxième, touche Importer un fichier, puis Fusionner."),
            h("li", {}, "Fais pareil dans l'autre sens : les deux ont alors les mêmes données."),
            h("li", {}, "Une case décochée par erreur sur un seul appareil peut revenir. La liste de courses reste propre à chacun."))),
          h("button", { class: "bouton danger-lien", id: "effacer", onclick: eraseAll }, "Tout effacer")),
      ]),
  ];
}

/* ---------- Chrono de repos ---------- */

let buzzed = !(state.active?.restEndsAt > Date.now()); // ne vibre qu'une fois par repos
const REST_VISIBLE_MS = 5 * 60 * 1000; // après la fin, le message reste 5 minutes au plus
const REST_MORE = 30; // secondes ajoutées par « + 30 s »

function renderTimer() {
  const box = $("chrono");
  const { restEndsAt = null, restSec = 0 } = state.active ?? {};
  const left = restEndsAt === null ? -Infinity : restEndsAt - Date.now();
  box.hidden = left < -REST_VISIBLE_MS;
  if (box.hidden) return box.replaceChildren();

  if (!box.firstChild) {
    box.append(
      h("div", { class: "chrono-texte", role: "timer" }, h("strong", { id: "chrono-temps" }), h("span", { id: "chrono-message" })),
      h("button", {
        class: "bouton petit voile", id: "chrono-plus", "aria-label": "30 secondes de repos en plus",
        onclick: () => update((s) => { s.active.restEndsAt += REST_MORE * 1000; s.active.restSec += REST_MORE; }),
      }, "+ 30 s"),
      h("button", { class: "bouton clair petit", id: "chrono-fin", onclick: () => update((s) => { s.active.restEndsAt = null; }) }),
      h("div", { class: "chrono-barre", "aria-hidden": "true" }, h("span", { id: "chrono-niveau" })));
  }
  const seconds = Math.max(Math.ceil(left / 1000), 0);
  const over = seconds === 0;
  box.classList.toggle("fini", over);
  $("chrono-temps").textContent = over ? "C'est reparti" : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  $("chrono-message").textContent = over ? "Repos terminé" : "Repos";
  $("chrono-plus").hidden = over;
  $("chrono-fin").textContent = over ? "OK" : "Passer";
  $("chrono-niveau").style.width = `${restSec ? Math.min(Math.max(left / (restSec * 1000), 0), 1) * 100 : 0}%`;
  if (over && !buzzed) {
    buzzed = true;
    navigator.vibrate?.([200, 100, 200]);
  }
  return undefined;
}

// Appli iOS : l'iPhone prévient à la fin du repos, même verrouillé.
let restAlert = null;
function syncRestAlert() {
  const end = state.active?.restEndsAt ?? null;
  if (!native || end === restAlert) return;
  restAlert = end;
  native.rest(end);
}

// Écran allumé pendant une séance en cours, sur l'écran Séance. Après 10 min sans y toucher, il peut s'éteindre.
const AWAKE_MS = 10 * 60 * 1000;
let lastTouch = Date.now();
let awake = false;
let wakeLock = null;
function syncAwake() {
  const wanted = document.visibilityState === "visible" && ui.tab === "seance" && activeSession() !== null && Date.now() - lastTouch < AWAKE_MS;
  if (wanted === awake) return;
  awake = wanted;
  if (native) {
    native.awake(wanted);
    return;
  }
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  if (!wanted) return;
  // Le navigateur peut refuser (batterie faible, par exemple) : l'appli marche quand même.
  navigator.wakeLock?.request("screen").then((lock) => { if (awake) wakeLock = lock; else lock.release(); }).catch(() => {});
}
document.addEventListener("pointerdown", () => { lastTouch = Date.now(); syncAwake(); }, { capture: true });

/* ---------- Taille du texte et place à l'écran ---------- */

// iPhone et iPad : le texte suit la taille choisie dans iOS (17 px est la taille normale), jusqu'au double.
// Jamais plus petit que prévu : les boutons doivent rester faciles à toucher.
const TEXT_MAX = 2;
const MIN_WIDTH = 12 * 16; // toujours 12 rem de large au moins : sur un très petit écran, le texte s'arrête un peu avant
const probe = h("span", { class: "temoin", "aria-hidden": "true" }, "a");
const followsSystem = navigator.maxTouchPoints > 0 && CSS.supports("font", "-apple-system-body");
const query = (text) => matchMedia(text).matches;

// La mise en page dépend de la place en rem, donc de l'écran et de la taille du texte :
// un grand texte sur un grand téléphone tient comme un petit texte sur un petit téléphone.
function fitLayout() {
  const root = document.documentElement;
  const size = followsSystem ? parseFloat(getComputedStyle(probe).fontSize) / 17 : 1;
  root.style.setProperty("--texte", Math.max(Math.min(size, TEXT_MAX, root.clientWidth / MIN_WIDTH), 1));
  const rem = parseFloat(getComputedStyle(root).fontSize);
  const [width, height] = [root.clientWidth / rem, root.clientHeight / rem];
  const phone = query("(max-width: 739px)");
  const rail = query("(min-width: 1000px) and (orientation: landscape)") ? 6 : 0; // onglets sur le côté
  const layout = {
    large: query("(min-width: 740px) and (min-height: 500px)") && width - rail >= 43,
    etroit: width < 22.5,
    serre: width < 20,
    court: phone && height <= 48.75,
    "tres-court": phone && height <= 43.75,
  };
  for (const [name, on] of Object.entries(layout)) root.classList.toggle(name, on);
}

/* ---------- Navigation et affichage ---------- */

const ICONS = {
  aujourdhui: "M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.5 14.5l2.5 2.5 4.5-4.5",
  seance: "M2 12h20M5 8v8M8 5v14M16 5v14M19 8v8",
  repas: "M7 3v7a2.5 2.5 0 0 1-2.5-2.5V3M7 3v18M9.5 3v4.5A2.5 2.5 0 0 1 7 10M17 21v-7h-3V8c0-3 1.5-5 3-5z",
  progres: "M4 4v16h16M8 15l4-5 3 3 5-7",
};
const TABS = {
  aujourdhui: ["Aujourd'hui", viewToday],
  seance: ["Séances", viewWorkout],
  repas: ["Repas", viewFood],
  progres: ["Progrès", viewProgress],
};

const PROBLEMS = {
  stockage: `Impossible d'enregistrer sur cet appareil. ${native ? "Libère" : "Quitte la navigation privée ou libère"} de la place.`,
  illisible: "Les données enregistrées étaient illisibles. Une copie est gardée ; importe ton dernier export dans Réglages.",
};

function render({ top = false } = {}) {
  const focused = document.activeElement?.id;
  const position = window.scrollY;
  shownDay = todayKey();
  settleStart(state, shownDay);
  drawChart = null;
  const content = [problem && h("p", { class: "note orange" }, mark("orange"), h("span", {}, PROBLEMS[problem])), TABS[ui.tab][1]()];
  $("ecran").replaceChildren(...content.flat(Infinity).filter(Boolean));
  $("onglets").replaceChildren(...Object.entries(TABS).map(([id, [label]]) => h("button", {
    id: `onglet-${id}`, "aria-current": ui.tab === id ? "page" : null, onclick: () => go(id),
  }, svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", { d: ICONS[id] })), h("span", {}, label))));
  drawChart?.();
  mountMove();
  renderTimer();
  syncRestAlert();
  syncAwake();
  window.scrollTo(0, top ? 0 : position);
  // Pas les champs texte : sinon le clavier du téléphone resterait ouvert.
  const target = focused && $(focused);
  if (target && target.type !== "text") target.focus({ preventScroll: true });
}

setInterval(() => {
  renderTimer();
  syncAwake();
  if (waiting && !isBusy()) cloudChanged({ detail: waiting });
  if (document.visibilityState === "visible" && todayKey() !== shownDay) render();
}, 250);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") lastTouch = Date.now();
  else if (sendTimer) sendToCloud();
  syncAwake();
  if (document.visibilityState === "visible" && todayKey() !== shownDay) render({ top: true });
});

let lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
  fitLayout();
  if (window.innerWidth === lastWidth) return; // l'ouverture du clavier ne change que la hauteur
  lastWidth = window.innerWidth;
  drawChart?.();
});

// Appli iOS : l'enregistrement a échoué.
window.addEventListener("muscle-stockage", () => {
  if (problem === "stockage") return;
  problem = "stockage";
  render();
});

if (cloud) {
  window.addEventListener("muscle-nuage", cloudChanged);
  if (takeFromCloud(cloud.text)) toast("Suivi mis à jour par iCloud.");
}

// Appli ouverte aussi dans un autre onglet : on reprend ses données.
window.addEventListener("storage", (event) => {
  if (event.key !== null && event.key !== "muscle-5-semaines") return;
  ({ state, problem } = loadState());
  render();
});

document.body.append(probe);
fitLayout();
render();
// Taille du texte changée dans iOS pendant que l'appli est ouverte.
if (followsSystem) new ResizeObserver(() => { fitLayout(); drawChart?.(); }).observe(probe);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => { /* sans service worker, l'appli marche en ligne */ });
}
