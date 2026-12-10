import { subscribe } from '../subscribe.js';

// Points gagnés à chaque livraison
const POINTS_PER_DELIVERY = 10;

// Solde de points de chaque destinataire (en mémoire)
const points = new Map();

// Étape 3 : programme de fidélité, ajouté sans toucher au service colis ; sa queue est durable
await subscribe('loyalty', (event) => {
  const total = (points.get(event.recipient) ?? 0) + POINTS_PER_DELIVERY;
  points.set(event.recipient, total);
  console.log(`⭐ ${event.recipient} : +${POINTS_PER_DELIVERY} points, ${total} au total`);
});
