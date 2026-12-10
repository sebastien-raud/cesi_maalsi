import { Producer, stringSerializers } from '@platformatic/kafka';

// Producteur : se connecte au broker (nom du service dans docker-compose.yml)
// stringSerializers : clé et valeur des messages sont des chaînes, converties en octets à l'envoi
// autocreateTopics : crée le topic orders s'il n'existe pas encore (1 partition par défaut)
const producer = new Producer({
  clientId: 'shop',
  bootstrapBrokers: ['kafka:9092'],
  serializers: stringSerializers,
  autocreateTopics: true,
});

// Numéro de départ : on reprend après les commandes déjà publiées (passé en argument, 1 par défaut)
const first = Number(process.argv[2] ?? 1);

// 5 événements « commande passée » publiés dans le topic orders ;
// le producteur ignore qui les lira : il annonce un fait, il ne commande pas de traitement
for (let n = first; n < first + 5; n++) {
  const order = { id: `CMD-${n}`, amount: 10 * n };
  // send : publie dans le topic
  // key : messages de même clé rangés dans la même partition, donc lus dans l'ordre
  await producer.send({
    messages: [{ topic: 'orders', key: order.id, value: JSON.stringify(order) }],
  });
  console.log(`[producteur] ${order.id} publiée`);
}

await producer.close();
