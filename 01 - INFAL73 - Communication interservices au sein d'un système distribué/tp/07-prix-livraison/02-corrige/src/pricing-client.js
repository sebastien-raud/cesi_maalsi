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

  // Étape 1 : queue de réponse propre à ce processus ; nom choisi par RabbitMQ, supprimée à la déconnexion
  const { queue } = await channel.assertQueue('', { exclusive: true });
  replyQueue = queue;

  // Étape 3 : chaque réponse est remise à la demande qui porte le même correlationId
  await channel.consume(replyQueue, (message) => {
    const waiting = pending.get(message.properties.correlationId);
    if (!waiting) {
      // Réponse arrivée après le délai : la demande a déjà échoué, la réponse est ignorée
      console.log(`Réponse tardive ignorée : ${message.properties.correlationId}`);
      return;
    }
    pending.delete(message.properties.correlationId);
    clearTimeout(waiting.timer);
    waiting.resolve(read(message));
  }, { noAck: true });
}

// Étape 1 : demande un prix par message ; la promesse rend la réponse, ou échoue après TIMEOUT_MS
export function requestPrice(request) {
  return new Promise((resolve, reject) => {
    const correlationId = randomUUID();

    // Sans réponse à temps : la demande est oubliée et la promesse échoue
    const timer = setTimeout(() => {
      pending.delete(correlationId);
      reject(new PricingTimeoutError(`Pas de réponse en ${TIMEOUT_MS} ms`));
    }, TIMEOUT_MS);
    pending.set(correlationId, { resolve, timer });

    // replyTo : où répondre ; correlationId : à quelle demande
    channel.sendToQueue('pricing.requests', Buffer.from(JSON.stringify(request)), { replyTo: replyQueue, correlationId });
  });
}
