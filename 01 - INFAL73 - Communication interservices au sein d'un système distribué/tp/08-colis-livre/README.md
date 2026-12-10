# TP8 : Colis livré

## Contexte

> **De :** Mona Bilité, directrice technique · **Objet :** une livraison, quatre services
>
> Bonjour,
>
> Quand un colis est livré, la facturation doit facturer le marchand, les notifications doivent prévenir le destinataire, et le tableau des statistiques doit se mettre à jour. Le mois prochain, le service marketing lance un programme de fidélité, qui voudra aussi savoir.
>
> Je ne veux pas que le service colis appelle chacun de ces services : à chaque nouveau venu, il faudrait le modifier, et si l'un d'eux est en panne, la livraison échoue. Le service colis annonce « ce colis est livré », et qui veut l'entendre s'abonne.
>
> Mona

Au TP6, le message était une **commande** (« géocode cette adresse ») déposée dans une queue, traitée par un seul worker. Ici, c'est un **événement** (« ce colis a été livré »), que **chaque** abonné doit recevoir : c'est le **publish/subscribe**. Avec RabbitMQ, le producteur publie sur un **exchange**, qui copie le message dans chaque queue qui lui est liée (*binding*). Chaque abonné a sa propre queue.

![Publish/subscribe sur parcel.events](publish-subscribe.svg)

Ce TP reprend le service colis du TP7, worker de géocodage et tarification compris.

## Objectif

Mettre en œuvre le publish/subscribe sur RabbitMQ : exchange `topic`, une queue par abonné, queue durable ou temporaire, ajout d'un abonné sans toucher au producteur.

![Carte du système Colibri à la fin du TP](systeme.svg)

En gras : ce que ce TP ajoute au système. En pointillés : ce qui reste à construire.

## Prérequis

- séquence « Publish/subscribe » ;
- TP7 terminé ;
- Docker et VS Code (voir le [README des TP](../README.md)).

## Ce qui est fourni

```text
01-depart/
  docker-compose.yml          RabbitMQ, le service colis, le worker du TP6, la tarification du TP7, les écrans
  src/delivered.js            publishDelivered(parcel) : étape 1, c'est ici que vous travaillez
  src/topology.js             déclare les queues des TP précédents ; l'exchange : étape 1
  src/subscribe.js            subscribe(queueName, handler) : étape 2
  src/consumers/billing.js        facturation, queue durable billing
  src/consumers/notifications.js  notifications, queue durable notifications
  src/consumers/stats.js          statistiques en direct, queue temporaire
  src/deliver-parcels.js      crée des colis, attend leur géocodage, puis les livre par l'API
```

`publishDelivered()` est déjà appelée partout où un colis passe en `DELIVERED` : `PATCH /v1/parcels/:id/status`, action `deliver` de la v2, simulateur de livraison du TP4. Un événement :

```json
{ "eventId": "3f0c…", "type": "parcel.delivered", "parcelId": "CLB-0011", "merchant": "Librairie du Rhône", "recipient": "Client Impair", "deliveredAt": "2026-11-02T20:32:11.015Z" }
```

Les consommateurs n'ont pas d'écran : chacun se lance dans son propre terminal, dans le conteneur du service colis, et affiche une ligne par événement reçu.

## Travail demandé

### Mise en route

1. Dans `01-depart/`, lancer `docker compose up --remove-orphans`.
2. Dans un deuxième terminal, lancer la facturation : `docker compose exec parcels node src/consumers/billing.js`. Elle démarre, et n'affiche rien.
3. Dans un troisième terminal, livrer deux colis : `docker compose exec parcels npm run deliver -- 2`. Les colis passent en `DELIVERED` ; la facturation n'en sait rien.

### Étape 1 : publier l'événement

1. Dans `src/topology.js`, déclarer l'exchange `parcel.events`, de type `topic`.
2. Dans `src/delivered.js`, compléter `publishDelivered(parcel)` : construire l'événement ci-dessus (`eventId` tiré au hasard, `deliveredAt` : la date de mise à jour du colis), puis le publier sur l'exchange `EXCHANGE`, avec la clé de routage `DELIVERED`, persistant.

Livrer deux colis. Interface d'administration (<http://localhost:15672>, `colibri` / `colibri`), onglet **Exchanges**, `parcel.events` : le graphique **Message rates** montre des publications entrantes (*publish in*), aucune sortante. Aucune queue n'est liée à l'exchange : les événements sont perdus, sans erreur.

<details>
<summary>💡 Quelle différence avec send() ?</summary>

`send()` (fichier `messaging.js`) dépose un message **dans une queue** nommée.

Ici, on publie **sur un exchange**, avec une clé de routage : le producteur ne nomme aucune queue, il ne sait pas qui écoute.

```text
topology.js : déclarer l'exchange parcel.events, de type topic

publishDelivered(colis) :
  construire l'événement : identifiant au hasard, type, colis, marchand, destinataire, date de livraison
  le publier sur l'exchange, avec la clé DELIVERED, persistant
```

`randomUUID()` et `channel` sont déjà importés.

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [Publish/Subscribe](https://www.rabbitmq.com/tutorials/tutorial-three-javascript) (tutoriel RabbitMQ, JavaScript) : publier sur un exchange plutôt que dans une queue.
- [Topics](https://www.rabbitmq.com/tutorials/tutorial-five-javascript) (tutoriel RabbitMQ, JavaScript) et [exchange `topic`](https://www.rabbitmq.com/docs/exchanges#topic) (RabbitMQ) : le routage par clé.
- [`publish()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_publish) (amqplib) : ses arguments, et l'option `persistent`.

<details>
<summary>🆘 Toujours coincé ?</summary>

Dans `topology.js` :

```js
// topic : l'exchange route selon la clé ; chaque abonné choisit les clés qui l'intéressent
await channel.assertExchange('parcel.events', 'topic');
```

Dans `delivered.js` :

```js
export function publishDelivered(parcel) {
  // L'événement porte tout ce dont les abonnés ont besoin : ils n'interrogent pas le service colis
  const event = {
    // eventId : permet à un abonné de repérer un doublon
    eventId: randomUUID(),
    type: DELIVERED,
    parcelId: parcel.id,
    merchant: parcel.merchant,
    recipient: parcel.recipient,
    deliveredAt: parcel.updatedAt,
  };

  // Exchange et clé de routage, aucune queue nommée ; persistent : dans une queue durable, le message survit à un redémarrage de RabbitMQ
  channel.publish(EXCHANGE, DELIVERED, Buffer.from(JSON.stringify(event)), { persistent: true });
}
```

</details>
</details>
</details>

### Étape 2 : s'abonner

Dans `src/subscribe.js`, compléter `subscribe(queueName, handler)`, utilisée par les trois consommateurs :

1. déclarer la queue du consommateur : durable si `queueName` est fourni ; si `queueName` vaut `''`, une queue au nom choisi par RabbitMQ, exclusive ;
2. la lier à l'exchange `EXCHANGE`, avec la clé `DELIVERED` ;
3. la consommer avec acquittement manuel : pour chaque message, appeler `handler(read(message))`, puis acquitter.

Relancer la facturation, et lancer aussi les notifications et les statistiques, chacune dans son terminal :

```bash
docker compose exec parcels node src/consumers/billing.js
docker compose exec parcels node src/consumers/notifications.js
docker compose exec parcels node src/consumers/stats.js
```

Livrer trois colis : chaque consommateur affiche une ligne par colis. Onglet **Exchanges**, `parcel.events`, section **Bindings** : trois queues liées.

<details>
<summary>💡 Comment lier une queue à un exchange ?</summary>

Chaque abonné a **sa propre queue**, liée à l'exchange : l'exchange en dépose une copie de chaque événement dans chacune.

Deux sortes de queues :

- nommée et durable : les événements attendent l'abonné absent (la facturation) ;
- temporaire, au nom choisi par RabbitMQ : elle disparaît avec l'abonné (les statistiques).

```text
subscribe(nom de queue, traitement) :
  si un nom est fourni : déclarer cette queue, durable
  sinon : déclarer une queue au nom choisi par RabbitMQ, exclusive
  lier la queue à l'exchange, avec la clé DELIVERED
  consommer la queue, avec acquittement manuel :
    pour chaque message : appeler le traitement avec l'événement, puis acquitter
```

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [`bindQueue()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_bindQueue) (amqplib) : lier une queue à un exchange, pour une clé de routage.
- [Publish/Subscribe](https://www.rabbitmq.com/tutorials/tutorial-three-javascript) (tutoriel RabbitMQ, JavaScript) : une queue temporaire par abonné.
- [Exclusive queues](https://www.rabbitmq.com/docs/queues#exclusive-queues) (RabbitMQ) : supprimée à la fermeture de la connexion, comme la queue de réponse du TP7.
- [Opérateur conditionnel](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Operators/Conditional_operator) (MDN) : choisir l'une ou l'autre déclaration.

La consommation est celle du worker du TP6.

<details>
<summary>🆘 Toujours coincé ?</summary>

```js
// Opérateur conditionnel : queue nommée et durable, ou temporaire au nom choisi par RabbitMQ
// Décomposition : dans les deux cas, le nom est dans la propriété queue du résultat
const { queue } = queueName
  ? await channel.assertQueue(queueName, { durable: true })
  : await channel.assertQueue('', { exclusive: true });

// Sans cette liaison, l'exchange ne dépose rien dans la queue
await channel.bindQueue(queue, EXCHANGE, DELIVERED);
console.log(`Abonné aux livraisons (queue ${queue})`);

// handler : le traitement propre à chaque abonné (facturation, notifications, statistiques)
await channel.consume(queue, (message) => {
  handler(read(message));
  channel.ack(message);
}, { noAck: false });
```

</details>
</details>
</details>

### Étape 3 : un nouvel abonné, la fidélité

Créer `src/consumers/loyalty.js` : à chaque livraison, le destinataire gagne 10 points ; afficher son nouveau solde (`⭐ Client Impair : +10 points, 20 au total`). Le solde est gardé en mémoire. La queue s'appelle `loyalty`.

Le lancer dans un nouveau terminal, puis livrer deux colis : la fidélité compte les points, les trois autres consommateurs continuent comme avant. Ni `delivered.js` ni aucun fichier du service colis n'a été modifié.

<details>
<summary>💡 Par où commencer ?</summary>

Partir de `billing.js` : même structure, autre queue, autre traitement.

Une `Map` garde les points : le destinataire en clé, son solde en valeur.

```text
soldes = Map vide
s'abonner avec la queue loyalty :
  à chaque livraison :
    nouveau solde = solde actuel du destinataire (0 s'il n'en a pas) + 10
    ranger le nouveau solde, l'afficher
```

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [`Map`](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Map) (MDN) : `get()` renvoie `undefined` pour un destinataire encore inconnu.
- [Opérateur de coalescence des nuls](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Operators/Nullish_coalescing) (MDN) : `valeur ?? 0` remplace `undefined` par `0`.

<details>
<summary>🆘 Toujours coincé ?</summary>

```js
import { subscribe } from '../subscribe.js';

const POINTS_PER_DELIVERY = 10;
// Solde par destinataire, en mémoire : perdu à l'arrêt du consommateur
const points = new Map();

// Queue nommée : les livraisons attendent la fidélité si elle est arrêtée
await subscribe('loyalty', (event) => {
  // ?? 0 : un premier colis part d'un solde nul
  const total = (points.get(event.recipient) ?? 0) + POINTS_PER_DELIVERY;
  points.set(event.recipient, total);
  console.log(`⭐ ${event.recipient} : +${POINTS_PER_DELIVERY} points, ${total} au total`);
});
```

</details>
</details>
</details>

### Étape 4 : abonné absent

1. Arrêter la facturation et les statistiques (`Ctrl+C` dans leur terminal).
2. Livrer deux colis.
3. Onglet **Queues** : `billing` contient 2 messages (colonne **Ready**) ; la queue `amq.gen-…` des statistiques a disparu.
4. Relancer la facturation et les statistiques : la facturation traite aussitôt les deux livraisons manquées ; les statistiques repartent de zéro, sans elles.

### Vérifications

1. Une livraison, quatre lignes : facturation, notifications, statistiques, fidélité.
2. Les trois chemins de livraison publient : `npm run deliver` (API v1) ; l'API v2, `POST /v2/parcels/CLB-0001/start` puis `POST /v2/parcels/CLB-0001/deliver` ; le simulateur, `POST /v2/parcels/CLB-0002/start` seul, le colis est livré une quinzaine de secondes plus tard.
3. Les notifications arrêtées pendant une livraison : le SMS part à la relance, pas avant. Un SMS en retard vaut mieux qu'un SMS perdu ; une facture, encore plus.
4. Onglet **Queues**, après plusieurs livraisons sans lancer un consommateur : sa queue durable grossit indéfiniment.

### Pour aller plus loin

1. Le marketing ne veut des événements que pour la boutique « Vélo Boutique ». Publier avec la clé `parcel.delivered.<marchand>` (en minuscules, sans espace), lier la queue de la fidélité avec `parcel.delivered.velo-boutique`, et les autres avec `parcel.delivered.*` (ou `parcel.delivered.#`) : qu'apporte le type `topic` par rapport à `fanout` ?
2. La facturation reçoit deux fois le même événement (acquittement perdu, consommateur redémarré au mauvais moment) : elle facture deux fois. Mémoriser les `eventId` déjà traités dans `billing.js`, et ignorer les doublons. Pour provoquer un doublon : ajouter une attente de 5 secondes avant `channel.ack()`, et arrêter la facturation pendant ce délai.
3. Lancer deux fois `notifications.js` : chaque SMS part-il une fois ou deux ? Et avec deux `stats.js` ? Expliquer la différence.

#### Questions

1. Comparer avec le TP6 : pourquoi une queue par abonné, plutôt qu'une queue partagée par tous ?
2. Pour chaque consommateur, queue durable ou temporaire ? Justifier selon ce qu'il coûte de perdre un événement.
3. Avec Kafka, les événements restent dans le topic après lecture. Qu'est-ce que cela changerait pour la fidélité, lancée un mois après les premières livraisons ?

## Points de vigilance

- l'exchange doit exister avant la première publication : sinon RabbitMQ ferme le canal (`404 NOT_FOUND - no exchange 'parcel.events'`) et le service colis s'arrête à la première livraison ; une fois `topology.js` corrigé, son enregistrement relance le service ;
- une publication sans queue liée n'est pas une erreur : l'événement est perdu, sans message ; un abonné ne reçoit que ce qui est publié **après** la création de sa queue ;
- deux consommateurs qui déclarent la **même** queue se partagent les messages (comme les workers du TP6) : un abonné, une queue ;
- la queue durable d'un abonné abandonné grossit sans fin : la supprimer dans l'interface d'administration ;
- les consommateurs se lancent dans le conteneur `parcels`, mais à part du service colis : l'enregistrement d'un fichier relance le service, pas les consommateurs ; après une modification de `subscribe.js`, les relancer à la main ;
- si RabbitMQ redémarre, les services perdent leur connexion et s'arrêtent : `docker compose restart parcels worker pricing`, puis relancer les consommateurs.

## Commandes utiles

```bash
docker compose up --remove-orphans                              # démarrer (arrête les conteneurs des TP précédents)
docker compose exec parcels node src/consumers/billing.js       # un consommateur (un terminal par consommateur)
docker compose exec parcels npm run deliver -- 3                # créer et livrer 3 colis
docker compose exec rabbitmq rabbitmqctl list_queues name messages consumers
docker compose exec rabbitmq rabbitmqctl list_bindings
```

## Résultat attendu

- chaque livraison publie un événement `parcel.delivered` sur l'exchange `parcel.events` ;
- chaque abonné reçoit sa propre copie de chaque événement ;
- la fidélité s'ajoute sans modifier le service colis ;
- un abonné à queue durable rattrape les événements manqués ; un abonné à queue temporaire ne voit que ceux publiés pendant qu'il écoute.
