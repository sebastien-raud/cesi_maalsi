// Crée des colis en rafale par l'API : node src/create-parcels.js 50
// Un colis sur dix est hors zone (Paris) et doit finir dans la DLQ

const count = Number(process.argv[2] ?? 10);
const streets = ['rue Neuve', 'rue de la Charité', 'cours Vitton', 'rue Sala', 'quai de Saône', 'rue Duguesclin'];

for (let index = 1; index <= count; index += 1) {
  // Adresse lyonnaise variée, ou parisienne pour un colis sur dix
  const address = index % 10 === 0
    ? { street: `${index} rue de Rivoli`, postalCode: '75001', city: 'Paris' }
    : { street: `${index} ${streets[index % streets.length]}`, postalCode: '69002', city: 'Lyon' };
  const response = await fetch('http://localhost:3000/v1/parcels', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ merchant: 'Vélo Boutique', recipient: `Client ${index}`, address }),
  });
  const parcel = await response.json();
  console.log(`${response.status} ${parcel.id} ${parcel.status} ${address.postalCode}`);
}
