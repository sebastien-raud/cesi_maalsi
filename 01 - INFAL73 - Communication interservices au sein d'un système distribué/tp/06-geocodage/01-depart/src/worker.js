import { hostname } from 'node:os';
import { geocode, InvalidAddressError } from './geocoder.js';
import { connect, read, send } from './messaging.js';
import { assertTopology } from './topology.js';

// Nom du conteneur : distingue les workers quand plusieurs tournent en même temps
const name = hostname();

const channel = await connect();
await assertTopology(channel);

// Étape 2 : un seul message confié à la fois à ce worker, tant qu'il n'est pas acquitté

// Étape 2 : consommation des demandes de la queue geocoding, acquittement manuel
// Étape 3 : erreur définitive (InvalidAddressError) vers la DLQ, erreur temporaire remise en queue

console.log(`[${name}] worker de géocodage prêt`);
