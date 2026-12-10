import { randomUUID } from 'node:crypto';
import { read } from './messaging.js';

// Délai maximal d'attente d'une réponse, en millisecondes
const TIMEOUT_MS = 3000;

// Erreur levée quand le service de tarification ne répond pas à temps
export class PricingTimeoutError extends Error {}

// Demandes en attente de réponse : correlationId -> { resolve, timer }
const pending = new Map();

// Canal et queue de réponse du service colis, connus après startPricingClient()
let channel;
let replyQueue;

// Prépare le demandeur au démarrage du service colis
export async function startPricingClient(openChannel) {
  channel = openChannel;

  // Étape 1 : queue de réponse propre à ce processus (nom choisi par RabbitMQ), rangée dans replyQueue

  // Étape 3 : chaque réponse est remise à la demande qui porte le même correlationId
}

// Étape 1 : demande un prix par message ; la promesse rend la réponse, ou échoue après TIMEOUT_MS
export function requestPrice(request) {
  return new Promise((resolve, reject) => {
  });
}
