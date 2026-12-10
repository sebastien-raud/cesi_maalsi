import { setTimeout as sleep } from 'node:timers/promises';
import amqp from 'amqplib';

// Les deux workers exécutent ce même fichier ; docker compose préfixe chaque ligne par worker-1 ou worker-2

// Durée simulée du traitement d'une tâche
const TASK_MS = 3000;

const connection = await amqp.connect('amqp://demo:demo@rabbitmq');
const channel = await connection.createChannel();
await channel.assertQueue('tasks', { durable: true });

// prefetch(1) : RabbitMQ ne confie qu'une tâche à la fois à ce worker, la suivante seulement après l'ack
// (sans prefetch, il distribuerait toutes les tâches d'avance, même à un worker occupé)
await channel.prefetch(1);

// consume : fonction appelée pour chaque message livré à ce worker
// noAck: false : acquittement manuel, le message reste « non acquitté » dans la queue tant que ack n'est pas appelé
await channel.consume('tasks', async (message) => {
  const task = JSON.parse(message.content.toString());
  // redelivered : vrai si RabbitMQ avait déjà livré ce message à un consommateur qui ne l'a pas acquitté
  const again = message.fields.redelivered ? ' (relivrée)' : '';
  console.log(`début tâche ${task.n}${again}`);
  await sleep(TASK_MS);
  // ack : traitement terminé, RabbitMQ retire le message de la queue et peut livrer le suivant
  channel.ack(message);
  console.log(`fin tâche ${task.n}`);
}, { noAck: false });

console.log('prêt, en attente de tâches');
