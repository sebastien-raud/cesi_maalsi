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

// Étape 2 : chaque demande de la queue pricing.requests est traitée (attendre DELAY_MS, puis computePrice),
// la réponse { price } ou { error } part vers la queue indiquée par le demandeur, avec le même correlationId

console.log(`[${name}] service de tarification prêt`);
