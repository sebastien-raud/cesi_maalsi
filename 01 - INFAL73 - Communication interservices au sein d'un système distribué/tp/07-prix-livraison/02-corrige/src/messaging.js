import amqp from 'amqplib';

// Adresse de RabbitMQ : le nom du service Docker Compose, avec l'utilisateur déclaré dans docker-compose.yml
const URL = process.env.AMQP_URL ?? 'amqp://colibri:colibri@localhost';

// Canal AMQP du processus, ouvert une fois par connect()
export let channel;

// Ouvre la connexion et le canal ; si RabbitMQ s'arrête, le processus s'arrête aussi (voir le README)
export async function connect() {
  const connection = await amqp.connect(URL);
  connection.on('close', () => {
    console.error('Connexion à RabbitMQ perdue');
    process.exit(1);
  });
  channel = await connection.createChannel();
  return channel;
}

// Envoie un message JSON dans une queue ; persistent : le message survit à un redémarrage de RabbitMQ
export function send(queue, message) {
  channel.sendToQueue(queue, Buffer.from(JSON.stringify(message)), { persistent: true });
}

// Contenu JSON d'un message reçu
export function read(message) {
  return JSON.parse(message.content.toString());
}
