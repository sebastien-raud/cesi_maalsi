// Crée des colis puis les livre par l'API : node src/deliver-parcels.js 5
// Chaque livraison publie un événement parcel.delivered

const API = 'http://localhost:3000/v1/parcels';
const count = Number(process.argv[2] ?? 3);
const merchants = ['Vélo Boutique', 'Librairie du Rhône', 'Thé et Compagnie'];

// Appel JSON à l'API, corps facultatif
async function call(method, url, body) {
  const response = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  return response.json();
}

for (let index = 1; index <= count; index += 1) {
  // Création : le colis attend le géocodage (ADDRESS_PENDING)
  const created = await call('POST', API, {
    merchant: merchants[index % merchants.length],
    recipient: `Client ${index % 2 === 0 ? 'Pair' : 'Impair'}`,
    address: { street: `${index} rue Neuve`, postalCode: '69002', city: 'Lyon' },
  });

  if (!created.id) {
    console.log(`Création refusée : ${created.title}`);
    process.exit(1);
  }

  // Attente du géocodage : le worker passe le colis en READY ; 10 secondes au plus
  let parcel = created;
  for (let attempt = 0; parcel.status !== 'READY'; attempt += 1) {
    if (attempt === 20) {
      console.log(`${created.id} toujours en attente de géocodage : le worker tourne-t-il ?`);
      process.exit(1);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
    parcel = await call('GET', `${API}/${created.id}`);
  }

  // Départ puis livraison
  await call('PATCH', `${API}/${parcel.id}/status`, { status: 'IN_TRANSIT' });
  parcel = await call('PATCH', `${API}/${parcel.id}/status`, { status: 'DELIVERED' });
  console.log(`${parcel.id} ${parcel.status} (${parcel.merchant}, ${parcel.recipient})`);
}
