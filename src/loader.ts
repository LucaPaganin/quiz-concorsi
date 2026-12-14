import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import type { Concorso, Domanda, Sezione, Settimana } from './types';
import { esportaSchede, loadSchede, perIlSito } from './schede';

export interface Caricamento {
  data: Concorso[];
  /** File letti, da tenere sotto osservazione in sviluppo. */
  files: string[];
  /** Per ogni concorso con schede, tutte le schede in un unico Markdown. */
  esportazioni: { id: string; markdown: string }[];
}

/**
 * Carica e valida tutti i concorsi da `dir`.
 * Struttura attesa:
 *   concorsi/<id>/concorso.yaml
 *   concorsi/<id>/domande/*.yaml
 *   concorsi/<id>/schede/*.md     (facoltativo)
 * Lancia un errore con l'elenco completo dei problemi trovati.
 */
export function loadConcorsi(dir: string): Caricamento {
  const errors: string[] = [];
  const files: string[] = [];
  const concorsi: Concorso[] = [];
  const esportazioni: Caricamento['esportazioni'] = [];

  for (const id of fs.readdirSync(dir).sort()) {
    const base = path.join(dir, id);
    if (!fs.statSync(base).isDirectory()) continue;
    const metaFile = path.join(base, 'concorso.yaml');
    if (!fs.existsSync(metaFile)) {
      errors.push(`${id}: manca concorso.yaml`);
      continue;
    }
    files.push(metaFile);
    const meta = readYaml(metaFile, errors) as Record<string, unknown> | undefined;
    if (!meta) continue;
    const where = rel(dir, metaFile);
    const concorso: Concorso = {
      id,
      titolo: str(meta.titolo, `${where}: titolo`, errors),
      descrizione: optStr(meta.descrizione, `${where}: descrizione`, errors) ?? '',
      nota: optStr(meta.nota, `${where}: nota`, errors) ?? '',
      soglia: num(meta.soglia ?? 21, `${where}: soglia`, errors),
      massimo: num(meta.massimo ?? 30, `${where}: massimo`, errors),
      ordine: num(meta.ordine ?? 100, `${where}: ordine`, errors),
      sezioni: [],
      schede: [],
      piano: [],
    };

    const domandeDir = path.join(base, 'domande');
    const sezFiles = fs.existsSync(domandeDir)
      ? fs.readdirSync(domandeDir).filter((f) => /\.ya?ml$/.test(f)).sort()
      : [];
    if (!sezFiles.length) errors.push(`${id}: nessun file in domande/`);

    const testiVisti = new Map<string, string>();
    for (const f of sezFiles) {
      const file = path.join(domandeDir, f);
      files.push(file);
      const sezione = parseSezione(file, rel(dir, file), errors, testiVisti);
      if (sezione) concorso.sezioni.push(sezione);
    }
    concorso.sezioni.sort((a, b) => a.ordine - b.ordine || a.id.localeCompare(b.id));
    concorso.piano = parsePiano(meta.piano, where, new Set(concorso.sezioni.map((s) => s.id)), errors);

    const schede = loadSchede(
      path.join(base, 'schede'),
      new Set(concorso.sezioni.map((s) => s.id)),
      errors,
      (file) => rel(dir, file),
    );
    files.push(...schede.files);
    concorso.schede = schede.schede.map(perIlSito);
    if (schede.schede.length) esportazioni.push({ id, markdown: esportaSchede(concorso, schede.schede) });
    concorsi.push(concorso);
  }

  if (errors.length) {
    throw new Error(`Contenuti non validi (${errors.length} errori):\n- ${errors.join('\n- ')}`);
  }
  concorsi.sort((a, b) => a.ordine - b.ordine || a.id.localeCompare(b.id));
  return { data: concorsi, files, esportazioni };
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

function parsePiano(raw: unknown, where: string, sezioni: Set<string>, errors: string[]): Settimana[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    errors.push(`${where}: 'piano' deve essere una lista`);
    return [];
  }
  return raw.map((w: unknown, i: number) => {
    const at = `${where}, piano, settimana ${i + 1}`;
    const r = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>;
    // il parser YAML può restituire le date come stringhe o come Date
    const data = (v: unknown, campo: string) => {
      const t = v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '');
      if (!DATA.test(t)) errors.push(`${at}: '${campo}' deve essere una data AAAA-MM-GG`);
      return t;
    };
    const dal = data(r.dal, 'dal');
    const al = data(r.al, 'al');
    if (dal > al) errors.push(`${at}: 'dal' è dopo 'al'`);
    const ids = Array.isArray(r.sezioni) ? r.sezioni.map(String) : [];
    if (r.sezioni !== undefined && !Array.isArray(r.sezioni)) errors.push(`${at}: 'sezioni' deve essere una lista`);
    for (const id of ids) if (!sezioni.has(id)) errors.push(`${at}: sezione '${id}' inesistente`);
    return {
      dal,
      al,
      titolo: str(r.titolo, `${at}: titolo`, errors),
      sezioni: ids,
      nota: optStr(r.nota, `${at}: nota`, errors) ?? '',
    };
  });
}

function parseSezione(
  file: string,
  where: string,
  errors: string[],
  testiVisti: Map<string, string>,
): Sezione | undefined {
  const raw = readYaml(file, errors) as Record<string, unknown> | undefined;
  if (!raw) return undefined;
  const id = path.basename(file).replace(/\.ya?ml$/, '');
  const sezione: Sezione = {
    id,
    titolo: str(raw.titolo, `${where}: titolo`, errors),
    settimana: raw.settimana === undefined ? undefined : num(raw.settimana, `${where}: settimana`, errors),
    ordine: num(raw.ordine ?? 100, `${where}: ordine`, errors),
    domande: [],
  };
  if (!Array.isArray(raw.domande) || raw.domande.length === 0) {
    errors.push(`${where}: 'domande' deve essere una lista non vuota`);
    return sezione;
  }
  raw.domande.forEach((d: unknown, i: number) => {
    const at = `${where}, domanda ${i + 1}`;
    if (!d || typeof d !== 'object') {
      errors.push(`${at}: formato non valido`);
      return;
    }
    const q = d as Record<string, unknown>;
    const testo = str(q.domanda, `${at}: domanda`, errors);
    const opzioni = Array.isArray(q.opzioni) ? q.opzioni.map((o) => String(o).trim()) : [];
    if (opzioni.length < 2 || opzioni.length > 5) errors.push(`${at}: servono da 2 a 5 opzioni`);
    if (new Set(opzioni).size !== opzioni.length) errors.push(`${at}: opzioni duplicate`);
    const corretta = num(q.corretta, `${at}: corretta`, errors);
    if (!Number.isInteger(corretta) || corretta < 1 || corretta > opzioni.length) {
      errors.push(`${at}: 'corretta' deve essere un numero da 1 a ${opzioni.length}`);
    }
    const spiegazione = optStr(q.spiegazione, `${at}: spiegazione`, errors) ?? '';
    const chiave = testo.toLowerCase();
    if (testiVisti.has(chiave)) errors.push(`${at}: domanda duplicata (già in ${testiVisti.get(chiave)})`);
    testiVisti.set(chiave, at);
    const domanda: Domanda = { domanda: testo, opzioni, corretta: corretta - 1, spiegazione };
    sezione.domande.push(domanda);
  });
  return sezione;
}

function readYaml(file: string, errors: string[]): unknown {
  try {
    return parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    errors.push(`${file}: YAML non valido (${(e as Error).message})`);
    return undefined;
  }
}

function str(v: unknown, label: string, errors: string[]): string {
  if (typeof v !== 'string' || !v.trim()) {
    errors.push(`${label} mancante o vuoto`);
    return '';
  }
  return v.trim();
}

function optStr(v: unknown, label: string, errors: string[]): string | undefined {
  if (v === undefined || v === null) return undefined;
  return str(v, label, errors);
}

function num(v: unknown, label: string, errors: string[]): number {
  if (typeof v !== 'number' || Number.isNaN(v)) {
    errors.push(`${label} deve essere un numero`);
    return 0;
  }
  return v;
}

function rel(dir: string, file: string): string {
  return path.relative(path.dirname(dir), file);
}
