import { subscribe } from '../subscribe.js';

// Livraisons par marchand, depuis le lancement de ce programme
const counts = new Map();

// Statistiques en direct : seules comptent les livraisons vues pendant que le tableau est ouvert,
// d'où une queue temporaire ('')
await subscribe('', (event) => {
  counts.set(event.merchant, (counts.get(event.merchant) ?? 0) + 1);
  const line = [...counts].map(([merchant, count]) => `${merchant} ${count}`).join(' · ');
  console.log(`📊 Livraisons : ${line}`);
});
