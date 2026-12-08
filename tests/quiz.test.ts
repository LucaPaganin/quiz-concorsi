import { describe, expect, it } from 'vitest';
import { domandeDi, mescolaOpzioni, valuta } from '../src/quiz';
import type { Sezione } from '../src/types';

const sezione: Sezione = {
  id: 's1', titolo: 'T', ordine: 1,
  domande: [
    { domanda: 'a', opzioni: ['1', '2', '3', '4'], corretta: 2, spiegazione: '' },
    { domanda: 'b', opzioni: ['1', '2'], corretta: 0, spiegazione: '' },
  ],
};

describe('quiz', () => {
  it('mescolando le opzioni la risposta giusta resta la stessa', () => {
    const [d] = domandeDi([sezione]);
    for (let i = 0; i < 20; i++) {
      const m = mescolaOpzioni(d);
      expect(m.opzioni[m.corretta]).toBe('3');
    }
  });

  it('calcola il voto in trentesimi con penalità', () => {
    const domande = domandeDi([sezione]);
    const e = valuta({ soglia: 21, massimo: 30 }, domande, [2, 1], 0.5);
    expect(e).toMatchObject({ giuste: 1, errate: 1, nonDate: 0, voto: 7.5, superata: false });
    expect(valuta({ soglia: 21, massimo: 30 }, domande, [2, 0], 0.25).voto).toBe(30);
    expect(valuta({ soglia: 21, massimo: 30 }, domande, [null, null], 0.25).nonDate).toBe(2);
  });
});
