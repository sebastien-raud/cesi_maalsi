// Colis : { id, merchant, recipient, address: { street, postalCode, city }, status, updatedAt }
// Depuis la v2, un colis peut porter aussi deliveryOption : 'RESCHEDULED' ou 'RELAY_POINT'
// Depuis le TP 6, un colis géocodé porte location : { latitude, longitude }

// Statuts d'un colis ; ADDRESS_PENDING : adresse en attente de géocodage (TP 6)
export const PARCEL_STATUSES = ['ADDRESS_PENDING', 'READY', 'IN_TRANSIT', 'DELIVERED'];

// Transitions autorisées par PATCH : un colis livré ne repart pas ; seul le géocodage fait sortir de ADDRESS_PENDING
const TRANSITIONS = {
  ADDRESS_PENDING: [],
  READY: ['IN_TRANSIT'],
  IN_TRANSIT: ['DELIVERED'],
  DELIVERED: [],
};

// Indique si un colis peut passer du statut from au statut to
export function canTransition(from, to) {
  return TRANSITIONS[from].includes(to);
}
