import { DELIVERED, EXCHANGE } from './delivered.js';
import { connect, read } from './messaging.js';
import { assertTopology } from './topology.js';

// Étape 2 : abonne un consommateur aux livraisons ; handler(event) est appelée pour chaque événement
// queueName : nom de la queue du consommateur, durable ; '' : queue temporaire, supprimée à la déconnexion
export async function subscribe(queueName, handler) {
  const channel = await connect();
  await assertTopology(channel);

  // Une queue par consommateur : chacun reçoit sa copie de chaque événement
  const { queue } = queueName
    ? await channel.assertQueue(queueName, { durable: true })
    : await channel.assertQueue('', { exclusive: true });

  // La queue reçoit les événements de l'exchange dont la clé est parcel.delivered
  await channel.bindQueue(queue, EXCHANGE, DELIVERED);
  console.log(`Abonné aux livraisons (queue ${queue})`);

  // Consommation avec acquittement manuel, une fois l'événement traité
  await channel.consume(queue, (message) => {
    handler(read(message));
    channel.ack(message);
  }, { noAck: false });
}
