# Démo : Kafka, deux groupes de consommateurs et rejeu

## Objectif

Montrer le publish/subscribe à la manière de Kafka : un producteur publie des événements dans un topic, chaque groupe de consommateurs les lit tous, à son rythme, et les messages restent dans le topic après lecture, ce qui permet de rattraper un retard ou de tout relire. Exemple générique : des commandes d'une boutique, lues par la facturation et par les notifications, sans lien avec Colibri. À comparer avec la démo RabbitMQ (queue : un message, un seul consommateur, retiré après `ack`) et avec le TP 8 (publish/subscribe avec RabbitMQ).

## Points clés à faire passer

- le producteur publie un **événement** (« commande passée ») sans savoir qui le lira ;
- un **groupe** de consommateurs (`groupId`) reçoit tous les messages ; deux groupes en reçoivent chacun une copie ;
- les messages sont **conservés** : lire ne retire rien du topic (durée de rétention configurable, 7 jours par défaut) ;
- Kafka retient, par groupe, la position atteinte (**offset**) : un groupe arrêté reprend là où il s'était arrêté ;
- **rejeu** : un nouveau groupe peut lire le topic depuis le début (`EARLIEST`), par exemple un service ajouté après coup ;
- un topic est découpé en **partitions** (une seule ici) : l'ordre est garanti dans une partition, la clé du message choisit sa partition.

## Projet

Le projet est dans `projet/` :

```
projet/
  docker-compose.yml   # kafka (mode KRaft, sans ZooKeeper), deps (npm install), producer, consumer
  package.json         # dépendance @platformatic/kafka
  producer.js          # publie 5 commandes dans le topic orders (numéro de départ en argument)
  consumer.js          # lit le topic orders pour le groupe passé en argument
```

Client Kafka : [`@platformatic/kafka`](https://github.com/platformatic/kafka), en JavaScript pur (sans module natif à compiler) ; les messages se lisent avec `for await`, comme le générateur asynchrone de la démo 02.

## Déroulé détaillé

Prévoir trois terminaux, tous placés dans `projet/` :

```bash
cd projet
```

### 1. Publier les premières commandes (terminal 1)

```bash
docker compose run --rm producer
```

→ Le premier lancement démarre Kafka et installe les dépendances (une trentaine de secondes), puis :

```
[producteur] CMD-1 publiée
...
[producteur] CMD-5 publiée
```

Le producteur s'arrête : personne n'a encore lu ces messages.

### 2. Démarrer deux groupes (terminaux 2 et 3)

```bash
docker compose run --rm consumer facturation
```

```bash
docker compose run --rm consumer notification
```

→ Chacun des deux lit les 5 commandes, publiées **avant** son démarrage :

```
[facturation] à l'écoute du topic orders
[facturation] offset 0 : CMD-1, 10 €
...
[facturation] offset 4 : CMD-5, 50 €
```

Même affichage pour `notification`. Les deux groupes ont reçu chacun tous les messages.

### 3. Publier en direct (terminal 1)

```bash
docker compose run --rm producer 6
```

→ `CMD-6` à `CMD-10` arrivent aussitôt dans les deux terminaux, offsets `5` à `9`.

### 4. Arrêter un groupe, publier, le relancer

* `Ctrl + C` dans le terminal 2 : `[facturation] arrêté` ;
* terminal 1 : `docker compose run --rm producer 11` ; seul `notification` affiche `CMD-11` à `CMD-15` ;
* terminal 2 : `docker compose run --rm consumer facturation`.

→ La facturation rattrape exactement ce qu'elle a manqué, ni plus ni moins :

```
[facturation] à l'écoute du topic orders
[facturation] offset 10 : CMD-11, 110 €
...
[facturation] offset 14 : CMD-15, 150 €
```

Avec une queue RabbitMQ, ces messages auraient attendu dans la queue du service ; ici, ils sont dans le topic, et Kafka sait jusqu'où ce groupe avait lu.

### 5. Rejeu : un nouveau groupe

`Ctrl + C` dans le terminal 2, puis :

```bash
docker compose run --rm consumer audit
```

→ Le groupe `audit`, qui n'a jamais rien lu, reçoit tout l'historique, de `offset 0 : CMD-1` à `offset 14 : CMD-15`.

Question au groupe : quel service Colibri aurait besoin de ce rejeu ? (Par exemple un service de statistiques ajouté après la mise en production, ou un service corrigé qui doit retraiter les événements.)

### 6. Arrêter

`Ctrl + C` dans les terminaux ouverts, puis :

```bash
docker compose down
```

Le topic n'est pas stocké dans un volume : il disparaît avec le conteneur, la démo repart de zéro au lancement suivant.

## Piège à éviter

* Publier avant de lancer le premier consommateur (étape 1) : le producteur crée le topic `orders` ; un consommateur lancé avant cherche un topic qui n'existe pas encore.
* Arrêter les consommateurs avec `Ctrl + C`, pas en tuant le conteneur : la fermeture propre enregistre l'offset et quitte le groupe ; sinon Kafka attend l'expiration de la session de l'ancien membre, et le consommateur relancé du même groupe reste muet pendant ce temps.
* Ne pas entrer dans les partitions multiples et les consommateurs d'un même groupe qui se les partagent : le fait que la démo n'en utilise qu'une suffit à poser la notion.
