import { buildApp } from './app.js';
import { connect } from './messaging.js';
import { startPricingClient } from './pricing-client.js';
import { consumeResults } from './results.js';
import { assertTopology } from './topology.js';
import { startSimulator } from './tracking.js';

// Connexion à RabbitMQ et déclaration des queues avant d'accepter des requêtes
const channel = await connect();
await assertTopology(channel);

// Lecture des résultats du géocodage
await consumeResults(channel);

// Demandeur de prix : queue de réponse et lecture des réponses (TP 7)
await startPricingClient(channel);

// Journaux activés : chaque requête s'affiche dans docker compose logs
const app = buildApp(true);

// 0.0.0.0 : écouter sur toutes les interfaces, pour être joignable hors du conteneur
await app.listen({ host: '0.0.0.0', port: 3000 });

// Simulateur : les colis en cours de livraison avancent d'une étape toutes les 4 secondes
startSimulator(4000);
