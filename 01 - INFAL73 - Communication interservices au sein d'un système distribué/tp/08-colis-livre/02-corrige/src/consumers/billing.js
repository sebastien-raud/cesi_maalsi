import { subscribe } from '../subscribe.js';

// Facturation : chaque livraison donne lieu à une facture au marchand ; aucune ne doit être oubliée
await subscribe('billing', (event) => {
  console.log(`🧾 Facture à émettre : ${event.merchant}, colis ${event.parcelId} livré le ${event.deliveredAt}`);
});
