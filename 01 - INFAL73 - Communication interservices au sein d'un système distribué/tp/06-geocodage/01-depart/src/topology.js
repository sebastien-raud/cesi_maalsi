// Étape 1, à lire : déclare les queues et l'exchange du géocodage ; appelée au démarrage par le service colis et par le worker
// Déclarer est idempotent : la queue est créée si elle n'existe pas, sinon RabbitMQ vérifie qu'elle a les mêmes réglages
export async function assertTopology(channel) {
  // Exchange des messages rejetés ; fanout : tout message reçu part vers toutes les queues liées, sans clé de routage
  await channel.assertExchange('geocoding.dlx', 'fanout');

  // Queue des messages mis de côté (dead-letter queue), liée à l'exchange des messages rejetés ; clé '' : un fanout l'ignore
  await channel.assertQueue('geocoding.dlq');
  await channel.bindQueue('geocoding.dlq', 'geocoding.dlx', '');

  // Demandes de géocodage, déposées par POST /v1/parcels et lues par le worker
  // Un message rejeté sans remise en queue (étape 3) ne disparaît pas : il part vers geocoding.dlx, donc dans geocoding.dlq
  await channel.assertQueue('geocoding', { deadLetterExchange: 'geocoding.dlx' });

  // Résultats du géocodage, déposés par le worker et lus par le service colis (étape 4)
  await channel.assertQueue('geocoding.done');
}
