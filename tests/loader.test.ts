import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConcorsi } from '../src/loader';

const ROOT = path.resolve(__dirname, '../concorsi');

function tmpConcorso(domandeYaml: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-'));
  fs.mkdirSync(path.join(dir, 'prova', 'domande'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'prova', 'concorso.yaml'), 'titolo: Prova\n');
  fs.writeFileSync(path.join(dir, 'prova', 'domande', '01.yaml'), domandeYaml);
  return dir;
}

describe('concorsi reali', () => {
  it('tutti i file YAML sono validi', () => {
    const { data } = loadConcorsi(ROOT);
    expect(data.length).toBeGreaterThan(0);
    for (const c of data) {
      expect(c.sezioni.length).toBeGreaterThan(0);
      for (const s of c.sezioni) for (const d of s.domande) {
        expect(d.corretta).toBeGreaterThanOrEqual(0);
        expect(d.corretta).toBeLessThan(d.opzioni.length);
      }
    }
  });
});

describe('validazione', () => {
  it('converte "corretta" da 1 a indice da 0', () => {
    const dir = tmpConcorso('titolo: A\ndomande:\n  - domanda: Q?\n    opzioni: [x, y]\n    corretta: 2\n');
    expect(loadConcorsi(dir).data[0].sezioni[0].domande[0].corretta).toBe(1);
  });

  it('rifiuta una risposta corretta fuori intervallo', () => {
    const dir = tmpConcorso('titolo: A\ndomande:\n  - domanda: Q?\n    opzioni: [x, y]\n    corretta: 3\n');
    expect(() => loadConcorsi(dir)).toThrow(/corretta/);
  });

  it('rifiuta opzioni duplicate e domande duplicate', () => {
    const dir = tmpConcorso(
      'titolo: A\ndomande:\n  - domanda: Q?\n    opzioni: [x, x]\n    corretta: 1\n  - domanda: q?\n    opzioni: [a, b]\n    corretta: 1\n',
    );
    expect(() => loadConcorsi(dir)).toThrow(/opzioni duplicate[\s\S]*domanda duplicata/);
  });
});
