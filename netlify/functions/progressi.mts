import { getStore } from '@netlify/blobs';
import type { Config } from '@netlify/functions';
import { gestisci } from '../../src/api';

// Progressi dei quiz salvati in Netlify Blobs (gratuito, nessun servizio esterno).
export default async (req: Request) => {
  const store = getStore({ name: 'progressi', consistency: 'strong' });
  return gestisci(req, {
    get: (key) => store.get(key, { type: 'json' }),
    set: async (key, value) => {
      await store.setJSON(key, value);
    },
  });
};

export const config: Config = { path: '/api/progressi' };
