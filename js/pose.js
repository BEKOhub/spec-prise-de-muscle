// Squelette du mannequin : transforme une pose simple en positions d'articulations.
// Aucun lien avec three.js ni avec la page : tout est testable.
//
// Repère en mètres : x = côté, y = haut, z = devant le mannequin.
// Les bras et jambes se décrivent pour le côté x > 0 ; l'autre côté est son miroir.

export const BODY = {
  hipX: 0.1, shoulderX: 0.185, waist: 0.2, chest: 0.3, neck: 0.1,
  thigh: 0.43, shin: 0.42, upperArm: 0.3, foreArm: 0.33, // avant-bras jusqu'au creux de la main
  palm: 0.075, // poignet jusqu'au creux de la main
  sole: 0.08, ball: 0.13, // hauteur de cheville, distance cheville-avant du pied
};
export const TORSO = BODY.waist + BODY.chest;

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => add(a, b, -1);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const n = length(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
const rad = (degrees) => (degrees * Math.PI) / 180;

// Direction dans le plan de profil : 0 = vers le bas, 90 = devant, 180 = vers le haut.
export const swing = (degrees, x = 0) => unit([x, -Math.cos(rad(degrees)), Math.sin(rad(degrees))]);
// Axe du buste penché de `lean` degrés : 0 = debout, 90 = penché à l'horizontale, -90 = sur le dos.
export const upOf = (lean) => [0, Math.cos(rad(lean)), Math.sin(rad(lean))];
export const frontOf = (lean) => [0, -Math.sin(rad(lean)), Math.cos(rad(lean))];
// Partie de `v` perpendiculaire à l'axe `axis`.
export const across = (v, axis) => unit(add(v, axis, -dot(v, axis)));

// Coude ou genou : articulation du milieu, pliée vers `pole`.
function bend(from, to, first, second, pole) {
  const line = sub(to, from);
  const wanted = length(line);
  const span = Math.min(Math.max(wanted, Math.abs(first - second) + 0.01), first + second - 0.0005);
  const axis = unit(line);
  const along = (first ** 2 - second ** 2 + span ** 2) / (2 * span);
  const height = Math.sqrt(Math.max(first ** 2 - along ** 2, 0));
  return { middle: add(add(from, axis, along), across(pole, axis), height), end: add(from, axis, span), miss: Math.abs(wanted - span) };
}

/**
 * @param pose { hip: [y, z], lean, round, head, arm, leg, arm2, leg2 }
 *   arm : { to | rel | chest, pole } (la main va à un point) ou { u, f } (directions du bras et de l'avant-bras)
 *   wrist, avec l'une ou l'autre : degrés de flexion du poignet, vers le haut si positif (main dans l'axe sinon)
 *   leg : { to, pole, toe, yaw } (cheville posée) ou { u, f, point } (directions de la cuisse et du tibia)
 */
export function solve(pose) {
  const { hip, lean = 0, round = 0, head = 0 } = pose;
  const pelvis = { p: [0, hip[0], hip[1]], up: upOf(lean), front: frontOf(lean) };
  const waist = add(pelvis.p, pelvis.up, BODY.waist);
  const chest = { up: upOf(lean + round), front: frontOf(lean + round) };
  chest.p = add(waist, chest.up, BODY.chest);
  const skull = { p: add(chest.p, chest.up, BODY.neck), up: upOf(lean + round + head), front: frontOf(lean + round + head) };

  const sides = [1, -1].map((side) => {
    const flip = (v) => [v[0] * side, v[1], v[2]];

    const shoulder = add(chest.p, [side * BODY.shoulderX, 0, 0]);
    const spec = (side < 0 && pose.arm2) || pose.arm;
    let arm;
    if (spec.u) {
      const [u, f] = [unit(flip(spec.u)), unit(flip(spec.f))];
      const elbow = add(shoulder, u, BODY.upperArm);
      const bent = Math.abs(dot(u, f)) < 0.999;
      arm = { shoulder, elbow, hand: add(elbow, f, BODY.foreArm), front: across(bent ? f : [0, 0, 1], u), miss: 0 };
    } else {
      const target = spec.to ? flip(spec.to)
        : spec.rel ? add(shoulder, flip(spec.rel))
        : add(add(add(chest.p, [side * spec.chest[0], 0, 0]), chest.up, spec.chest[1]), chest.front, spec.chest[2]);
      const pole = flip(spec.pole);
      const { middle, end, miss } = bend(shoulder, target, BODY.upperArm, BODY.foreArm, pole);
      arm = { shoulder, elbow: middle, hand: end, front: across([-pole[0], -pole[1], -pole[2]], unit(sub(middle, shoulder))), miss };
    }
    arm.fore = unit(sub(arm.hand, arm.elbow));
    arm.palm = arm.fore;
    if (spec.wrist) {
      const w = rad(spec.wrist);
      arm.palm = unit(add(arm.fore.map((v) => v * Math.cos(w)), unit(cross(arm.fore, [1, 0, 0])), Math.sin(w)));
      arm.hand = add(add(arm.hand, arm.fore, -BODY.palm), arm.palm, BODY.palm);
    }

    const socket = add(pelvis.p, [side * BODY.hipX, 0, 0]);
    const step = (side < 0 && pose.leg2) || pose.leg;
    let leg;
    if (step.u) {
      const [u, f] = [unit(flip(step.u)), unit(flip(step.f))];
      const knee = add(socket, u, BODY.thigh);
      const shinFront = across([0, f[2], -f[1]], f);
      const p = rad(step.point ?? 0);
      leg = {
        hip: socket, knee, ankle: add(knee, f, BODY.shin), front: across([0, u[2], -u[1]], u), shinFront,
        foot: unit(add(shinFront.map((v) => v * Math.cos(p)), f, Math.sin(p))), miss: 0,
      };
    } else {
      const { middle, end, miss } = bend(socket, flip(step.to), BODY.thigh, BODY.shin, flip(step.pole));
      const [toe, yaw] = [rad(step.toe ?? 0), rad(step.yaw ?? 0) * side];
      leg = {
        hip: socket, knee: middle, ankle: end, front: across(flip(step.pole), unit(sub(middle, socket))), shinFront: across(flip(step.pole), unit(sub(end, middle))),
        foot: [Math.sin(yaw) * Math.cos(toe), Math.sin(toe), Math.cos(yaw) * Math.cos(toe)], miss,
      };
    }
    return { arm, leg };
  });

  return { pelvis, waist, chest, skull, arms: sides.map((s) => s.arm), legs: sides.map((s) => s.leg) };
}

// Cheville quand l'avant du pied reste posé en `ball` et que le pied est incliné de `toe` degrés.
export function onBall(ball, toe) {
  const [s, c] = [Math.sin(rad(toe)), Math.cos(rad(toe))];
  return [ball[0], ball[1] - BODY.ball * s + BODY.sole * c, ball[2] - BODY.ball * c - BODY.sole * s];
}

/* ---------- Rythme ---------- */

const EFFORT = 1.2;
const RETURN = 1.9;
const HOLD = 0.3;
export const REP_SECONDS = EFFORT + RETURN + 2 * HOLD;
const smooth = (x) => x * x * (3 - 2 * x);

// Avancée du geste (0 à 1) à l'instant donné. `lower` : le geste commence par la descente (squat).
export function progress(seconds, lower = false) {
  const [first, second] = lower ? [RETURN, EFFORT] : [EFFORT, RETURN];
  let x = seconds % REP_SECONDS;
  if (x < first) return smooth(x / first);
  x -= first + HOLD;
  if (x < 0) return 1;
  return x < second ? 1 - smooth(x / second) : 0;
}
