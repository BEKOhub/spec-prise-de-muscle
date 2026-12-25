// Section 3 de la spec : nutrition.

export const TARGETS = {
  kcal: { value: 2850, min: 2700, max: 3000 },
  prot: { value: 160, min: 130, max: 170 },
  gluc: { value: 355, min: 320, max: 390 },
  lip: { value: 72, min: 60, max: 90 },
  water: { value: 2.5, min: 2, max: 3 },
};

// Un cran d'ajustement = 150 kcal = 40 g d'avoine (section 4.1).
// La spec ne donne que les kcal ; les macros sont celles de 40 g de flocons d'avoine.
export const KCAL_STEP = 150;
export const STEP = { oats: 40, prot: 5, gluc: 24, lip: 3 };
export const KCAL_LIMITS = { min: -150, max: 300 };

export const MEALS = [
  {
    id: "matin", name: "Matin", note: "Shake",
    items: [
      { qty: 400, unit: "ml", name: "de lait demi-écrémé" },
      { qty: 1, unit: "", name: "banane (120 g)" },
      { qty: 80, unit: "g", name: "de flocons d'avoine", oats: true },
      { qty: 100, unit: "g", name: "de fraises" },
    ],
    kcal: 621, prot: 26, gluc: 96, lip: 12,
  },
  {
    id: "midi", name: "Midi", note: "",
    items: [
      { qty: 160, unit: "g", name: "de poulet" },
      { qty: 450, unit: "g", name: "de pommes de terre" },
      { qty: 150, unit: "g", name: "de légumes" },
      { qty: 15, unit: "g", name: "d'huile d'olive" },
    ],
    kcal: 716, prot: 49, gluc: 83, lip: 18,
  },
  {
    id: "collation", name: "Collation", note: "Autour du sport",
    items: [
      { qty: 1, unit: "", name: "banane" },
      { qty: 50, unit: "g", name: "de dattes" },
      { qty: 1, unit: "", name: "dose de clear whey (25 g)" },
    ],
    kcal: 337, prot: 22, gluc: 59, lip: 1,
  },
  {
    id: "soir", name: "Soir", note: "",
    items: [
      { qty: 150, unit: "g", name: "de viande hachée 5 %" },
      { qty: 400, unit: "g", name: "de patate douce" },
      { qty: 150, unit: "g", name: "de légumes" },
      { qty: 10, unit: "g", name: "d'huile d'olive" },
    ],
    kcal: 673, prot: 41, gluc: 78, lip: 18,
  },
  {
    id: "nuit", name: "Avant de dormir", note: "",
    items: [
      { qty: 250, unit: "g", name: "de fromage blanc" },
      { qty: 100, unit: "g", name: "de fraises" },
      { qty: 30, unit: "g", name: "de dattes" },
      { qty: 30, unit: "g", name: "d'amandes" },
    ],
    kcal: 493, prot: 26, gluc: 39, lip: 23,
  },
];

export const MEAL_IDS = MEALS.map((meal) => meal.id);

export const SWAPS = [
  { from: "160 g de poulet", to: "150 g de viande hachée 5 %, 180 g de poisson blanc ou 1,5 boîte de thon" },
  { from: "450 g de pommes de terre", to: "400 g de patate douce, ou 100 g de riz ou pâtes crus" },
  { from: "Fraises", to: "Fruits rouges surgelés, pomme ou orange" },
  { from: "Clear whey", to: "La poudre du jus protéiné, dose qui apporte 20 à 25 g de protéines" },
  { from: "Amandes", to: "30 g de noix ou de beurre de cacahuète" },
];

export const SUPPLEMENTS = [
  { name: "Créatine", dose: "3 à 5 g de créatine pure par jour, repos compris", when: "N'importe quand, tous les jours" },
  { name: "Clear whey ou jus protéiné", dose: "1 dose par jour", when: "Autour du sport" },
];

export const SUPPLEMENT_NOTES = [
  "Lis l'étiquette de la clear creatine : le poids de la dose comprend souvent des arômes. C'est la quantité de créatine qui compte.",
  "Vérifie si le jus protéiné contient déjà de la créatine, pour ne pas la compter deux fois.",
  "La clear whey et le jus font le même travail. Une 2e dose sert seulement à remplacer un repas pauvre en protéines.",
  "Pas de phase de charge.",
];

export const NOTES = {
  raw: "Viandes et pommes de terre pesées crues. Valeurs arrondies.",
  restDays: "Même menu les jours de repos : c'est plus simple, et le muscle se construit aussi ces jours-là.",
  freeze: "Congèle la viande qui ne sera pas mangée dans les 2 jours, ou avant la date limite.",
  sleep: "7 à 9 heures par nuit. Aussi important que les repas et les séances.",
};

// Quantités pour 7 jours. unit "g" passe en kg à partir de 1 000 g.
export const SHOPPING = [
  { id: "poulet", name: "Poulet", qty: 1100, unit: "g" },
  { id: "viande-hachee", name: "Viande hachée 5 %", qty: 1050, unit: "g" },
  { id: "pommes-de-terre", name: "Pommes de terre", qty: 3200, unit: "g" },
  { id: "patates-douces", name: "Patates douces", qty: 2800, unit: "g" },
  { id: "lait", name: "Lait demi-écrémé", qty: 2.8, unit: "L" },
  { id: "fromage-blanc", name: "Fromage blanc", qty: 1750, unit: "g" },
  { id: "bananes", name: "Bananes", qty: 14, unit: "" },
  { id: "dattes", name: "Dattes", qty: 560, unit: "g" },
  { id: "fraises", name: "Fraises surgelées", qty: 1400, unit: "g" },
  { id: "avoine", name: "Flocons d'avoine", qty: 560, unit: "g", oats: true },
  { id: "amandes", name: "Amandes", qty: 210, unit: "g" },
  { id: "legumes", name: "Légumes frais ou surgelés", qty: 2100, unit: "g" },
  { id: "huile", name: "Huile d'olive", qty: 175, unit: "g" },
];

const steps = (kcalAdjustment) => Math.round(kcalAdjustment / KCAL_STEP);

// Le menu du jour, avec l'avoine du matin corrigée selon l'ajustement validé.
export function mealsFor(kcalAdjustment = 0) {
  const n = steps(kcalAdjustment);
  return MEALS.map((meal) => {
    if (!meal.items.some((item) => item.oats)) return meal;
    return {
      ...meal,
      items: meal.items.map((item) => (item.oats ? { ...item, qty: item.qty + n * STEP.oats } : item)),
      kcal: meal.kcal + n * KCAL_STEP,
      prot: meal.prot + n * STEP.prot,
      gluc: meal.gluc + n * STEP.gluc,
      lip: meal.lip + n * STEP.lip,
    };
  });
}

export function shoppingFor(kcalAdjustment = 0) {
  const n = steps(kcalAdjustment);
  return SHOPPING.map((item) => (item.oats ? { ...item, qty: item.qty + n * STEP.oats * 7 } : item));
}

export function mealTotals(kcalAdjustment = 0, checked = null) {
  const total = { kcal: 0, prot: 0, gluc: 0, lip: 0 };
  for (const meal of mealsFor(kcalAdjustment)) {
    if (checked && !checked[meal.id]) continue;
    for (const key of Object.keys(total)) total[key] += meal[key];
  }
  return total;
}
