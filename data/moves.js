// Mouvements 3D de chaque exercice : la pose du mannequin et le matériel, selon l'avancée t du geste (0 à 1).
// Repère et format des poses : voir js/pose.js.
//
// main / also : muscles principaux et muscles qui aident (noms dans MUSCLES).
// lower : le geste commence par la descente. walk : t avance en boucle, sans retour.
// yaw : angle de vue de départ, en degrés (0 = de face, 90 = de côté). room : recul de la vue pour une grande machine.
// look : { at, radius }, vue rapprochée sur une partie du corps.

import { BODY, TORSO, add, cross, frontOf, mix, onBall, swing, unit, upOf } from "../js/pose.js";

export const MUSCLES = {
  pecs: "pectoraux", dos: "dos", trapezes: "haut du dos", epaules: "épaules", biceps: "biceps", triceps: "triceps", avantbras: "avant-bras",
  abdos: "abdos", lombaires: "bas du dos", fessiers: "fessiers", quadriceps: "quadriceps", ischios: "arrière des cuisses", mollets: "mollets",
};

/* ---------- Matériel : tiges, blocs et ballon ---------- */

const rod = (from, to, r, mat = "metal") => ({ rod: [from, to], r, mat });
const box = (at, size, pitch = 0, mat = "pad") => ({ box: at, size, pitch, mat });
const both = (make) => [make(1), make(-1)].flat();
const X = [1, 0, 0];
const Z = [0, 0, 1];
const middle = (j) => mix(j.arms[0].hand, j.arms[1].hand, 0.5);

function dumbbell(at, axis, size = 1) {
  const a = unit(axis);
  const end = (from, to) => rod(add(at, a, from * size), add(at, a, to * size), 0.052 * size, "weight");
  return [rod(add(at, a, -0.06 * size), add(at, a, 0.06 * size), 0.015), end(0.055, 0.125), end(-0.055, -0.125)];
}
// Un haltère par main. Sans axe : prise marteau, l'haltère reste dans l'axe du geste.
const dumbbells = (j, axis) => j.arms.flatMap((arm) => dumbbell(arm.hand, axis ?? cross(X, arm.fore)));

function barbell(at, { len = 1.7, plate = 0.19 } = {}) {
  const x = len / 2;
  return [
    rod(add(at, X, -x), add(at, X, x), 0.014),
    ...both((s) => [rod(add(at, X, s * (x - 0.2)), add(at, X, s * (x - 0.14)), plate, "weight"), rod(add(at, X, s * (x - 0.13)), add(at, X, s * (x - 0.09)), plate * 0.75, "weight")]),
  ];
}
const bar = (at, half, r = 0.014) => rod(add(at, X, -half), add(at, X, half), r);
const cable = (from, to) => rod(from, to, 0.006, "cable");
const grips = (j, axis) => j.arms.map((arm) => rod(add(arm.hand, axis, -0.065), add(arm.hand, axis, 0.065), 0.016, "weight"));

// Tour de poulie : deux montants, et la pile de poids qui monte avec le geste.
function tower({ x = 0, z, height = 2.1, pulley, lift }) {
  const wide = x === 0;
  const post = (s) => (wide ? [x + s * 0.17, 0, z] : [x, 0, z + s * 0.17]);
  return [
    ...both((s) => rod(post(s), add(post(s), [0, height, 0]), 0.022)),
    box([x, height, z], wide ? [0.42, 0.07, 0.09] : [0.09, 0.07, 0.42], 0, "metal"),
    box([x, 0.03, z], wide ? [0.5, 0.06, 0.34] : [0.34, 0.06, 0.5], 0, "metal"),
    box([x, 0.24 + lift * 0.4, z], wide ? [0.24, 0.3, 0.1] : [0.1, 0.3, 0.24], 0, "weight"),
    rod(add(pulley, X, -0.02), add(pulley, X, 0.02), 0.05, "weight"),
    rod([x, pulley[1], z], pulley, 0.016),
  ];
}

// Banc : planche rembourrée inclinée de `pitch` degrés, centrée en `at`, posée sur deux pieds.
function bench(at, long, pitch = 0, width = 0.3) {
  const foot = (k) => {
    const p = add(at, [0, Math.sin((pitch * Math.PI) / 180), -Math.cos((pitch * Math.PI) / 180)], k * long);
    return [rod([p[0], 0.03, p[2]], [p[0], p[1] - 0.03, p[2]], 0.022), rod([p[0] - 0.2, 0.025, p[2]], [p[0] + 0.2, 0.025, p[2]], 0.022)];
  };
  return [box(at, [width, 0.08, long], pitch), ...foot(0.34), ...foot(-0.34)];
}
// Siège, avec un dossier incliné de `lean` degrés vers l'arrière si demandé.
function seat(y, { z = 0, lean = null, back = 0.72 } = {}) {
  const parts = [box([0, y - 0.04, z + 0.06], [0.36, 0.08, 0.4]), rod([0, 0.03, z + 0.04], [0, y - 0.08, z + 0.04], 0.03), rod([-0.24, 0.025, z + 0.04], [0.24, 0.025, z + 0.04], 0.025), rod([0, 0.025, z - 0.25], [0, 0.025, z + 0.3], 0.025)];
  if (lean !== null) {
    const base = add([0, y + 0.1, z], frontOf(-lean), -0.17);
    parts.push(box(add(base, upOf(-lean), back / 2 - 0.05), [0.32, 0.08, back], 90 + lean), rod([0, 0.05, z - 0.2], add(base, upOf(-lean), 0.3), 0.022));
  }
  return parts;
}

/* ---------- Poses de base ---------- */

const flat = (x, z, yaw = 8) => ({ to: [x, BODY.sole, z], pole: [0.12, 0.1, 1], yaw });
const standing = (extra) => ({ hip: [0.915, 0], lean: 4, leg: flat(0.12, 0), ...extra });
const seated = (y, extra) => ({ hip: [y + 0.1, 0], leg: { to: [0.17, BODY.sole, 0.46], pole: [0.1, 0.6, 1], yaw: 8 }, ...extra });
const hanging = { rel: [0.05, -0.61, 0.03], pole: [0.2, 0, -1] };
const onThighs = { to: [0.17, 0.72, 0.28], pole: [0.8, -0.3, -0.6] };

// Hanche quand les épaules restent posées en [y, z] et que le corps monte de `rise` degrés.
const fromShoulders = ([y, z], rise) => ({ hip: [y + TORSO * Math.sin((rise * Math.PI) / 180), z + TORSO * Math.cos((rise * Math.PI) / 180)], lean: -90 - rise });

// Presse à cuisses : le chariot glisse à 45 degrés.
const SLED = [0, Math.SQRT1_2, Math.SQRT1_2];
const PRESS_HIP = [0.42, 0];
const pressBase = { hip: PRESS_HIP, lean: -48, head: 12, arm: { to: [0.29, 0.4, 0.06], pole: [0.8, 0, -1] } };
function pressMachine(plate) {
  const back = add([0, PRESS_HIP[0], PRESS_HIP[1]], frontOf(-48), -0.17);
  return [
    box(add(back, upOf(-48), 0.32), [0.4, 0.09, 0.86], -42), box([0, 0.29, 0.12], [0.4, 0.08, 0.3], 14),
    box(plate, [0.62, 0.05, 0.46], -45, "metal"),
    ...both((s) => [
      rod([s * 0.36, 0.12, 0.2], [s * 0.36, 1.32, 1.4], 0.024), rod([s * 0.36, 0.03, 1.36], [s * 0.36, 1.28, 1.36], 0.022), rod([s * 0.36, 0.03, -0.62], [s * 0.36, 0.03, 1.36], 0.022),
      rod(add(add(plate, SLED, 0.17), [s * 0.4, 0, 0]), add(add(plate, SLED, 0.17), [s * 0.5, 0, 0]), 0.14, "weight"), rod(plate, add(add(plate, SLED, 0.17), [s * 0.4, 0, 0]), 0.02), rod([s * 0.29, 0.3, 0.06], [s * 0.29, 0.48, 0.06], 0.015),
    ]),
    rod([-0.36, 0.03, -0.62], [0.36, 0.03, -0.62], 0.022), rod([0, 0.03, -0.55], add(back, upOf(-48), 0.55), 0.024),
  ];
}

const CURL_ARM = (t, x = 0.06) => ({ u: swing(mix(-3, 12, t), x), f: swing(mix(12, 142, t), x) });
// Assis, avant-bras posés sur les cuisses : seules les mains bougent. La vue se rapproche d'elles.
const ON_THIGHS = (wrist, x = 0.03) => seated(0.48, {
  lean: 34, head: 10, arm: { u: [x, -0.95, -0.3], f: [x / 2, -0.1, 1], wrist }, leg: { to: [0.23, BODY.sole, 0.44], pole: [0.25, 0.6, 1], yaw: 14 },
});
const WRIST_LOOK = { at: [0, 0.72, 0.3], radius: 0.6 };
const smallDumbbells = (j) => j.arms.flatMap((arm) => dumbbell(arm.hand, X, 0.85));
// Doigts refermés sur la prise, vus du dessus quand les paumes sont en haut.
const fingers = (j) => j.arms.flatMap((arm) => [-0.024, -0.008, 0.008, 0.024].map((x) => {
  const top = add(add(arm.hand, X, x), cross(arm.palm, X), 0.036);
  return rod(add(top, arm.palm, 0.034), add(top, arm.palm, -0.014), 0.009, "mat");
}));
const PULLDOWN = (t, x, reach) => seated(0.48, {
  lean: mix(-2, -14, t), leg: { to: [0.17, BODY.sole, 0.4], pole: [0.1, 0.8, 1] },
  arm: { to: mix([x, 1.08 + reach, 0.12], [x, 1.13, 0.16], t), pole: [0.5, -1, -0.35] },
});
const pulldownGear = (j, t) => [
  ...seat(0.48), rod([-0.24, 0.75, 0.3], [0.24, 0.75, 0.3], 0.055, "pad"), rod([0, 0.05, 0.34], [0, 0.72, 0.34], 0.022),
  ...tower({ z: 0.85, height: 2.2, pulley: [0, 2.14, 0.2], lift: t }), cable([0, 2.12, 0.2], middle(j)),
];
const latBar = (at) => [bar(at, 0.4), ...both((s) => rod(add(at, X, s * 0.4), add(at, [s * 0.52, -0.07, 0]), 0.014))];

const ROW = (t) => ({
  hip: [0.5, 0], lean: mix(14, -4, t), arm: { to: mix([0.06, 0.8, 0.68], [0.08, 0.74, 0.2], t), pole: [0.25, -0.5, -1] },
  leg: { to: [0.14, 0.4, 0.75], pole: [0.15, 1, 0.2], toe: 68 },
});

// Machine de poussée assise : poignées au bout de deux leviers.
const pressSeat = (lean) => seat(0.48, { lean });
const levers = (j, base) => j.arms.flatMap((arm, i) => {
  const s = i ? -1 : 1;
  const out = add(arm.hand, [s * 0.1, 0, 0]);
  return [rod(add(arm.hand, [-s * 0.06, 0, 0]), out, 0.017, "weight"), rod(out, [s * base[0], base[1], base[2]], 0.022)];
});
const frame = (z, height) => [...both((s) => rod([s * 0.42, 0.03, z], [s * 0.42, height, z], 0.024)), rod([-0.42, height, z], [0.42, height, z], 0.024), rod([-0.42, 0.03, z], [0.42, 0.03, z], 0.024)];

/* ---------- Les mouvements ---------- */

export const MOVES = {
  "dc-halteres": {
    main: ["pecs"], also: ["triceps", "epaules"], yaw: 60,
    pose: (t) => ({ hip: [0.6, 0.28], lean: -90, leg: { to: [0.25, BODY.sole, 0.66], pole: [0.3, 1, 0.8], yaw: 14 }, arm: { rel: mix([0.23, 0.16, 0.1], [-0.06, 0.6, 0.02], t), pole: [1, -1, 0.5] } }),
    gear: (j) => [...bench([0, 0.44, -0.12], 1.25), ...dumbbells(j, X)],
  },
  "machine-pectoraux": {
    main: ["pecs"], also: ["triceps", "epaules"], yaw: 55,
    pose: (t) => seated(0.48, { lean: -8, arm: { rel: mix([0.17, -0.12, 0.16], [0.02, -0.1, 0.59], t), pole: [1, -0.5, -0.4] } }),
    gear: (j) => [...pressSeat(8), ...frame(-0.42, 1.55), ...levers(j, [0.42, 1.55, -0.42])],
  },
  "tirage-vertical": {
    main: ["dos"], also: ["biceps", "trapezes"], yaw: 145, room: 1.06,
    pose: (t) => PULLDOWN(t, 0.4, 0.54), gear: (j, t) => [...pulldownGear(j, t), ...latBar(middle(j))],
  },
  "tirage-prise-neutre": {
    main: ["dos"], also: ["biceps", "trapezes"], yaw: 125,
    pose: (t) => PULLDOWN(t, 0.11, 0.6), gear: (j, t) => [...pulldownGear(j, t), bar(add(middle(j), [0, 0.03, -0.05]), 0.11), ...grips(j, Z)],
  },
  "tractions-assistees": {
    main: ["dos"], also: ["biceps", "trapezes"], yaw: 145,
    pose: (t) => ({ hip: [mix(1.12, 1.52, t), mix(0, -0.06, t)], lean: mix(0, -8, t), head: mix(0, -6, t), arm: { to: [0.36, 2.18, 0.04], pole: [0.6, -1, -0.2] }, leg: { u: swing(8, 0.02), f: swing(-90), point: 60 } }),
    gear: (j) => {
      const y = j.legs[0].knee[1] - 0.09;
      return [bar([0, 2.18, 0.04], 0.55, 0.017), ...both((s) => [rod([s * 0.5, 0.03, 0.42], [s * 0.5, 2.18, 0.42], 0.026), rod([s * 0.5, 2.18, 0.42], [s * 0.5, 2.18, 0.02], 0.022), rod([s * 0.5, 0.03, 0.62], [s * 0.5, 0.03, -0.5], 0.026)]),
        rod([-0.5, 0.03, 0.42], [0.5, 0.03, 0.42], 0.026), box([0, y, -0.06], [0.44, 0.08, 0.36]), rod([0, y - 0.03, 0.08], [0, y * 0.55 + 0.1, 0.42], 0.026), rod([-0.5, y * 0.55 + 0.1, 0.42], [0.5, y * 0.55 + 0.1, 0.42], 0.022)];
    },
  },
  "dev-epaules-halteres": {
    main: ["epaules"], also: ["triceps"], yaw: 35,
    pose: (t) => seated(0.48, { lean: -8, arm: { rel: mix([0.2, 0.13, 0.08], [-0.05, 0.6, 0.02], t), pole: [1, -1, 0.35] } }),
    gear: (j) => [...seat(0.48, { lean: 8 }), ...dumbbells(j, X)],
  },
  "machine-epaules": {
    main: ["epaules"], also: ["triceps"], yaw: 40,
    pose: (t) => seated(0.48, { lean: -6, arm: { rel: mix([0.17, 0.12, 0.12], [0.04, 0.58, 0.08], t), pole: [1, -1, 0.35] } }),
    gear: (j) => [...pressSeat(6), ...frame(-0.55, 1.2), ...levers(j, [0.42, 1.2, -0.55])],
  },
  "rowing-assis-poulie": {
    main: ["dos", "trapezes"], also: ["biceps"], yaw: 118,
    pose: ROW,
    gear: (j, t) => [box([0, 0.35, -0.02], [0.34, 0.08, 0.5]), rod([0, 0.03, -0.1], [0, 0.31, -0.1], 0.03), box([0, 0.08, 0.5], [0.1, 0.06, 1.3], 0, "metal"), box([0, 0.33, 0.87], [0.5, 0.34, 0.04], -20, "metal"),
      ...tower({ z: 1.3, height: 1.5, pulley: [0, 0.76, 1.14], lift: t }), cable([0, 0.76, 1.12], add(middle(j), [0, 0, 0.07])), bar(add(middle(j), [0, 0, 0.06]), 0.09), ...grips(j, [0, 1, 0])],
  },
  "rowing-haltere": {
    main: ["dos", "trapezes"], also: ["biceps"], yaw: 62,
    pose: (t) => ({
      hip: [0.88, 0], lean: 76, head: -18,
      leg: { to: [0.2, BODY.sole, -0.06], pole: [0.1, 0.1, 1] }, leg2: { to: [0.13, 0.53, -0.36], pole: [0, -1, 0.9], toe: 200 },
      arm: { rel: mix([0.03, -0.61, 0.04], [0.09, -0.13, -0.2], t), pole: [0.25, 0.5, -1] }, arm2: { to: [0.16, 0.5, 0.5], pole: [0.4, 0, -1] },
    }),
    gear: (j) => [...bench([-0.16, 0.42, 0.14], 1.25), ...dumbbell(j.arms[0].hand, Z)],
  },
  "elevations-laterales": {
    main: ["epaules"], also: ["trapezes"], yaw: 18,
    pose: (t) => {
      const a = (mix(10, 86, t) * Math.PI) / 180;
      return standing({ lean: 7, arm: { u: [Math.sin(a), -Math.cos(a), 0.12], f: [Math.sin(a * 0.97), -Math.cos(a * 0.97), 0.34] } });
    },
    gear: (j) => dumbbells(j, Z),
  },
  "elevations-poulie": {
    main: ["epaules"], also: ["trapezes"], yaw: 18,
    pose: (t) => {
      const a = (mix(-8, 84, t) * Math.PI) / 180;
      return standing({ arm: { u: [Math.sin(a), -Math.cos(a), 0.18], f: [Math.sin(a * 0.95 - 0.12 * (1 - t)), -Math.cos(a * 0.95), 0.36] }, arm2: { rel: [0.09, -0.42, 0.08], pole: [1, 0, -0.6] } });
    },
    gear: (j, t) => [...tower({ x: -0.85, z: 0.08, height: 1.9, pulley: [-0.72, 0.18, 0.12], lift: t }), cable([-0.7, 0.18, 0.14], j.arms[0].hand), rod(add(j.arms[0].hand, Z, -0.065), add(j.arms[0].hand, Z, 0.065), 0.016, "weight")],
  },
  "pull-over-poulie": {
    main: ["dos"], also: ["triceps", "epaules"], yaw: 68, look: { at: [0, 1.08, 0.42], radius: 1.28 },
    // Buste penché, bras presque tendus : seules les épaules tournent, jusqu'aux cuisses.
    pose: (t) => ({
      hip: [0.87, mix(-0.17, -0.12, t)], lean: mix(42, 34, t), head: mix(-22, -10, t), leg: flat(0.13, 0),
      arm: { u: swing(mix(120, -20, t), mix(-0.12, 0.1, t)), f: swing(mix(138, 4, t), mix(-0.28, -0.02, t)) },
    }),
    gear: (j, t) => {
      const hands = middle(j);
      const knot = add(hands, unit(add([0, 2.02, 1.02], hands, -1)), mix(0.31, 0.24, t));
      return [...tower({ z: 1.34, height: 2.2, pulley: [0, 2.04, 1.04], lift: t }), cable([0, 2.02, 1.02], knot), ...j.arms.map((arm) => rod(knot, add(arm.hand, unit(add(knot, arm.hand, -1)), -0.05), 0.014, "weight"))];
    },
  },
  "pull-over-haltere": {
    main: ["dos"], also: ["pecs", "triceps"], yaw: 72, lower: true,
    pose: (t) => {
      const a = (mix(-4, 82, t) * Math.PI) / 180;
      return { hip: [0.58, 0.02], lean: -90, head: 4, leg: { to: [0.24, BODY.sole, 0.46], pole: [0.3, 1, 0.8], yaw: 14 }, arm: { rel: [-0.13, 0.585 * Math.cos(a), -0.585 * Math.sin(a)], pole: [1, 0.5 * Math.sin(a), 0.5 * Math.cos(a)] } };
    },
    gear: (j) => { const axis = unit(add(j.arms[0].fore, j.arms[1].fore)); return [...bench([0, 0.42, -0.24], 1.16), ...dumbbell(add(middle(j), axis, 0.05), axis, 1.15)]; },
  },
  "tirage-visage": {
    main: ["epaules", "trapezes"], also: ["biceps"], yaw: 122,
    pose: (t) => standing({ lean: mix(-1, -5, t), arm: { rel: mix([-0.13, 0.06, 0.6], [0.17, 0.27, 0.06], t), pole: mix([1, -0.4, 0], [1, -0.1, -0.35], t) } }),
    gear: (j, t) => {
      const hands = middle(j);
      const knot = add(hands, unit(add([0, 1.64, 0.68], hands, -1)), mix(0.28, 0.1, t));
      return [...tower({ z: 0.98, height: 2.1, pulley: [0, 1.66, 0.7], lift: t }), cable([0, 1.64, 0.68], knot), ...j.arms.map((arm) => rod(knot, add(arm.hand, unit(add(knot, arm.hand, -1)), -0.05), 0.014, "weight"))];
    },
  },
  "oiseau-halteres": {
    main: ["epaules", "trapezes"], yaw: 32,
    pose: (t) => {
      const a = (mix(6, 82, t) * Math.PI) / 180;
      return { hip: [0.86, -0.16], lean: 66, head: -20, leg: flat(0.11, 0), arm: { u: [Math.sin(a), -Math.cos(a), 0.04], f: [Math.sin(a * 0.9), -Math.cos(a * 0.9), 0.2] } };
    },
    gear: (j) => dumbbells(j, Z),
  },
  "curl-halteres": {
    main: ["biceps"], yaw: 48,
    pose: (t) => standing({ lean: 1, arm: CURL_ARM(t, 0.1) }), gear: (j) => dumbbells(j, X),
  },
  "curl-marteau": {
    main: ["biceps"], also: ["avantbras"], yaw: 48,
    pose: (t) => standing({ lean: 1, arm: CURL_ARM(t, 0.1) }), gear: (j) => dumbbells(j),
  },
  "curl-poulie": {
    main: ["biceps"], yaw: 62,
    pose: (t) => standing({ lean: 0, arm: CURL_ARM(t, 0.02) }),
    gear: (j, t) => [...tower({ z: 0.85, height: 1.9, pulley: [0, 0.16, 0.66], lift: t }), cable([0, 0.16, 0.64], middle(j)), bar(middle(j), 0.3, 0.016)],
  },
  "curl-pupitre": {
    main: ["biceps"], yaw: 58,
    pose: (t) => seated(0.46, { lean: 14, head: -4, arm: { u: swing(48, -0.06), f: swing(mix(58, 168, t), -0.02) }, leg: { to: [0.24, BODY.sole, 0.3], pole: [0.5, 0.6, 1], yaw: 20 } }),
    gear: (j) => {
      const elbow = mix(j.arms[0].elbow, j.arms[1].elbow, 0.5);
      return [...seat(0.46), box(add(mix(elbow, mix(j.arms[0].shoulder, j.arms[1].shoulder, 0.5), 0.36), [0, -0.075, -0.07]), [0.56, 0.07, 0.36], -42), rod([0, 0.03, 0.34], add(elbow, [0, -0.12, -0.06]), 0.028), ...barbell(middle(j), { len: 1.1, plate: 0.11 })];
    },
  },
  "curl-inverse": {
    main: ["avantbras"], also: ["biceps"], yaw: 48,
    pose: (t) => standing({ lean: 1, arm: CURL_ARM(t, 0.03) }), gear: (j) => barbell(middle(j), { len: 1.1, plate: 0.11 }),
  },
  "curl-poignets": {
    main: ["avantbras"], yaw: 66, look: WRIST_LOOK,
    pose: (t) => ON_THIGHS(mix(-55, 45, t)), gear: (j) => [...seat(0.48), ...smallDumbbells(j), ...fingers(j)],
  },
  "extension-poignets": {
    main: ["avantbras"], yaw: 66, look: WRIST_LOOK,
    pose: (t) => ON_THIGHS(mix(-50, 38, t)), gear: (j) => [...seat(0.48), ...smallDumbbells(j)],
  },
  "curl-poignets-poulie": {
    main: ["avantbras"], yaw: 60, look: { at: [0, 0.68, 0.42], radius: 0.78 },
    pose: (t) => ON_THIGHS(mix(-55, 45, t), 0),
    gear: (j, t) => [...seat(0.48), ...tower({ z: 1.2, height: 1.9, pulley: [0, 0.16, 1.01], lift: t * 0.3 }), cable([0, 0.16, 0.99], middle(j)), bar(middle(j), 0.29, 0.016), ...fingers(j)],
  },
  "extension-triceps-poulie": {
    main: ["triceps"], yaw: 62,
    pose: (t) => standing({ lean: 9, arm: { u: swing(4, 0.05), f: swing(mix(108, 10, t), 0) } }),
    gear: (j, t) => [...tower({ z: 0.85, height: 2.1, pulley: [0, 2.0, 0.42], lift: t }), cable([0, 1.98, 0.4], middle(j)), bar(middle(j), 0.27, 0.016)],
  },
  "machine-triceps": {
    main: ["triceps"], also: ["epaules", "pecs"], yaw: 55,
    pose: (t) => seated(0.5, { lean: 6, arm: { rel: mix([0.09, -0.24, 0.2], [0.09, -0.6, 0.12], t), pole: [0.25, 0, -1] } }),
    gear: (j) => [...seat(0.5, { lean: 4, back: 0.62 }), ...frame(-0.5, 0.95), ...levers(j, [0.42, 0.95, -0.5])],
  },
  "extension-triceps-tete": {
    main: ["triceps"], yaw: 70,
    pose: (t) => seated(0.48, { lean: -5, head: 6, arm: { rel: mix([-0.13, 0.13, -0.24], [-0.13, 0.605, 0.0], t), pole: [0.45, 1, 0.6] } }),
    gear: (j, t) => [...seat(0.48, { lean: 6, back: 0.5 }), ...dumbbell(add(middle(j), unit(add(j.arms[0].fore, j.arms[1].fore)), 0.05), unit(add(j.arms[0].fore, j.arms[1].fore)), 1.15)],
  },
  "presse-cuisses": {
    main: ["quadriceps", "fessiers"], also: ["ischios"], yaw: 72, room: 1.16, lower: true,
    pose: (t) => ({ ...pressBase, leg: { to: add([0.15, ...PRESS_HIP], SLED, mix(0.82, 0.47, t)), pole: [0.35, 1, -0.4], toe: 135, yaw: 0 } }),
    gear: (j) => pressMachine(add(add([0, j.legs[0].ankle[1], j.legs[0].ankle[2]], SLED, 0.105), upOf(-45), 0.06)),
  },
  "mollets-presse": {
    main: ["mollets"], yaw: 72, room: 1.16,
    pose: (t) => ({ ...pressBase, leg: { to: add([0.12, ...PRESS_HIP], SLED, 0.83), pole: [0.1, 1, -0.4], toe: mix(156, 98, t) } }),
    gear: (j) => {
      const { ankle, foot } = j.legs[0];
      const ball = add(add([0, ankle[1], ankle[2]], foot, BODY.ball), [0, foot[2], -foot[1]], 0.08);
      return pressMachine(add(add(ball, SLED, 0.025), upOf(-45), 0.16));
    },
  },
  "hack-squat": {
    main: ["quadriceps", "fessiers"], also: ["ischios"], yaw: 66, lower: true,
    pose: (t) => {
      const hip = add([0, 0.2, 0.5], upOf(-32), mix(0.84, 0.47, t));
      return { hip: [hip[1], hip[2]], lean: -32, head: 14, leg: { to: [0.16, 0.2, 0.5], pole: [0.3, 0.6, 1], toe: 32, yaw: 10 }, arm: { chest: [0.24, 0.03, 0.17], pole: [0.8, -1, 0] } };
    },
    gear: (j) => {
      const at = (up, front, x = 0) => add(add(add(j.pelvis.p, j.pelvis.up, up), j.pelvis.front, front), X, x);
      const slope = upOf(-32);
      return [box(at(0.26, -0.18), [0.42, 0.09, 0.86], -58), ...both((s) => [box(at(TORSO + 0.085, 0.02, s * 0.15), [0.12, 0.07, 0.26], 32), rod(at(TORSO + 0.03, 0.17, s * 0.24), at(TORSO + 0.03, -0.12, s * 0.24), 0.016), rod(at(0.3, -0.2, s * 0.3), at(0.3, -0.2, s * 0.42), 0.17, "weight"),
        rod(add([s * 0.27, 0.06, 0.32], slope, 0), add([s * 0.27, 0.06, 0.32], slope, 1.95), 0.024), rod([s * 0.27, 0.03, -0.71], add([s * 0.27, 0.06, 0.32], slope, 1.92), 0.022)]),
        box([0, 0.105, 0.6], [0.62, 0.05, 0.46], 32, "metal"), box([0, 0.03, -0.1], [0.62, 0.05, 1.3], 0, "metal")];
    },
  },
  "sdt-roumain-halteres": {
    main: ["ischios", "fessiers"], also: ["lombaires"], yaw: 72, lower: true,
    pose: (t) => ({ hip: [mix(0.915, 0.85, t), mix(0, -0.17, t)], lean: mix(3, 72, t), head: mix(0, -22, t), leg: flat(0.11, 0), arm: { rel: mix([0.0, -0.61, 0.1], [0.0, -0.6, -0.12], t), pole: [0.5, 0, -1] } }),
    gear: (j) => dumbbells(j, X),
  },
  "extension-lombaire": {
    main: ["lombaires", "fessiers"], also: ["ischios"], yaw: 72,
    pose: (t) => ({ hip: [0.86, 0], lean: mix(122, 44, t), round: mix(14, 0, t), head: mix(-4, 0, t), arm: { chest: [-0.09, -0.16, 0.17], pole: [1, -0.6, 0.2] }, leg: { to: add([0.11, 0.86, 0], upOf(44), -0.845), pole: [0, -0.7, 0.7], toe: -42 } }),
    gear: (j) => {
      const along = (k, front) => add(add([0, 0.86, 0], upOf(44), -k), frontOf(44), front);
      return [box(along(0.17, 0.17), [0.42, 0.09, 0.3], 46), rod(along(0.17, 0.2), [0, 0.03, 0.16], 0.03), rod(add(along(0.72, -0.1), X, -0.22), add(along(0.72, -0.1), X, 0.22), 0.05, "pad"), box(along(0.93, 0.03), [0.44, 0.04, 0.34], -42, "metal"),
        rod([0, 0.03, 0.4], [0, 0.03, -0.9], 0.028), rod([-0.28, 0.03, 0.36], [0.28, 0.03, 0.36], 0.028), rod([-0.28, 0.03, -0.88], [0.28, 0.03, -0.88], 0.028), rod([0, 0.03, -0.62], along(0.72, -0.1), 0.022)];
    },
  },
  "leg-extension": {
    main: ["quadriceps"], yaw: 62,
    pose: (t) => ({ hip: [0.66, 0], lean: -12, arm: { to: [0.26, 0.58, 0.02], pole: [0.6, 0, -1] }, leg: { u: [0.06, 0.02, 1], f: swing(mix(-10, 84, t)), point: -4 } }),
    gear: (j) => {
      const { knee, ankle, shinFront } = j.legs[0];
      const roll = add([0, ankle[1], ankle[2]], shinFront, 0.095);
      const rollUp = add(roll, unit([0, knee[1] - ankle[1], knee[2] - ankle[2]]), 0.06);
      return [...seat(0.56, { lean: 12 }), box([0, 0.52, 0.24], [0.36, 0.08, 0.3]), rod(add(rollUp, X, -0.23), add(rollUp, X, 0.23), 0.05, "pad"), rod([0.27, knee[1], knee[2]], add(rollUp, X, 0.27), 0.02), rod(add(rollUp, X, 0.2), add(rollUp, X, 0.27), 0.016), rod([0.2, knee[1], knee[2]], [0.34, knee[1], knee[2]], 0.06, "weight"), ...both((s) => rod([s * 0.26, 0.52, 0.02], [s * 0.26, 0.64, 0.02], 0.016))];
    },
  },
  "leg-curl": {
    main: ["ischios"], also: ["mollets"], yaw: 118,
    pose: (t) => ({ hip: [0.67, 0], lean: 90, head: -14, arm: { to: [0.17, 0.44, 0.5], pole: [0.6, -0.4, 0.8] }, leg: { u: [0.03, -0.03, -1], f: swing(mix(-86, -205, t)), point: 0 } }),
    gear: (j) => {
      const { knee, ankle, shinFront } = j.legs[0];
      const roll = add(add([0, ankle[1], ankle[2]], shinFront, -0.09), unit([0, knee[1] - ankle[1], knee[2] - ankle[2]]), 0.05);
      return [...bench([0, 0.5, 0.17], 1.12), rod(add(roll, X, -0.22), add(roll, X, 0.22), 0.05, "pad"), rod([0.27, knee[1], knee[2]], add(roll, X, 0.27), 0.02), rod(add(roll, X, 0.2), add(roll, X, 0.27), 0.016), rod([0.23, knee[1], knee[2]], [0.34, knee[1], knee[2]], 0.06, "weight"), rod([0.29, 0.03, knee[2]], [0.29, knee[1], knee[2]], 0.022), ...both((s) => rod([s * 0.17, 0.44, 0.42], [s * 0.17, 0.44, 0.56], 0.016))];
    },
  },
  "leg-curl-ballon": {
    main: ["ischios", "fessiers"], also: ["mollets"], yaw: 72,
    pose: (t) => {
      const rise = mix(23, 36, t);
      return { ...fromShoulders([0.13, -0.55], rise), head: rise, arm: { to: [0.42, 0.05, -0.12], pole: [1, 0, -0.2] }, leg: { to: [0.1, 0.62, mix(0.71, 0.3, t)], pole: [0.05, 1, -0.2], toe: mix(80, 48, t) } };
    },
    gear: (j) => [{ ball: [0, 0.28, j.legs[0].ankle[2] - 0.01], r: 0.28, mat: "ball" }, box([0, 0.012, -0.45], [0.62, 0.024, 1.1], 0, "mat")],
  },
  "mollets-debout": {
    main: ["mollets"], yaw: 112,
    pose: (t) => {
      const toe = mix(20, -36, t);
      const ankle = onBall([0.11, 0.16, 0.1], toe);
      return { hip: [ankle[1] + 0.845, -0.02], lean: 0, leg: { to: ankle, pole: [0.05, 0, 1], toe }, arm: { chest: [0.2, 0.05, 0.24], pole: [0.6, -1, 0] } };
    },
    gear: (j) => {
      const y = j.chest.p[1] + 0.1;
      return [box([0, 0.08, 0.17], [0.6, 0.16, 0.3], 0, "metal"), ...both((s) => [box([s * 0.16, y, 0.0], [0.12, 0.08, 0.28]), rod([s * 0.16, y, 0.1], [s * 0.2, y - 0.02, 0.56], 0.022), rod([s * 0.2, 0.03, 0.6], [s * 0.2, 2.0, 0.6], 0.024)]),
        rod([-0.2, y - 0.02, 0.56], [0.2, y - 0.02, 0.56], 0.024), rod([-0.2, 2.0, 0.6], [0.2, 2.0, 0.6], 0.024), box([0, y - 0.95, 0.6], [0.28, 0.32, 0.1], 0, "weight"), box([0, 0.03, 0.5], [0.6, 0.05, 0.5], 0, "metal")];
    },
  },
  "mollets-assis": {
    main: ["mollets"], yaw: 68,
    pose: (t) => {
      const toe = mix(20, -32, t);
      return { hip: [0.62, 0], lean: 4, arm: { to: [0.13, 0.76, 0.32], pole: [0.7, -0.4, -0.8] }, leg: { to: onBall([0.12, 0.14, 0.56], toe), pole: [0.05, 1, 0.7], toe } };
    },
    gear: (j) => {
      const knee = mix(j.legs[0].knee, j.legs[1].knee, 0.5);
      const pad = add(knee, [0, 0.105, -0.07]);
      return [...seat(0.52), box([0, 0.07, 0.63], [0.5, 0.14, 0.26], 0, "metal"), box(pad, [0.44, 0.08, 0.17]), rod(add(pad, [0, 0.03, 0.02]), [0, 0.3, 1.02], 0.024), rod([0, 0.03, 1.02], [0, 0.3, 1.02], 0.026), rod([-0.25, 0.03, 1.02], [0.25, 0.03, 1.02], 0.026), rod([0, 0.03, 0.3], [0, 0.03, 1.02], 0.026), ...both((s) => rod(add(mix(pad, [0, 0.3, 1.02], 0.42), X, s * 0.06), add(mix(pad, [0, 0.3, 1.02], 0.42), X, s * 0.13), 0.15, "weight"))];
    },
  },
  "crunch-poulie": {
    main: ["abdos"], yaw: 68,
    pose: (t) => ({ hip: [0.52, mix(0.02, -0.06, t)], lean: mix(12, 42, t), round: mix(6, 62, t), head: mix(4, 22, t), arm: { chest: [0.1, 0.17, 0.15], pole: [0.7, -1, 0.5] }, leg: { u: swing(mix(-2, 9, t), 0.05), f: swing(-91), point: 78 } }),
    gear: (j, t) => {
      const knot = add(middle(j), unit(add([0, 1.95, 0.66], middle(j), -1)), 0.13);
      return [...tower({ z: 0.98, height: 2.1, pulley: [0, 1.97, 0.68], lift: t }), cable([0, 1.95, 0.66], knot), ...j.arms.map((arm) => rod(knot, add(arm.hand, unit(add(knot, arm.hand, -1)), -0.05), 0.014, "weight")), box([0, 0.02, -0.15], [0.55, 0.04, 0.75], 0, "mat")];
    },
  },
  "releve-genoux": {
    main: ["abdos"], yaw: 60,
    pose: (t) => ({ hip: [mix(1.1, 1.12, t), mix(0, 0.1, t)], lean: mix(0, -17, t), round: mix(0, 16, t), arm: { to: [0.25, 2.18, 0.02], pole: [0.8, 0, 0.6] }, leg: { u: swing(mix(4, 116, t), 0.03), f: swing(mix(-6, 14, t)), point: 28 } }),
    gear: () => [bar([0, 2.18, 0.02], 0.6, 0.017), ...both((s) => [rod([s * 0.6, 0.03, 0.02], [s * 0.6, 2.18, 0.02], 0.026), rod([s * 0.6, 0.03, -0.35], [s * 0.6, 0.03, 0.4], 0.026)])],
  },
  "dev-incline-halteres": {
    main: ["pecs", "epaules"], also: ["triceps"], yaw: 60,
    pose: (t) => ({ hip: [0.56, 0.1], lean: -58, head: 6, leg: { to: [0.24, BODY.sole, 0.5], pole: [0.3, 1, 0.8], yaw: 14 }, arm: { rel: mix([0.22, 0.15, 0.14], [-0.06, 0.6, 0.06], t), pole: [1, -1, 0.35] } }),
    gear: (j) => [...seat(0.46, { z: 0.1, lean: 58, back: 0.9 }), ...dumbbells(j, X)],
  },
  "machine-inclinee": {
    main: ["pecs", "epaules"], also: ["triceps"], yaw: 55,
    pose: (t) => seated(0.48, { lean: -28, head: 10, arm: { rel: mix([0.18, 0.02, 0.18], [0.02, 0.38, 0.47], t), pole: [1, -0.7, -0.2] } }),
    gear: (j) => [...pressSeat(28), ...frame(-0.62, 1.35), ...levers(j, [0.42, 1.35, -0.62])],
  },
  "rowing-poitrine-appuyee": {
    main: ["dos", "trapezes"], also: ["biceps"], yaw: 112,
    pose: (t) => ({ hip: [0.86, -0.05], lean: 50, head: -14, leg: { to: [0.16, 0.12, -0.3], pole: [0.1, 0.1, 1], toe: 0 }, arm: { rel: mix([0.06, -0.6, 0.13], [0.13, -0.24, -0.06], t), pole: [0.45, 0.2, -1] } }),
    gear: (j, t) => {
      const hands = middle(j);
      const pad = add(add(j.chest.p, j.chest.up, -0.2), j.chest.front, 0.17);
      const pivot = [0, 0.12, 1.45];
      const tip = add(hands, unit(add(pivot, hands, -1)), -0.32);
      return [box(pad, [0.3, 0.09, 0.44], 40), rod(pad, [0, 0.06, 0.62], 0.03), rod(pivot, tip, 0.024), bar(hands, 0.34, 0.017), ...both((s) => rod(add(mix(hands, pivot, 0.3), X, s * 0.05), add(mix(hands, pivot, 0.3), X, s * 0.13), 0.16, "weight")),
        box([0, 0.02, -0.28], [0.62, 0.04, 0.44], 0, "metal"), rod([0, 0.04, -0.3], [0, 0.04, 1.5], 0.03), rod([-0.28, 0.04, 1.45], [0.28, 0.04, 1.45], 0.03), rod([0, 0.04, 1.45], pivot, 0.03)];
    },
  },
  "ecarte-machine": {
    main: ["pecs"], also: ["epaules"], yaw: 28,
    pose: (t) => {
      const b = (mix(-6, 80, t) * Math.PI) / 180;
      const c = (mix(16, 116, t) * Math.PI) / 180;
      return seated(0.48, { lean: -4, arm: { u: [Math.cos(b), -0.12, Math.sin(b)], f: [Math.cos(c), 0.02, Math.sin(c)] } });
    },
    gear: (j) => [...seat(0.48, { lean: 4 }), ...frame(-0.3, 1.85), ...grips(j, [0, 1, 0]), ...both((s) => { const { hand } = j.arms[s > 0 ? 0 : 1]; const top = add(hand, [0, 0.42, 0]); return [rod(add(hand, [0, 0.05, 0]), top, 0.018), rod(top, [s * 0.2, top[1], 0], 0.022), rod([s * 0.2, top[1] - 0.04, 0], [s * 0.2, 1.85, 0], 0.026), rod([s * 0.2, 1.85, 0], [s * 0.2, 1.85, -0.3], 0.026)]; })],
  },
  "ecarte-poulie": {
    main: ["pecs"], also: ["epaules"], yaw: 22, room: 1.18,
    pose: (t) => {
      const b = (mix(-2, 78, t) * Math.PI) / 180;
      const c = (mix(16, 108, t) * Math.PI) / 180;
      return { hip: [0.89, 0], lean: 14, head: -6, leg: { to: [0.1, BODY.sole, 0.24], pole: [0, 0.1, 1] }, leg2: { to: onBall([0.1, 0, -0.16], -20), pole: [0, 0, 1], toe: -20 }, arm: { u: [Math.cos(b), mix(-0.05, -0.55, t), Math.sin(b)], f: [Math.cos(c), mix(0.1, -0.35, t), Math.sin(c)] } };
    },
    gear: (j, t) => [...both((s) => [...tower({ x: s * 1.25, z: -0.2, height: 2.0, pulley: [s * 1.12, 1.78, -0.16], lift: t }), cable([s * 1.1, 1.78, -0.15], j.arms[s > 0 ? 0 : 1].hand)]), ...grips(j, [0, 1, 0])],
  },
  squat: {
    main: ["quadriceps", "fessiers"], also: ["ischios", "lombaires"], yaw: 52, lower: true,
    pose: (t) => ({ hip: [mix(0.9, 0.5, t), mix(-0.02, -0.24, t)], lean: mix(7, 40, t), head: mix(-2, -20, t), leg: { to: [0.18, BODY.sole, 0], pole: [0.5, 0.1, 1], yaw: 22 }, arm: { chest: [0.36, -0.04, -0.09], pole: [0.1, -1, -0.5] } }),
    gear: (j) => barbell(add(add(j.chest.p, j.chest.up, 0.0), j.chest.front, -0.13), { len: 1.9, plate: 0.21 }),
  },
  "fentes-marchees": {
    main: ["quadriceps", "fessiers"], also: ["ischios"], yaw: 60, walk: true,
    // Deux pas par tour. Le corps avance ; on le garde au centre et c'est le sol qui recule.
    pose: (t) => {
      const second = t % 1 >= 0.5;
      const s = (t * 2) % 1;
      const go = Math.min(Math.max((s - 0.08) / 0.62, 0), 1);
      const k = go * go * (3 - 2 * go);
      const height = s < 0.4 ? mix(0.49, 0.89, Math.sin((s / 0.4) * Math.PI / 2) ** 2) : mix(0.89, 0.49, Math.sin(((s - 0.4) / 0.6) * Math.PI / 2) ** 2);
      const lift = Math.sin(Math.PI * k) * 0.14;
      const heel = mix(0, -58, Math.max(0, (k - 0.55) / 0.45));
      const push = onBall([0.1, 0, mix(0.4, -0.45, k) + BODY.ball], heel);
      const from = onBall([0.1, 0, -0.32], -58);
      const swingFoot = { to: [0.1, mix(from[1], BODY.sole, k) + lift, mix(from[2], 0.4, k)], pole: [0, mix(-0.5, 0.3, k), 1], toe: mix(-58, 0, k) };
      const stance = { to: push, pole: [0, mix(0.3, -0.5, k), 1], toe: heel };
      return { hip: [height, mix(-0.02, -0.02, k)], lean: 6, arm: hanging, leg: second ? swingFoot : stance, leg2: second ? stance : swingFoot };
    },
    ground: (t) => { const go = Math.min(Math.max((((t * 2) % 1) - 0.08) / 0.62, 0), 1); return -0.85 * (Math.floor(t * 2) + go * go * (3 - 2 * go)); },
    gear: (j) => dumbbells(j, Z),
  },
  "fentes-bulgares": {
    main: ["quadriceps", "fessiers"], also: ["ischios"], yaw: 66, lower: true,
    pose: (t) => ({ hip: [mix(0.83, 0.53, t), mix(0.02, -0.06, t)], lean: mix(6, 18, t), arm: hanging, leg: { to: [0.1, BODY.sole, 0.36], pole: [0.05, 0.3, 1] }, leg2: { to: [0.1, 0.52, -0.6], pole: [0, -1, 0.7], toe: 192 } }),
    gear: (j) => [box([0, 0.42, -0.72], [0.9, 0.08, 0.3]), ...both((s) => [rod([s * 0.34, 0.03, -0.72], [s * 0.34, 0.4, -0.72], 0.022), rod([s * 0.34, 0.025, -0.9], [s * 0.34, 0.025, -0.54], 0.022)]), ...dumbbells(j, Z)],
  },
  "hip-thrust": {
    main: ["fessiers"], also: ["ischios"], yaw: 72,
    pose: (t) => {
      const up = upOf(mix(-52, -90, t));
      const hip = add([0, 0.56, -0.48], up, -TORSO);
      return { hip: [hip[1], hip[2]], lean: mix(-52, -90, t), head: mix(8, 26, t), leg: { to: [0.16, BODY.sole, 0.45], pole: [0.2, 1, 0.2], yaw: 12 }, arm: { to: add(add([0.36, hip[1], hip[2]], frontOf(mix(-52, -90, t)), 0.15), up, 0.02), pole: [1, 0, -0.6] } };
    },
    gear: (j) => [box([0, 0.38, -0.58], [1.1, 0.1, 0.32]), ...both((s) => [rod([s * 0.42, 0.03, -0.58], [s * 0.42, 0.35, -0.58], 0.024), rod([s * 0.42, 0.025, -0.76], [s * 0.42, 0.025, -0.4], 0.024)]), ...barbell(add(add(j.pelvis.p, j.pelvis.front, 0.15), j.pelvis.up, 0.02)), rod(add(add(j.pelvis.p, j.pelvis.front, 0.15), [-0.2, 0, 0]), add(add(j.pelvis.p, j.pelvis.front, 0.15), [0.2, 0, 0]), 0.045, "pad")],
  },
  "pont-fessier": {
    main: ["fessiers"], also: ["ischios"], yaw: 72,
    pose: (t) => {
      const rise = mix(2, 32, t);
      const { hip, lean } = fromShoulders([0.13, -0.5], rise);
      return { hip, lean, head: rise, leg: { to: [0.15, BODY.sole, 0.38], pole: [0.1, 1, 0.3], yaw: 8 }, arm: { to: add(add([0.34, hip[0], hip[1]], frontOf(lean), 0.15), [0, 0, 0]), pole: [1, 0, -0.6] } };
    },
    gear: (j) => [box([0, 0.012, -0.35], [0.62, 0.024, 1.25], 0, "mat"), ...barbell(add(j.pelvis.p, j.pelvis.front, 0.15), { plate: 0.17 }), rod(add(add(j.pelvis.p, j.pelvis.front, 0.15), X, -0.2), add(add(j.pelvis.p, j.pelvis.front, 0.15), X, 0.2), 0.045, "pad")],
  },
};
