import { Consumer, MessagesStreamFallbackModes, MessagesStreamModes, stringDeserializers } from '@platformatic/kafka';

// Groupe de consommateurs passé en argument : facturation, notification, audit...
const group = process.argv[2];
if (!group) {
  console.error('Usage : docker compose run --rm consumer <groupe>');
  process.exit(1);
}

// groupId : Kafka retient, par groupe, jusqu'où les messages ont été lus (l'offset) ;
// deux groupes différents lisent donc chacun tous les messages, à leur rythme
const consumer = new Consumer({
  groupId: group,
  clientId: group,
  bootstrapBrokers: ['kafka:9092'],
  deserializers: stringDeserializers,
});

// consume : renvoie un flux de messages, lu ensuite avec for await
const stream = await consumer.consume({
  topics: ['orders'],
  // COMMITTED : reprend après le dernier offset enregistré pour ce groupe
  mode: MessagesStreamModes.COMMITTED,
  // EARLIEST : un groupe qui n'a encore rien lu commence au tout premier message du topic (rejeu)
  fallbackMode: MessagesStreamFallbackModes.EARLIEST,
  // autocommit : enregistre régulièrement l'offset atteint par ce groupe
  autocommit: true,
});
console.log(`[${group}] à l'écoute du topic orders`);

// Ctrl + C : fermeture propre, l'offset atteint est enregistré avant l'arrêt
process.once('SIGINT', async () => {
  await stream.close();
  await consumer.close();
  console.log(`[${group}] arrêté`);
});

// Un message lu : il n'est pas retiré du topic, les autres groupes le liront aussi
// offset : position du message dans sa partition, 0 pour le premier (un BigInt, entier sans limite de taille)
for await (const message of stream) {
  const order = JSON.parse(message.value);
  console.log(`[${group}] offset ${message.offset} : ${order.id}, ${order.amount} €`);
}
