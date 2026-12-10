import { hostname } from 'node:os';
import { geocode, InvalidAddressError } from './geocoder.js';
import { connect, read, send } from './messaging.js';
import { assertTopology } from './topology.js';

// Nom du conteneur : distingue les workers quand plusieurs tournent en même temps
const name = hostname();

const channel = await connect();
await assertTopology(channel);

// Étape 2 : un seul message confié à la fois à ce worker, tant qu'il n'est pas acquitté
await channel.prefetch(1);

// Étape 2 : consommation des demandes, acquittement manuel (noAck: false)
await channel.consume('geocoding', async (message) => {
  const { parcelId, address } = read(message);
  try {
    const location = await geocode(address);
    // Étape 2 : résultat publié, puis demande acquittée (retirée de la queue)
    send('geocoding.done', { parcelId, location });
    channel.ack(message);
    console.log(`[${name}] ${parcelId} géocodé : ${location.latitude}, ${location.longitude}`);
  } catch (error) {
    if (error instanceof InvalidAddressError) {
      // Étape 3 : erreur définitive, message rejeté sans remise en queue, il part dans la DLQ
      channel.nack(message, false, false);
      console.log(`[${name}] ${parcelId} rejeté : ${error.message}`);
    } else {
      // Étape 3 : erreur temporaire, message remis en queue pour un nouvel essai
      channel.nack(message, false, true);
      console.log(`[${name}] ${parcelId} remis en queue : ${error.message}`);
    }
  }
}, { noAck: false });

console.log(`[${name}] worker de géocodage prêt`);
