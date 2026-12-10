import { subscribe } from '../subscribe.js';

// Notifications : le destinataire reçoit un SMS (simulé) à la livraison
await subscribe('notifications', (event) => {
  console.log(`📱 SMS à ${event.recipient} : votre colis ${event.parcelId} (${event.merchant}) a été livré.`);
});
