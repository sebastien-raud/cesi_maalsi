// Géocodeur simulé : un service externe lent, parfois indisponible, qui refuse les adresses hors zone

// Durée moyenne d'un géocodage, en millisecondes
const DELAY_MS = Number(process.env.GEOCODING_MS ?? 1000);

// Part des appels qui échouent parce que le service est indisponible
const FAILURE_RATE = 0.2;

// Erreur définitive : réessayer ne changera rien
export class InvalidAddressError extends Error {}

// Erreur temporaire : le même appel peut réussir plus tard
export class UnavailableError extends Error {}

// Petit nombre stable tiré d'un texte : la même adresse donne toujours les mêmes coordonnées
function hash(text) {
  let value = 0;
  for (const char of text) {
    value = (value * 31 + char.charCodeAt(0)) % 10007;
  }
  return value / 10007;
}

// Coordonnées GPS d'une adresse ; lève InvalidAddressError ou UnavailableError
export async function geocode(address) {
  // Latence du service, entre la moitié et une fois et demie la durée moyenne
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS * (0.5 + Math.random())));

  // Colibri ne livre que la métropole de Lyon (codes postaux 69...)
  if (!address.postalCode.startsWith('69')) {
    throw new InvalidAddressError(`Adresse hors zone de livraison : ${address.postalCode} ${address.city}`);
  }
  if (Math.random() < FAILURE_RATE) {
    throw new UnavailableError('Service de géocodage indisponible');
  }

  // Point dans Lyon, déduit du texte de l'adresse
  const text = `${address.street} ${address.postalCode}`;
  return {
    latitude: Number((45.72 + hash(text) * 0.08).toFixed(5)),
    longitude: Number((4.80 + hash([...text].reverse().join('')) * 0.10).toFixed(5)),
  };
}
