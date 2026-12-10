import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { esportaSchede, loadSchede, parseScheda } from '../src/schede';
import { loadConcorsi } from '../src/loader';
import { leggiLink, link, schedeDellaSezione } from '../src/quiz';

const SEZIONI = new Set(['01-enti']);

function scriviScheda(contenuto: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schede-'));
  const file = path.join(dir, '01-prova.md');
  fs.writeFileSync(file, contenuto);
  return file;
}

const VALIDA = `---
titolo: Enti locali
ordine: 1
aggiornata: 2026-12-10
quiz: [01-enti]
fonti: [TUEL]
---
## Organi

Il **sindaco** dura 5 anni.
`;

describe('parseScheda', () => {
  it('legge intestazione e converte il Markdown in HTML', () => {
    const errors: string[] = [];
    const s = parseScheda(scriviScheda(VALIDA), 'prova', SEZIONI, errors)!;
    expect(errors).toEqual([]);
    expect(s).toMatchObject({ id: '01-prova', titolo: 'Enti locali', aggiornata: '2026-12-10', quiz: ['01-enti'] });
    expect(s.html).toContain('<h2>Organi</h2>');
    expect(s.html).toContain('<strong>sindaco</strong>');
  });

  it('segnala collegamenti a quiz inesistenti, fonti e data mancanti', () => {
    const errors: string[] = [];
    parseScheda(scriviScheda('---\ntitolo: X\nquiz: [99-nessuna]\n---\nTesto\n'), 'prova', SEZIONI, errors);
    expect(errors.join('\n')).toMatch(/99-nessuna[\s\S]*aggiornata|aggiornata[\s\S]*99-nessuna/);
    expect(errors.join('\n')).toMatch(/almeno una fonte/);
  });

  it("rifiuta un file senza intestazione", () => {
    const errors: string[] = [];
    expect(parseScheda(scriviScheda('# Solo testo'), 'prova', SEZIONI, errors)).toBeUndefined();
    expect(errors[0]).toMatch(/intestazione/);
  });
});

describe('esportazione', () => {
  it('unisce le schede abbassando i titoli di un livello', () => {
    const file = scriviScheda(VALIDA);
    const { schede } = loadSchede(path.dirname(file), SEZIONI, [], (f) => f);
    const md = esportaSchede({ titolo: 'Concorso' }, schede);
    expect(md).toMatch(/^# Schede di teoria – Concorso/);
    expect(md).toContain('## Enti locali');
    expect(md).toContain('### Organi');
    expect(md).toContain('Verificata il 10/12/2026');
  });
});

describe('schede reali', () => {
  it('ogni scheda è valida e collegata ad almeno un quiz', () => {
    const { data, esportazioni } = loadConcorsi(path.resolve(__dirname, '../concorsi'));
    for (const c of data) {
      for (const s of c.schede) {
        expect(s.quiz.length, s.id).toBeGreaterThan(0);
        expect(s).not.toHaveProperty('markdown');
      }
      if (c.schede.length) expect(esportazioni.some((e) => e.id === c.id)).toBe(true);
    }
  });
});

describe('link', () => {
  it('andata e ritorno tra indirizzo e pagina', () => {
    expect(leggiLink(link('genova', '01-enti'))).toEqual({ concorsoId: 'genova', schedaId: '01-enti' });
    expect(leggiLink(link('genova'))).toEqual({ concorsoId: 'genova' });
    expect(leggiLink('')).toEqual({ concorsoId: '' });
  });

  it('trova le schede di una sezione', () => {
    const scheda = { id: 'a', titolo: 'A', ordine: 1, aggiornata: '', quiz: ['s1'], fonti: ['x'], html: '' };
    expect(schedeDellaSezione({ schede: [scheda] }, 's1')).toEqual([scheda]);
    expect(schedeDellaSezione({ schede: [scheda] }, 's2')).toEqual([]);
  });
});
