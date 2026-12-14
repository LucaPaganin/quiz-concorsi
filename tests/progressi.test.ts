import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gestisci } from '../src/api';
import { loadConcorsi } from '../src/loader';
import { normalizza, statoSettimana, statoSezione, vuoto } from '../src/progressi';
import type { Sezione, Settimana } from '../src/types';

const sez = (id: string, n: number): Sezione => ({
  id,
  titolo: id,
  ordine: 1,
  domande: Array.from({ length: n }, (_, i) => ({ domanda: `q${i}`, opzioni: ['a', 'b'], corretta: 0, spiegazione: '' })),
});

describe('progressi per argomento e settimana', () => {
  const a = sez('a', 5);
  const w: Settimana = { dal: '2026-12-15', al: '2026-12-21', titolo: 'A', sezioni: ['a'], nota: '' };

  it('un argomento è fatto con tutte le domande viste e almeno 80% giuste', () => {
    const p = vuoto();
    for (let i = 0; i < 4; i++) p.risposte[`a#${i}`] = 1;
    expect(statoSezione(a, p)).toMatchObject({ fatte: 4, giuste: 4, completata: false });
    p.risposte['a#4'] = 0;
    expect(statoSezione(a, p)).toMatchObject({ fatte: 5, giuste: 4, completata: true });
    p.risposte['a#3'] = 0;
    expect(statoSezione(a, p).completata).toBe(false);
  });

  it('la settimana segue i suoi argomenti e la data', () => {
    const p = vuoto();
    for (let i = 0; i < 5; i++) p.risposte[`a#${i}`] = 1;
    expect(statoSettimana(w, { sezioni: [a] }, p, '2026-12-16')).toMatchObject({ fase: 'corrente', completata: true, avanzamento: 1 });
    expect(statoSettimana(w, { sezioni: [a] }, vuoto(), '2026-12-22')).toMatchObject({ fase: 'passata', completata: false });
    expect(statoSettimana(w, { sezioni: [a] }, vuoto(), '2026-12-01').fase).toBe('futura');
  });

  it('una settimana senza argomenti si segna a mano', () => {
    const libera = { ...w, sezioni: [] };
    const p = vuoto();
    expect(statoSettimana(libera, { sezioni: [a] }, p).completata).toBe(false);
    p.settimane[libera.dal] = true;
    expect(statoSettimana(libera, { sezioni: [a] }, p).completata).toBe(true);
  });

  it('completa i dati salvati dalla versione precedente', () => {
    const p = normalizza({ errori: { 'a#1': true }, sezioni: {}, simulazioni: [] });
    expect(p.risposte).toEqual({});
    expect(p.settimane).toEqual({});
    expect(p.aggiornato).toBe(0);
  });
});

describe('piano nel concorso.yaml', () => {
  it('il piano di Genova è valido', () => {
    const c = loadConcorsi(path.resolve(__dirname, '../concorsi')).data.find((x) => x.id === 'genova-istruttore-amministrativo')!;
    expect(c.piano.length).toBeGreaterThan(0);
    expect(c.piano[0].dal).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('rifiuta una sezione inesistente', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-'));
    fs.mkdirSync(path.join(dir, 'p', 'domande'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'p', 'concorso.yaml'),
      'titolo: P\npiano:\n  - dal: 2026-12-15\n    al: 2026-12-21\n    titolo: W\n    sezioni: [zz]\n',
    );
    fs.writeFileSync(path.join(dir, 'p', 'domande', '01.yaml'), 'titolo: A\ndomande:\n  - domanda: Q?\n    opzioni: [x, y]\n    corretta: 1\n');
    expect(() => loadConcorsi(dir)).toThrow(/sezione 'zz' inesistente/);
  });
});

describe('API progressi', () => {
  const deposito = () => {
    const m = new Map<string, unknown>();
    return { m, get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: unknown) => void m.set(k, v) };
  };
  const url = 'https://x.test/api/progressi?u=abcd1234ef&c=genova';

  it('salva e rilegge i progressi', async () => {
    const d = deposito();
    expect((await gestisci(new Request(url), d)).status).toBe(404);
    const body = JSON.stringify({ ...vuoto(), aggiornato: 5 });
    expect((await gestisci(new Request(url, { method: 'PUT', body }), d)).status).toBe(200);
    const res = await gestisci(new Request(url), d);
    expect(res.status).toBe(200);
    expect((await res.json()).aggiornato).toBe(5);
    expect([...d.m.keys()]).toEqual(['genova/abcd1234ef']);
  });

  it('rifiuta codici e dati non validi', async () => {
    const d = deposito();
    expect((await gestisci(new Request('https://x.test/api/progressi?u=../x&c=genova'), d)).status).toBe(400);
    expect((await gestisci(new Request(url, { method: 'PUT', body: '{"a":1}' }), d)).status).toBe(400);
    expect((await gestisci(new Request(url, { method: 'DELETE' }), d)).status).toBe(405);
  });
});
