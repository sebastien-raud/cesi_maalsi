import { hostname } from 'node:os';
import { geocode, InvalidAddressError } from './geocoder.js';
import { connect, read, send } from './messaging.js';
import { assertTopology } from './topology.js';

// Nom du conteneur : distingue les workers quand plusieurs tournent en même temps
const name = hostname();

const channel = await connect();
await assertTopology(channel);

// Un seul message confié à la fois à ce worker, tant qu'il n'est pas acquitté
await channel.prefetch(1);

// Consommation des demandes, acquittement manuel (noAck: false)
await channel.consume('geocoding', async (message) => {
  const { parcelId, address } = read(message);
  try {
    const location = await geocode(address);
    // Résultat publié, puis demande acquittée (retirée de la queue)
    send('geocoding.done', { parcelId, location });
    channel.ack(message);
    console.log(`[${name}] ${parcelId} géocodé : ${location.latitude}, ${location.longitude}`);
  } catch (error) {
    if (error instanceof InvalidAddressError) {
      // Erreur définitive, message rejeté sans remise en queue, il part dans la DLQ
      channel.nack(message, false, false);
      console.log(`[${name}] ${parcelId} rejeté : ${error.message}`);
    } else {
      // Erreur temporaire, message remis en queue pour un nouvel essai
      channel.nack(message, false, true);
      console.log(`[${name}] ${parcelId} remis en queue : ${error.message}`);
    }
  }
}, { noAck: false });

console.log(`[${name}] worker de géocodage prêt`);
