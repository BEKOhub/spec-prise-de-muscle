import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

import { DEFAULT_START, FORMER_START, WORKOUTS, exerciseName, knownExerciseIds } from "../data/program.js";
import { MEALS, SHOPPING, TARGETS, mealsFor, mealTotals, shoppingFor } from "../data/nutrition.js";
import {
  addDays, adviceFor, comparePerformances, daysBetween, endDate, estimatedExpenditure, isDateKey,
  performancesOf, plannedSets, programPosition, proteinOk, repsInReserve, reviewWeek, toKey, weekDates,
  weekScore, weightReview, workoutOfDay,
} from "../js/rules.js";
import { MOVES, MUSCLES } from "../data/moves.js";
import { REP_SECONDS, progress, solve } from "../js/pose.js";
import {
  defaultState, emptyDay, exportText, importText, isBlank, loadState, mergeStates, newActive, saveState, STORAGE_KEY,
} from "../js/store.js";

const START = "2026-12-28"; // un lundi : les dates des tests se lisent plus facilement
const ALL_MEALS = { matin: true, midi: true, collation: true, soir: true, nuit: true };

// Construit des journées : averages = { semaine: moyenne visée }, 3 pesées par semaine.
function daysWith(averages, { followed = 7, weighings = 3 } = {}) {
  const days = {};
  for (const [week, kg] of Object.entries(averages)) {
    weekDates(START, Number(week)).forEach((date, i) => {
      days[date] = { ...emptyDay(), weightKg: i < weighings ? kg : null };
      if (i < followed) days[date].meals = { ...ALL_MEALS };
    });
  }
  return days;
}
const review = (days, week, extra = {}) => weightReview({ startDate: START, days, ...extra }, week);
const sets = (kg, ...reps) => reps.map((r) => ({ kg, reps: r }));
const perf = (kg, ...reps) => ({ date: START, sets: sets(kg, ...reps), complete: true });
const bench = WORKOUTS[0].exercises[0];

describe("Calendrier", () => {
  test("le programme va du dimanche 27 décembre 2026 au samedi 30 janvier 2027", () => {
    assert.equal(DEFAULT_START, "2026-12-27");
    assert.equal(new Date(2026, 11, 27).getDay(), 0);
    assert.equal(endDate(DEFAULT_START), "2027-01-30");
  });

  test("position : avant, pendant, après", () => {
    assert.deepEqual(programPosition(START, "2026-12-25"), { phase: "avant", daysLeft: 3, week: 0, dayIndex: -1 });
    assert.deepEqual(programPosition(START, "2026-12-28"), { phase: "pendant", daysLeft: 0, week: 1, dayIndex: 0 });
    assert.deepEqual(programPosition(START, "2027-01-03"), { phase: "pendant", daysLeft: 0, week: 1, dayIndex: 6 });
    assert.deepEqual(programPosition(START, "2027-01-04"), { phase: "pendant", daysLeft: 0, week: 2, dayIndex: 0 });
    assert.equal(programPosition(START, "2027-01-31").week, 5);
    assert.equal(programPosition(START, "2027-02-01").phase, "apres");
  });

  test("les dates restent en heure locale, même tard le soir ou au changement d'heure", () => {
    assert.equal(toKey(new Date(2026, 11, 28, 23, 59)), "2026-12-28");
    assert.equal(toKey(new Date(2026, 11, 28, 0, 1)), "2026-12-28");
    assert.equal(addDays("2027-03-27", 2), "2027-03-29");
    assert.equal(daysBetween("2027-03-27", "2027-03-29"), 2);
    assert.equal(isDateKey("2027-02-30"), false);
  });

  test("départ un dimanche : 5 séances jusqu'au jeudi, repos, bilan le samedi", () => {
    const done = [];
    for (const [i, name] of ["Push A", "Pull A", "Legs", "Push B", "Pull B"].entries()) {
      const today = addDays(DEFAULT_START, i);
      const plan = workoutOfDay({ startDate: DEFAULT_START, today, workouts: WORKOUTS, sessions: done });
      assert.equal(plan.workout.name, name);
      assert.equal(plan.late, false);
      done.push({ date: today, workoutId: plan.workout.id, completed: true, exercises: [] });
    }
    for (const today of ["2027-01-01", "2027-01-02"]) assert.equal(workoutOfDay({ startDate: DEFAULT_START, today, workouts: WORKOUTS, sessions: done }).status, "repos");
    assert.equal(reviewWeek(DEFAULT_START, "2027-01-01"), 0);
    assert.equal(reviewWeek(DEFAULT_START, "2027-01-02"), 1);
    assert.equal(programPosition(DEFAULT_START, "2027-01-03").week, 2);
  });

  test("le bilan porte sur la semaine en cours le dernier jour, sinon sur la précédente", () => {
    assert.equal(reviewWeek(START, "2026-12-27"), 0);
    assert.equal(reviewWeek(START, "2027-01-02"), 0);
    assert.equal(reviewWeek(START, "2027-01-03"), 1);
    assert.equal(reviewWeek(START, "2027-01-04"), 1);
    assert.equal(reviewWeek(START, "2027-01-17"), 3);
    assert.equal(reviewWeek(START, "2027-02-10"), 5);
  });
});

describe("Séance du jour", () => {
  const on = (today, done = []) =>
    workoutOfDay({
      startDate: START, today, workouts: WORKOUTS,
      sessions: done.map(([date, workoutId]) => ({ date, workoutId, completed: true, exercises: [] })),
    });

  const week1 = [["2026-12-28", "push-a"], ["2026-12-29", "pull-a"], ["2026-12-30", "legs"], ["2026-12-31", "push-b"], ["2027-01-01", "pull-b"]];

  test("semaine type : push, pull, legs, push, pull, puis repos", () => {
    const names = ["Push A", "Pull A", "Legs", "Push B", "Pull B"];
    week1.forEach(([date], i) => {
      assert.equal(on(date, week1.slice(0, i)).workout.name, names[i]);
      assert.equal(on(date, week1.slice(0, i)).late, false);
    });
    assert.equal(on("2027-01-02", week1).status, "repos");
    assert.equal(on("2027-01-03", week1).status, "repos");
  });

  test("une séance ratée se décale au lendemain", () => {
    const tuesday = on("2026-12-29");
    assert.equal(tuesday.workout.name, "Push A");
    assert.equal(tuesday.late, true);
    assert.equal(on("2026-12-30", [["2026-12-29", "push-a"]]).workout.name, "Pull A");
  });

  test("1er janvier férié : Pull B se fait le samedi 2", () => {
    assert.equal(on("2027-01-02", week1.slice(0, 4)).workout.name, "Pull B");
  });

  test("une séance faite aujourd'hui : on ne propose pas la suivante", () => {
    assert.equal(on("2026-12-29", [["2026-12-29", "push-a"]]).status, "fait");
  });

  test("la nouvelle semaine repart à zéro", () => {
    assert.equal(on("2027-01-04").workout.name, "Push A");
    assert.equal(on("2027-01-04").late, false);
  });

  test("semaine 1 : une série de moins partout", () => {
    for (const workout of WORKOUTS) {
      for (const exercise of workout.exercises) {
        assert.equal(plannedSets(exercise, 1), exercise.sets - 1);
        for (const week of [2, 3, 4, 5]) assert.equal(plannedSets(exercise, week), exercise.sets);
      }
    }
  });

  test("reps en réserve par semaine", () => {
    assert.deepEqual([1, 2, 3, 4, 5].map((w) => repsInReserve("haltere", w)), ["3", "2", "1 à 2", "1 à 2", "1 à 2"]);
    assert.equal(repsInReserve("machine", 5), "0 à 1");
  });
});

describe("Programme", () => {
  test("exercices, séries, reps et repos", () => {
    const shape = WORKOUTS.map((w) => w.exercises.map((e) => `${e.sets}x${e.repMin}-${e.repMax}/${e.restSec}`).join(" "));
    assert.deepEqual(shape, [
      "4x6-10/150 3x8-12/120 3x12-15/90 4x12-20/60 3x10-15/75",
      "4x8-12/120 4x8-12/120 3x12-20/75 3x10-15/75 3x10-15/60",
      "4x6-10/150 3x8-12/150 4x10-15/90 3x8-12/120 3x12-15/90 4x10-15/60",
      "4x8-12/150 3x8-12/120 4x12-20/60 3x10-15/75 3x10-15/60",
      "4x8-12/120 3x8-12/120 3x8-12/120 3x10-15/75 3x10-15/60",
    ]);
  });

  test("chaque groupe de muscles a assez de séries dans la semaine", () => {
    const total = {};
    for (const { exercises } of WORKOUTS) for (const e of exercises) for (const m of MOVES[e.id].main) total[m] = (total[m] ?? 0) + e.sets;
    assert.ok(total.pecs >= 12 && total.dos >= 12, JSON.stringify(total));
    for (const muscle of ["epaules", "quadriceps", "ischios", "fessiers", "mollets", "biceps", "triceps", "abdos"]) assert.ok(total[muscle] >= 6, `${muscle} : ${total[muscle]}`);
  });

  test("un remplacement n'est jamais déjà prévu dans la même séance", () => {
    for (const { exercises } of WORKOUTS) {
      const ids = exercises.map((e) => e.id);
      const swaps = exercises.map((e) => e.swapId);
      assert.equal(new Set([...ids, ...swaps]).size, ids.length + swaps.length);
      for (const id of swaps) assert.notEqual(exerciseName(id), id);
    }
  });
});

describe("Nutrition", () => {
  test("les 5 repas donnent 2 840 kcal, 164 g de protéines, 355 g de glucides, 72 g de lipides", () => {
    assert.deepEqual(mealTotals(0, ALL_MEALS), { kcal: 2840, prot: 164, gluc: 355, lip: 72 });
    assert.deepEqual(mealTotals(0, {}), { kcal: 0, prot: 0, gluc: 0, lip: 0 });
  });

  test("les macros du menu tombent dans les zones correctes", () => {
    const total = mealTotals(0);
    for (const key of ["kcal", "prot", "gluc", "lip"]) {
      assert.ok(total[key] >= TARGETS[key].min && total[key] <= TARGETS[key].max, key);
    }
  });

  test("un ajustement change l'avoine du menu et des courses", () => {
    const oats = (kcal) => mealsFor(kcal)[0].items.find((i) => i.oats).qty;
    const bought = (kcal) => shoppingFor(kcal).find((i) => i.oats).qty;
    assert.deepEqual([-150, 0, 150, 300].map(oats), [40, 80, 120, 160]);
    assert.deepEqual([-150, 0, 150, 300].map(bought), [280, 560, 840, 1120]);
    assert.equal(mealTotals(150).kcal, 2990);
    assert.equal(mealTotals(-150).kcal, 2690);
    assert.equal(MEALS[0].kcal, 621, "les données de départ ne sont pas modifiées");
  });

  test("les courses couvrent 7 jours de menu", () => {
    const perDay = (name) => MEALS.flatMap((m) => m.items).filter((i) => i.name.includes(name)).reduce((t, i) => t + i.qty, 0);
    const bought = (id) => SHOPPING.find((i) => i.id === id).qty;
    assert.equal(perDay("dattes") * 7, bought("dattes"));
    assert.equal(perDay("fraises") * 7, bought("fraises"));
    assert.equal(perDay("légumes") * 7, bought("legumes"));
    assert.equal(perDay("huile") * 7, bought("huile"));
    assert.equal(perDay("viande") * 7, bought("viande-hachee"));
  });

  test("dépense estimée ≈ 2 570 kcal", () => {
    assert.equal(Math.round(estimatedExpenditure({ heightCm: 173, startWeightKg: 72, age: 30 })), 2567);
  });
});

describe("4.1 Poids", () => {
  test("72,8 puis 73,1 (semaines 2 et 3) : vert, aucune action", () => {
    const r = review(daysWith({ 2: 72.8, 3: 73.1 }), 3);
    assert.equal(r.color, "vert");
    assert.equal(r.message, "Parfait, ne change rien.");
    assert.equal(r.change, 0.3);
    assert.equal(r.action, null);
  });

  test("72,8 puis 72,8, repas suivis : propose +150 kcal", () => {
    const r = review(daysWith({ 2: 72.8, 3: 72.8 }), 3);
    assert.equal(r.color, "orange");
    assert.equal(r.message, "Tu ne manges pas assez pour grossir.");
    assert.deepEqual(r.action, { delta: 150, applied: false });
    assert.equal(r.menuFirst, false);
  });

  test("moins de 5 journées suivies : d'abord suivre le menu, aucun changement proposé", () => {
    const r = review(daysWith({ 2: 72.8, 3: 72.8 }, { followed: 4 }), 3);
    assert.equal(r.menuFirst, true);
    assert.equal(r.action, null);
    assert.equal(review(daysWith({ 2: 72.8, 3: 72.8 }, { followed: 5 }), 3).menuFirst, false);
  });

  test("moins de 3 pesées dans l'une des deux semaines : aucun conseil sur les calories", () => {
    const few = daysWith({ 3: 72.8 }, { weighings: 2 });
    const enough = daysWith({ 2: 72.8 });
    for (const days of [{ ...enough, ...few }, { ...daysWith({ 2: 72.8 }, { weighings: 2 }), ...daysWith({ 3: 72.8 }) }, {}]) {
      const r = review(days, 3);
      assert.equal(r.message, "Pas assez de pesées pour conclure");
      assert.equal(r.action, null);
      assert.equal(r.menuFirst, false);
    }
  });

  test("semaine 1 → 2 : le chiffre, sans changer les calories", () => {
    const r = review(daysWith({ 1: 72, 2: 73.2 }), 2);
    assert.equal(r.change, 1.2);
    assert.equal(r.color, "neutre");
    assert.equal(r.action, null);
  });

  test("bornes : +0,15 et +0,50 sont dans le vert", () => {
    const code = (to) => review(daysWith({ 2: 72.8, 3: to }), 3).code;
    assert.equal(code(72.94), "lent");
    assert.equal(code(72.95), "parfait");
    assert.equal(code(73.3), "parfait");
    assert.equal(code(73.31), "rapide");
    assert.equal(code(72.1), "lent");
  });

  test("trop vite : attendre, puis -150 kcal si c'est pareil la semaine suivante", () => {
    const days = daysWith({ 1: 72, 2: 72.8, 3: 73.5, 4: 74.2 });
    assert.equal(review(days, 3).action, "attendre", "l'écart semaine 1 → 2 ne compte pas");
    assert.deepEqual(review(days, 4).action, { delta: -150, applied: false });
    assert.equal(review(daysWith({ 2: 72.8, 3: 73.1, 4: 73.8 }), 4).action, "attendre");
  });

  test("limites : +300 et -150 kcal au maximum", () => {
    const slow = daysWith({ 2: 72.8, 3: 72.8 });
    assert.deepEqual(review(slow, 3, { kcalAdjustment: 150 }).action, { delta: 150, applied: false });
    assert.equal(review(slow, 3, { kcalAdjustment: 300 }).action, "limite");
    const fast = daysWith({ 2: 72.8, 3: 73.5, 4: 74.2 });
    assert.equal(review(fast, 4, { kcalAdjustment: -150 }).action, "limite");
  });

  test("un seul changement par semaine", () => {
    const extra = { kcalAdjustment: 150, adjustments: [{ week: 3, date: "2027-01-17", delta: 150 }] };
    assert.deepEqual(review(daysWith({ 2: 72.8, 3: 72.8 }), 3, extra).action, { delta: 150, applied: true });
  });
});

describe("4.2 Exercices", () => {
  const code = (...perfs) => adviceFor(bench, perfs).code;

  test("aucun historique", () => {
    assert.equal(adviceFor(bench, []).message, "Choisis une charge confortable, garde 3 reps en réserve.");
  });
  test("20 kg × 10, 10, 10, 10 : augmenter la charge, même dès la première fois", () => {
    assert.equal(adviceFor(bench, [perf(20, 10, 10, 10, 10)]).message, "Augmente la charge la prochaine fois.");
    assert.equal(code(perf(20, 9, 9, 9, 9), perf(20, 10, 10, 10, 10)), "augmenter");
  });
  test("une seule série faite au maximum ne suffit pas pour augmenter", () => {
    assert.equal(code({ ...perf(20, 10), complete: false }), "continuer");
  });
  test("2 séries sous le bas de la fourchette : baisser", () => {
    assert.equal(code(perf(20, 8, 7, 6, 6), perf(24, 7, 6, 5, 5)), "baisser");
    assert.equal(code(perf(24, 7, 7, 6, 5)), "continuer");
  });
  test("même charge, plus de reps : progrès", () => {
    assert.equal(code(perf(20, 9, 8, 7, 7), perf(20, 9, 9, 8, 7)), "progres");
  });
  test("aucun progrès sur 3 séances de suite", () => {
    const flat = perf(20, 9, 8, 7, 7);
    assert.equal(code(flat, flat), "continuer");
    assert.equal(code(flat, flat, flat), "stagne");
    assert.equal(code(perf(18, 9, 8, 7, 7), flat, flat), "continuer");
  });
  test("baisser la charge parce qu'elle était trop lourde n'est pas une stagnation", () => {
    assert.equal(code(perf(24, 6, 5, 5, 5), perf(20, 8, 8, 8, 8), perf(20, 8, 8, 8, 8)), "continuer");
    assert.equal(code(perf(24, 8, 8, 8, 8), perf(22, 8, 8, 8, 8), perf(20, 8, 8, 8, 8)), "stagne");
  });
  test("une série de plus n'est pas comptée comme un progrès", () => {
    assert.deepEqual(comparePerformances(perf(20, 10, 9, 8), perf(20, 10, 9, 8, 7)), { kg: 0, reps: 0 });
    assert.equal(code(perf(20, 10, 9, 8), perf(20, 10, 9, 8, 7)), "continuer");
  });

  test("historique : partagé entre séances, séparé pour le remplacement", () => {
    const sessions = [
      { date: "2027-01-07", workoutId: "push-b", completed: true, exercises: [{ id: "mollets-debout", replaces: "mollets-assis", sets: sets(40, 12, 12, 11) }] },
      { date: "2027-01-06", workoutId: "legs", completed: true, exercises: [
        { id: "mollets-debout", sets: sets(40, 12, 11) },
        { id: "fentes-bulgares", replaces: "presse-cuisses", sets: sets(14, 10, 10, 10) },
      ] },
    ];
    const history = (id) => performancesOf(id, { sessions, workouts: WORKOUTS, startDate: START });
    assert.deepEqual(history("mollets-debout").map((p) => [p.date, p.complete]), [["2027-01-06", false], ["2027-01-07", true]]);
    assert.equal(history("fentes-bulgares")[0].complete, true);
    assert.equal(history("presse-cuisses").length, 0);
  });
});

describe("4.3 Score de la semaine", () => {
  test("protéines OK : 4 repas sur 5, dont midi et soir", () => {
    const day = (...ids) => ({ meals: Object.fromEntries(Object.keys(ALL_MEALS).map((id) => [id, ids.includes(id)])) });
    assert.equal(proteinOk(day("matin", "midi", "collation", "soir")), true);
    assert.equal(proteinOk(day("matin", "midi", "collation", "nuit")), false);
    assert.equal(proteinOk(day("midi", "soir", "nuit")), false);
    assert.equal(proteinOk(undefined), false);
  });

  test("couleurs", () => {
    const score = (sessionCount, proteinDays, nights) => {
      const days = {};
      weekDates(START, 1).forEach((date, i) => {
        days[date] = { ...emptyDay(), sleepOk: i < nights, meals: i < proteinDays ? { ...ALL_MEALS } : {} };
      });
      const sessions = WORKOUTS.slice(0, sessionCount).map((w) => ({ date: addDays(START, w.day), workoutId: w.id, completed: true, exercises: [] }));
      const s = weekScore({ startDate: START, days, sessions }, 1);
      return [s.sessions.color, s.protein.color, s.sleep.color].join(" ");
    };
    assert.equal(score(5, 6, 5), "vert vert vert");
    assert.equal(score(4, 5, 4), "orange orange orange");
    assert.equal(score(3, 4, 3), "orange orange orange");
    assert.equal(score(2, 3, 2), "rouge rouge rouge");
  });
});

describe("Données", () => {
  const memory = (initial = {}) => ({
    data: { ...initial },
    getItem(key) { return this.data[key] ?? null; },
    setItem(key, value) { this.data[key] = value; },
  });

  function fullState() {
    const state = defaultState();
    state.profile.confirmed = true;
    state.kcalAdjustment = 150;
    state.adjustments = [{ week: 3, date: "2027-01-17", delta: 150 }];
    state.days = daysWith({ 1: 72.1, 2: 72.8, 3: 72.8 });
    state.sessions = [
      { date: START, workoutId: "push-a", completed: true, exercises: [{ id: "dc-halteres", sets: sets(20, 10, 9) }] },
      { date: "2026-12-29", workoutId: "legs", completed: false, exercises: [{ id: "hack-squat", sets: sets(62.5, 10), replaces: "squat" }] },
    ];
    state.measurements = [{ date: START, armCm: 33.5, chestCm: null, waistCm: 80, thighCm: null }];
    state.shopping = { poulet: true };
    state.active = { slot: 0, draft: { kg: 62.5, reps: 9 }, edit: null, restEndsAt: 1798400000000, restSec: 150 };
    return state;
  }

  test("export puis import : mêmes données", () => {
    assert.deepEqual(importText(exportText(fullState())), fullState());
    assert.deepEqual(importText(exportText(defaultState())), defaultState());
  });

  test("enregistrer puis relire : mêmes données", () => {
    const storage = memory();
    assert.equal(saveState(fullState(), storage), true);
    assert.deepEqual(loadState(storage), { state: fullState(), problem: null });
  });

  test("l'exemple de la spec (section 5.5) s'importe", () => {
    const example = {
      version: 1,
      profile: { heightCm: 173, startWeightKg: 72, age: 30, startDate: "2026-12-28" },
      kcalAdjustment: 0,
      days: { "2026-12-28": { weightKg: 72.0, meals: { matin: true, midi: true, collation: false, soir: true, nuit: true }, creatine: true, water: true, sleepOk: true } },
      sessions: [{ date: "2026-12-28", workoutId: "haut-a", completed: true, exercises: [{ id: "dc-halteres", sets: [{ kg: 20, reps: 10 }, { kg: 20, reps: 9 }] }] }],
      measurements: [{ date: "2026-12-28", armCm: null, chestCm: null, waistCm: null, thighCm: null }],
    };
    const state = importText(JSON.stringify(example));
    for (const key of ["days", "sessions", "measurements", "kcalAdjustment"]) assert.deepEqual(state[key], example[key]);
  });

  test("date de début : l'ancienne date prévue suit la nouvelle, une date choisie est gardée", () => {
    const read = (profile) => importText(JSON.stringify({ version: 1, days: {}, sessions: [], profile })).profile;
    assert.equal(read({ startDate: FORMER_START }).startDate, DEFAULT_START);
    assert.equal(read({}).startDate, DEFAULT_START);
    for (const profile of [{ startDate: "2027-01-06" }, { startDate: FORMER_START, startChosen: true }]) {
      assert.deepEqual([read(profile).startDate, read(profile).startChosen], [profile.startDate, true]);
    }
    const again = importText(exportText(importText(JSON.stringify({ version: 1, days: {}, sessions: [], profile: { startDate: FORMER_START, startChosen: true } }))));
    assert.equal(again.profile.startDate, FORMER_START);
  });

  test("ancien programme : une séance notée reste dans l'historique, sans bloquer l'appli", () => {
    const old = (completed, ...reps) => ({ date: START, workoutId: "haut-a", completed, exercises: reps.length ? [{ id: "dc-halteres", sets: sets(20, ...reps) }] : [] });
    const read = (...sessions) => importText(JSON.stringify({ version: 1, days: {}, sessions, active: { slot: 6 } }));
    const kept = read(old(false, 10, 9), old(false));
    assert.deepEqual(kept.sessions, [old(true, 10, 9)], "commencée : terminée d'office ; vide : retirée");
    assert.equal(kept.active, null);
    assert.equal(performancesOf("dc-halteres", { sessions: kept.sessions, workouts: WORKOUTS, startDate: START }).length, 1);
    const plan = workoutOfDay({ startDate: START, today: "2026-12-29", workouts: WORKOUTS, sessions: kept.sessions });
    assert.equal(plan.workout.name, "Push A");
  });

  test("un mauvais fichier est refusé, des valeurs folles sont ignorées", () => {
    for (const text of ["", "bonjour", "[]", "{}", '{"version":2,"days":{},"sessions":[]}']) assert.throws(() => importText(text));
    const state = importText(JSON.stringify({
      version: 1, kcalAdjustment: 9000, days: { "2027-13-40": {}, "2027-01-04": { weightKg: "<b>72</b>" } },
      sessions: [null, { date: "2027-01-04", workoutId: "push-a", exercises: [{ id: "dc-halteres", sets: [{ kg: -5, reps: 3 }, { kg: 20, reps: 8 }] }] }],
    }));
    assert.equal(state.kcalAdjustment, 0);
    assert.deepEqual(state.days, { "2027-01-04": emptyDay() });
    assert.deepEqual(state.sessions[0].exercises[0].sets, [{ kg: 20, reps: 8 }]);
  });

  test("des données illisibles sont mises de côté, pas écrasées", () => {
    const storage = memory({ [STORAGE_KEY]: "{abîmé" });
    assert.equal(loadState(storage).problem, "illisible");
    assert.equal(storage.data[`${STORAGE_KEY}-illisible`], "{abîmé");
  });
});

describe("Fusion de deux appareils", () => {
  const session = (date, workoutId, exercises, completed = true) => ({ date, workoutId, completed, exercises });
  const bench4 = (...reps) => [{ id: "dc-halteres", sets: sets(20, ...reps) }];
  const device = (change) => {
    const state = defaultState();
    state.profile.confirmed = true;
    change(state);
    return state;
  };
  const dayWith = (change) => { const day = emptyDay(); change(day); return day; };
  const content = ({ shopping, active, ...rest }) => rest;

  const phone = () => device((s) => {
    s.days["2027-01-04"] = dayWith((d) => { d.weightKg = 72.8; d.meals.midi = true; d.creatine = true; });
    s.days["2027-01-05"] = dayWith((d) => { d.sleepOk = true; });
    s.sessions = [session("2027-01-04", "push-a", bench4(10, 9, 8, 8)), session("2027-01-05", "legs", [{ id: "leg-curl", sets: sets(30, 12) }])];
    s.measurements = [{ date: "2027-01-11", armCm: 34, chestCm: null, waistCm: null, thighCm: null }];
  });
  const tablet = () => device((s) => {
    s.days["2027-01-04"] = dayWith((d) => { d.meals.soir = true; d.meals.nuit = true; d.water = true; });
    s.days["2027-01-06"] = dayWith((d) => { d.weightKg = 73; });
    s.sessions = [session("2026-12-28", "push-a", bench4(8, 8, 8))];
    s.measurements = [{ date: "2027-01-12", armCm: null, chestCm: null, waistCm: 80, thighCm: null }];
  });

  test("séances du téléphone et repas de l'iPad : tout est gardé", () => {
    const { state, conflicts, changed } = mergeStates(tablet(), phone());
    assert.deepEqual(conflicts, []);
    assert.deepEqual(changed, { days: 2, sessions: 2 });
    assert.deepEqual(state.sessions.map((s) => `${s.date} ${s.workoutId}`), ["2026-12-28 push-a", "2027-01-04 push-a", "2027-01-05 legs"]);
    assert.deepEqual(state.days["2027-01-04"], {
      weightKg: 72.8, meals: { matin: false, midi: true, collation: false, soir: true, nuit: true }, creatine: true, water: true, sleepOk: false,
    });
    assert.equal(state.days["2027-01-05"].sleepOk, true);
    assert.equal(state.days["2027-01-06"].weightKg, 73);
    assert.deepEqual(state.measurements, [{ date: "2027-01-11", armCm: 34, chestCm: null, waistCm: 80, thighCm: null }]);
  });

  test("dans un sens puis dans l'autre : les deux appareils ont les mêmes données", () => {
    const onTablet = mergeStates(tablet(), importText(exportText(phone()))).state;
    const onPhone = mergeStates(phone(), importText(exportText(onTablet))).state;
    assert.deepEqual(content(onPhone), content(onTablet));
    assert.deepEqual(mergeStates(phone(), tablet()).state.days, onTablet.days, "l'ordre ne change rien");
  });

  test("refaire la même fusion ne change rien et ne double rien", () => {
    const once = mergeStates(tablet(), phone()).state;
    const twice = mergeStates(once, phone());
    assert.deepEqual(twice.state, once);
    assert.deepEqual(twice.changed, { days: 0, sessions: 0 });
    assert.deepEqual(mergeStates(phone(), phone()).state, phone());
  });

  test("les données de départ ne sont pas modifiées", () => {
    const [a, b] = [tablet(), phone()];
    mergeStates(a, b, "file");
    assert.deepEqual([a, b], [tablet(), phone()]);
  });

  test("deux poids différents le même jour : conflit, puis le choix est appliqué", () => {
    const other = device((s) => { s.days["2027-01-04"] = dayWith((d) => { d.weightKg = 72.6; }); });
    const { state, conflicts } = mergeStates(phone(), other);
    assert.deepEqual(conflicts, [{ type: "poids", date: "2027-01-04", here: 72.8, file: 72.6 }]);
    assert.equal(state.days["2027-01-04"].weightKg, 72.8);
    const chosen = mergeStates(phone(), other, "file").state;
    assert.equal(chosen.days["2027-01-04"].weightKg, 72.6);
    assert.equal(chosen.days["2027-01-04"].meals.midi, true, "le reste du jour est quand même fusionné");
  });

  test("la même séance des deux côtés : la plus complète gagne, dans les deux sens", () => {
    const short = device((s) => { s.sessions = [session("2027-01-04", "push-a", bench4(10, 9), false)]; s.active = newActive(); });
    const full = device((s) => { s.sessions = [session("2027-01-04", "push-a", bench4(10, 9, 8, 8))]; });
    for (const { state, conflicts } of [mergeStates(short, full), mergeStates(full, short)]) {
      assert.deepEqual(state.sessions, full.sessions);
      assert.deepEqual(conflicts, []);
      assert.equal(state.active, null);
    }
    const other = device((s) => { s.sessions = [session("2027-01-04", "push-a", bench4(10, 9, 8, 7))]; });
    assert.equal(mergeStates(full, other).conflicts[0].type, "seance");
    assert.deepEqual(mergeStates(full, other, "file").state.sessions, other.sessions);
  });

  test("une séance en cours sur cet appareil n'est pas dérangée", () => {
    const busy = device((s) => {
      s.sessions = [session("2027-01-07", "push-b", [{ id: "dev-incline-halteres", sets: sets(18, 10) }], false)];
      s.active = { slot: 2, draft: { kg: 40, reps: 12 }, edit: null, restEndsAt: 1799000000000, restSec: 90 };
    });
    const { state } = mergeStates(busy, phone());
    assert.deepEqual(state.active, busy.active);
    assert.equal(state.sessions.at(-1).completed, false);
    assert.equal(state.sessions.length, 3);
  });

  test("une séance ouverte mais vide dans le fichier n'est pas ajoutée", () => {
    const opened = device((s) => { s.sessions = [session("2027-01-07", "push-b", [], false)]; s.active = newActive(); });
    const { state } = mergeStates(phone(), opened);
    assert.deepEqual(state.sessions, phone().sessions);
    assert.equal(state.active, null);
  });

  test("le même ajustement de calories ne compte qu'une fois, dans les limites", () => {
    const adjusted = (...weeks) => device((s) => {
      s.adjustments = weeks.map((week) => ({ week, date: "2027-01-17", delta: 150 }));
      s.kcalAdjustment = weeks.length * 150;
    });
    assert.equal(mergeStates(adjusted(3), adjusted(3)).state.kcalAdjustment, 150);
    assert.equal(mergeStates(adjusted(3), adjusted(4)).state.kcalAdjustment, 300);
    const capped = mergeStates(adjusted(3, 4), adjusted(3, 5)).state;
    assert.equal(capped.kcalAdjustment, 300);
    assert.deepEqual(capped.adjustments.map((a) => a.week), [3, 4]);
    assert.equal(mergeStates(defaultState(), adjusted(3)).state.kcalAdjustment, 150);
  });

  test("profil : celui qui est confirmé l'emporte ; sinon, conflit", () => {
    const aged = device((s) => { s.profile.age = 27; });
    assert.equal(mergeStates(defaultState(), aged).state.profile.age, 27);
    assert.equal(mergeStates(aged, defaultState()).state.profile.age, 27);
    assert.deepEqual(mergeStates(defaultState(), aged).conflicts, []);
    assert.deepEqual(mergeStates(device(() => {}), aged).conflicts, [{ type: "profil", key: "age", here: 30, file: 27 }]);
  });

  test("la liste de courses reste propre à chaque appareil", () => {
    const [a, b] = [device((s) => { s.shopping = { poulet: true }; }), device((s) => { s.shopping = { lait: true }; })];
    assert.deepEqual(mergeStates(a, b).state.shopping, { poulet: true });
  });

  test("appareil neuf reconnu", () => {
    assert.equal(isBlank(defaultState()), true);
    assert.equal(isBlank(phone()), false);
  });
});

describe("Mouvements 3D", () => {
  const steps = Array.from({ length: 41 }, (_, i) => i / 40);

  test("chaque exercice et chaque remplacement a son mouvement, avec ses muscles", () => {
    assert.deepEqual(Object.keys(MOVES).sort(), knownExerciseIds().sort());
    for (const [id, move] of Object.entries(MOVES)) {
      assert.ok(move.main.length, id);
      for (const muscle of [...move.main, ...(move.also ?? [])]) assert.ok(MUSCLES[muscle], `${id} : ${muscle}`);
    }
  });

  test("mains et pieds atteignent leur place, et rien ne passe sous le sol", () => {
    for (const [id, move] of Object.entries(MOVES)) {
      for (const t of steps) {
        const j = solve(move.pose(t));
        for (const limb of [...j.arms, ...j.legs]) assert.ok(limb.miss < 0.012, `${id}, t = ${t} : écart de ${limb.miss}`);
        const points = [j.pelvis.p, j.chest.p, ...j.arms.flatMap((a) => [a.elbow, a.hand]), ...j.legs.flatMap((l) => [l.knee, l.ankle])];
        for (const p of points) assert.ok(p.every(Number.isFinite) && p[1] > 0.04, `${id}, t = ${t} : ${p}`);
      }
    }
  });

  test("le geste est continu, et le matériel garde les mêmes pièces", () => {
    for (const [id, move] of Object.entries(MOVES)) {
      const joints = (t) => { const j = solve(move.pose(t)); return [j.chest.p, ...j.arms.flatMap((a) => [a.elbow, a.hand]), ...j.legs.flatMap((l) => [l.knee, l.ankle])]; };
      const pieces = (t) => move.gear(solve(move.pose(t)), t).map((item) => (item.rod ? "tige" : item.ball ? "ballon" : `bloc ${item.size}`));
      const first = pieces(0);
      for (const t of steps.slice(1)) {
        const [a, b] = [joints(t - 1 / 40), joints(t)];
        a.forEach((p, i) => assert.ok(Math.hypot(...p.map((v, k) => v - b[i][k])) < 0.16, `${id} saute vers t = ${t}`));
        assert.deepEqual(pieces(t), first, id);
      }
    }
  });

  test("rythme : part de 0, atteint 1, revient à 0", () => {
    for (const lower of [false, true]) {
      assert.equal(progress(0, lower), 0);
      assert.equal(progress(lower ? 2 : 1.3, lower), 1);
      assert.equal(progress(REP_SECONDS - 0.01, lower), 0);
      assert.equal(progress(REP_SECONDS * 3, lower) < 0.001, true);
    }
  });
});

describe("Hors ligne", () => {
  const root = new URL("../", import.meta.url);

  test("sw.js met en cache tous les fichiers de l'appli, et rien d'absent", () => {
    const found = readFileSync(new URL("sw.js", root), "utf8").matchAll(/"\.\/([^"]*)"/g);
    const listed = [...new Set([...found].map((m) => m[1]).filter(Boolean))];
    for (const file of listed) assert.ok(existsSync(new URL(file, root)), `${file} n'existe pas`);
    const needed = ["index.html", "style.css", "manifest.webmanifest"];
    for (const dir of ["js", "data", "icons"]) needed.push(...readdirSync(new URL(`${dir}/`, root)).map((f) => `${dir}/${f}`));
    needed.push(...readdirSync(new URL("vendor/", root)).filter((f) => f.endsWith(".js")).map((f) => `vendor/${f}`));
    assert.deepEqual(listed.sort(), needed.sort());
  });

  test("aucun chemin absolu ni adresse externe dans les fichiers servis", () => {
    for (const file of ["index.html", "style.css", "manifest.webmanifest", "sw.js", "js/app.js", "js/chart.js", "js/figure.js", "js/pose.js", "js/store.js", "data/moves.js"]) {
      const text = readFileSync(new URL(file, root), "utf8").replaceAll("http://www.w3.org/2000/svg", "");
      assert.doesNotMatch(text, /https?:\/\/|(?:src|href)="\/|from "\/|url\(\//, file);
    }
  });
});
