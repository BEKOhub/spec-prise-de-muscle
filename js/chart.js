// Courbe du poids en SVG : pesées du jour, moyenne par semaine, zone cible.

import { WEEK_COUNT } from "../data/program.js";
import { addDays, daysBetween, endDate, parseKey, weekAverage, weekWeights } from "./rules.js";

export function svg(tag, attributes = {}, ...children) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

export const fr = (number, digits = 1, min = 0) =>
  number.toLocaleString("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: min });

const DAYS = WEEK_COUNT * 7;
const HEIGHT = 232;
const PAD = { top: 14, right: 10, bottom: 26, left: 30 };

/**
 * @param width largeur réelle en pixels, pour garder un texte lisible sur tous les écrans
 * @param onRead appelé avec { date, kg, week, average } quand on touche la courbe
 */
export function weightChart({ startDate, days, startWeight, gain, currentWeek, width, onRead }) {
  const points = [];
  const averages = [];
  for (let week = 1; week <= WEEK_COUNT; week += 1) {
    for (const { date, kg } of weekWeights(days, startDate, week)) points.push({ x: daysBetween(startDate, date), date, kg, week });
    const kg = weekAverage(days, startDate, week);
    if (kg !== null) averages.push({ x: (week - 1) * 7 + 3, kg, week });
  }

  const values = [startWeight, startWeight + gain.max, ...points.map((p) => p.kg)];
  const low = Math.floor(Math.min(...values) - 0.4);
  const high = Math.ceil(Math.max(...values) + 0.3);
  const right = width - PAD.right;
  const bottom = HEIGHT - PAD.bottom;
  const x = (day) => PAD.left + ((day + 0.5) / DAYS) * (right - PAD.left);
  const y = (kg) => bottom - ((kg - low) / (high - low)) * (bottom - PAD.top);

  const root = svg("svg", {
    viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT, class: "courbe", tabindex: 0, role: "img",
    "aria-label": `Courbe du poids sur ${WEEK_COUNT} semaines. Les chiffres sont dans le tableau sous la courbe.`,
  });

  const step = Math.max(1, Math.ceil((high - low) / 6));
  for (let kg = low; kg <= high; kg += step) {
    root.append(
      svg("line", { class: "grille", x1: PAD.left, x2: right, y1: y(kg), y2: y(kg) }),
      svg("text", { class: "axe", x: PAD.left - 6, y: y(kg) + 4, "text-anchor": "end" }, String(kg)),
    );
  }
  for (let week = 1; week <= WEEK_COUNT; week += 1) {
    root.append(svg("text", {
      class: week === currentWeek ? "axe axe-actuel" : "axe", x: x((week - 1) * 7 + 3), y: HEIGHT - 6, "text-anchor": "middle",
    }, `S${week}`));
  }

  // Zone cible : du poids de départ jusqu'à la fourchette visée le dernier jour.
  const [x0, x1] = [x(0), x(DAYS - 1)];
  root.append(svg("polygon", {
    class: "zone",
    points: `${x0},${y(startWeight)} ${x1},${y(startWeight + gain.max)} ${x1},${y(startWeight + gain.min)}`,
  }));

  if (averages.length > 1) {
    root.append(svg("polyline", { class: "moyenne", points: averages.map((a) => `${x(a.x)},${y(a.kg)}`).join(" ") }));
  }
  for (const p of points) root.append(svg("circle", { class: "pesee", cx: x(p.x), cy: y(p.kg), r: 3.5 }));
  for (const a of averages) root.append(svg("circle", { class: "moyenne-point", cx: x(a.x), cy: y(a.kg), r: 5.5 }));

  const last = averages.at(-1);
  if (last) {
    root.append(svg("text", {
      class: "etiquette", x: x(last.x), y: Math.max(y(last.kg) - 12, 12), "text-anchor": "middle",
    }, `${fr(last.kg, 1, 1)} kg`));
  }

  if (points.length) {
    const cursor = svg("line", { class: "curseur", y1: PAD.top, y2: bottom, visibility: "hidden" });
    root.append(cursor);
    let index = -1;
    const show = (next) => {
      index = Math.min(Math.max(next, 0), points.length - 1);
      const p = points[index];
      cursor.setAttribute("x1", x(p.x));
      cursor.setAttribute("x2", x(p.x));
      cursor.setAttribute("visibility", "visible");
      onRead({ date: p.date, kg: p.kg, week: p.week, average: averages.find((a) => a.week === p.week).kg });
    };
    const nearest = (event) => {
      const box = root.getBoundingClientRect();
      const px = ((event.clientX - box.left) / box.width) * width;
      let best = 0;
      points.forEach((p, i) => { if (Math.abs(x(p.x) - px) < Math.abs(x(points[best].x) - px)) best = i; });
      show(best);
    };
    root.addEventListener("pointerdown", nearest);
    root.addEventListener("pointermove", nearest);
    root.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      show(index < 0 ? points.length - 1 : index + (event.key === "ArrowRight" ? 1 : -1));
    });
  }
  return root;
}

const frenchDate = (key, options) => parseKey(key).toLocaleDateString("fr-FR", options).replace(/(?<!\d)1 /, "1er ");
export const longDate = (key) => frenchDate(key, { weekday: "long", day: "numeric", month: "long" });
export const shortDate = (key) => frenchDate(key, { day: "numeric", month: "short" });
export const weekLabel = (startDate, week) => {
  const first = addDays(startDate, (week - 1) * 7);
  const last = week === WEEK_COUNT ? endDate(startDate) : addDays(first, 6);
  return `${shortDate(first)} au ${shortDate(last)}`;
};
