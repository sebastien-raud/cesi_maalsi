import amqp from 'amqplib';

// Adresse du broker : rabbitmq est le nom du service dans docker-compose.yml, demo / demo son utilisateur
const connection = await amqp.connect('amqp://demo:demo@rabbitmq');
// Canal : session de travail ouverte dans la connexion, toutes les opérations AMQP passent par lui
const channel = await connection.createChannel();

// Déclare la queue si elle n'existe pas encore (même déclaration que le worker, l'ordre de démarrage importe peu)
// durable : la queue survit à un redémarrage de RabbitMQ
await channel.assertQueue('tasks', { durable: true });

// 10 tâches envoyées d'un coup ; le producteur n'attend pas leur traitement et ne sait pas qui les traitera
for (let n = 1; n <= 10; n++) {
  const task = { n, label: `rapport ${n}` };
  // sendToQueue : publie directement dans la queue (exchange par défaut) ; le contenu est un Buffer d'octets
  // persistent : le message est écrit sur disque, il survit lui aussi à un redémarrage
  channel.sendToQueue('tasks', Buffer.from(JSON.stringify(task)), { persistent: true });
  console.log(`[producteur] tâche ${n} envoyée`);
}

// close attend l'envoi effectif des messages avant de fermer
await channel.close();
await connection.close();
