// Grille tarifaire de Colibri : la règle de calcul, sans rien savoir des messages

// Prix de base d'une livraison dans Lyon, en euros
const BASE = 4.9;

// Supplément par kilo au-delà de 2 kg
const PER_KG = 0.8;

// Supplément hors des neuf arrondissements de Lyon (69001 à 69009)
const OUTSIDE_LYON = 2;

// Coefficient de la livraison express
const EXPRESS = 1.5;

// Erreur métier : Colibri ne livre pas cette adresse
export class OutOfZoneError extends Error {}

// Prix d'une livraison, arrondi au centime ; lève OutOfZoneError hors de la métropole (69...)
export function computePrice({ postalCode, weightKg, express }) {
  if (!postalCode.startsWith('69')) {
    throw new OutOfZoneError(`Pas de livraison hors de la métropole de Lyon (${postalCode})`);
  }
  let price = BASE + PER_KG * Math.max(0, weightKg - 2);
  if (!/^6900[1-9]$/.test(postalCode)) {
    price += OUTSIDE_LYON;
  }
  if (express) {
    price *= EXPRESS;
  }
  return Math.round(price * 100) / 100;
}
