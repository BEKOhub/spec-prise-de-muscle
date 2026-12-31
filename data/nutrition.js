// Repas, aliments et compléments. Remplace la section 3 de la spec : 3 repas, puis un shake le soir.

export const BASE_KCAL = 2950; // calories pour lesquelles MENU est écrit ; les portions suivent celles du profil

// Un cran d'ajustement = 150 kcal = 40 g d'avoine (section 4.1).
export const KCAL_STEP = 150;
export const KCAL_LIMITS = { min: -150, max: 300 };
const STEP_OATS = 40;

/* ---------- Aliments ---------- */

export const GROUPS = {
  viande: "Protéines", feculent: "Féculents", legume: "Légumes", cereale: "Céréales",
  laitage: "Laitages", fruit: "Fruits", gras: "Bon gras", poudre: "Poudres",
};

// Valeurs moyennes pour 100 g ou 100 ml, ou pour 1 pièce ou 1 dose. Viandes et féculents : poids cru.
// of = ce qui suit la quantité (au pluriel si besoin). step = pas des boutons. cook = se cuisine.
const food = (group, name, of, unit, step, max, [kcal, prot, gluc, lip], extra = {}) => ({ group, name, of, unit, step, max, kcal, prot, gluc, lip, ...extra });
export const FOODS = {
  "poulet": food("viande", "Blanc de poulet", "de blanc de poulet", "g", 10, 500, [110, 23, 0, 1.8], { cook: true }),
  "dinde": food("viande", "Dinde", "d'escalope de dinde", "g", 10, 500, [108, 23.5, 0, 1.5], { cook: true }),
  "boeuf": food("viande", "Viande hachée 5 %", "de viande hachée 5 %", "g", 10, 500, [125, 21, 0, 5], { cook: true }),
  "poisson": food("viande", "Poisson blanc", "de poisson blanc", "g", 10, 500, [80, 18, 0, 0.9], { cook: true }),
  "thon": food("viande", "Thon en boîte", "de thon égoutté", "g", 10, 400, [112, 25, 0, 1]),
  "tofu": food("viande", "Tofu", "de tofu ferme", "g", 10, 500, [130, 14, 2, 8], { cook: true }),
  "oeufs": food("viande", "Œufs", ["œuf", "œufs"], "", 1, 8, [71, 6.3, 0.3, 4.9]),
  "riz": food("feculent", "Riz", "de riz cru", "g", 10, 300, [352, 7, 78, 0.8], { cook: true }),
  "pates": food("feculent", "Pâtes", "de pâtes crues", "g", 10, 300, [355, 12, 71, 1.5], { cook: true }),
  "semoule": food("feculent", "Semoule", "de semoule crue", "g", 10, 300, [355, 12, 71, 1.2], { cook: true }),
  "pommes-de-terre": food("feculent", "Pommes de terre", "de pommes de terre", "g", 50, 1000, [80, 2, 17, 0.1], { cook: true }),
  "patates-douces": food("feculent", "Patate douce", "de patate douce", "g", 50, 1000, [86, 1.6, 18, 0.1], { cook: true }),
  "pain": food("feculent", "Pain complet", "de pain complet", "g", 10, 300, [245, 9, 43, 2]),
  "legumes": food("legume", "Légumes", "de légumes", "g", 50, 600, [30, 1.8, 4, 0.3], { cook: true, fixed: true }),
  "salade": food("legume", "Salade", "de salade", "g", 25, 300, [15, 1.3, 1.5, 0.2], { fixed: true }),
  "cornflakes": food("cereale", "Cornflakes", "de cornflakes", "g", 10, 200, [375, 7, 84, 0.9]),
  "cereales-proteinees": food("cereale", "Céréales protéinées", "de céréales protéinées", "g", 10, 200, [375, 20, 62, 5]),
  "avoine": food("cereale", "Flocons d'avoine", "de flocons d'avoine", "g", 10, 300, [375, 13.5, 60, 7]),
  "lait": food("laitage", "Lait demi-écrémé", "de lait demi-écrémé", "ml", 50, 1000, [46, 3.3, 4.8, 1.5]),
  "boisson-soja": food("laitage", "Boisson au soja", "de boisson au soja", "ml", 50, 1000, [38, 3.3, 1.5, 1.8]),
  "fromage-blanc": food("laitage", "Fromage blanc", "de fromage blanc", "g", 50, 600, [75, 7.3, 3.9, 3]),
  "skyr": food("laitage", "Skyr", "de skyr", "g", 50, 600, [62, 10.5, 4, 0.2]),
  "bananes": food("fruit", "Bananes", ["banane", "bananes"], "", 1, 5, [107, 1.3, 24, 0.3]),
  "pommes": food("fruit", "Pommes", ["pomme", "pommes"], "", 1, 5, [80, 0.4, 18, 0.3]),
  "raisins-secs": food("fruit", "Raisins secs (zbib)", "de raisins secs", "g", 10, 150, [305, 3, 70, 0.6]),
  "dattes": food("fruit", "Dattes", "de dattes", "g", 10, 200, [285, 2.5, 66, 0.3]),
  "fraises": food("fruit", "Fraises ou fruits rouges", "de fruits rouges", "g", 50, 500, [35, 0.7, 6, 0.3]),
  "huile": food("gras", "Huile d'olive", "d'huile d'olive", "g", 5, 60, [900, 0, 0, 100]),
  "beurre-cacahuete": food("gras", "Beurre de cacahuète", "de beurre de cacahuète", "g", 5, 100, [610, 25, 14, 50]),
  "amandes": food("gras", "Amandes", "d'amandes", "g", 5, 100, [610, 21, 9, 52]),
  "whey": food("poudre", "Whey", ["dose de whey (30 g)", "doses de whey (30 g)"], "", 0.5, 4, [115, 23, 2.5, 1.5]),
  "clear-whey": food("poudre", "Clear whey", ["dose de clear whey (25 g)", "doses de clear whey (25 g)"], "", 0.5, 4, [90, 21, 1, 0.2]),
};

/* ---------- Menu conseillé ---------- */

export const MEALS = [
  { id: "matin", name: "Petit-déjeuner", note: "" },
  { id: "midi", name: "Déjeuner", note: "Première boîte, avec la salade fraîche" },
  { id: "collation", name: "Deuxième repas", note: "Même plat, deuxième boîte. L'idéal : 2 h avant la séance, ou juste après" },
  { id: "soir", name: "Shake du soir", note: "Pas de repas le soir. Mixe tout, puis bois-le 1 h avant de dormir, ou après une séance du soir" },
];
export const MEAL_IDS = MEALS.map((meal) => meal.id);

const list = (text) => text.trim().split(/\s+/).map((item) => { const [id, qty] = item.split(":"); return { food: id, qty: Number(qty) }; });

// Sans menu à part, le deuxième repas copie toujours le déjeuner : on ne cuisine qu'une fois.
const MENU = {
  matin: list("oeufs:3 cornflakes:50 lait:150 fromage-blanc:100 bananes:1 raisins-secs:20"),
  midi: list("poulet:150 riz:100 legumes:200 salade:50 huile:15"),
  soir: list("lait:400 whey:1 avoine:70 bananes:1 beurre-cacahuete:20"),
};

/* ---------- Calculs ---------- */

const MACROS = ["kcal", "prot", "gluc", "lip"];
const toStep = (qty, step) => Math.max(Math.round(qty / step), 1) * step;

// kcal arrondies à 10, grammes à 1 : plus de précision n'aurait pas de sens.
export function macrosOf(items) {
  const total = Object.fromEntries(MACROS.map((key) => [key, 0]));
  for (const { food: id, qty } of items) {
    const { unit, ...values } = FOODS[id];
    for (const key of MACROS) total[key] += values[key] * (unit ? qty / 100 : qty);
  }
  return Object.fromEntries(MACROS.map((key) => [key, key === "kcal" ? Math.round(total.kcal / 10) * 10 : Math.round(total[key])]));
}

// L'ajustement du bilan de poids se fait sur l'avoine du shake.
function withOats(items, adjustment) {
  const extra = Math.round(adjustment / KCAL_STEP) * STEP_OATS;
  if (!extra) return items;
  const all = items.some((item) => item.food === "avoine") ? items : [...items, { food: "avoine", qty: 0 }];
  return all.map((item) => (item.food === "avoine" ? { ...item, qty: item.qty + extra } : item)).filter((item) => item.qty > 0);
}

// Portions du menu conseillé. Le riz des deux boîtes rattrape les arrondis (un œuf ou une banane ne se coupe pas).
function advisedMenu(kcal) {
  const portion = (items) => items.map((item) => (FOODS[item.food].fixed ? item
    : { food: item.food, qty: toStep((item.qty * kcal) / BASE_KCAL, FOODS[item.food].step) }));
  const [matin, midi, soir] = [MENU.matin, MENU.midi, MENU.soir].map(portion);
  const gap = kcal - macrosOf(matin).kcal - 2 * macrosOf(midi).kcal - macrosOf(soir).kcal;
  const extra = Math.round(gap / 2 / FOODS.riz.kcal * 10) * 10;
  return { matin, soir, midi: midi.map((item) => (item.food === "riz" ? { ...item, qty: Math.max(item.qty + extra, 10) } : item)) };
}

/**
 * Les 4 repas du jour, avec quantités et macros.
 * @param kcal calories visées, sans l'ajustement : les portions conseillées suivent
 * @param custom repas modifiés par la personne : { matin: [{ food, qty }], … }, ou null
 */
export function menuFor({ kcal = BASE_KCAL, custom = null, adjustment = 0 } = {}) {
  const { matin, midi, soir } = { ...advisedMenu(kcal), ...custom };
  const lists = { matin, midi, collation: custom?.collation ?? midi, soir: withOats(soir, adjustment) };
  return MEALS.map((meal) => ({ ...meal, items: lists[meal.id], ...macrosOf(lists[meal.id]) }));
}

export function totalsOf(menu, checked = null) {
  const total = Object.fromEntries(MACROS.map((key) => [key, 0]));
  for (const meal of menu) if (!checked || checked[meal.id]) for (const key of MACROS) total[key] += meal[key];
  return total;
}

function sumFoods(items) {
  const total = new Map();
  for (const { food: id, qty } of items) total.set(id, (total.get(id) ?? 0) + qty);
  return Object.keys(FOODS).filter((id) => total.has(id)).map((id) => ({ food: id, qty: total.get(id) }));
}

// Quantités pour 7 jours.
export const shoppingFor = (menu) => sumFoods(menu.flatMap((meal) => meal.items)).map((item) => ({ ...item, qty: item.qty * 7 }));

// Ce qui se cuisine en une fois pour le déjeuner et le deuxième repas ; vide si les deux plats sont différents.
export function cookingFor(menu) {
  const [midi, second] = ["midi", "collation"].map((id) => menu.find((meal) => meal.id === id).items);
  if (JSON.stringify(midi) !== JSON.stringify(second)) return [];
  return sumFoods([...midi, ...second].filter((item) => FOODS[item.food].cook));
}

// Même apport avec un autre aliment du groupe : autant de protéines pour les viandes et les poudres, sinon autant de calories.
export function equivalent({ food: id, qty }, otherId) {
  const [from, to] = [FOODS[id], FOODS[otherId]];
  const key = ["viande", "poudre"].includes(from.group) ? "prot" : "kcal";
  const amount = (from[key] * (from.unit ? qty / 100 : qty)) / to[key];
  return { food: otherId, qty: Math.min(toStep(to.unit ? amount * 100 : amount, to.step), to.max) };
}

export const alternativesTo = (id) => Object.keys(FOODS).filter((other) => other !== id && FOODS[other].group === FOODS[id].group);

/* ---------- Compléments ---------- */

// moment : le repas avec lequel le prendre. La whey est un aliment du shake : elle est dans le menu.
export const SUPPLEMENTS = [
  { id: "vitamine-d", name: "Vitamine D", moment: "matin", dose: "La dose de l'étiquette, souvent 25 µg (1 000 UI)", why: "Avec les œufs : elle passe mieux avec un peu de gras." },
  { id: "multivitamines", name: "Multivitamines", moment: "matin", dose: "La dose de l'étiquette, pas plus", why: "Pas à jeun : c'est plus facile pour l'estomac." },
  { id: "omega-3", name: "Oméga 3", moment: "matin", dose: "250 à 500 mg d'EPA + DHA, écrit sur l'étiquette", why: "Pendant le repas, pas à jeun." },
  { id: "zinc", name: "Zinc", moment: "midi", dose: "10 mg environ, seulement si tes multivitamines n'en ont pas déjà", why: "Le midi, loin de l'avoine et du lait du shake, qui peuvent gêner son absorption." },
  { id: "creatine", name: "Créatine", moment: "soir", dose: "3 à 5 g de créatine pure, tous les jours, repos compris", why: "L'heure ne change rien : le shake sert à ne pas l'oublier." },
];
export const SUPPLEMENT_IDS = SUPPLEMENTS.map((item) => item.id);

export const SUPPLEMENT_NOTES = [
  "Additionne les étiquettes : les multivitamines contiennent souvent déjà du zinc et de la vitamine D. Limites par jour pour un adulte, tout compris : 25 mg de zinc et 100 µg (4 000 UI) de vitamine D.",
  "Un traitement en cours (anticoagulant, thyroïde, antibiotique…) ou une maladie : demande d'abord à ton pharmacien ou à ton médecin.",
  "Vitamines, zinc et oméga 3 évitent un manque. Ce sont les séances, les repas et le sommeil qui construisent le muscle.",
  "La whey : 1 dose dans le shake suffit. C'est le total de protéines de la journée qui compte, bien plus que l'heure. Une 2e dose sert seulement à remplacer un repas sauté.",
  "Créatine : regarde la quantité de créatine pure, pas le poids de la dose. Pas de phase de charge.",
];

export const NOTES = {
  raw: "Viandes et féculents pesés crus. Valeurs moyennes, arrondies : regarde aussi tes étiquettes.",
  restDays: "Même menu les jours de repos : c'est plus simple, et le muscle se construit aussi ces jours-là.",
  boxes: "Partage en 2 boîtes. Mets la deuxième au frigo dès qu'elle ne fume plus, et mange-la dans les 24 h, bien réchauffée. Huile et salade au dernier moment.",
  freeze: "Congèle la viande qui ne sera pas mangée dans les 2 jours, ou avant la date limite.",
  sleep: "7 à 9 heures par nuit. Aussi important que les repas et les séances.",
  allergy: "Allergie ou aliment que tu ne manges pas : touche Modifier sur le repas et choisis autre chose.",
};
