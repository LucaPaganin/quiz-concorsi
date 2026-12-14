/**
 * Logica della funzione Netlify che salva i progressi online (netlify/functions/progressi.mts).
 * Separata dalla funzione per poterla testare senza Netlify.
 *
 *   GET /api/progressi?u=<codice>&c=<concorso>  → progressi salvati (404 se non ce ne sono)
 *   PUT /api/progressi?u=<codice>&c=<concorso>  → salva il JSON ricevuto
 *
 * Il codice utente è la "chiave" personale contenuta nel link: chi ha il link vede e scrive
 * i progressi. Non ci sono dati personali, solo risposte ai quiz.
 */
export interface Deposito {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

export const CODICE = /^[a-z0-9-]{8,40}$/;
const CONCORSO = /^[a-z0-9-]{1,80}$/;
const MAX_BYTES = 256 * 1024;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export async function gestisci(req: Request, deposito: Deposito): Promise<Response> {
  const url = new URL(req.url);
  const u = url.searchParams.get('u') ?? '';
  const c = url.searchParams.get('c') ?? '';
  if (!CODICE.test(u) || !CONCORSO.test(c)) return json(400, { errore: 'codice o concorso non valido' });
  const key = `${c}/${u}`;

  if (req.method === 'GET') {
    const dati = await deposito.get(key);
    return dati ? json(200, dati) : json(404, { errore: 'nessun progresso salvato' });
  }
  if (req.method === 'PUT') {
    const testo = await req.text();
    if (testo.length > MAX_BYTES) return json(413, { errore: 'dati troppo grandi' });
    let dati: unknown;
    try {
      dati = JSON.parse(testo);
    } catch {
      return json(400, { errore: 'JSON non valido' });
    }
    if (!dati || typeof dati !== 'object' || typeof (dati as { aggiornato?: unknown }).aggiornato !== 'number') {
      return json(400, { errore: 'formato non valido' });
    }
    await deposito.set(key, dati);
    return json(200, { ok: true });
  }
  return json(405, { errore: 'metodo non ammesso' });
}
