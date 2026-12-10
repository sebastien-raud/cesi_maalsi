---
title: Systèmes de messagerie
---

# Systèmes de messagerie

Brokers, messages et choix d'un système

---

## Historique

<img class="schema h-130" src="./public/msg-historique.svg" alt="Frise de 1993 à 2024 : MQSeries, JMS, MQTT, AMQP, Amazon SQS, RabbitMQ, Kafka, Redis Streams, Valkey">

<!--
Les files de messages viennent du monde bancaire et industriel, bien avant le web.

- 1993 : IBM MQSeries (aujourd'hui IBM MQ) : des files fiables entre gros systèmes hétérogènes.
- 1998 : JMS, une API Java commune à tous les brokers (pas un protocole réseau).
- 1999 : MQTT, écrit par Andy Stanford-Clark (IBM) et Arlen Nipper pour surveiller des oléoducs par satellite : peu de bande passante, peu d'énergie.
- 2003 : AMQP naît chez JPMorgan Chase : un protocole ouvert, pour ne plus dépendre d'un éditeur. Norme ISO en 2014.
- 2006 : Amazon SQS, une file sans serveur à gérer.
- 2007 : RabbitMQ, implémentation d'AMQP écrite en Erlang.
- 2011 : LinkedIn publie Kafka : un journal distribué plutôt qu'une file.
- 2018 : Redis 5 ajoute les Streams.
- 2024 : Redis change de licence ; la Linux Foundation lance Valkey.
-->

---

## Le principe

- Un **intermédiaire**, le broker, reçoit les messages du **producteur**
- Il les garde, puis les remet au **consommateur**
- Le producteur **continue** sans attendre le traitement

<!-- Rappel du modèle asynchrone vu au jour 1. Le broker est un service à part entière, avec son propre stockage. -->

---

## Trois découplages

<img class="schema" src="./public/msg-decouplage.svg" alt="Dans le temps : le consommateur arrêté, les messages attendent ; dans l'espace : le producteur ne connaît que le broker, qui sert trois consommateurs ; dans le rythme : un pic d'arrivées est traité à débit régulier">

<!--
- Temps : une maintenance du consommateur ne fait pas échouer le producteur.
- Espace : ajouter un consommateur ne change pas le producteur.
- Rythme : le broker sert de tampon pendant un pic (soldes, fin de mois).
-->

---

## Les contreparties

- Un composant de plus à **exploiter** : supervision, sauvegarde, mises à jour
- **Cohérence à terme** : le résultat n'est pas immédiat
- Débogage plus difficile : suivre un message **d'un service à l'autre**
- Pas de réponse directe : à construire (`replyTo`, `correlationId`)

<!-- Le broker devient un point central : s'il tombe, tout s'arrête. D'où les grappes (clusters) et la réplication, au prix d'une exploitation plus lourde. -->

---

## Structure d'un message

<img class="schema" src="./public/msg-structure.svg" alt="Un message en trois parties : en-têtes techniques (identifiant, horodatage, type de contenu, correlationId, replyTo, durée de vie, priorité), propriétés métier (type d'événement, version du schéma), corps (les données)">

<!--
- Les en-têtes servent au broker et au transport : le broker ne lit jamais le corps.
- `correlationId` relie une réponse à sa demande ; `replyTo` dit où répondre.
- La version du schéma permet de faire évoluer le format sans casser les consommateurs.
- Corps : JSON le plus souvent ; Avro ou Protobuf pour les gros volumes.
-->

---

## File ou journal

<img class="schema" src="./public/msg-file-journal.svg" alt="Une file : le message acquitté est supprimé ; un journal : les messages restent numérotés et chaque lecteur garde sa position">

<!--
Deux familles de systèmes :
- la file (RabbitMQ, SQS, JMS) : un message est remis à un consommateur, puis supprimé ;
- le journal (Kafka, Redis Streams) : les messages restent pendant une durée de conservation ; chaque lecteur avance à son rythme et peut revenir en arrière.
-->

---

## Comparatif (1/2)

<div class="text-[28px]">

| Système | Modèle | Points forts | Cas d'usage |
| --- | --- | --- | --- |
| **RabbitMQ** | broker, queues et exchanges | routage riche, acquittement fin, simple à démarrer | tâches, intégration, request-reply |
| **Kafka** | journal distribué, partitions | débit très élevé, rejeu, conservation longue | flux d'événements, analytique |
| **ActiveMQ** | broker JMS | standard Java, serveurs d'application | applications Java d'entreprise |

</div>

<!-- RabbitMQ parle AMQP, MQTT et STOMP ; Kafka a son propre protocole ; ActiveMQ parle JMS, AMQP, STOMP et MQTT. -->

---

## Comparatif (2/2)

<div class="text-[28px]">

| Système | Modèle | Points forts | Cas d'usage |
| --- | --- | --- | --- |
| **SQS / SNS** | service cloud AWS | aucune exploitation, payé à l'usage | applications sur AWS |
| **Mosquitto** | broker MQTT léger | très faible consommation | objets connectés |
| **Redis, Valkey** | base en mémoire : Pub/Sub, Streams | simple, très rapide, aussi utilisé comme cache | diffusion éphémère, files légères |

</div>

<!-- SQS est une file, SNS une diffusion (publish/subscribe) : on les combine souvent. Équivalents chez les autres fournisseurs : Google Pub/Sub, Azure Service Bus. -->

---

## Redis et Valkey

- **Pub/Sub** : pas de stockage, un abonné absent **perd** les messages
- **Streams** : un journal, avec groupes de consommateurs et acquittement
- Données **en mémoire** : la persistance peut perdre les dernières écritures
- Pas de file des messages en échec (**dead-letter**) native
- Licence modifiée en 2024 : **Valkey**, fork libre et compatible

<!-- Redis 8 (2025) ajoute la licence AGPL, mais Valkey, soutenu par la Linux Foundation et les grands fournisseurs cloud, reste l'alternative sous licence BSD. BullMQ construit des files de tâches au-dessus de Redis. -->

---

## Choisir selon la problématique

<div class="text-[30px]">

| Besoin | Choix |
| --- | --- |
| Rejouer les messages, gros volumes | **Kafka** |
| Routage complexe, tâches à répartir, request-reply | **RabbitMQ** |
| Objets connectés, réseau limité | **MQTT** |
| Besoin simple, sans ajouter de broker | **Redis, Valkey** |
| Pas d'équipe d'exploitation | **service cloud** |

</div>

---

## Les critères à peser

- **Fiabilité** : un message peut-il se perdre ?
- **Disponibilité** : que se passe-t-il si un nœud tombe ?
- **Performance** : débit et latence attendus
- **Coût** d'exploitation : compétences, serveurs, supervision
- **Dépendance** au fournisseur : protocole ouvert ou propriétaire

<!-- Un protocole ouvert (AMQP, MQTT) permet de changer de broker ; une API propriétaire (SQS, Kafka) lie au produit. -->

---

## À retenir

- Le broker **découple** dans le temps, l'espace et le rythme
- Un message : des **en-têtes**, des **propriétés**, un **corps**
- **File** : lu puis supprimé ; **journal** : conservé et relisible
- Le choix dépend du **besoin**, pas de la mode

---

## Des questions ?

---

## Sources

- [RabbitMQ](https://www.rabbitmq.com/docs) · [Apache Kafka](https://kafka.apache.org/documentation/) · [AMQP (Wikipedia)](https://en.wikipedia.org/wiki/Advanced_Message_Queuing_Protocol)
- [MQTT (Wikipedia)](https://en.wikipedia.org/wiki/MQTT) · [Redis Streams](https://redis.io/docs/latest/develop/data-types/streams/) · [Valkey](https://valkey.io/)
- [Enterprise Integration Patterns : messagerie](https://www.enterpriseintegrationpatterns.com/patterns/messaging/)
