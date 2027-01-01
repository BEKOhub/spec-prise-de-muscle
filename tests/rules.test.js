import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

import { DEFAULT_START, DEFAULT_TRAINING, FOCUS, FORMER_START, PROGRAMS, exerciseName, knownExerciseIds } from "../data/program.js";
import { FOODS, KCAL_STEP, SUPPLEMENTS, alternativesTo, cookingFor, equivalent, menuFor, shoppingFor, totalsOf } from "../data/nutrition.js";
import {
  addDays, adviceFor, comparePerformances, daysBetween, endDate, estimatedExpenditure, isDateKey,
  performancesOf, plannedSets, programFor, programPosition, proteinOk, repsInReserve, reviewWeek, sessionMinutes, sessionRecap, targetsFor, toKey, weekDates,
  weekScore, weightReview, workoutOfDay,
} from "../js/rules.js";
import { MOVES, MUSCLES } from "../data/moves.js";
import { REP_SECONDS, progress, solve } from "../js/pose.js";
import {
  defaultState, emptyDay, exportText, importText, isBlank, isNew, loadState, mergeStates, newActive, saveState, settleStart, STORAGE_KEY,
} from "../js/store.js";

const START = "2026-12-28"; // un lundi : les dates des tests se lisent plus facilement
const ALL_MEALS = { matin: true, midi: true, collation: true, soir: true };
// Programme à 5 jours, du lundi au vendredi, sans muscle prioritaire.
const FIVE = { ...DEFAULT_TRAINING, days: [1, 2, 3, 4, 5], focus: "aucune" };
const WORKOUTS = programFor(FIVE, START);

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

  test("programme prévu : push / pull × 3, repos le lundi, bilan le samedi", () => {
    const workouts = programFor(DEFAULT_TRAINING, DEFAULT_START);
    const names = ["Push A", null, "Pull A", "Push B", "Pull B", "Push C", "Pull C"];
    for (const week of [0, 1, 4]) {
      const done = [];
      names.forEach((name, i) => {
        const today = addDays(DEFAULT_START, week * 7 + i);
        const plan = workoutOfDay({ startDate: DEFAULT_START, today, workouts, sessions: done });
        assert.equal(plan.workout?.name ?? null, name, today);
        assert.equal(plan.late, false);
        if (name) done.push({ date: today, workoutId: plan.workout.id, completed: true, exercises: [] });
        else assert.equal(new Date(`${today}T12:00`).getDay(), 1, "le repos tombe un lundi");
      });
    }
    assert.equal(reviewWeek(DEFAULT_START, "2027-01-01"), 0);
    assert.equal(reviewWeek(DEFAULT_START, "2027-01-02"), 1);
    assert.equal(programPosition(DEFAULT_START, "2027-01-03").week, 2);
  });

  test("changement en cours de semaine : les séances déjà faites comptent, la suite s'enchaîne", () => {
    const workouts = programFor(DEFAULT_TRAINING, DEFAULT_START);
    const sessions = ["push-a", "pull-a", "legs", "push-b"].map((workoutId, i) => ({ date: addDays(DEFAULT_START, i), workoutId, completed: true, exercises: [] }));
    const plan = workoutOfDay({ startDate: DEFAULT_START, today: "2026-12-31", workouts, sessions });
    assert.deepEqual([plan.workout.name, plan.late], ["Pull B", false]);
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

  test("5 jours : push, pull, legs, push, pull, puis repos", () => {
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
  const DAYS = { 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: DEFAULT_TRAINING.days };
  // Séries par semaine et nombre de séances où chaque muscle est travaillé.
  const volume = (workouts) => {
    const [sets, times] = [{}, {}];
    for (const { exercises } of workouts) {
      const seen = new Set();
      for (const e of exercises) for (const m of MOVES[e.id].main) { sets[m] = (sets[m] ?? 0) + e.sets; seen.add(m); }
      for (const m of seen) times[m] = (times[m] ?? 0) + 1;
    }
    return { sets, times };
  };

  test("le nombre de jours donne le programme, chaque jour choisi a sa séance", () => {
    for (const [count, days] of Object.entries(DAYS)) {
      for (const startDate of [START, DEFAULT_START, "2027-01-06"]) {
        const workouts = programFor({ ...DEFAULT_TRAINING, days }, startDate);
        assert.equal(workouts.length, Number(count));
        const weekdays = workouts.map((w) => new Date(`${addDays(startDate, w.day)}T12:00`).getDay());
        assert.deepEqual([...weekdays].sort(), days);
        assert.deepEqual(workouts.map((w) => w.day), workouts.map((w) => w.day).sort((a, b) => a - b));
      }
    }
  });

  test("6 jours : chaque muscle 2 à 3 fois, les épaules à chaque séance, un volume de débutant", () => {
    const workouts = programFor(DEFAULT_TRAINING, DEFAULT_START);
    const { sets, times } = volume(workouts);
    for (const muscle of ["pecs", "dos", "quadriceps", "ischios", "biceps", "triceps", "mollets", "avantbras"]) {
      assert.equal(times[muscle], 3, muscle);
      assert.ok(sets[muscle] >= 9 && sets[muscle] <= 20, `${muscle} : ${sets[muscle]}`);
    }
    assert.ok(times.fessiers >= 2 && times.abdos >= 2);
    assert.equal(times.epaules, 6);
    for (const w of workouts) {
      const legs = w.exercises.flatMap((e) => MOVES[e.id].main).filter((m) => ["quadriceps", "ischios", "mollets"].includes(m));
      assert.deepEqual([...new Set(legs)].sort(), w.name.startsWith("Push") ? ["mollets", "quadriceps"] : ["ischios"], w.name);
    }
  });

  test("6 jours : 60 à 75 min une fois lancé, moins en semaine 1", () => {
    for (const focus of Object.keys(FOCUS)) {
      for (const w of programFor({ ...DEFAULT_TRAINING, focus }, DEFAULT_START)) {
        const [first, then] = [sessionMinutes(w, 1), sessionMinutes(w, 2)];
        assert.ok(then >= 60 && then <= 75 && first < then, `${w.name}, ${focus} : ${first}, ${then}`);
      }
    }
  });

  test("tous les programmes : aucun muscle oublié, 75 min au plus, 5 à 7 exercices", () => {
    for (const days of Object.values(DAYS)) {
      const workouts = programFor({ ...DEFAULT_TRAINING, days }, START);
      const { sets } = volume(workouts);
      for (const muscle of ["pecs", "dos", "epaules", "quadriceps", "ischios", "fessiers", "mollets", "biceps", "triceps", "abdos", "avantbras"]) assert.ok(sets[muscle] >= 3, `${days.length} jours, ${muscle}`);
      for (const w of workouts) assert.ok(sessionMinutes(w, 2) <= 75 && [5, 6, 7].includes(w.exercises.length), w.name);
      for (const w of workouts) {
        const grip = w.exercises.findIndex((e) => MOVES[e.id].main.includes("avantbras"));
        assert.ok(grip === -1 || grip === w.exercises.length - 1, `${w.name} : les avant-bras en dernier`);
      }
    }
  });

  test("priorité : 1 série de plus sur les bons exercices ; rythme léger : 1 de moins, jamais sous 2", () => {
    const base = programFor({ ...DEFAULT_TRAINING, focus: "aucune" }, START);
    for (const [focus, { ids }] of Object.entries(FOCUS)) {
      let more = 0;
      programFor({ ...DEFAULT_TRAINING, focus }, START).forEach((w, i) => w.exercises.forEach((e, k) => {
        assert.equal(e.sets - base[i].exercises[k].sets, ids.includes(e.id) ? 1 : 0, `${focus}, ${e.id}`);
        more += ids.includes(e.id) ? 1 : 0;
      }));
      assert.equal(more > 0, focus !== "aucune", focus);
    }
    programFor({ ...DEFAULT_TRAINING, focus: "aucune", rhythm: "leger" }, START).forEach((w, i) => w.exercises.forEach((e, k) => {
      assert.equal(e.sets, base[i].exercises[k].sets - 1);
      assert.equal(plannedSets(e, 1), 2);
    }));
  });

  test("remplacer un exercice pour de bon, puis revenir", () => {
    const find = (swaps) => programFor({ ...DEFAULT_TRAINING, swaps }, START).flatMap((w) => w.exercises).filter((e) => (e.planned ?? e.id) === "squat");
    const [e] = find(["squat"]);
    assert.deepEqual([e.id, e.name, e.gear, e.swapId, e.swapGear, e.sets, e.repMin], ["hack-squat", "Hack squat", "machine", "squat", "libre", 3, 6]);
    assert.equal(find([])[0].id, "squat");
  });

  test("6 jours : un pull-over à la poulie par semaine, et un tirage vertical dans les deux autres pulls", () => {
    const found = (id) => programFor(DEFAULT_TRAINING, DEFAULT_START).filter((w) => w.exercises.some((e) => e.id === id)).map((w) => w.id);
    assert.deepEqual(found("pull-over-poulie"), ["pull-c"]);
    assert.deepEqual([...found("tirage-vertical"), ...found("tirage-prise-neutre")], ["pull-a", "pull-b"]);
  });

  test("un remplacement n'est jamais déjà prévu dans la même séance", () => {
    for (const { workouts } of Object.values(PROGRAMS)) {
      for (const { name, exercises } of workouts) {
        const all = exercises.flatMap((e) => [e.id, e.swapId]);
        assert.equal(new Set(all).size, all.length, name);
        for (const id of all) assert.notEqual(exerciseName(id), id);
      }
    }
  });
});

describe("Nutrition", () => {
  const { profile } = defaultState();

  test("cibles : 72 kg, 173 cm, 30 ans, 6 séances", () => {
    assert.equal(Math.round(estimatedExpenditure(profile, 5)), 2567, "calcul de la spec");
    const t = targetsFor(profile, 6);
    assert.deepEqual([t.kcal.value, t.prot.value, t.gluc.value, t.lip.value], [2950, 160, 400, 80]);
    assert.ok(targetsFor({ ...profile, sex: "femme" }, 6).kcal.value < t.kcal.value);
  });

  test("le menu conseillé : 2 940 kcal et 181 g de protéines, dans les zones correctes", () => {
    const menu = menuFor();
    assert.deepEqual(totalsOf(menu), { kcal: 2940, prot: 181, gluc: 357, lip: 82 });
    assert.deepEqual(totalsOf(menu, {}), { kcal: 0, prot: 0, gluc: 0, lip: 0 });
    const target = targetsFor(profile, 6);
    for (const key of ["kcal", "prot", "gluc", "lip"]) assert.ok(totalsOf(menu)[key] >= target[key].min && totalsOf(menu)[key] <= target[key].max, key);
  });

  test("3 repas sur 4 suffisent toujours pour la zone des protéines", () => {
    const { prot } = targetsFor(profile, 6);
    for (const missing of Object.keys(ALL_MEALS)) assert.ok(totalsOf(menuFor(), { ...ALL_MEALS, [missing]: false }).prot >= prot.min - 5, missing);
  });

  test("les portions suivent le profil", () => {
    for (const [heightCm, startWeightKg, sex, sessions] of [[160, 52, "femme", 3], [165, 60, "femme", 4], [173, 72, "homme", 6], [185, 90, "homme", 5], [195, 115, "homme", 6]]) {
      const target = targetsFor({ heightCm, startWeightKg, sex, age: 28 }, sessions);
      const total = totalsOf(menuFor({ kcal: target.kcal.value }));
      assert.ok(Math.abs(total.kcal - target.kcal.value) <= 60, `${startWeightKg} kg : ${total.kcal} pour ${target.kcal.value}`);
      assert.ok(total.prot >= target.prot.min, `${startWeightKg} kg : ${total.prot} g de protéines`);
    }
  });

  test("un ajustement change l'avoine du shake et des courses", () => {
    const oats = (kcal) => menuFor({ adjustment: kcal }).at(-1).items.find((i) => i.food === "avoine").qty;
    const bought = (kcal) => shoppingFor(menuFor({ adjustment: kcal })).find((i) => i.food === "avoine").qty;
    assert.deepEqual([-150, 0, 150, 300].map(oats), [30, 70, 110, 150]);
    assert.deepEqual([-150, 0, 150, 300].map(bought), [210, 490, 770, 1050]);
    for (const n of [-1, 1, 2]) assert.equal(totalsOf(menuFor({ adjustment: n * KCAL_STEP })).kcal, 2940 + n * 150);
    const noOats = menuFor({ custom: { soir: [{ food: "whey", qty: 1 }] }, adjustment: 150 }).at(-1).items;
    assert.deepEqual(noOats, [{ food: "whey", qty: 1 }, { food: "avoine", qty: 40 }]);
  });

  test("le deuxième repas copie le déjeuner : une seule cuisine pour deux boîtes", () => {
    assert.deepEqual(cookingFor(menuFor()), [{ food: "poulet", qty: 300 }, { food: "riz", qty: 200 }, { food: "legumes", qty: 400 }]);
    const midi = [{ food: "dinde", qty: 150 }, { food: "pates", qty: 100 }];
    assert.deepEqual(menuFor({ custom: { midi } })[2].items, midi);
    assert.deepEqual(cookingFor(menuFor({ custom: { collation: midi } })), []);
  });

  test("les courses couvrent 7 jours de menu", () => {
    const menu = menuFor();
    const perDay = (id) => menu.flatMap((m) => m.items).filter((i) => i.food === id).reduce((t, i) => t + i.qty, 0);
    for (const { food, qty } of shoppingFor(menu)) assert.equal(qty, perDay(food) * 7, food);
    assert.equal(shoppingFor(menu).find((i) => i.food === "poulet").qty, 2100);
  });

  test("changer d'aliment garde les protéines des viandes et les calories du reste", () => {
    for (const [food, qty, key] of [["poulet", 150, "prot"], ["whey", 1, "prot"], ["riz", 100, "kcal"], ["lait", 400, "kcal"], ["huile", 15, "kcal"], ["avoine", 70, "kcal"]]) {
      assert.ok(alternativesTo(food).length > 0, food);
      const value = (item) => FOODS[item.food][key] * (FOODS[item.food].unit ? item.qty / 100 : item.qty);
      for (const other of alternativesTo(food)) {
        const item = equivalent({ food, qty }, other);
        const step = value({ food: other, qty: FOODS[other].step });
        assert.ok(Math.abs(value(item) - value({ food, qty })) <= step / 2 + 0.01, `${food} → ${other} : ${item.qty}`);
      }
    }
  });

  test("les calories des aliments collent à leurs macros", () => {
    for (const [id, f] of Object.entries(FOODS)) assert.ok(Math.abs(f.prot * 4 + f.gluc * 4 + f.lip * 9 - f.kcal) <= Math.max(f.kcal * 0.12, 8), id);
  });

  test("compléments : chacun a un repas, la whey est dans le shake", () => {
    for (const s of SUPPLEMENTS) assert.ok(ALL_MEALS[s.moment], s.id);
    assert.ok(menuFor().at(-1).items.some((i) => i.food === "whey"));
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
  test("protéines OK : 3 repas sur 4", () => {
    const day = (...ids) => ({ meals: Object.fromEntries(Object.keys(ALL_MEALS).map((id) => [id, ids.includes(id)])) });
    assert.equal(proteinOk(day("matin", "midi", "soir")), true);
    assert.equal(proteinOk(day("midi", "soir")), false);
    assert.equal(proteinOk({ meals: { midi: true, soir: true, nuit: true } }), false, "un ancien repas ne compte pas");
    assert.equal(proteinOk(undefined), false);
  });

  test("couleurs", () => {
    const score = (sessionCount, proteinDays, nights) => {
      const days = {};
      weekDates(START, 1).forEach((date, i) => {
        days[date] = { ...emptyDay(), sleepOk: i < nights, meals: i < proteinDays ? { ...ALL_MEALS } : {} };
      });
      const sessions = WORKOUTS.slice(0, sessionCount).map((w) => ({ date: addDays(START, w.day), workoutId: w.id, completed: true, exercises: [] }));
      const s = weekScore({ startDate: START, days, sessions, goal: WORKOUTS.length }, 1);
      return [s.sessions.color, s.protein.color, s.sleep.color].join(" ");
    };
    assert.equal(score(5, 6, 5), "vert vert vert");
    assert.equal(score(4, 5, 4), "orange orange orange");
    assert.equal(score(3, 4, 3), "orange orange orange");
    assert.equal(score(2, 3, 2), "rouge rouge rouge");
  });

  test("le score des séances suit le nombre de jours choisi", () => {
    const color = (count, goal) => weekScore({ startDate: START, days: {}, goal, sessions: Array.from({ length: count }, (_, i) => ({ date: addDays(START, i), workoutId: "push-a", completed: true, exercises: [] })) }, 1).sessions.color;
    assert.deepEqual([6, 5, 4, 3].map((n) => color(n, 6)), ["vert", "orange", "orange", "rouge"]);
    assert.deepEqual([3, 2, 1].map((n) => color(n, 3)), ["vert", "orange", "rouge"]);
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
    for (const key of ["sessions", "measurements", "kcalAdjustment"]) assert.deepEqual(state[key], example[key]);
    assert.deepEqual(state.days["2026-12-28"], { ...emptyDay(), weightKg: 72, meals: { ...ALL_MEALS, collation: false }, creatine: true, water: true, sleepOk: true });
    assert.deepEqual(state.plan, defaultState().plan, "pas de réglages dans le fichier : ceux prévus");
  });

  test("réglages : gardés tels quels s'ils sont valides, sinon ceux prévus", () => {
    const read = (plan) => importText(JSON.stringify({ version: 1, days: {}, sessions: [], plan })).plan;
    const own = { days: [1, 3, 5], focus: "dos", rhythm: "leger", swaps: ["squat"], supplements: ["zinc"], menu: { midi: [{ food: "thon", qty: 140 }], soir: [] } };
    assert.deepEqual(read(own), own);
    const base = defaultState().plan;
    assert.deepEqual(read({ days: [1], focus: "constructor", rhythm: 3, swaps: "x", supplements: null, menu: [] }), base);
    assert.deepEqual(read({ days: [0, 1, 2, 3, 4, 5, 6] }).days, base.days, "au moins 1 jour de repos");
    assert.deepEqual(read({ menu: { midi: [{ food: "toString", qty: 1 }, { food: "riz", qty: -5 }, { food: "riz", qty: 90 }, { food: "riz", qty: 80 }], autre: [] } }).menu, { midi: [{ food: "riz", qty: 90 }] });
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
    s.days["2027-01-04"] = dayWith((d) => { d.meals.soir = true; d.water = true; });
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
      weightKg: 72.8, meals: { matin: false, midi: true, collation: false, soir: true }, creatine: true, morningPills: false, noonPills: false, water: true, sleepOk: false,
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

  test("réglages différents : conflit par réglage ; profil non confirmé : ceux de l'autre", () => {
    const own = device((s) => { s.plan.days = [1, 3, 5]; s.plan.menu = { soir: [{ food: "whey", qty: 2 }] }; });
    const { state, conflicts } = mergeStates(device(() => {}), own, "file");
    assert.deepEqual(conflicts.map((c) => [c.type, c.key]), [["reglage", "days"], ["reglage", "menu"]]);
    assert.deepEqual(state.plan, own.plan);
    assert.deepEqual(mergeStates(device(() => {}), own).state.plan, defaultState().plan);
    assert.deepEqual(mergeStates(defaultState(), own).state.plan, own.plan);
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

describe("Bilan d'une séance", () => {
  const workouts = programFor(DEFAULT_TRAINING, DEFAULT_START);
  const sets = (kg, ...reps) => reps.map((r) => ({ kg, reps: r }));
  const done = (date, exercises) => ({ date, workoutId: "pull-a", completed: true, exercises: Object.entries(exercises).map(([id, s]) => ({ id, sets: s })) });
  const recap = (session, sessions) => sessionRecap(session, { sessions, workouts, startDate: DEFAULT_START });
  const first = done("2026-12-29", { "tirage-vertical": sets(20, 10, 10), "leg-curl": sets(30, 12, 12), "curl-halteres": sets(8, 12, 12) });
  const second = done("2027-01-05", { "tirage-vertical": sets(22.5, 10, 9, 8), "leg-curl": sets(30, 13, 12, 12), "curl-halteres": sets(8, 11, 11, 10), "crunch-poulie": sets(20, 12) });

  test("première séance : rien à comparer", () => {
    const { sets: count, exercises } = recap(first, [first, second]);
    assert.equal(count, 6);
    assert.ok(exercises.every((e) => e.first && !e.up && !e.record));
  });

  test("charge ou reps en hausse, record de charge, baisse, exercice nouveau", () => {
    const { sets: count, exercises } = recap(second, [first, second]);
    assert.equal(count, 10);
    assert.deepEqual(exercises.map((e) => [e.id, e.up, e.record, e.first, e.kg, e.reps]), [
      ["tirage-vertical", true, true, false, 2.5, -1],
      ["leg-curl", true, false, false, 0, 1],
      ["curl-halteres", false, false, false, 0, -2],
      ["crunch-poulie", false, false, true, 0, 0],
    ]);
  });

  test("compare à la séance d'avant, jamais à une séance plus récente ; le record tient compte de tout le passé", () => {
    const third = done("2027-01-12", { "tirage-vertical": sets(22.5, 10, 10, 8) });
    const light = done("2027-01-08", { "tirage-vertical": sets(20, 10, 10, 10) });
    const all = [third, light, second, first]; // l'ordre d'enregistrement ne compte pas
    assert.deepEqual(recap(third, all).exercises.map((e) => [e.kg, e.up, e.record]), [[2.5, true, false]]);
    assert.equal(recap(second, all).exercises[0].record, true);
  });
});

describe("Date de début d'une nouvelle personne", () => {
  test("commence aujourd'hui, et suit le jour tant que rien n'est noté ni choisi", () => {
    const state = defaultState();
    for (const today of ["2027-01-10", "2027-01-12"]) {
      settleStart(state, today);
      assert.equal(state.profile.startDate, today);
    }
    assert.equal(isNew(state), true);
    assert.equal(isBlank(state), true);
    // Fermée puis rouverte sans rien noter : la date n'était pas encore un choix.
    const again = importText(exportText(state));
    settleStart(again, "2027-01-15");
    assert.equal(again.profile.startDate, "2027-01-15");
  });

  test("au premier geste noté ou au profil confirmé, la date ne bouge plus", () => {
    const actions = [
      (s) => { s.profile.confirmed = true; },
      (s) => { s.days["2027-01-10"] = { ...emptyDay(), weightKg: 80 }; },
      (s) => { s.sessions.push({ date: "2027-01-10", workoutId: "push-a", completed: false, exercises: [] }); },
      (s) => { s.measurements.push({ date: "2027-01-10", armCm: 30, chestCm: null, waistCm: null, thighCm: null }); },
    ];
    for (const act of actions) {
      const state = defaultState();
      settleStart(state, "2027-01-10");
      act(state);
      settleStart(state, "2027-01-10");
      const again = importText(exportText(state));
      settleStart(again, "2027-01-20");
      assert.deepEqual([again.profile.startDate, again.profile.startChosen], ["2027-01-10", true]);
    }
  });

  test("un autre jour choisi est gardé ; un suivi déjà commencé garde sa date", () => {
    const chosen = defaultState();
    Object.assign(chosen.profile, { startDate: "2027-02-01", startChosen: true });
    settleStart(chosen, "2027-01-10");
    assert.equal(chosen.profile.startDate, "2027-02-01");
    const known = defaultState();
    known.days["2026-12-28"] = { ...emptyDay(), weightKg: 72 };
    settleStart(known, "2027-01-10");
    assert.deepEqual([known.profile.startDate, known.profile.startChosen], [DEFAULT_START, false]);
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

  test("poignets : les avant-bras ne bougent pas, les mains montent", () => {
    for (const id of ["curl-poignets", "extension-poignets", "curl-poignets-poulie"]) {
      const [low, high] = [0, 1].map((t) => solve(MOVES[id].pose(t)).arms);
      low.forEach((arm, i) => {
        assert.deepEqual([arm.elbow, arm.fore], [high[i].elbow, high[i].fore], id);
        assert.ok(high[i].hand[1] - arm.hand[1] > 0.09, id);
      });
    }
  });

  test("pull-over : les coudes restent presque tendus, les mains vont de la poulie aux cuisses", () => {
    const angle = ({ shoulder, elbow, hand }) => {
      const [a, b] = [shoulder, hand].map((p) => p.map((v, i) => v - elbow[i]));
      return (Math.acos(a.reduce((sum, v, i) => sum + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b))) * 180) / Math.PI;
    };
    for (const id of ["pull-over-poulie", "pull-over-haltere"]) {
      for (const t of steps) for (const arm of solve(MOVES[id].pose(t)).arms) assert.ok(angle(arm) > 130, `${id}, t = ${t} : ${angle(arm)}`);
    }
    const [start, end] = [0, 1].map((t) => solve(MOVES["pull-over-poulie"].pose(t)));
    assert.ok(start.arms[0].hand[1] > start.skull.p[1]);
    assert.ok(end.arms[0].hand[1] < end.pelvis.p[1]);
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
