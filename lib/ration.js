// Calcul de ration journalière d'un chien adulte — même formule que le
// calculateur du site (canymo-website/lib/ration.js). Modifier les deux ensemble.
//
//   RER = 70 × poids^0,75 (kcal/jour)
//   Entretien      = RER × facteur (stérilisation, activité)
//   Perte de poids = 1,0 × RER calculé sur le POIDS IDÉAL
//   Prise de poids = entretien calculé sur le POIDS IDÉAL
//   Grammes        = kcal / (kcal pour 100 g) × 100

export const ACTIVITY_LEVELS = {
  faible: { neutered: 1.4, intact: 1.6 },
  normale: { neutered: 1.6, intact: 1.8 },
  elevee: { neutered: 2.0, intact: 2.0 },
}

export const DEFAULT_KCAL_PER_100G = 360
export const TREATS_SHARE = 0.1

export function rer(weightKg) {
  return 70 * Math.pow(weightKg, 0.75)
}

const roundTo = (v, step) => Math.round(v / step) * step

export function computeRation({ goal, weight, idealWeight, neutered, activity, kcalPer100g, treats = true, meals = 2 }) {
  const w = Number(weight)
  const ideal = Number(idealWeight) || w
  const kcal100 = Number(kcalPer100g) || DEFAULT_KCAL_PER_100G
  if (!(w > 0)) return null
  const level = ACTIVITY_LEVELS[activity] || ACTIVITY_LEVELS.normale
  const factor = neutered ? level.neutered : level.intact

  let kcal
  if (goal === 'perdre') kcal = rer(ideal)
  else if (goal === 'prendre') kcal = rer(ideal) * factor
  else kcal = rer(w) * factor

  const treatsKcal = treats ? kcal * TREATS_SHARE : 0
  const grams = ((kcal - treatsKcal) / kcal100) * 100
  return {
    goal,
    kcal: roundTo(kcal, 10),
    treatsKcal: roundTo(treatsKcal, 5),
    grams: roundTo(grams, 5),
    gramsPerMeal: roundTo(grams / meals, 5),
    meals,
    kcalPer100g: kcal100,
  }
}

// ─── Adaptation au profil de l'app ──────────────────────────────────────────

const ACTIVITY_FROM_APP = { 'Sédentaire': 'faible', 'Modéré': 'normale', 'Actif': 'elevee' }

export function goalFromProfile(profile) {
  const goals = profile?.goals || []
  if (goals.includes('Perte de poids')) return 'perdre'
  if (goals.includes('Prise de poids')) return 'prendre'
  return 'maintenir'
}

// "07/12/2026" (date fr-FR) ou ISO → Date
export function parseEntryDate(s) {
  if (!s) return null
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s))
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]))
  const d = new Date(s)
  return isNaN(d) ? null : d
}

// Variation hebdomadaire du poids (en % du poids de départ, positif = perte)
// sur les pesées des 5 dernières semaines, si au moins 10 jours les séparent.
export function weeklyLossPct(weights) {
  const pts = (weights || [])
    .map((e) => ({ d: parseEntryDate(e.date), w: Number(e.weight) }))
    .filter((p) => p.d && p.w > 0)
    .sort((a, b) => a.d - b.d)
  if (pts.length < 2) return null
  const last = pts[pts.length - 1]
  const windowStart = new Date(last.d.getTime() - 35 * 86400000)
  const first = pts.find((p) => p.d >= windowStart) || pts[0]
  const days = (last.d - first.d) / 86400000
  if (days < 10) return null
  return ((first.w - last.w) / first.w) * 100 / (days / 7)
}

/**
 * Ration du chien à partir de son profil et de ses pesées, avec le réajustement
 * automatique : pendant une perte de poids, -10 % si le chien perd moins de 1 %
 * par semaine, +10 % s'il perd plus de 2 % par semaine.
 */
export function rationForProfile(profile, weights = [], idealFallback) {
  if (!profile) return null
  const latest = weights.length ? Number(weights[weights.length - 1].weight) : Number(profile.weight)
  const ideal = Number(profile.idealWeight) || Number(idealFallback) || latest
  let goal = goalFromProfile(profile)
  if (goal === 'perdre' && ideal >= latest) goal = 'maintenir'
  if (goal === 'prendre' && ideal <= latest) goal = 'maintenir'

  const base = computeRation({
    goal,
    weight: latest,
    idealWeight: goal === 'maintenir' ? latest : ideal,
    neutered: profile.neutered !== false,
    activity: ACTIVITY_FROM_APP[profile.activity] || 'normale',
    kcalPer100g: profile.kcal,
  })
  if (!base) return null

  let adjustment = 0
  let adjustmentNote = null
  const trend = goal === 'perdre' ? weeklyLossPct(weights) : null
  if (trend !== null) {
    if (trend < 1) {
      adjustment = -10
      adjustmentNote = `Perte de ${trend.toFixed(1).replace('.', ',')} % par semaine, sous l'objectif de 1 % : ration baissée de 10 %.`
    } else if (trend > 2) {
      adjustment = 10
      adjustmentNote = `Perte de ${trend.toFixed(1).replace('.', ',')} % par semaine, trop rapide : ration remontée de 10 %.`
    } else {
      adjustmentNote = `Perte de ${trend.toFixed(1).replace('.', ',')} % par semaine : c'est le bon rythme, ration inchangée.`
    }
  }
  const k = 1 + adjustment / 100
  return {
    ...base,
    kcal: roundTo(base.kcal * k, 10),
    grams: roundTo(base.grams * k, 5),
    gramsPerMeal: roundTo(base.gramsPerMeal * k, 5),
    idealWeight: ideal,
    latestWeight: latest,
    adjustment,
    adjustmentNote,
    kcalKnown: Boolean(Number(profile.kcal)),
  }
}
