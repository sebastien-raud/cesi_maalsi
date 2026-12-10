---
title: Garanties et bilan
---

# Garanties et bilan

Livraison des messages, retour sur les choix

---

## Historique

<img class="schema h-130" src="/gar-historique.svg" alt="Frise de 1975 à 2017 : problème des deux généraux, horloges logiques de Lamport, résultat FLP, théorème CAP, cohérence à terme, exactly-once dans Kafka">

<!--
La fiabilité des échanges est un problème théorique ancien :
- 1975 : le problème des deux généraux (Akkoyunlu, Ekanadham et Huber, nommé ainsi par Jim Gray en 1978) : sur un canal qui perd des messages, deux parties ne peuvent jamais être sûres d'être d'accord.
- 1978 : Lamport ordonne les événements sans horloge commune.
- 1985 : Fischer, Lynch et Paterson (FLP) : pas de consensus garanti si un seul processus peut tomber, dans un système asynchrone.
- 2000 : Brewer énonce CAP (démontré en 2002) : en cas de coupure réseau, choisir entre cohérence et disponibilité.
- 2008 : Werner Vogels (Amazon) popularise la cohérence à terme.
- 2017 : Kafka 0.11 annonce l'exactly-once, à l'intérieur de Kafka.
-->

---

## Où tout peut mal tourner

<img class="schema h-120" src="/gar-pannes.svg" alt="Trois points de panne : entre producteur et broker, au redémarrage du broker, entre broker et consommateur avant l'acquittement">

<!-- Point 1 : RabbitMQ propose les « publisher confirms », Kafka l'option acks, pour que le producteur sache que le broker a bien reçu. Sans réponse, il renvoie : d'où un doublon possible. -->

---

## Trois garanties

<div class="text-[30px]">

| Garantie | Principe | Risque | Exemple |
| --- | --- | --- | --- |
| **At-most-once** | envoyé une fois, sans nouvelle tentative | perte | statistiques de visites |
| **At-least-once** | nouvelle tentative jusqu'à l'acquittement | doublon | e-mail de notification |
| **Exactly-once** | ni perte ni doublon | coût, complexité | paiement |

</div>

Exactly-once, en pratique : **at-least-once** et consommateur **idempotent** (un message traité deux fois a le même effet qu'une fois)

<!-- Le choix se fait par flux : perdre une statistique est acceptable, débiter deux fois un client ne l'est pas. Idempotence : mémoriser l'identifiant des messages traités, ou poser une condition sur l'état (UPDATE ... WHERE status = 'PENDING'). -->

---

## Quel modèle pour quel besoin ?

<div class="text-[28px]">

| Besoin | Modèle |
| --- | --- |
| Lire ou modifier une ressource, API publique | **REST** |
| Agréger des données pour des fronts aux besoins variés | **GraphQL** |
| Communication interne performante, contrat fort, flux | **gRPC** |
| Pousser des mises à jour vers un navigateur | **SSE** |
| Échange temps réel dans les deux sens | **WebSocket** |
| Prévenir un système externe | **Webhook** |
| Traitement différé, absorption des pics | **Queue** |
| Diffuser un événement à plusieurs services | **Publish/subscribe** |

</div>

---

## Solutions et cas d'usage (1/2)

<div class="text-[28px]">

| Solution | Modèle | Cas d'usage |
| --- | --- | --- |
| **REST** (HTTP, JSON) | requête et réponse | API publique, CRUD, intégration |
| **GraphQL** | requête et réponse, schéma | fronts aux besoins variés, agrégation |
| **gRPC** | appel de procédure, flux | appels internes, faible latence, contrat fort |
| **SSE** | flux serveur vers client | notifications, suivi en direct |
| **WebSocket** | flux dans les deux sens | chat, collaboration, jeu |
| **Webhook** | requête HTTP inversée | paiement, dépôt Git, intégration SaaS |

</div>

---

## Solutions et cas d'usage (2/2)

<div class="text-[28px]">

| Solution | Modèle | Cas d'usage |
| --- | --- | --- |
| **RabbitMQ** | queues, exchanges | tâches de fond, routage, request-reply |
| **Kafka** | journal partitionné | flux d'événements, gros volumes, rejeu |
| **MQTT** (Mosquitto) | publish/subscribe léger | objets connectés, réseau limité |
| **Redis, Valkey** | Pub/Sub, Streams | diffusion éphémère, files légères |
| **SQS, SNS** | file et diffusion gérées | applications cloud, sans exploitation |

</div>

---

## À retenir

- Choisir sa **garantie** par flux : perte, doublon ou coût
- En pratique : **at-least-once** et consommateur **idempotent**
- Pas de solution universelle : un **besoin**, un modèle, une solution
- Un système réel **combine** plusieurs modèles

---

## Pour aller plus loin

---

## Bibliothèques : synchrone et temps réel

<div class="text-[28px]">

| Langage | Serveur REST | gRPC | WebSocket, SSE |
| --- | --- | --- | --- |
| **JavaScript** | Fastify, Express | `@grpc/grpc-js` | `ws` |
| **Java** | Spring Boot, Quarkus | grpc-java | Spring WebSocket |
| **C#** | ASP.NET Core | Grpc.AspNetCore | SignalR |
| **Go** | `net/http`, Gin | grpc-go | gorilla/websocket |
| **Python** | FastAPI, Django REST | grpcio | websockets |
| **PHP** | Symfony, Laravel | extension grpc, RoadRunner | Laravel Reverb, Mercure |

</div>

<!-- PHP : l'extension grpc sert de client ; un serveur gRPC en PHP passe par RoadRunner, un serveur d'application écrit en Go. Mercure est un hub SSE, utilisé par Symfony. -->

---

## Bibliothèques : messagerie

<div class="text-[28px]">

| Langage | RabbitMQ | Kafka | MQTT |
| --- | --- | --- | --- |
| **JavaScript** | amqplib | `@platformatic/kafka` | MQTT.js |
| **Java** | Spring AMQP | kafka-clients, Spring Kafka | Eclipse Paho |
| **C#** | RabbitMQ.Client, MassTransit | Confluent.Kafka | MQTTnet |
| **Go** | amqp091-go | franz-go | Eclipse Paho |
| **Python** | pika, aio-pika | confluent-kafka | paho-mqtt |
| **PHP** | php-amqplib, Symfony Messenger | php-rdkafka | php-mqtt/client |

</div>

<!-- MassTransit (C#) et Symfony Messenger (PHP) ajoutent une couche au-dessus du broker : retry, dead-letter, sérialisation. Plusieurs clients Kafka s'appuient sur librdkafka, la bibliothèque C de Confluent. -->

---

## Des questions ?

---

## Sources

- [Two Generals' Problem (Wikipedia)](https://en.wikipedia.org/wiki/Two_Generals%27_Problem) · [CAP (Wikipedia)](https://en.wikipedia.org/wiki/CAP_theorem) · [Eventually Consistent (Vogels)](https://queue.acm.org/detail.cfm?id=1466448)
- [Fiabilité (RabbitMQ)](https://www.rabbitmq.com/docs/reliability) · [Sémantique de livraison (Kafka)](https://kafka.apache.org/documentation/#semantics)
- [Idempotent Receiver (EIP)](https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html)
- [RoadRunner gRPC](https://packagist.org/packages/roadrunner/grpc) · [Laravel Reverb](https://laravel.com/docs/reverb) · [Mercure (Symfony)](https://symfony.com/doc/current/mercure.html) · [php-amqplib](https://packagist.org/packages/php-amqplib/php-amqplib) · [php-rdkafka](https://packagist.org/packages/rdkafka/rdkafka)
