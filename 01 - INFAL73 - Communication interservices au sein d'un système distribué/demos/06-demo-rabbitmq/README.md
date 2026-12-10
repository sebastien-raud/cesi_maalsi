# Démo : RabbitMQ, une queue et deux consommateurs

## Objectif

Montrer le fonctionnement d'une file de tâches avec RabbitMQ : un producteur dépose des messages sans savoir qui les traitera, deux consommateurs identiques se les répartissent, et un message non acquitté n'est jamais perdu, même si son consommateur tombe en plein traitement. Exemple générique : des rapports à générer, sans lien avec Colibri. Le TP 6 applique le même schéma au géocodage des adresses.

## Points clés à faire passer

- le producteur et les consommateurs ne se connaissent pas : ils partagent seulement le nom de la queue (`tasks`) et le format du message ;
- **répartition** : chaque message va à un seul consommateur, ajouter un worker augmente le débit sans toucher au producteur ;
- **prefetch(1)** : un worker occupé ne reçoit pas de nouvelle tâche ; sans lui, RabbitMQ distribue tout d'avance ;
- **acquittement manuel** : un message livré reste « non acquitté » (*Unacked*) jusqu'au `ack` ; si la connexion du worker tombe avant, RabbitMQ le relivre à un autre (`redelivered`) ;
- conséquence : une tâche peut être traitée deux fois (livraison *at-least-once*), le traitement doit le supporter (idempotence, vue au TP 6) ;
- queue `durable` et messages `persistent` : ils survivent à un redémarrage du broker.

## Projet

Le projet est dans `projet/` :

```
projet/
  docker-compose.yml   # rabbitmq (avec interface d'administration), deps (npm install), worker x 2, producer
  package.json         # dépendance amqplib
  producer.js          # envoie 10 tâches dans la queue tasks, puis s'arrête
  worker.js            # consomme la queue : prefetch(1), 3 s par tâche, ack manuel
```

## Déroulé détaillé

### 1. Lancer le broker et les deux workers

Dans un premier terminal :

```bash
cd projet
docker compose up worker
```

→ RabbitMQ démarre (une vingtaine de secondes), `deps` installe les dépendances puis s'arrête, et les deux workers se connectent :

```
worker-1  | prêt, en attente de tâches
worker-2  | prêt, en attente de tâches
```

### 2. Ouvrir l'interface d'administration

[http://localhost:15672](http://localhost:15672), utilisateur `demo`, mot de passe `demo`. Onglet **Queues and Streams** : la queue `tasks`, vide ; onglet **Connections** : les deux workers.

### 3. Lire `producer.js` et `worker.js`

* `producer.js` : connexion, canal, `assertQueue('tasks', { durable: true })`, 10 `sendToQueue` avec `persistent: true` ;
* `worker.js` : même `assertQueue`, `prefetch(1)`, `consume` avec `noAck: false`, 3 s de traitement simulé, puis `ack`.

### 4. Envoyer les 10 tâches

Dans un second terminal :

```bash
docker compose run --rm producer
```

→ Le producteur envoie tout et s'arrête aussitôt :

```
[producteur] tâche 1 envoyée
...
[producteur] tâche 10 envoyée
```

Dans le premier terminal, les tâches se répartissent, une à la fois par worker :

```
worker-2  | début tâche 1
worker-1  | début tâche 2
worker-2  | fin tâche 1
worker-2  | début tâche 3
worker-1  | fin tâche 2
worker-1  | début tâche 4
...
```

Dans l'interface, la queue `tasks` affiche des messages *Ready* (en attente) et 2 *Unacked* (en cours, un par worker).

### 5. Arrêter brutalement un worker pendant une tâche

Juste après une ligne `début tâche ...` de `worker-1`, dans le second terminal :

```bash
docker kill demo-rabbitmq-worker-1
```

→ La tâche en cours de `worker-1` n'a pas été acquittée : RabbitMQ la relivre à `worker-2`, qui termine seul la file :

```
worker-1 exited with code 137
worker-2  | début tâche 4 (relivrée)
worker-2  | fin tâche 4
worker-2  | début tâche 5
...
worker-2  | fin tâche 10
```

Question au groupe : la tâche 4 a-t-elle été traitée une ou deux fois ? (Commencée deux fois, terminée une fois ; si `worker-1` était tombé juste après son traitement mais avant le `ack`, elle aurait été traitée deux fois.)

`docker kill` simule une panne : le worker s'arrête sans prévenir, en pleine tâche.

### 6. Arrêter

`Ctrl + C` dans le premier terminal, puis :

```bash
docker compose down
```

## Piège à éviter

Lancer le producteur **après** les workers (étape 4) : s'il est lancé avant, les tâches attendent dans la queue, ce qui montre la durabilité mais brouille la répartition. Ne pas montrer d'exchange ni de routage ici (exchange par défaut, publication directe dans la queue) : le publish/subscribe avec exchange est l'objet du TP 8 et de la démo Kafka.
