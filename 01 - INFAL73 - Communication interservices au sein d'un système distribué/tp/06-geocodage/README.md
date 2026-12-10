# TP6 : Géocodage des adresses

## Contexte

> **De :** Mona Bilité, directrice technique · **Objet :** les adresses, et le géocodeur
>
> Bonjour,
>
> Pour préparer les tournées, il nous faut les coordonnées GPS de chaque adresse de livraison. On passe par un service de géocodage externe : il met une seconde à répondre, il tombe en panne une fois sur cinq, et il refuse les adresses hors de la métropole.
>
> Pas question que la création d'un colis attende ce service, ni qu'elle échoue quand il est en panne. Le colis est enregistré tout de suite, l'adresse est géocodée « quand on peut ». Et aucune demande ne doit se perdre en route.
>
> Mona

Le service colis ne parle plus directement au géocodeur : il dépose une demande dans une **queue** RabbitMQ, un **worker** la traite à son rythme et dépose le résultat dans une autre queue, que le service colis lit.

![Flux du géocodage](flux-geocodage.svg)

Ce TP reprend le service colis du TP3. Une **rupture de contrat** est déjà en place : `POST /v1/parcels` répond désormais `202 Accepted` (et non plus `201 Created`), avec un colis au nouveau statut `ADDRESS_PENDING`. Les clients de l'API qui attendaient `201` doivent être prévenus.

## Objectif

Mettre en place un traitement asynchrone fiable avec RabbitMQ : comprendre queues et dead-letter exchange, consommer avec acquittement manuel, distinguer erreur temporaire et erreur définitive.

![Carte du système Colibri à la fin du TP](systeme.svg)

En gras : ce que ce TP ajoute au système. En pointillés : ce qui reste à construire.

## Prérequis

- séquences « Systèmes de messagerie » et « Architecture RabbitMQ », et la démo associée ;
- TP3 terminé ;
- Docker et VS Code (voir le [README des TP](../README.md)).

## Ce qui est fourni

```text
01-depart/
  docker-compose.yml       RabbitMQ (ports 5672 et 15672), le service colis, le worker, les écrans
  src/messaging.js         connexion à RabbitMQ : connect(), send(queue, objet), read(message)
  src/geocoder.js          géocodeur simulé : lent, indisponible une fois sur cinq, refuse les codes postaux hors 69
  src/v1.js                POST /parcels : 202, statut ADDRESS_PENDING, demande déposée dans la queue geocoding
  src/server.js            démarrage : connexion, déclaration des queues, lecture des résultats, API
  src/topology.js          assertTopology() : déclaration des queues, fournie, se lit à l'étape 1
  src/worker.js            le worker : étapes 2 et 3
  src/results.js           consumeResults() : étape 4
  src/create-parcels.js    crée des colis en rafale (npm run create -- 50), un sur dix hors zone
  bruno/                   requêtes du TP3, plus 05 (création, 202) et 13 (colis hors zone)
```

Le service colis et le worker sont deux programmes du même dossier, lancés dans deux conteneurs (`parcels` et `worker`). Un message de demande : `{ parcelId, address }` ; un message de résultat : `{ parcelId, location: { latitude, longitude } }`.

L'interface d'administration de RabbitMQ est sur <http://localhost:15672> (utilisateur `colibri`, mot de passe `colibri`) : onglet **Queues and Streams** pour les queues et leurs messages, onglet **Exchanges** pour les exchanges.

## Travail demandé

### Mise en route

1. Dans `01-depart/`, lancer `docker compose up --remove-orphans` : RabbitMQ démarre (une quinzaine de secondes), puis le service colis, puis le worker.
2. Créer un colis avec la requête Bruno `05-creer-un-colis-202` : réponse `202`, statut `ADDRESS_PENDING`.
3. Interface d'administration, onglet **Queues and Streams** : le colis attend dans `geocoding` (colonne **Ready** à 1), personne ne le consomme encore.

### Étape 1 : lire la topologie

`src/topology.js` déclare, au démarrage du service colis comme du worker, les éléments RabbitMQ du géocodage : un exchange `geocoding.dlx` (`fanout`), et trois queues, `geocoding.dlq`, `geocoding` et `geocoding.done`. Lire le fichier et ses commentaires, retrouver chaque élément dans l'interface d'administration (onglets **Exchanges** et **Queues and Streams**), puis répondre :

1. Le service colis et le worker déclarent tous les deux les mêmes queues : pourquoi n'y a-t-il pas de doublon ?
2. Dans la liste des queues, `geocoding` porte la mention **DLX** : que signifie-t-elle ?
3. Un message rejeté de `geocoding` : par où passe-t-il, et où finit-il ?
4. Pourquoi un exchange `fanout`, et une clé de routage vide `''` dans `bindQueue()` ?

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [`assertExchange()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_assertExchange), [`assertQueue()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_assertQueue), [`bindQueue()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_bindQueue) (amqplib) : leurs arguments et options ; les queues sont durables par défaut.
- [Dead Letter Exchanges](https://www.rabbitmq.com/docs/dlx) (RabbitMQ) : où partent les messages rejetés ; l'option amqplib correspondante est `deadLetterExchange`.
- [Exchanges](https://www.rabbitmq.com/docs/exchanges) (RabbitMQ) : les types d'exchange ; un `fanout` envoie à toutes ses queues et ignore la clé de routage (`''`).

<details>
<summary>🆘 Les réponses</summary>

1. « Déclarer » est idempotent : RabbitMQ crée l'élément s'il n'existe pas, sinon il vérifie que les réglages sont les mêmes et ne fait rien. Chaque programme peut donc démarrer en premier.
2. La queue a une *dead-letter exchange* : l'option `deadLetterExchange: 'geocoding.dlx'`.
3. Rejeté sans remise en queue (étape 3), le message part vers l'exchange `geocoding.dlx`, qui le copie dans la queue liée `geocoding.dlq`, où il attend qu'un humain le regarde : aucune demande ne se perd.
4. Un `fanout` envoie tout message à toutes ses queues liées, sans regarder la clé de routage : il n'y a qu'une destination, la clé est donc inutile.

</details>
</details>

### Étape 2 : consommer les demandes

Dans `src/worker.js` :

1. limiter à un le nombre de messages confiés au worker avant acquittement (*prefetch*) ;
2. consommer la queue `geocoding` avec **acquittement manuel** ;
3. pour chaque message : lire `{ parcelId, address }`, appeler `geocode(address)`, envoyer `{ parcelId, location }` dans `geocoding.done`, puis acquitter le message.

Les journaux du worker affichent « CLB-0011 géocodé : … ». Dans l'interface d'administration, `geocoding` se vide et `geocoding.done` se remplit : personne ne lit encore les résultats.

Le géocodeur tombe en panne une fois sur cinq : le worker s'arrête alors sur une erreur `UnavailableError`, avec « Failed running 'src/worker.js' ». Le message en cours n'a pas été acquitté : il revient dans `geocoding`, rien n'est perdu. Enregistrer `src/worker.js` relance le worker ; l'étape 3 règle le problème.

<details>
<summary>💡 Comment consommer avec acquittement manuel ?</summary>

Avec l'acquittement manuel, RabbitMQ garde le message tant que le worker n'a pas confirmé l'avoir traité.

L'ordre compte : acquitter **après** avoir envoyé le résultat, sinon un arrêt entre les deux perdrait le message.

```text
ne confier qu'un message à la fois au worker
consommer geocoding, sans acquittement automatique :
  pour chaque message :
    lire parcelId et address
    géocoder l'adresse (en attendant le résultat)
    envoyer { parcelId, location } dans geocoding.done
    acquitter le message
```

`read(message)` donne l'objet JSON, `send('geocoding.done', objet)` envoie la réponse : les deux sont fournis.

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [`prefetch()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_prefetch), [`consume()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_consume), [`ack()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_ack) (amqplib) : limiter, consommer, acquitter ; l'option `noAck` de `consume()`.
- [Consumer Acknowledgements](https://www.rabbitmq.com/docs/confirms) (RabbitMQ) : ce que devient un message non acquitté.
- [Work Queues](https://www.rabbitmq.com/tutorials/tutorial-two-javascript) (tutoriel RabbitMQ, JavaScript) : le même schéma, pas à pas.

<details>
<summary>🆘 Toujours coincé ?</summary>

```js
// Un seul message non acquitté à la fois : un worker lent ne monopolise pas la queue
await channel.prefetch(1);

await channel.consume('geocoding', async (message) => {
  const { parcelId, address } = read(message);
  const location = await geocode(address);
  send('geocoding.done', { parcelId, location });

  // Acquittement après l'envoi du résultat : un arrêt avant cette ligne remet le message en queue
  channel.ack(message);
  console.log(`[${name}] ${parcelId} géocodé : ${location.latitude}, ${location.longitude}`);
}, { noAck: false });
```

</details>
</details>
</details>

### Étape 3 : erreurs temporaires et définitives

`geocode()` lève deux sortes d'erreurs :

- `UnavailableError`, **temporaire** : le service est en panne, un nouvel essai peut réussir ;
- `InvalidAddressError`, **définitive** : l'adresse est hors zone, réessayer ne changera rien.

Entourer le traitement d'un `try / catch` : une erreur définitive rejette le message **sans** le remettre en queue (il part dans `geocoding.dlq`) ; une erreur temporaire le rejette **en le remettant** en queue.

Lancer `docker compose exec parcels npm run create -- 20` : des lignes « remis en queue » apparaissent, suivies du succès du même colis ; les colis hors zone finissent dans `geocoding.dlq` (bouton **Get messages** de la queue pour lire leur contenu).

<details>
<summary>💡 Comment rejeter un message ?</summary>

Rejeter un message, c'est l'inverse d'acquitter : `channel.nack()`.

Son dernier argument dit s'il faut le remettre en queue ; sans remise, il part vers l'exchange déclaré par `deadLetterExchange`.

```text
pour chaque message :
  essayer :
    géocoder, envoyer le résultat, acquitter
  en cas d'erreur :
    adresse invalide (définitive) : rejeter sans remise en queue, il part en geocoding.dlq
    autre erreur (temporaire) : rejeter avec remise en queue, un nouvel essai suivra
```

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [`nack()`](https://amqp-node.github.io/amqplib/channel_api.html#channel_nack) (amqplib) : ses arguments `allUpTo` (à laisser à `false`) et `requeue`.
- [Dead Letter Exchanges](https://www.rabbitmq.com/docs/dlx) (RabbitMQ) : un message rejeté sans remise en queue devient une « lettre morte ».
- [`instanceof`](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Operators/instanceof) (MDN) : tester la classe d'une erreur.
- [`try...catch`](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Statements/try...catch) (MDN) : intercepter l'erreur de `geocode()`.

<details>
<summary>🆘 Toujours coincé ?</summary>

```js
await channel.consume('geocoding', async (message) => {
  const { parcelId, address } = read(message);
  try {
    const location = await geocode(address);
    send('geocoding.done', { parcelId, location });
    channel.ack(message);
    console.log(`[${name}] ${parcelId} géocodé : ${location.latitude}, ${location.longitude}`);
  } catch (error) {
    // instanceof : la classe de l'erreur dit si un nouvel essai a un sens
    if (error instanceof InvalidAddressError) {
      // Erreur définitive : requeue à false, le message part en lettre morte (geocoding.dlq)
      channel.nack(message, false, false);
      console.log(`[${name}] ${parcelId} rejeté : ${error.message}`);
    } else {
      // Erreur temporaire : requeue à true, le message revient dans geocoding
      channel.nack(message, false, true);
      console.log(`[${name}] ${parcelId} remis en queue : ${error.message}`);
    }
  }
}, { noAck: false });
```

</details>
</details>
</details>

### Étape 4 : mettre à jour le colis

Dans `src/results.js`, `consumeResults(channel)` lit la queue `geocoding.done`. Pour chaque résultat : retrouver le colis (`findParcel`), lui ajouter `location`, le passer en `READY`, mettre à jour `updatedAt`, puis acquitter. Seul un colis encore `ADDRESS_PENDING` est mis à jour : RabbitMQ garantit une livraison « au moins une fois », et un résultat reçu deux fois ne doit pas ramener en `READY` un colis déjà parti. Un colis inconnu (le service colis a redémarré et perdu ses données en mémoire) ou déjà localisé : acquitter quand même, et le signaler dans les journaux.

Écran Client, en v2 : suivre un colis juste créé. Il passe seul de « Adresse à vérifier » à « Prêt au départ », et la ligne « Coordonnées » apparaît.

<details>
<summary>💡 Comment prévenir l'écran Client ?</summary>

L'écran Client suit le colis par le flux SSE du TP3.

Il suffit de publier un événement de suivi pour qu'il recharge la fiche : `tracking.emit('event', { parcelId, status, label: 'Adresse localisée', at })`.

Sans cet événement, le colis est bien à jour, mais l'écran ne le sait qu'au prochain « Suivre ».

```text
consommer geocoding.done, avec acquittement manuel :
  pour chaque résultat :
    chercher le colis
    s'il existe et attend encore son adresse :
      ajouter location, passer en READY, mettre à jour la date
      publier l'événement de suivi
    sinon : l'écrire dans les journaux
    acquitter dans tous les cas
```

<details>
<summary>📖 Que lire dans la documentation ?</summary>

- [Reliability Guide](https://www.rabbitmq.com/docs/reliability) (RabbitMQ) : la livraison « au moins une fois », et pourquoi un consommateur doit supporter les doublons.
- [Chaînage optionnel](https://developer.mozilla.org/fr/docs/Web/JavaScript/Reference/Operators/Optional_chaining) (MDN) : `parcel?.status` vaut `undefined` au lieu de lever une erreur si `parcel` est absent.

<details>
<summary>🆘 Toujours coincé ?</summary>

```js
export async function consumeResults(channel) {
  await channel.consume('geocoding.done', (message) => {
    const { parcelId, location } = read(message);
    const parcel = findParcel(parcelId);

    // ?. : colis inconnu et colis déjà localisé tombent tous deux dans le else
    // Traitement idempotent : un résultat reçu deux fois ne change rien la seconde fois
    if (parcel?.status === 'ADDRESS_PENDING') {
      parcel.location = location;
      parcel.status = 'READY';
      parcel.updatedAt = new Date().toISOString();
      // Événement de suivi : le flux SSE du TP3 prévient l'écran Client
      tracking.emit('event', { parcelId, status: parcel.status, label: 'Adresse localisée', at: parcel.updatedAt });
    } else {
      console.log(`Résultat de géocodage ignoré (colis inconnu ou déjà localisé) : ${parcelId}`);
    }

    // Acquitter même un résultat ignoré : sinon il reviendrait sans fin
    channel.ack(message);
  }, { noAck: false });
}
```

</details>
</details>
</details>

### Vérifications

Observer dans l'interface d'administration (onglet **Queues and Streams**, colonnes **Ready** et **Unacked**). `npm run create -- N` se lance dans le conteneur : `docker compose exec parcels npm run create -- N`.

1. **Worker arrêté pendant un traitement** : `npm run create -- 8`, puis aussitôt `docker compose stop worker`. Le message en cours (**Unacked** à 1) revient dans **Ready** : rien n'est perdu. `docker compose start worker` : tout est traité.
2. **Deux workers** : `docker compose up -d --scale worker=2`, puis `npm run create -- 10`. Les journaux (`docker compose logs -f worker`) montrent les deux workers qui se partagent les colis. Avec un *prefetch* à 1, un worker lent ne garde pas plusieurs messages pour lui.
3. **Worker absent** : `docker compose stop worker`, puis `npm run create -- 50`. L'API répond toujours `202`, sans ralentir ; les 50 demandes attendent dans `geocoding`. `docker compose start worker` : la file se vide.
4. **Hors zone** : requête Bruno `13-colis-hors-zone` ; le colis reste en `ADDRESS_PENDING`, sa demande est dans `geocoding.dlq`.

### Pour aller plus loin

#### Bonus : nouvel essai après un délai

Remettre aussitôt en queue un message dont le service est en panne, c'est le réessayer tout de suite, et peut-être sans fin. Mieux : attendre 5 secondes, et abandonner (DLQ) au troisième échec.

Principe : une queue `geocoding.retry` sert de salle d'attente. Ses messages ont une durée de vie de 5 secondes ; à expiration, RabbitMQ les renvoie dans `geocoding`. Le nombre d'essais voyage dans un en-tête du message.

<details>
<summary>💡 Par où commencer ?</summary>

- Dans `assertTopology()`, déclarer `geocoding.retry` avec les options `messageTtl: 5000` (durée de vie en millisecondes), `deadLetterExchange: ''` (l'exchange par défaut, qui route vers la queue dont le nom est la clé de routage) et `deadLetterRoutingKey: 'geocoding'`.
- Dans le worker, en cas d'erreur temporaire : lire le nombre d'essais dans `message.properties.headers?.['x-attempts']` (absent au premier essai) ; au troisième échec, rejeter sans remise en queue ; sinon, envoyer une copie du message dans `geocoding.retry` avec l'en-tête augmenté (`channel.sendToQueue(queue, message.content, { persistent: true, headers: { ... } })`), puis acquitter l'original.

<details>
<summary>🆘 Toujours coincé ?</summary>

Dans `src/topology.js` :

```js
await channel.assertQueue('geocoding.retry', {
  messageTtl: 5000,
  deadLetterExchange: '',
  deadLetterRoutingKey: 'geocoding',
});
```

Dans `src/worker.js`, à la place de la remise en queue :

```js
const attempts = (message.properties.headers?.['x-attempts'] ?? 0) + 1;
if (attempts >= 3) {
  channel.nack(message, false, false);
  console.log(`[${name}] ${parcelId} abandonné après ${attempts} essais : ${error.message}`);
} else {
  channel.sendToQueue('geocoding.retry', message.content, { persistent: true, headers: { 'x-attempts': attempts } });
  channel.ack(message);
  console.log(`[${name}] ${parcelId} nouvel essai dans 5 s (essai ${attempts}) : ${error.message}`);
}
```

</details>
</details>

#### Questions

1. Le worker aurait pu mettre à jour le colis par un appel `PATCH /v1/parcels/{id}`, au lieu de passer par `geocoding.done`. Plus simple ? Que se passe-t-il quand le service colis est arrêté ?
2. Un colis hors zone reste en `ADDRESS_PENDING` pour toujours. Que proposer au marchand ? Qui lit `geocoding.dlq`, et que fait-il de ses messages ?
3. Le worker envoie le résultat, puis tombe avant d'avoir acquitté. Que se passe-t-il au redémarrage ? Est-ce grave ici ?

## Points de vigilance

- `ack` seulement **après** l'envoi du résultat : acquitter d'abord, c'est perdre la demande si le worker tombe entre les deux ;
- une queue déjà déclarée avec d'autres options (par exemple sans `deadLetterExchange`) fait échouer la nouvelle déclaration (`PRECONDITION_FAILED`) : supprimer la queue dans l'interface d'administration (bouton **Delete** en bas de sa page), ou repartir de zéro avec `docker compose down` puis `up` ;
- un message envoyé vers une queue qui n'existe pas est perdu sans erreur : déclarer les queues des deux côtés, producteur et consommateur ;
- si RabbitMQ redémarre, le service colis et le worker perdent leur connexion et s'arrêtent : `docker compose restart parcels worker` ;
- les colis sont en mémoire : un redémarrage du service colis (à chaque enregistrement de `src/`) efface les colis créés, mais pas les messages en attente dans RabbitMQ.

## Commandes utiles

```bash
docker compose up --remove-orphans               # démarrer (arrête les conteneurs des TP précédents)
docker compose logs -f worker                    # journaux du worker
docker compose exec parcels npm run create -- 20 # créer 20 colis
docker compose stop worker                       # arrêter le worker
docker compose start worker                      # le relancer
docker compose up -d --scale worker=2            # deux workers
docker compose down                              # tout arrêter, queues comprises
```

## Résultat attendu

- `POST /v1/parcels` répond `202` immédiatement, que le worker tourne ou non ;
- les adresses valides sont géocodées : colis en `READY` avec `location` ;
- les adresses hors zone finissent dans `geocoding.dlq` ;
- un worker arrêté en plein traitement ne fait perdre aucun message.
