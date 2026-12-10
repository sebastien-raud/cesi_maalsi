# TP7 : Prix de livraison

## Contexte

> **De :** Théo Courant, Vélo Boutique · **Objet :** combien ça coûte ?
>
> Bonjour,
>
> Avant de valider une commande, nos clients veulent savoir combien coûte la livraison. Aujourd'hui, on affiche « frais de port calculés après commande », et une partie des paniers est abandonnée à cette étape.
>
> Il nous faut le prix tout de suite : code postal, poids, express ou pas.
>
> Théo

> **De :** Mona Bilité, directrice technique · **Objet :** RE: combien ça coûte ?
>
> La grille tarifaire est dans le service de tarification, qui n'est branché que sur RabbitMQ (il sert aussi la facturation, par lots). Pas d'API HTTP de ce côté, et je ne veux pas en ouvrir une : on lui demande le prix par messages, et on attend sa réponse.
>
> Mona

Une queue transporte d'ordinaire des messages à sens unique. Ici, le service colis attend une **réponse** : c'est le pattern **request-reply**. Le demandeur indique dans chaque demande où répondre (`replyTo`, sa propre queue de réponse) et un identifiant (`correlationId`) que le service de tarification recopie dans sa réponse, pour que le demandeur sache à quelle demande elle correspond.

![Request-reply avec la tarification](request-reply.svg)

Ce TP reprend le service colis du TP6, worker de géocodage compris.

## Objectif

Mettre en œuvre le request-reply sur RabbitMQ : queue de réponse, `replyTo`, `correlationId`, délai d'attente côté demandeur.

![Carte du système Colibri à la fin du TP](systeme.svg)

En gras : ce que ce TP ajoute au système. En pointillés : ce qui reste à construire.

## Prérequis

- séquences « Systèmes de messagerie » et « Architecture RabbitMQ » ;
- TP6 terminé ;
- Docker et VS Code (voir le [README des TP](../README.md)).

## Ce qui est fourni

```text
01-depart/
  docker-compose.yml       RabbitMQ, le service colis, le worker du TP6, le service de tarification, les écrans
  src/quotes.js            route POST /v1/quotes : appelle requestPrice(), 200, 422 (hors zone) ou 504 (délai dépassé)
  src/tariff.js            grille tarifaire : computePrice({ postalCode, weightKg, express }), OutOfZoneError
  src/topology.js          déclare aussi la queue pricing.requests
  src/pricing-client.js    le demandeur, dans le service colis : étapes 1 et 3, c'est ici que vous travaillez
  src/pricing.js           le service de tarification (conteneur pricing) : étape 2
```

Une demande : `{ postalCode, weightKg, express }` ; une réponse : `{ price }`, ou `{ error }` pour une adresse hors zone.

Écran utilisé : **Marchand**, sur <http://localhost:5173/#/marchand> (code postal, poids, express, « Calculer le prix »). Il affiche le prix, ou l'erreur, et le temps de réponse. Les requêtes se font aussi en ligne de commande :

```bash
curl -X POST -H "content-type: application/json" -d '{"postalCode":"69003","weightKg":3.5}' http://localhost:3000/v1/quotes
```

## Travail demandé

### Mise en route

1. Dans `01-depart/`, lancer `docker compose up --remove-orphans`.
2. Écran Marchand : « Calculer le prix ». « Demande envoyée au service de tarification… » reste affiché : `requestPrice()` renvoie une promesse qui ne se termine jamais, et la requête HTTP attend indéfiniment.

### Étape 1 : envoyer la demande, avec un délai

Dans `src/pricing-client.js` :

1. dans `startPricingClient()`, créer la queue de réponse du service colis : nom choisi par RabbitMQ, exclusive (réservée à cette connexion, supprimée à sa fermeture) ; ranger son nom dans `replyQueue` ;
2. dans `requestPrice()` :
   - tirer un `correlationId` au hasard ;
   - lancer un minuteur : au bout de `TIMEOUT_MS`, retirer la demande de `pending` et rejeter la promesse avec une `PricingTimeoutError` ;
   - ranger `{ resolve, timer }` dans `pending`, sous le `correlationId` ;
   - envoyer la demande dans `pricing.requests`, avec les propriétés `replyTo` et `correlationId`.

Écran Marchand : au bout de 3 secondes, « 504 Service de tarification indisponible ». Interface d'administration (<http://localhost:15672>, `colibri` / `colibri`), queue `pricing.requests` : **Get messages** montre les demandes, avec leurs propriétés `reply_to` et `correlation_id`.

<details>
<summary>💡 Comment créer la queue de réponse et envoyer la demande ?</summary>

La réponse arrivera plus tard, par un autre chemin : `requestPrice()` renvoie une **promesse**, résolue quand la réponse arrive (étape 3), ou rejetée au bout du délai.

`pending` fait le lien entre les deux moments : on y range, sous le `correlationId`, de quoi résoudre la promesse.

```text
au démarrage :
  déclarer une queue au nom choisi par RabbitMQ, exclusive ; garder son nom

requestPrice(demande) : renvoyer une nouvelle promesse qui :
  tire un correlationId au hasard
  lance un minuteur : au bout du délai, retirer la demande de pending et rejeter
  range { resolve, minuteur } dans pending, sous le correlationId
  envoie la demande dans pricing.requests, avec replyTo et correlationId
```

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [Remote procedure call (RPC)](https://www.rabbitmq.com/tutorials/tutorial-six-javascript) (tutoriel RabbitMQ, JavaScript) : le même schéma, avec `replyTo` et `correlationId`.
- [Server-named queues](https://www.rabbitmq.com/docs/queues#server-named-queues) et [Exclusive queues](https://www.rabbitmq.com/docs/queues#exclusive-queues) (RabbitMQ) : un nom vide, une queue liée à la connexion.
- [`assertQueue()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_assertQueue) et [`sendToQueue()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_sendToQueue) (amqplib) : le nom choisi est dans la propriété `queue` du résultat ; les propriétés `replyTo` et `correlationId` d'un envoi.
- [Constructeur `Promise()`](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Promise/Promise) (MDN) : `resolve` et `reject`, à appeler plus tard.
- [`setTimeout()`](https://nodejs.org/api/timers.html#settimeoutcallback-delay-args) (Node) : renvoie le minuteur, à garder pour l'annuler à l'étape 3.
- [`crypto.randomUUID()`](https://nodejs.org/api/crypto.html#cryptorandomuuidoptions) (Node, déjà importé) et [`Buffer.from()`](https://nodejs.org/api/buffer.html#static-method-bufferfromstring-encoding) (Node) : un identifiant unique ; le texte JSON en octets.

<details>
<summary>🆘 Toujours coincé ?</summary>

Dans `startPricingClient()` :

```js
// Nom vide : RabbitMQ choisit (amq.gen-…) ; exclusive : supprimée à la fermeture de la connexion
const { queue } = await channel.assertQueue('', { exclusive: true });
replyQueue = queue;
```

Dans `requestPrice()` :

```js
// La promesse sera résolue à l'étape 3, à l'arrivée de la réponse, ou rejetée par le minuteur
return new Promise((resolve, reject) => {
  // Identifiant de la demande : la réponse le portera aussi
  const correlationId = randomUUID();

  // Délai dépassé : on oublie la demande et on rejette (504 côté API)
  const timer = setTimeout(() => {
    pending.delete(correlationId);
    reject(new PricingTimeoutError(`Pas de réponse en ${TIMEOUT_MS} ms`));
  }, TIMEOUT_MS);

  // resolve est rangée pour plus tard : c'est l'étape 3 qui l'appellera
  pending.set(correlationId, { resolve, timer });

  // replyTo : où répondre ; correlationId : à quelle demande
  channel.sendToQueue('pricing.requests', Buffer.from(JSON.stringify(request)), { replyTo: replyQueue, correlationId });
});
```

</details>
</details>
</details>

### Étape 2 : répondre aux demandes

Dans `src/pricing.js`, consommer `pricing.requests` avec acquittement manuel. Pour chaque demande : attendre `DELAY_MS` (temps de calcul simulé), calculer le prix avec `computePrice()`, puis envoyer la réponse dans la queue indiquée par `replyTo`, avec le même `correlationId`, et acquitter. Une `OutOfZoneError` donne la réponse `{ error: error.message }`.

Journaux du conteneur `pricing` : une ligne par demande traitée. L'écran Marchand affiche toujours `504` : les réponses s'accumulent dans la queue `amq.gen-…` (colonne **Ready**), personne ne les lit.

<details>
<summary>💡 Où trouver replyTo et correlationId ?</summary>

Dans les **propriétés** du message reçu, à côté de son contenu : `message.properties`.

Pas besoin de déclarer la queue de réponse : elle existe déjà, le demandeur l'a créée.

Le service de tarification ne connaît pas le service colis : il répond là où on le lui demande.

```text
consommer pricing.requests, avec acquittement manuel :
  pour chaque demande :
    lire la demande, replyTo et correlationId
    attendre DELAY_MS
    essayer de calculer le prix ; en cas d'erreur, la réponse porte le message d'erreur
    envoyer la réponse dans replyTo, avec le même correlationId
    acquitter
```

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [`consume()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_consume) (amqplib) : la forme du message reçu, `content` et `properties`.
- [Remote procedure call (RPC)](https://www.rabbitmq.com/tutorials/tutorial-six-javascript) (tutoriel RabbitMQ, JavaScript) : le côté serveur.
- [Constructeur `Promise()`](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Promise/Promise) (MDN) : transformer `setTimeout()` en attente avec `await`.
- [Opérateur de coalescence des nuls](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Operators/Nullish_coalescing) (MDN) : `reply.price ?? reply.error`.

<details>
<summary>🆘 Toujours coincé ?</summary>

```js
await channel.consume('pricing.requests', async (message) => {
  const request = read(message);
  // Décomposition : les deux propriétés posées par le demandeur
  const { replyTo, correlationId } = message.properties;

  // Temps de calcul simulé : une promesse résolue par setTimeout, attendue avec await
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));

  // Une erreur métier (hors zone) devient une réponse, pas un plantage du service
  let reply;
  try {
    reply = { price: computePrice(request) };
  } catch (error) {
    reply = { error: error.message };
  }

  // Même correlationId : le demandeur saura à quelle demande correspond la réponse
  channel.sendToQueue(replyTo, Buffer.from(JSON.stringify(reply)), { correlationId });
  channel.ack(message);
  console.log(`[${name}] ${correlationId.slice(0, 8)} ${request.postalCode} ${request.weightKg} kg : ${reply.price ?? reply.error}`);
}, { noAck: false });
```

</details>
</details>
</details>

### Étape 3 : recevoir les réponses

Dans `startPricingClient()`, consommer la queue de réponse. Pour chaque réponse, retrouver dans `pending` la demande qui porte le même `correlationId` : la retirer, annuler son minuteur, et résoudre sa promesse avec la réponse. Une réponse sans demande en attente (arrivée après le délai) est ignorée, avec une ligne dans les journaux.

Écran Marchand : le prix s'affiche en une demi-seconde environ. Code postal `75001` : « 422 Livraison impossible ».

<details>
<summary>💡 Faut-il acquitter les réponses ?</summary>

Non : une réponse perdue n'est pas grave, le minuteur s'en charge.

On peut donc consommer sans acquittement, `{ noAck: true }` : RabbitMQ considère le message traité dès qu'il l'a remis.

```text
consommer la queue de réponse, sans acquittement :
  pour chaque réponse :
    chercher dans pending la demande de même correlationId
    si aucune (réponse arrivée après le délai) : l'écrire dans les journaux, et s'arrêter là
    retirer la demande de pending
    annuler son minuteur
    résoudre sa promesse avec la réponse
```

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [`consume()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_consume) (amqplib) : l'option `noAck`.
- [`clearTimeout()`](https://nodejs.org/api/timers.html#cleartimeouttimeout) (Node) : annuler un minuteur ; sans cela, il rejetterait plus tard une promesse déjà résolue (sans effet, mais trompeur).
- [`Map`](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Global_Objects/Map) (MDN) : `get()` renvoie `undefined` pour une clé absente.

<details>
<summary>🆘 Toujours coincé ?</summary>

```js
await channel.consume(replyQueue, (message) => {
  // Le correlationId retrouve la demande parmi toutes celles en attente
  const waiting = pending.get(message.properties.correlationId);

  // Plus de demande : le minuteur l'a déjà rejetée, la réponse arrive trop tard
  if (!waiting) {
    console.log(`Réponse tardive ignorée : ${message.properties.correlationId}`);
    return;
  }

  pending.delete(message.properties.correlationId);
  clearTimeout(waiting.timer);

  // resolve rangée à l'étape 1 : le await de la route reçoit enfin la réponse
  waiting.resolve(read(message));
}, { noAck: true });
```

</details>
</details>
</details>

### Vérifications

1. Écran Marchand : `69003`, 3,5 kg, express : 9,15 € ; `69100`, 1 kg, express : 10,35 € (hors des arrondissements de Lyon) ; `75001` : `422`.
2. **Tarification arrêtée** : `docker compose stop pricing`, puis « Calculer le prix » deux fois : `504` au bout de 3 secondes. Les demandes attendent dans `pricing.requests`.
3. **Relance** : `docker compose start pricing`. Les demandes en attente sont traitées, mais trop tard : journaux du service colis (`docker compose logs parcels`), « Réponse tardive ignorée ».
4. **Deux instances** : `docker compose up -d --scale pricing=2`, puis plusieurs demandes rapprochées (lancer la commande `curl` ci-dessus dans plusieurs terminaux). Les journaux (`docker compose logs -f pricing`) montrent les deux instances qui se partagent les demandes ; le demandeur ne sait pas laquelle a répondu.

### Pour aller plus loin

1. À la relance du service de tarification, il calcule des prix que plus personne n'attend. Ajouter à la demande la propriété `expiration: String(TIMEOUT_MS)` (durée de vie du message, en millisecondes) : que deviennent les demandes en attente quand la tarification est arrêtée plus de 3 secondes ?
2. RabbitMQ propose une pseudo-queue de réponse, `amq.rabbitmq.reply-to` (*direct reply-to*), qui évite de créer une queue : lire la [documentation](https://www.rabbitmq.com/docs/direct-reply-to) et l'essayer à la place de la queue exclusive.
3. Le service colis redémarre (enregistrement d'un fichier de `src/`) pendant qu'une demande est en cours : que devient la réponse ? Et la queue `amq.gen-…` ?

#### Questions

1. Un appel REST au service de tarification aurait été plus simple. Qu'apporte ici le passage par RabbitMQ ? Dans quel cas ce pattern ne se justifie-t-il pas ?
2. Que faire quand le délai est dépassé : afficher une erreur, afficher un prix par défaut, réessayer ? Qui décide ?

## Points de vigilance

- le `correlationId` de la réponse doit être celui de la demande : le service de tarification le recopie, sans en créer un autre ;
- sans minuteur, une demande sans réponse bloque la requête HTTP indéfiniment ;
- sans `pending.delete()` au délai dépassé, chaque demande échouée reste en mémoire pour toujours ;
- une queue exclusive appartient à la connexion qui l'a créée : à chaque redémarrage du service colis, nouvelle queue `amq.gen-…`, et l'ancienne disparaît avec ses réponses ;
- si RabbitMQ redémarre, les services perdent leur connexion et s'arrêtent : `docker compose restart parcels worker pricing`.

## Commandes utiles

```bash
docker compose up --remove-orphans          # démarrer (arrête les conteneurs des TP précédents)
docker compose logs -f pricing              # journaux du service de tarification
docker compose logs -f parcels              # journaux du service colis (réponses tardives)
docker compose stop pricing                 # arrêter la tarification
docker compose start pricing                # la relancer
docker compose up -d --scale pricing=2      # deux instances
```

## Résultat attendu

- le prix est obtenu par messages, en une demi-seconde environ ;
- une adresse hors zone donne `422`, une tarification arrêtée donne `504` au bout de 3 secondes ;
- une réponse tardive est ignorée sans erreur ;
- deux instances de tarification se partagent les demandes sans changer le demandeur.
