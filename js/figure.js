// Mannequin 3D animé (three.js, copié dans vendor/). Ce fichier est chargé seulement quand il faut.
// Les mouvements sont dans data/moves.js, le squelette dans js/pose.js.

import * as THREE from "../vendor/three.module.min.js";
import { MOVES } from "../data/moves.js";
import { BODY, REP_SECONDS, across, add, progress, solve, sub, unit } from "./pose.js";

const WALK_SECONDS = 5.2;
const FRAME_MS = 1000 / 31; // 30 images par seconde suffisent, et la batterie dure plus longtemps

const COLORS = {
  light: { body: 0xb9c4d0, shoe: 0x55606d, main: 0x1a73e0, also: 0x8fbdf2, pad: 0x3a4552, metal: 0x9aa6b3, weight: 0x2b333d, cable: 0x5b6672, mat: 0x7f93a8, ball: 0x7f93a8, floor: 0xd9e0e8, line: 0xc3ccd6, sky: 0xffffff, ground: 0xaeb9c5 },
  dark: { body: 0xaebccb, shoe: 0x4b5765, main: 0x3f93ff, also: 0x86b3e6, pad: 0x55626f, metal: 0x8290a0, weight: 0x5d6875, cable: 0x9aa6b3, mat: 0x4c5d70, ball: 0x4c5d70, floor: 0x263241, line: 0x3b4959, sky: 0xe8f1ff, ground: 0x3a4654 },
};

const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/* ---------- Formes ---------- */

// Volume rond le long d'un os : liste de [hauteur, rayon].
function lathe(profile, squash = 1) {
  const curve = new THREE.SplineCurve(profile.map(([y, r]) => new THREE.Vector2(r, y)));
  const points = curve.getPoints(28).map((p) => new THREE.Vector2(Math.max(p.x, 0), p.y));
  const geometry = new THREE.LatheGeometry(points, 28);
  geometry.scale(1, 1, squash);
  geometry.computeVertexNormals();
  return geometry;
}

// Bloc aux bords arrondis.
function roundedBox([w, height, d]) {
  const r = Math.min(w, height, d) * 0.32;
  const geometry = new THREE.BoxGeometry(w, height, d, 6, 6, 6);
  const { position, normal } = geometry.attributes;
  const half = new THREE.Vector3(w / 2 - r, height / 2 - r, d / 2 - r);
  const [p, core] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i += 1) {
    // Les points sont resserrés vers les bords, où se trouve l'arrondi.
    p.fromBufferAttribute(position, i);
    for (const [axis, size] of [["x", w], ["y", height], ["z", d]]) {
      const k = Math.round((p[axis] / size + 0.5) * 6);
      p[axis] = [-size / 2, -size / 2 + r * 0.3, -size / 2 + r, 0, size / 2 - r, size / 2 - r * 0.3, size / 2][k];
    }
    core.copy(p).clamp(half.clone().negate(), half);
    p.sub(core).normalize();
    normal.setXYZ(i, p.x, p.y, p.z);
    p.multiplyScalar(r).add(core);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  return geometry;
}

const CHEST = [[-0.03, 0.122], [0.03, 0.133], [0.12, 0.163], [0.2, 0.18], [0.26, 0.17], [0.3, 0.132], [0.33, 0.07], [0.345, 0]];
const BELLY = [[-0.13, 0], [-0.115, 0.06], [-0.05, 0.125], [0.02, 0.15], [0.09, 0.135], [0.16, 0.122], [0.23, 0.124]];
const [CHEST_SQUASH, BELLY_SQUASH] = [0.64, 0.7];

// Muscle plat posé sur le torse : une zone (angle autour du corps, 0 = devant ; hauteur) légèrement gonflée.
function plate(profile, squash, { angle, spread, y, tall, thick }) {
  const curve = new THREE.SplineCurve(profile.map(([h, r]) => new THREE.Vector2(r, h)));
  const radius = (h) => {
    let [low, high] = [0, 1];
    for (let i = 0; i < 18; i += 1) { const half = (low + high) / 2; if (curve.getPoint(half).y < h) low = half; else high = half; }
    return curve.getPoint(low).x;
  };
  const geometry = new THREE.PlaneGeometry(2, 2, 22, 18);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const [u, v] = [position.getX(i), position.getY(i)];
    const a = ((angle + u * spread) * Math.PI) / 180;
    const h = y + v * tall;
    const edge = Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6;
    const rise = thick * Math.sqrt(Math.max(1 - edge, 0)) - (edge > 1 ? 0.012 : 0.001);
    const r = radius(h);
    position.setXYZ(i, Math.sin(a) * (r + rise), h, Math.cos(a) * (r * squash + rise));
  }
  geometry.computeVertexNormals();
  return geometry;
}

const SHAPES = {
  upperArm: () => lathe([[-0.045, 0], [-0.03, 0.04], [0.02, 0.053], [0.12, 0.049], [0.22, 0.04], [0.3, 0.037]]),
  foreArm: () => lathe([[-0.03, 0], [-0.015, 0.03], [0.02, 0.039], [0.08, 0.045], [0.16, 0.036], [0.24, 0.026], [0.275, 0.025]]),
  hand: () => new THREE.SphereGeometry(1, 20, 14).scale(0.034, 0.052, 0.043),
  thigh: () => lathe([[-0.07, 0], [-0.05, 0.06], [0.02, 0.087], [0.12, 0.083], [0.26, 0.066], [0.37, 0.054], [0.43, 0.052]]),
  shin: () => lathe([[-0.05, 0], [-0.035, 0.038], [0, 0.052], [0.07, 0.05], [0.15, 0.047], [0.27, 0.036], [0.38, 0.03], [0.45, 0.028]]),
  head: () => new THREE.SphereGeometry(1, 28, 22).scale(0.078, 0.112, 0.095),
  neck: () => lathe([[-0.05, 0.095], [-0.01, 0.075], [0.03, 0.055], [0.12, 0.048]]),
  chest: () => lathe(CHEST, CHEST_SQUASH),
  belly: () => lathe(BELLY, BELLY_SQUASH),
  foot: () => {
    const g = new THREE.SphereGeometry(1, 24, 16).scale(0.046, 0.05, 0.135);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) if (p.getY(i) < 0) p.setY(i, Math.max(p.getY(i), -0.024)); // semelle plate
    for (let i = 0; i < p.count; i += 1) if (p.getY(i) > 0) p.setY(i, p.getY(i) * (1.15 - (p.getZ(i) / 0.135) * 0.45));
    g.computeVertexNormals();
    return g;
  },
};

// Muscles visibles en relief : [partie du corps, muscle, centre, rayons]. Colorés quand l'exercice les travaille.
const MUSCLE_SHAPES = [
  ["upperArm", "biceps", [0, 0.16, 0.019], [0.039, 0.09, 0.038]],
  ["upperArm", "triceps", [0, 0.15, -0.02], [0.045, 0.105, 0.038]],
  ["upperArm", "epaules", [0, 0.028, 0], [0.063, 0.092, 0.063]],
  ["thigh", "quadriceps", [0, 0.2, 0.026], [0.079, 0.19, 0.066]],
  ["thigh", "ischios", [0, 0.21, -0.026], [0.073, 0.18, 0.06]],
  ["shin", "mollets", [0, 0.125, -0.02], [0.05, 0.105, 0.043]],
  ["belly", "fessiers", [0.07, -0.01, -0.05], [0.078, 0.09, 0.072], true],
];

// L'avant-bras a des muscles tout autour : une enveloppe qui suit sa forme et s'arrête avant le poignet.
const FOREARM_MUSCLE = [[-0.008, 0.026], [0.005, 0.041], [0.03, 0.0455], [0.08, 0.0495], [0.15, 0.042], [0.205, 0.033], [0.216, 0.024]];

// Muscles plats du torse, des deux côtés.
const PLATES = [
  ["chest", "pecs", { angle: 39, spread: 37, y: 0.19, tall: 0.076, thick: 0.017 }],
  ["chest", "dos", { angle: 124, spread: 40, y: 0.1, tall: 0.125, thick: 0.014 }],
  ["chest", "trapezes", { angle: 156, spread: 25, y: 0.225, tall: 0.085, thick: 0.013 }],
  ["belly", "abdos", { angle: 17, spread: 17, y: 0.1, tall: 0.135, thick: 0.01 }],
  ["belly", "lombaires", { angle: 164, spread: 17, y: 0.12, tall: 0.12, thick: 0.011 }],
];

/* ---------- Lecteur ---------- */

export function createPlayer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);

  const sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.7);
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 0.5, far: 9 });
  scene.add(sky, sun, sun.target);

  const materials = Object.fromEntries(Object.keys(COLORS.light).map((key) => [key, new THREE.MeshStandardMaterial({ roughness: ["metal", "cable"].includes(key) ? 0.45 : 0.75, metalness: 0 })]));

  // Sol : un disque et des lignes, qui défilent pour les fentes marchées.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), materials.floor);
  floor.receiveShadow = true;
  const lines = Array.from({ length: 9 }, () => new THREE.Mesh(new THREE.BoxGeometry(1, 0.002, 0.012), materials.line));
  scene.add(floor, ...lines);

  /* Corps */
  const body = new THREE.Group();
  scene.add(body);
  const parts = {};
  const muscles = [];
  const mesh = (geometry, material, parent) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const makePart = (name, kind, side = 1) => {
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    body.add(group);
    parts[name] = group;
    if (SHAPES[kind]) {
      const m = mesh(SHAPES[kind](), kind === "foot" ? materials.shoe : materials.body, group);
      if (kind === "chest") m.position.y = -BODY.chest;
    }
    for (const [part, muscle, c, r, twin] of MUSCLE_SHAPES) {
      if (part !== kind) continue;
      for (const s of twin ? [1, -1] : [1]) {
        const m = mesh(new THREE.SphereGeometry(1, 24, 18).scale(...r), materials.body, group);
        m.position.set(c[0] * s, c[1], c[2]);
        muscles.push({ m, muscle });
      }
    }
    if (kind === "foreArm") muscles.push({ m: mesh(lathe(FOREARM_MUSCLE), materials.body, group), muscle: "avantbras" });
    for (const [part, muscle, zone] of PLATES) {
      if (part !== kind) continue;
      for (const s of [1, -1]) {
        const m = mesh(plate(kind === "chest" ? CHEST : BELLY, kind === "chest" ? CHEST_SQUASH : BELLY_SQUASH, { ...zone, angle: zone.angle * s }), materials.body, group);
        if (kind === "chest") m.position.y = -BODY.chest;
        muscles.push({ m, muscle });
      }
    }
    return group;
  };
  for (const name of ["belly", "chest", "neck", "head"]) makePart(name, name);
  for (const i of [0, 1]) for (const kind of ["upperArm", "foreArm", "hand", "thigh", "shin", "foot"]) makePart(kind + i, kind);

  // Place une partie : son axe y suit `up`, son axe z suit `front`.
  const place = (group, at, up, front) => {
    const y = vec(up).normalize();
    const z = vec(across(front, up));
    const x = new THREE.Vector3().crossVectors(y, z);
    group.matrix.makeBasis(x, y, z).setPosition(at[0], at[1], at[2]);
    group.matrixWorldNeedsUpdate = true;
  };

  function poseBody(j) {
    place(parts.belly, j.pelvis.p, j.pelvis.up, j.pelvis.front);
    place(parts.chest, j.chest.p, j.chest.up, j.chest.front);
    place(parts.neck, j.chest.p, unit(sub(add(j.skull.p, j.skull.up, 0.06), j.chest.p)), j.chest.front);
    place(parts.head, add(add(j.skull.p, j.skull.up, 0.105), j.skull.front, 0.02), j.skull.up, j.skull.front);
    j.arms.forEach((arm, i) => {
      place(parts[`upperArm${i}`], arm.shoulder, sub(arm.elbow, arm.shoulder), arm.front);
      place(parts[`foreArm${i}`], arm.elbow, arm.fore, arm.front);
      place(parts[`hand${i}`], arm.hand, arm.palm, arm.front);
    });
    j.legs.forEach((leg, i) => {
      place(parts[`thigh${i}`], leg.hip, sub(leg.knee, leg.hip), leg.front);
      place(parts[`shin${i}`], leg.knee, sub(leg.ankle, leg.knee), leg.shinFront);
      const shin = unit(sub(leg.ankle, leg.knee));
      const sole = across(Math.abs(shin[0] * leg.foot[0] + shin[1] * leg.foot[1] + shin[2] * leg.foot[2]) > 0.98 ? leg.shinFront.map((v) => -v) : shin, leg.foot);
      place(parts[`foot${i}`], add(add(leg.ankle, leg.foot, 0.055), sole, BODY.sole - 0.026), sole.map((v) => -v), leg.foot);
    });
  }

  /* Matériel : créé à partir de la première image, puis déplacé. */
  const gear = new THREE.Group();
  scene.add(gear);
  let pieces = [];
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 24);

  function buildGear(list) {
    for (const piece of pieces) if (piece.geometry !== cylinder) piece.geometry.dispose();
    gear.clear();
    pieces = list.map((item) => {
      const geometry = item.rod ? cylinder : item.ball ? new THREE.SphereGeometry(item.r, 36, 26) : roundedBox(item.size);
      const m = mesh(geometry, materials[item.mat], gear);
      if (item.mat === "cable") m.castShadow = false;
      return m;
    });
  }
  const UP = new THREE.Vector3(0, 1, 0);
  function placeGear(list) {
    list.forEach((item, i) => {
      const m = pieces[i];
      if (item.rod) {
        const [a, b] = item.rod.map(vec);
        const axis = b.clone().sub(a);
        const size = axis.length() || 0.001;
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(UP, axis.divideScalar(size));
        m.scale.set(item.r, size, item.r);
      } else {
        m.position.copy(vec(item.box ?? item.ball));
        if (item.box) m.rotation.x = (-item.pitch * Math.PI) / 180;
      }
    });
  }

  /* État */
  let move = null;
  let seconds = 0;
  let playing = true;
  let turn = 0; // rotation ajoutée au doigt, en degrés
  let still = false; // pas de balancement de la vue
  let frame = { center: [0, 0.8, 0], radius: 1 };
  let last = 0;
  let request = 0;
  let visible = true;

  const phase = () => (move.walk ? (seconds / WALK_SECONDS) % 1 : progress(seconds, move.lower));

  // Cadre le mannequin et ses mains sur tout le geste.
  function fit() {
    const box3 = new THREE.Box3();
    for (let i = 0; i <= 8; i += 1) {
      const j = solve(move.pose(i / 8));
      const points = [j.pelvis.p, add(j.skull.p, j.skull.up, 0.22), ...j.arms.flatMap((a) => [a.hand, a.elbow]), ...j.legs.flatMap((l) => [l.knee, add(l.ankle, l.foot, 0.16)])];
      for (const p of points) box3.expandByPoint(vec(p));
    }
    box3.min.y = Math.min(box3.min.y, 0.02);
    const sphere = box3.getBoundingSphere(new THREE.Sphere());
    frame = { center: sphere.center.toArray(), radius: Math.max(sphere.radius * 1.04, 0.9) * (move.room ?? 1), size: box3.getSize(new THREE.Vector3()) };
    if (move.look) Object.assign(frame, { center: move.look.at, radius: move.look.radius });
    floor.scale.setScalar(frame.radius * 1.5);
    floor.position.set(frame.center[0], 0, frame.center[2]);
  }

  function draw() {
    if (!move) return;
    const t = phase();
    const j = solve(move.pose(t));
    poseBody(j);
    placeGear(move.gear(j, t));

    const reach = frame.radius * 1.5;
    const shift = move.ground ? move.ground(t) : 0;
    lines.forEach((line, i) => {
      const gap = 0.425;
      const z = (((i * gap + shift) % (9 * gap)) + 9 * gap) % (9 * gap) - 4.5 * gap;
      const half = Math.sqrt(Math.max(reach ** 2 - z ** 2, 0)) * 0.98;
      line.visible = half > 0.05;
      line.position.set(frame.center[0], 0.0005, frame.center[2] + z);
      line.scale.x = half * 2;
    });

    const sway = still || !playing ? 0 : Math.sin(seconds * 0.35) * 12;
    const yaw = ((move.yaw + turn + sway) * Math.PI) / 180;
    const pitch = 0.2;
    const fov = (camera.fov * Math.PI) / 360;
    const distance = (frame.radius * 1.0) / Math.sin(fov) / Math.min(1, camera.aspect);
    const [cx, cy, cz] = frame.center;
    camera.position.set(cx + Math.sin(yaw) * Math.cos(pitch) * distance, cy + Math.sin(pitch) * distance, cz + Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(cx, cy, cz);
    // La lumière suit la vue : le côté visible est toujours éclairé.
    sun.position.set(cx + Math.sin(yaw - 0.7) * 2.6, cy + 3.6, cz + Math.cos(yaw - 0.7) * 2.6);
    sun.target.position.set(cx, cy, cz);
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: w, clientHeight: height } = canvas;
    if (!w || !height) return false;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(height * ratio)) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, height, false);
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
    }
    return true;
  }

  // Une boucle tourne seulement quand l'image est à l'écran et que le geste n'est pas en pause.
  const running = () => playing && visible && move && canvas.isConnected && !document.hidden;
  function loop(now) {
    request = 0;
    if (!running()) return;
    if (now - last >= FRAME_MS - 4) {
      seconds += Math.min((now - last) / 1000, 0.1);
      last = now;
      if (resize()) draw();
    }
    request = requestAnimationFrame(loop);
  }
  function wake() {
    if (running() && !request) {
      last = performance.now();
      request = requestAnimationFrame(loop);
    }
  }
  const refresh = () => { if (move && resize()) draw(); };

  document.addEventListener("visibilitychange", wake);
  new ResizeObserver(refresh).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(canvas);

  const player = {
    show(id) {
      if (!MOVES[id]) return false;
      if (move !== MOVES[id]) {
        move = MOVES[id];
        seconds = 0;
        turn = 0;
        for (const { m, muscle } of muscles) m.material = move.main.includes(muscle) ? materials.main : move.also?.includes(muscle) ? materials.also : materials.body;
        buildGear(move.gear(solve(move.pose(0)), 0));
        fit();
      }
      visible = true;
      refresh();
      wake();
      return true;
    },
    // Tourne la vue de `degrees` degrés.
    rotate(degrees) { turn += degrees; if (!running()) refresh(); },
    seek(value) { seconds = value; refresh(); },
    get playing() { return playing; },
    set playing(value) { playing = value; refresh(); wake(); },
    set still(value) { still = value; },
    setDark(dark) {
      const colors = COLORS[dark ? "dark" : "light"];
      for (const [key, material] of Object.entries(materials)) material.color.setHex(colors[key]);
      sky.color.setHex(colors.sky);
      sky.groundColor.setHex(colors.ground);
      refresh();
    },
    repSeconds: REP_SECONDS,
  };
  player.setDark(false);
  return player;
}
