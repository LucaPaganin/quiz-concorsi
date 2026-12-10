import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { Marked } from 'marked';
import type { Concorso, Scheda } from './types';
import { dataItaliana } from './quiz';

/** Scheda letta da file, con il testo Markdown originale (serve per l'esportazione). */
export interface SchedaSorgente extends Scheda {
  markdown: string;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

const marked = new Marked({ gfm: true });

/**
 * Legge le schede di teoria di un concorso da `dir` (file `*.md` con front matter YAML).
 * Gli errori vengono aggiunti a `errors`; `sezioniValide` serve a controllare i collegamenti ai quiz.
 */
export function loadSchede(
  dir: string,
  sezioniValide: ReadonlySet<string>,
  errors: string[],
  label: (file: string) => string,
): { schede: SchedaSorgente[]; files: string[] } {
  if (!fs.existsSync(dir)) return { schede: [], files: [] };
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => path.join(dir, f));
  const schede: SchedaSorgente[] = [];
  for (const file of files) {
    const scheda = parseScheda(file, label(file), sezioniValide, errors);
    if (scheda) schede.push(scheda);
  }
  schede.sort((a, b) => a.ordine - b.ordine || a.id.localeCompare(b.id));
  return { schede, files };
}

export function parseScheda(
  file: string,
  where: string,
  sezioniValide: ReadonlySet<string>,
  errors: string[],
): SchedaSorgente | undefined {
  const m = FRONT_MATTER.exec(fs.readFileSync(file, 'utf8'));
  if (!m) {
    errors.push(`${where}: manca l'intestazione tra due righe '---'`);
    return undefined;
  }
  let meta: Record<string, unknown>;
  try {
    meta = (parse(m[1]) ?? {}) as Record<string, unknown>;
  } catch (e) {
    errors.push(`${where}: intestazione YAML non valida (${(e as Error).message})`);
    return undefined;
  }
  const markdown = m[2].trim();
  if (!markdown) errors.push(`${where}: testo vuoto`);

  const titolo = typeof meta.titolo === 'string' && meta.titolo.trim() ? meta.titolo.trim() : '';
  if (!titolo) errors.push(`${where}: titolo mancante o vuoto`);

  const ordine = meta.ordine ?? 100;
  if (typeof ordine !== 'number') errors.push(`${where}: ordine deve essere un numero`);

  const aggiornata = meta.aggiornata instanceof Date ? meta.aggiornata.toISOString().slice(0, 10) : meta.aggiornata;
  if (typeof aggiornata !== 'string' || !DATA.test(aggiornata)) {
    errors.push(`${where}: 'aggiornata' deve essere una data AAAA-MM-GG`);
  }

  const quiz = listaStringhe(meta.quiz, `${where}: quiz`, errors);
  for (const id of quiz) {
    if (!sezioniValide.has(id)) errors.push(`${where}: la sezione di quiz '${id}' non esiste in domande/`);
  }
  const fonti = listaStringhe(meta.fonti, `${where}: fonti`, errors);
  if (!fonti.length) errors.push(`${where}: indica almeno una fonte`);

  return {
    id: path.basename(file, '.md'),
    titolo,
    ordine: typeof ordine === 'number' ? ordine : 100,
    aggiornata: typeof aggiornata === 'string' ? aggiornata : '',
    quiz,
    fonti,
    html: marked.parse(markdown, { async: false }),
    markdown,
  };
}

function listaStringhe(v: unknown, label: string, errors: string[]): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || !x.trim())) {
    errors.push(`${label} deve essere una lista di testi`);
    return [];
  }
  return v.map((x: string) => x.trim());
}

/** Toglie il Markdown originale: nel sito serve solo l'HTML. */
export function perIlSito({ markdown: _markdown, ...scheda }: SchedaSorgente): Scheda {
  return scheda;
}

/**
 * Tutte le schede di un concorso in un unico file Markdown, pensato per essere caricato
 * in un assistente AI (es. un progetto ChatGPT) come fonte di riferimento.
 */
export function esportaSchede(concorso: Pick<Concorso, 'titolo'>, schede: readonly SchedaSorgente[]): string {
  const parti = [
    `# Schede di teoria – ${concorso.titolo}`,
    'Riassunti per materia. Ogni scheda indica le norme su cui si basa e la data di verifica. ' +
      'In caso di dubbio fa fede il testo vigente della norma (Normattiva).',
  ];
  for (const s of schede) {
    const corpo = s.markdown.replace(/^(#{1,5}) /gm, '#$1 ');
    parti.push(
      `## ${s.titolo}`,
      `_Fonti: ${s.fonti.join('; ')}. Verificata il ${dataItaliana(s.aggiornata)}._`,
      corpo,
    );
  }
  return parti.join('\n\n') + '\n';
}
