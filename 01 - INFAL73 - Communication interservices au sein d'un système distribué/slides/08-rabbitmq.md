---
title: RabbitMQ
---

# RabbitMQ

Exchanges, queues et acquittements

---

## Historique

<img class="schema h-130" src="./public/rmq-historique.svg" alt="Frise de 2003 à 2024 : AMQP, RabbitMQ, AMQP 0-9-1, SpringSource, AMQP 1.0, Streams, Broadcom, RabbitMQ 4">

<!--
- 2003 : AMQP naît chez JPMorgan Chase, pour un protocole de messagerie ouvert.
- 2007 : RabbitMQ, écrit en Erlang par Rabbit Technologies (coentreprise de LShift et CohesiveFT).
- 2008 : AMQP 0-9-1, la version encore utilisée par la plupart des clients RabbitMQ (dont amqplib).
- 2010 : rachat par SpringSource, division de VMware ; puis Pivotal, puis de nouveau VMware.
- 2012 : AMQP 1.0, norme OASIS (ISO en 2014), un protocole assez différent de 0-9-1.
- 2021 : RabbitMQ 3.9 ajoute les Streams, un journal à la Kafka.
- 2023 : Broadcom rachète VMware, et avec lui RabbitMQ.
- 2024 : RabbitMQ 4 parle AMQP 1.0 nativement ; les queues « quorum » (répliquées, depuis la 3.8) remplacent les anciennes queues miroirs.
-->

---

## Le modèle AMQP

<img class="schema h-120" src="./public/rmq-modele.svg" alt="Le producteur publie un message avec la clé order.created dans un exchange topic ; deux bindings, order.* et #, le copient dans les queues billing et audit, chacune lue par un consommateur">

<!-- Exception : sendToQueue publie dans l'exchange par défaut, qui route vers la queue du même nom. C'est ce que fait la démo. -->

---

## Les briques

- **Exchange** : reçoit les messages et les **route**, sans les stocker
- **Queue** : **stocke** les messages jusqu'à leur consommation
- **Binding** : règle qui relie un exchange à une queue
- **Clé de routage** : étiquette posée par le producteur sur le message
- **Connexion** TCP, et des **canaux** légers à l'intérieur

<!-- Un message routé vers aucune queue est perdu sans bruit. Le producteur ne connaît que l'exchange et la clé : les queues sont l'affaire des consommateurs. -->

---

## Quatre types d'exchange

<div class="text-[30px]">

| Type | Routage | Usage |
| --- | --- | --- |
| `direct` | clé égale à celle du binding | tâches par catégorie |
| `fanout` | toutes les queues liées, clé ignorée | diffusion à tous |
| `topic` | motif sur la clé : `*` un mot, `#` zéro ou plus | abonnements par sujet |
| `headers` | valeurs des en-têtes | rare |

</div>

---

## Routage `topic`

<div class="text-[30px]">

| Clé publiée | `order.*` | `*.cancelled` | `#` |
| --- | --- | --- | --- |
| `order.created` | reçu | | reçu |
| `order.cancelled` | reçu | reçu | reçu |
| `user.cancelled` | | reçu | reçu |
| `order.item.added` | | | reçu |

</div>

`*` vaut **exactement un** mot, `#` zéro ou plus

<!-- Résultat vérifié sur RabbitMQ 4. Un mot est séparé par un point. `order.#` aurait reçu order.item.added. -->

---

## Publier

```js {all|1-2|3|5-9}
const connection = await amqp.connect('amqp://localhost');
const channel = await connection.createChannel();
await channel.assertExchange('orders', 'topic', { durable: true });

const order = { id: 42, total: 59.9 };
channel.publish('orders', 'order.created', Buffer.from(JSON.stringify(order)), {
  persistent: true,
  messageId: crypto.randomUUID(),
  contentType: 'application/json',
});
```

<!-- assertExchange crée l'exchange s'il n'existe pas : producteur et consommateurs déclarent la même chose, l'ordre de démarrage importe peu. Le corps est un Buffer d'octets : le format est un contrat entre services. -->

---

## Consommer

```js {all|1-2|3|5-13}
await channel.assertQueue('billing', { durable: true, deadLetterExchange: 'orders.dlx' });
await channel.bindQueue('billing', 'orders', 'order.*');
await channel.prefetch(1);

await channel.consume('billing', async (msg) => {
  try {
    await bill(JSON.parse(msg.content.toString()));
    channel.ack(msg);
  } catch (err) {
    // true : remise en queue (erreur temporaire), false : dead-letter (définitive)
    channel.nack(msg, false, isTemporary(err));
  }
});
```

<!-- consume passe par défaut en acquittement manuel (noAck: false). Le deuxième argument de nack (allUpTo) concerne plusieurs messages à la fois : on le laisse à false. -->

---

## La vie d'un message

<img class="schema h-120" src="./public/rmq-cycle.svg" alt="Un message Ready est livré et passe Unacked ; ack le supprime ; nack sans remise l'envoie en dead-letter ; nack avec remise ou connexion perdue le remet en Ready">

<!-- Sans dead-letter exchange configurée, un nack sans remise supprime le message. Une remise en queue immédiate et sans fin fait boucler un message invalide : d'où la dead-letter. -->

---

## Prefetch

- Nombre de messages **non acquittés** confiés à un consommateur
- Sans limite : tout est distribué **d'avance**, même à un consommateur occupé
- `prefetch(1)` : un message à la fois, répartition **équitable**
- Plus grand : meilleur débit, répartition moins fine

<!-- La démo montre l'effet avec deux consommateurs. -->

---

## Survivre à un redémarrage

<div class="text-[30px]">

| Réglage | Porte sur | Effet |
| --- | --- | --- |
| `durable: true` | exchange, queue | la **définition** survit au redémarrage |
| `persistent: true` | message | le **message** est écrit sur disque |

</div>

Il faut **les deux** pour ne rien perdre

<!-- Une queue durable avec des messages non persistants revient vide. À l'inverse, une queue temporaire (exclusive) disparaît avec la connexion de son consommateur. -->

---

## À retenir

- On publie dans un **exchange**, avec une **clé de routage**
- Les **bindings** décident quelles queues reçoivent une copie
- Acquittement **manuel** : un message non acquitté est relivré
- **Dead-letter** : les messages en échec mis de côté
- **durable** et **persistent** pour survivre à un redémarrage

---

## Des questions ?

---

## Sources

- [Concepts AMQP 0-9-1](https://www.rabbitmq.com/tutorials/amqp-concepts) · [Tutoriels JavaScript](https://www.rabbitmq.com/tutorials)
- [Acquittements](https://www.rabbitmq.com/docs/confirms) · [Dead-letter exchanges](https://www.rabbitmq.com/docs/dlx) · [amqplib](https://amqp-node.github.io/amqplib/)
- [RabbitMQ (Wikipedia)](https://en.wikipedia.org/wiki/RabbitMQ) · [Notes de version 4.0](https://github.com/rabbitmq/rabbitmq-server/releases/tag/v4.0.1)
