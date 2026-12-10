import { PricingTimeoutError, requestPrice } from './pricing-client.js';
import { sendProblem } from './problem.js';

// Corps attendu pour un devis : { "postalCode": "69003", "weightKg": 3.5, "express": false }
const quoteSchema = {
  type: 'object',
  required: ['postalCode', 'weightKg'],
  properties: {
    postalCode: { type: 'string', pattern: '^[0-9]{5}$' },
    // Un vélo cargo emporte 30 kg au plus
    weightKg: { type: 'number', exclusiveMinimum: 0, maximum: 30 },
    express: { type: 'boolean', default: false },
  },
};

// Route du devis, enregistrée par app.js sous le préfixe /v1
export async function quotes(app) {
  // Prix d'une livraison, demandé au service de tarification par messages (request-reply)
  app.post('/quotes', { schema: { body: quoteSchema } }, async (request, reply) => {
    const { postalCode, weightKg, express } = request.body;
    try {
      const answer = await requestPrice({ postalCode, weightKg, express });
      if (answer.error) {
        return sendProblem(reply, 422, 'Livraison impossible', answer.error);
      }
      return { postalCode, weightKg, express, price: answer.price, currency: 'EUR' };
    } catch (error) {
      if (error instanceof PricingTimeoutError) {
        return sendProblem(reply, 504, 'Service de tarification indisponible', error.message);
      }
      throw error;
    }
  });
}
