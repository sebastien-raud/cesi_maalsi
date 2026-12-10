---
title: Publish/subscribe
---

# Publish/subscribe

Un événement, plusieurs abonnés

---

## Le problème

<img class="schema h-120" src="./public/ps-couplage.svg" alt="Le service achats appelle directement facturation, e-mails et stock ; un nouveau service à ajouter est en pointillés et oblige à modifier le service achats">

<!--
Une commande est créée : trois services doivent réagir.

Le producteur les appelle un par un. Il connaît chacun d'eux et attend leur réponse.

Chaque nouveau service oblige à modifier et redéployer le producteur.
-->

---

## Le principe

<img class="schema h-120" src="./public/ps-principe.svg" alt="Le producteur publie un message sur un canal ; le canal le remet à chaque abonné ; un futur abonné en pointillés se branche sans toucher au producteur">

<!--
Le producteur publie sur un canal et s'arrête là.

Les abonnés se branchent sur le canal. Ajouter un abonné ne touche pas au producteur.
-->

---

## Commande ou événement

<div class="grid grid-cols-2 gap-12 text-[30px]">
<div>

**Commande** : « fais ceci »

`GenerateInvoice`

Un traitement est **attendu**

</div>
<div>

**Événement** : « ceci s'est produit »

`OrderPlaced`

Le producteur **ignore** qui écoute

</div>
</div>

<!--
Le nom dit l'intention : une commande à l'impératif (`GenerateInvoice`), un événement au passé (`OrderPlaced`).

Attention au mot « commande » : ici c'est un ordre donné à un service, pas l'achat d'un client.
-->

---

## Queue ou topic

<img class="schema h-100" src="./public/ps-queue-topic.svg" alt="Trois cas : une queue avec un consommateur ; une queue avec deux consommateurs qui se partagent les messages, le message 1 à C1 et le message 2 à C2 ; un topic dont les trois abonnés reçoivent chacun une copie du message 1">

<div class="text-[26px]">

| Critère | Queue | Topic |
| --- | --- | --- |
| Destinataires | **un** consommateur par message | **tous** les abonnés |
| Usage | une commande à traiter | un événement à diffuser |

</div>

<!--
Une queue peut avoir plusieurs consommateurs : ils se répartissent les messages, chaque message n'en atteint qu'un. C'est de la répartition de charge, pas de la diffusion.

Un topic copie chaque message pour chaque abonné.
-->

---

## Concevoir un événement

- Un nom **au passé** : `order.created`, `payment.refused`
- Un **identifiant** unique, pour ignorer les doublons
- Assez de données pour que l'abonné n'ait **pas à rappeler** le producteur
- Une **version** de schéma, pour faire évoluer le format

<!-- Événement maigre (juste un id, l'abonné rappelle l'API) ou complet (toutes les données utiles) : le maigre recrée un couplage synchrone avec le producteur. -->

---

## Avec RabbitMQ

<img class="schema h-120" src="./public/ps-rabbitmq.svg" alt="Le producteur publie order.created dans un exchange fanout ou topic ; trois queues liées, billing et emails durables, une troisième temporaire au nom généré, chacune lue par son abonné">

<!-- Un abonné avec plusieurs instances partage sa queue : les instances se répartissent ses messages (point à point à l'intérieur de l'abonnement). -->

---

## Queue durable ou temporaire

- **Durable**, nommée : les messages **attendent** l'abonné absent
- **Temporaire** (`exclusive`), nom généré : supprimée à la déconnexion, l'absent **perd** les messages
- Dans les deux cas, un abonné arrivé **après** la publication ne reçoit **rien** de passé
- Le message est **retiré** de chaque queue une fois acquitté

<!-- Temporaire : un écran de supervision, des statistiques en direct. Durable : la facturation, qui ne doit rien manquer. -->

---

## Kafka : topic et partitions

<img class="schema h-120" src="./public/ps-partitions.svg" alt="Un topic découpé en trois partitions ; le producteur envoie les messages de clé A dans la partition 0, de clé B dans la partition 1, de clé C dans la partition 2 ; chaque partition est une suite ordonnée de messages numérotés par offset">

<!--
Une partition est un journal : on ajoute à la fin, chaque message reçoit un numéro, l'offset.

La clé du message choisit la partition. Même clé, même partition, donc même ordre.

L'ordre n'est garanti qu'à l'intérieur d'une partition, pas entre partitions.
-->

---

## Kafka : groupes de consommateurs

<img class="schema h-120" src="./public/ps-kafka.svg" alt="Un topic à trois partitions ; le groupe billing a trois consommateurs, un par partition ; le groupe emails a un seul consommateur qui lit les trois partitions">

<!--
Dans un groupe, une partition est lue par un seul consommateur à la fois.

Plus de consommateurs que de partitions dans un groupe : les consommateurs en trop restent inactifs. Le nombre de partitions fixe le parallélisme maximal.
-->

---

## Offsets et rejeu

- Lire ne **retire rien** : les messages restent jusqu'à la fin de la **rétention**
- Kafka retient, par groupe, la position atteinte : l'**offset**
- Un groupe arrêté **reprend** là où il s'était arrêté
- Un **nouveau** groupe peut tout relire depuis le début
- L'ordre est garanti **dans une partition** : la clé du message choisit la partition

<!--
Rétention par défaut : 7 jours, ou une taille maximale.

Un nouveau groupe relit depuis le début seulement si on le demande : `auto.offset.reset=earliest`. Par défaut, il ne lit que les nouveaux messages (`latest`).

Exemple de rejeu : un service de statistiques ajouté après coup recalcule tout l'historique.
-->

---

## RabbitMQ ou Kafka

<div class="text-[30px]">

| Critère | RabbitMQ | Kafka |
| --- | --- | --- |
| Abonnement | une queue par abonné | un groupe de consommateurs |
| Après lecture | message retiré | message conservé |
| Abonné en retard | sa queue durable grossit | il relit à partir de son offset |
| Nouvel abonné | reçoit la suite seulement | peut tout relire |
| Ordre | par queue | par partition |

</div>

<!--
RabbitMQ : l'ordre par queue se perd avec plusieurs consommateurs ou après un renvoi (nack).

Ce tableau décrit les queues classiques de RabbitMQ. Les streams de RabbitMQ (depuis la 3.9) sont un journal conservé, avec offset et relecture, proche de Kafka.

Kafka garde l'avantage du parallélisme par partitions, du très gros débit et de l'écosystème de traitement de flux.
-->

---

## Choisir

- Faut-il **rejouer** l'historique ou ajouter un abonné qui relit le passé ?
- L'**ordre** compte-t-il, et par quelle clé ?
- Quel **volume** de messages, quel parallélisme ?
- Quelle **simplicité** d'exploitation : routage souple (RabbitMQ) ou journal conservé (Kafka) ?

<!-- Pas de meilleur outil dans l'absolu : RabbitMQ pour du routage et des tâches, Kafka pour un flux d'événements conservé et rejouable. -->

---

## À retenir

- **Queue** : une commande, un consommateur
- **Topic** : un événement, une copie par abonné
- Ajouter un abonné ne **touche pas** au producteur
- RabbitMQ : une **queue par abonné** ; Kafka : un **offset par groupe**, rejeu possible

---

## Des questions ?

---

## Sources

- [Publish/subscribe (tutoriel RabbitMQ)](https://www.rabbitmq.com/tutorials/tutorial-three-javascript) · [Kafka, introduction](https://kafka.apache.org/intro)
- [Publish-Subscribe Channel (EIP)](https://www.enterpriseintegrationpatterns.com/patterns/messaging/PublishSubscribeChannel.html)
- [Publish/subscribe (Wikipedia)](https://en.wikipedia.org/wiki/Publish%E2%80%93subscribe_pattern)
