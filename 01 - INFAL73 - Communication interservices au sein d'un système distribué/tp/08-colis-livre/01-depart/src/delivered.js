import { randomUUID } from 'node:crypto';
import { channel } from './messaging.js';

// Exchange des événements de colis (déclaré dans topology.js) et clé de routage d'une livraison
export const EXCHANGE = 'parcel.events';
export const DELIVERED = 'parcel.delivered';

// Étape 1 : publie l'événement « colis livré » ; appelée partout où un colis passe en DELIVERED
// Événement : { eventId (randomUUID), type, parcelId, merchant, recipient, deliveredAt (updatedAt) },
// publié sur l'exchange EXCHANGE avec la clé DELIVERED, persistant
export function publishDelivered(parcel) {
}
