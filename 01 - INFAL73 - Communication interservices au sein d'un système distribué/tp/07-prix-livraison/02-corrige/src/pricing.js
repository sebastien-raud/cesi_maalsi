import { hostname } from 'node:os';
import { connect, read } from './messaging.js';
import { computePrice } from './tariff.js';
import { assertTopology } from './topology.js';

// Nom du conteneur : distingue les instances quand plusieurs tournent en même temps
const name = hostname();

// Temps de calcul simulé, en millisecondes
const DELAY_MS = Number(process.env.PRICING_MS ?? 500);

const channel = await connect();
await assertTopology(channel);
await channel.prefetch(1);

// Étape 2 : chaque demande reçue est traitée, la réponse part vers la queue indiquée par le demandeur
await channel.consume('pricing.requests', async (message) => {
  const request = read(message);
  const { replyTo, correlationId } = message.properties;
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));

  // Réponse : le prix, ou l'erreur métier (hors zone)
  let reply;
  try {
    reply = { price: computePrice(request) };
  } catch (error) {
    reply = { error: error.message };
  }

  // Étape 2 : même correlationId que la demande, pour que le demandeur s'y retrouve
  channel.sendToQueue(replyTo, Buffer.from(JSON.stringify(reply)), { correlationId });
  channel.ack(message);
  console.log(`[${name}] ${correlationId.slice(0, 8)} ${request.postalCode} ${request.weightKg} kg : ${reply.price ?? reply.error}`);
}, { noAck: false });

console.log(`[${name}] service de tarification prêt`);
