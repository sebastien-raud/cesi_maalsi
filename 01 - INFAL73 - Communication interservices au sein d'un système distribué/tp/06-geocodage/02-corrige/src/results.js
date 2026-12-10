import { findParcel } from './data.js';
import { read } from './messaging.js';
import { tracking } from './tracking.js';

// Étape 4 : le service colis lit les résultats du géocodage et met à jour les colis
export async function consumeResults(channel) {
  await channel.consume('geocoding.done', (message) => {
    const { parcelId, location } = read(message);
    const parcel = findParcel(parcelId);
    // Seul un colis en attente est mis à jour : un résultat reçu deux fois (RabbitMQ garantit « au moins une fois »)
    // ne ramène pas en READY un colis déjà parti
    if (parcel?.status === 'ADDRESS_PENDING') {
      parcel.location = location;
      parcel.status = 'READY';
      parcel.updatedAt = new Date().toISOString();
      // Événement de suivi : l'écran Client qui suit ce colis en v2 se met à jour seul (TP 3)
      tracking.emit('event', { parcelId, status: parcel.status, label: 'Adresse localisée', at: parcel.updatedAt });
    } else {
      // Colis inconnu (données en mémoire perdues au redémarrage) ou déjà traité : rien à mettre à jour
      console.log(`Résultat de géocodage ignoré (colis inconnu ou déjà localisé) : ${parcelId}`);
    }
    // Acquitté dans tous les cas : le garder ne servirait à rien
    channel.ack(message);
  }, { noAck: false });
}
