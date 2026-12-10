import { findParcel } from './data.js';
import { read } from './messaging.js';
import { tracking } from './tracking.js';

// Étape 4 : le service colis lit les résultats du géocodage (queue geocoding.done) et met à jour les colis
export async function consumeResults(channel) {
}
