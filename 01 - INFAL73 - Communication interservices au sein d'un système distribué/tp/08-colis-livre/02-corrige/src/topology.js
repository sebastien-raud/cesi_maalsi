// Déclare les queues et l'exchange du géocodage ; appelée au démarrage par le service colis et par le worker
// Déclarer est idempotent : la queue est créée si elle n'existe pas, sinon RabbitMQ vérifie qu'elle a les mêmes réglages
export async function assertTopology(channel) {
  // Exchange des messages rejetés ; fanout : tout message reçu part vers toutes les queues liées
  await channel.assertExchange('geocoding.dlx', 'fanout');

  // Queue des messages mis de côté, liée à l'exchange des messages rejetés
  await channel.assertQueue('geocoding.dlq');
  await channel.bindQueue('geocoding.dlq', 'geocoding.dlx', '');

  // Demandes de géocodage ; un message rejeté sans remise en queue part vers geocoding.dlx
  await channel.assertQueue('geocoding', { deadLetterExchange: 'geocoding.dlx' });

  // Résultats du géocodage, lus par le service colis
  await channel.assertQueue('geocoding.done');

  // Demandes de prix (TP 7), lues par le service de tarification
  await channel.assertQueue('pricing.requests');

  // Étape 1 : événements des colis (TP 8) ; topic : routage selon la clé (parcel.delivered...)
  await channel.assertExchange('parcel.events', 'topic');
}
