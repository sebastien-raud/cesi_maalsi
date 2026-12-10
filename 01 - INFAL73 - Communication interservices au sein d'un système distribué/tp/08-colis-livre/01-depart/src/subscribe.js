import { DELIVERED, EXCHANGE } from './delivered.js';
import { connect, read } from './messaging.js';
import { assertTopology } from './topology.js';

// Étape 2 : abonne un consommateur aux livraisons ; handler(event) est appelée pour chaque événement
// queueName : nom de la queue du consommateur, durable ; '' : queue temporaire, supprimée à la déconnexion
export async function subscribe(queueName, handler) {
  const channel = await connect();
  await assertTopology(channel);

  // Étape 2 : déclarer la queue du consommateur, la lier à l'exchange EXCHANGE avec la clé DELIVERED,
  // puis consommer : handler(read(message)), puis acquittement
}
