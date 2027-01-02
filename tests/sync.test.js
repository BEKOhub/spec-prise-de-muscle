import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_START, PROGRAMS } from "../data/program.js";
import { defaultState, emptyDay, isNew, newActive, normalizeState, settleStart } from "../js/store.js";
import { RECORD_KEY, cloudText, itemsOf, loadRecord, readCloud, receive, saveRecord, stampChanges, stateFrom, unlink } from "../js/sync.js";

// Un appareil : son suivi, son registre, et les échanges avec un iCloud partagé qui ne garde que le dernier envoi.
class Device {
  constructor(state = defaultState()) {
    this.files = new Map();
    this.state = state;
    this.record = loadRecord(this, state, true);
  }
  getItem(key) { return this.files.get(key) ?? null; }
  setItem(key, text) { this.files.set(key, text); }
  change(now, edit) {
    edit(this.state);
    this.record = stampChanges(this.record, this.state, now);
    return this;
  }
  // iCloud ignore les envois d'un appareil qui n'a pas encore reçu le suivi en place.
  push(cloud) {
    if (this.met || cloud.text === null) cloud.text = cloudText(this.record);
    return this;
  }
  // Reçoit iCloud ; renvoie aussitôt s'il y manque quelque chose, comme l'appli.
  sync(cloud, now) {
    const result = receive(this.record, this.state, readCloud(cloud.text), now);
    this.met = true;
    this.record = result.record;
    if (result.state) this.state = result.state;
    if (result.send) this.push(cloud);
    return result;
  }
}
const settle = (cloud, now, ...devices) => { for (let i = 0; i < 4; i += 1) for (const d of devices) d.sync(cloud, now); };
const day = (weightKg) => ({ ...emptyDay(), weightKg });
const set = (kg, reps) => ({ kg, reps });
const session = (date, workoutId, exercises, completed = true) => ({ date, workoutId, completed, exercises });
const used = () => normalizeState({
  ...defaultState(), profile: { ...defaultState().profile, confirmed: true, age: 33 },
  days: { "2026-12-27": day(72), "2026-12-28": day(72.3) },
  sessions: [session("2026-12-27", "push-a", [{ id: "dc-halteres", sets: [set(20, 8), set(20, 7)] }, { id: "machine-epaules", sets: [set(25, 10)], replaces: "dev-epaules-halteres" }])],
});
const T = Date.parse("2027-01-02T10:00Z");

describe("Synchronisation : éléments et suivi", () => {
  test("aller-retour : le suivi complet est reconstruit", () => {
    const state = normalizeState({
      ...used(), kcalAdjustment: 300, adjustments: [{ week: 3, date: "2027-01-16", delta: 150 }], shopping: { poulet: true },
      plan: { days: [1, 3, 5], focus: "dos", rhythm: "leger", swaps: ["squat"], supplements: ["zinc"], menu: { midi: [{ food: "thon", qty: 150 }] } },
      profile: { ...defaultState().profile, startDate: "2027-01-05", startChosen: true, confirmed: true, sex: "femme", health: "oui" },
      measurements: [{ date: "2026-12-28", armCm: 33, chestCm: null, waistCm: 80, thighCm: null }],
      sessions: [session("2027-01-02", "pull-c", [{ id: "hip-thrust", sets: [set(40, 10)] }, { id: "leg-curl", sets: [set(30, 12)] }]), session("2027-01-02", "pull-c", [{ id: "leg-curl", sets: [set(35, 12)] }])],
    });
    assert.deepEqual(stateFrom(itemsOf(state)), state);
  });

  test("un appareil neuf n'a rien à partager, même si sa date de début suit le jour", () => {
    const state = defaultState();
    settleStart(state, "2027-01-10");
    state.profile.age = 41;
    assert.deepEqual(itemsOf(state), {});
  });

  test("des éléments abîmés ou inconnus sont ignorés", () => {
    const items = { "d/2027-01-01/weightKg": "lourd", "d/hier/weightKg": 70, "s/2027-01-01/push-a/0": true, "s/2027-01-01/push-a/0/squat": 3, "s/2027-01-01/legs/0/squat": { sets: [[1, 1]] }, "x/futur": 1, "k/2": null, "p/age": 900, "r/days": [1], __proto__x: 1, "m/2027-01-01/armCm": 9999, "c/../x": true };
    const state = stateFrom(items);
    assert.equal(state.sessions.length, 1);
    assert.deepEqual(state.sessions[0].exercises, []);
    assert.equal(state.days["2027-01-01"].weightKg, null);
    assert.deepEqual([state.profile.age, state.plan.days], [30, defaultState().plan.days]);
  });
});

describe("Synchronisation : deux appareils", () => {
  test("un iPad neuf reçoit tout de l'iPhone, qui ne change pas", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    const before = structuredClone(phone.state);
    settleStart(pad.state, "2027-01-02");
    settle(cloud, T, phone, pad);
    assert.deepEqual(pad.state, before);
    assert.deepEqual(phone.state, before);
    assert.equal(pad.state.profile.startDate, DEFAULT_START);
  });

  test("profil confirmé trop vite sur l'iPad : la date et les réglages de l'iPhone restent, dans les deux ordres", () => {
    for (const padFirst of [true, false]) {
      const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
      pad.change(T, (s) => { settleStart(s, "2027-01-02"); s.profile.confirmed = true; settleStart(s, "2027-01-02"); s.plan.focus = "dos"; });
      assert.equal(pad.state.profile.startDate, "2027-01-02");
      settle(cloud, T + 5000, ...(padFirst ? [pad, phone] : [phone, pad]));
      for (const d of [phone, pad]) {
        assert.deepEqual([d.state.profile.startDate, d.state.profile.startChosen, d.state.profile.age, d.state.plan.focus], [DEFAULT_START, false, 33, "epaules"]);
        assert.equal(d.state.sessions.length, 1);
      }
    }
  });

  test("chacun a déjà écrit avant la rencontre : la date de l'iPhone reste, et ce qui est supprimé ensuite le reste", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    phone.sync({ text: null }, T);
    phone.sync({ text: cloudText(phone.record) }, T); // relit son propre envoi
    pad.change(T + 1000, (s) => { settleStart(s, "2027-01-02"); s.profile.confirmed = true; settleStart(s, "2027-01-02"); });
    pad.push(cloud);
    phone.sync(cloud, T + 2000);
    assert.equal(phone.state.profile.startDate, DEFAULT_START);
    pad.sync(cloud, T + 3000);
    pad.change(T + 4000, (s) => { s.sessions = []; }).push(cloud);
    settle(cloud, T + 5000, phone, pad);
    assert.deepEqual([phone.state.sessions, pad.state.profile.startDate], [[], DEFAULT_START]);
  });

  test("autre compte iCloud : les suivis de deux personnes ne se mélangent pas, sauf demande", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    settle(cloud, T, phone, pad);
    const other = { text: null };
    const stranger = new Device(normalizeState({ ...used(), days: { "2026-12-30": day(95) } }));
    stranger.sync(other, T);
    const text = other.text;
    const result = phone.sync(other, T + 1000);
    assert.deepEqual([result.stranger, result.state, other.text, phone.state.days["2026-12-30"]], [true, null, text, undefined]);
    phone.record = unlink(phone.record);
    phone.sync(other, T + 2000);
    assert.deepEqual([phone.state.days["2026-12-30"].weightKg, phone.state.sessions.length], [95, 1]);
  });

  test("deux suivis déjà remplis : rien de noté ne se perd", () => {
    const old = used();
    old.sessions[0].exercises[0].sets.pop();
    old.days["2026-12-29"] = day(72.5);
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device(old)];
    phone.change(T, (s) => { s.sessions.push(session("2026-12-29", "pull-a", [{ id: "leg-curl", sets: [set(30, 12)] }])); });
    settle(cloud, T, phone, pad);
    assert.deepEqual(phone.state, pad.state);
    assert.equal(phone.state.days["2026-12-29"].weightKg, 72.5);
    assert.equal(phone.state.sessions.length, 2);
    assert.equal(phone.state.sessions[0].exercises[0].sets.length, 2, "la séance la plus complète");
  });

  test("modifiés hors ligne en même temps : chaque changement est gardé, même si un envoi en écrase un autre", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    settle(cloud, T, phone, pad);
    phone.change(T + 1000, (s) => { s.days["2027-01-02"] = day(73); s.days["2026-12-28"].water = true; });
    pad.change(T + 2000, (s) => { s.days["2027-01-02"] = { ...emptyDay(), sleepOk: true }; s.shopping.poulet = true; s.days["2026-12-27"].weightKg = 71.9; });
    phone.push(cloud);
    pad.push(cloud); // l'envoi de l'iPhone est perdu
    settle(cloud, T + 3000, phone, pad);
    assert.deepEqual(phone.state, pad.state);
    const { days, shopping } = phone.state;
    assert.deepEqual([days["2027-01-02"].weightKg, days["2027-01-02"].sleepOk, days["2026-12-28"].water, days["2026-12-27"].weightKg, shopping.poulet], [73, true, true, 71.9, true]);
  });

  test("décocher, effacer un poids, supprimer une séance : ça ne revient pas", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    phone.change(T, (s) => { s.days["2026-12-28"].water = true; s.days["2026-12-28"].meals.midi = true; });
    settle(cloud, T, phone, pad);
    pad.change(T + 1000, (s) => { s.days["2026-12-28"].water = false; s.days["2026-12-28"].meals.midi = false; s.days["2026-12-27"].weightKg = null; s.sessions = []; });
    settle(cloud, T + 2000, phone, pad);
    for (const d of [phone, pad]) assert.deepEqual([d.state.days["2026-12-28"].water, d.state.days["2026-12-28"].meals.midi, d.state.days["2026-12-27"]?.weightKg ?? null, d.state.sessions], [false, false, null, []]);
  });

  test("tout effacer vaut pour les deux ; recommencer ensuite marche", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    settle(cloud, T, phone, pad);
    phone.state = defaultState();
    phone.change(T + 1000, () => {});
    settle(cloud, T + 2000, phone, pad);
    assert.ok(isNew(pad.state) && isNew(phone.state));
    pad.change(T + 3000, (s) => { settleStart(s, "2027-01-04"); s.profile.confirmed = true; settleStart(s, "2027-01-04"); });
    settle(cloud, T + 4000, phone, pad);
    assert.deepEqual([phone.state.profile.confirmed, phone.state.profile.startDate, phone.state.profile.age], [true, "2027-01-04", 30]);
  });

  test("l'heure d'un appareil retarde : un changement fait après coup gagne quand même", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    phone.change(T + 3600e3, (s) => { s.days["2027-01-02"] = day(73); });
    settle(cloud, T + 3600e3, phone, pad);
    pad.change(T, (s) => { s.days["2027-01-02"].weightKg = 74; });
    settle(cloud, T, phone, pad);
    assert.equal(phone.state.days["2027-01-02"].weightKg, 74);
  });
});

describe("Synchronisation : séance en cours", () => {
  const start = (s) => { s.sessions.push(session("2027-01-02", "pull-c", [], false)); s.active = newActive(); };

  test("ouvrir la même séance sur l'iPad ne remplace pas les séries notées sur l'iPhone, et ne rouvre pas une séance finie", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    settle(cloud, T, phone, pad);
    phone.change(T + 1000, (s) => { start(s); s.sessions.at(-1).exercises.push({ id: "hip-thrust", sets: [set(40, 10), set(40, 9)] }); s.sessions.at(-1).completed = true; s.active = null; });
    pad.change(T + 9000, (s) => { start(s); s.sessions.at(-1).exercises.push({ id: "hip-thrust", sets: [] }); });
    pad.push(cloud);
    settle(cloud, T + 10000, phone, pad);
    for (const d of [phone, pad]) {
      assert.equal(d.state.sessions.at(-1).completed, true);
      assert.equal(d.state.sessions.at(-1).exercises[0].sets.length, 2);
      assert.equal(d.state.active, null);
    }
  });

  test("un changement reçu en pleine séance garde l'exercice affiché, la saisie, le chrono et le remplacement choisi", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    settle(cloud, T, phone, pad);
    phone.change(T + 1000, (s) => {
      start(s);
      s.active = { slot: 2, draft: { kg: 15, reps: 12 }, edit: 0, restEndsAt: T + 90000, restSec: 90 };
      s.sessions.at(-1).exercises.push({ id: "hip-thrust", sets: [set(40, 10)] }, { id: "pull-over-haltere", sets: [], replaces: "pull-over-poulie" });
    });
    const active = structuredClone(phone.state.active);
    phone.push(cloud);
    pad.sync(cloud, T + 1500);
    assert.deepEqual(pad.state.active, newActive(), "l'iPad n'a ni le chrono ni la saisie de l'iPhone");
    pad.change(T + 2000, (s) => { s.shopping.riz = true; });
    pad.push(cloud);
    assert.ok(phone.sync(cloud, T + 3000).state);
    assert.deepEqual(phone.state.active, active);
    assert.deepEqual(phone.state.sessions.at(-1).exercises.at(-1), { id: "pull-over-haltere", sets: [], replaces: "pull-over-poulie" });
  });
});

describe("Synchronisation : registre", () => {
  test("suivi illisible ou absent : rien n'est effacé ailleurs, et iCloud rend le suivi", () => {
    const [cloud, phone] = [{ text: null }, new Device(used())];
    phone.sync(cloud, T);
    saveRecord(phone.record, phone);
    phone.state = defaultState();
    phone.record = loadRecord(phone, phone.state, false);
    assert.deepEqual([phone.record.items, phone.record.known], [{}, [phone.record.device]]);
    phone.change(T + 500, (s) => { settleStart(s, "2027-01-02"); s.profile.confirmed = true; settleStart(s, "2027-01-02"); });
    phone.change(T + 1000, () => {});
    phone.sync(cloud, T + 2000);
    assert.equal(phone.state.sessions.length, 1);
    assert.deepEqual([phone.state.profile.age, phone.state.profile.startDate], [33, DEFAULT_START]);
  });

  test("relu après fermeture ; un suivi enregistré sans son registre est rattrapé ; choix « arrêté » gardé", () => {
    const phone = new Device(used());
    phone.record.on = false;
    saveRecord(phone.record, phone);
    const again = loadRecord(phone, phone.state, true);
    assert.deepEqual(again, { ...phone.record, on: false });
    phone.state.days["2027-01-02"] = day(73);
    assert.deepEqual(stampChanges(again, phone.state, T).items["d/2027-01-02/weightKg"], [T, 73]);
    assert.equal(stampChanges(again, used(), T), again, "rien de changé : même registre");
    phone.setItem(RECORD_KEY, "{abîmé");
    assert.equal(loadRecord(phone, phone.state, true).on, true);
  });

  test("éléments d'une version plus récente : gardés, jamais effacés", () => {
    const [cloud, phone, pad] = [{ text: null }, new Device(used()), new Device()];
    phone.record.items["z/nouveau"] = [T, "x"];
    phone.record.items["d/2026-12-27/humeur"] = [T, 3];
    settle(cloud, T, phone, pad);
    pad.change(T + 1000, (s) => { s.days["2026-12-27"].weightKg = 71; });
    settle(cloud, T + 2000, phone, pad);
    assert.deepEqual([phone.record.items["z/nouveau"], phone.record.items["d/2026-12-27/humeur"]], [[T, "x"], [T, 3]]);
    assert.deepEqual(readCloud('{"format":2,"items":{}}'), { newer: true });
    for (const text of [null, "", "non", "[]", '{"format":1}', '{"format":1,"items":{}}']) assert.equal(readCloud(text), null);
  });

  test("taille : 5 semaines complètes tiennent largement dans 1 Mo", () => {
    const state = used();
    for (let i = 0; i < 35; i += 1) state.days[`2027-02-${String((i % 28) + 1).padStart(2, "0")}`] = { weightKg: 73.5, creatine: true, morningPills: true, noonPills: true, water: true, sleepOk: true, meals: { matin: true, midi: true, collation: true, soir: true } };
    for (let w = 0; w < 5; w += 1) for (const [i, workout] of PROGRAMS[6].workouts.entries()) state.sessions.push(session(`2027-03-${String(w * 6 + i + 1).padStart(2, "0")}`, workout.id, workout.exercises.map((e) => ({ id: e.id, sets: Array(4).fill(set(22.5, 12)) }))));
    const size = cloudText(loadRecord({ getItem: () => null }, state, true)).length;
    assert.ok(size < 60_000, String(size));
  });

  test("au hasard : trois appareils, envois perdus, et tous finissent avec le même suivi", () => {
    let seed = 7;
    const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    for (let round = 0; round < 40; round += 1) {
      const cloud = { text: null };
      const devices = [new Device(used()), new Device(), new Device(round % 2 ? used() : defaultState())];
      for (const device of devices) device.sync(cloud, T);
      for (let step = 0; step < 40; step += 1) {
        const device = devices[random(3)];
        const now = T + step * 1000 + random(5000);
        const date = `2027-01-0${1 + random(4)}`;
        const edits = [
          (s) => { (s.days[date] ??= emptyDay()).weightKg = random(3) ? 70 + random(50) / 10 : null; },
          (s) => { const d = (s.days[date] ??= emptyDay()); d.water = !d.water; d.meals.soir = !d.meals.soir; },
          (s) => { s.sessions = s.sessions.filter((x) => x.date !== date); },
          (s) => { if (!s.sessions.some((x) => x.date === date)) s.sessions.push(session(date, "pull-a", [{ id: "leg-curl", sets: [set(random(40), 10)] }])); },
          (s) => { s.sessions.at(-1)?.exercises[0]?.sets.push(set(random(40), 1 + random(12))); },
          (s) => { s.shopping = random(2) ? { poulet: true } : {}; },
          (s) => { s.plan.focus = ["dos", "bras", "epaules"][random(3)]; },
          (s) => { s.kcalAdjustment = 150; s.adjustments = [{ week: 3, date, delta: 150 }]; },
          (s) => { s.kcalAdjustment = 0; s.adjustments = []; },
        ];
        if (random(3)) device.change(now, edits[random(edits.length)]);
        if (!random(3)) device.sync(cloud, now);
        if (!random(4)) device.push(cloud);
      }
      settle(cloud, T + 1e6, ...devices);
      const [a, b, c] = devices.map((d) => itemsOf(d.state));
      assert.deepEqual(a, b);
      assert.deepEqual(b, c);
      assert.equal(devices.some((d) => d.sync(cloud, T + 2e6).send), false, "plus rien à envoyer");
    }
  });
});
