import { randomUUID } from 'node:crypto';
import { channel } from './messaging.js';

// Exchange des événements de colis (déclaré dans topology.js) et clé de routage d'une livraison
export const EXCHANGE = 'parcel.events';
export const DELIVERED = 'parcel.delivered';

// Étape 1 : publie l'événement « colis livré » ; appelée partout où un colis passe en DELIVERED
// Le producteur ne sait pas qui écoute : il publie sur l'exchange, pas dans une queue
export function publishDelivered(parcel) {
  const event = {
    eventId: randomUUID(),
    type: DELIVERED,
    parcelId: parcel.id,
    merchant: parcel.merchant,
    recipient: parcel.recipient,
    deliveredAt: parcel.updatedAt,
  };
  channel.publish(EXCHANGE, DELIVERED, Buffer.from(JSON.stringify(event)), { persistent: true });
}
