import type { Concorso, DomandaQuiz, Scheda, Sezione } from './types';

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Chiave stabile di una domanda, usata per salvare gli errori. */
export function chiave(sezione: Sezione, indice: number): string {
  return `${sezione.id}#${indice}`;
}

export function domandeDi(sezioni: readonly Sezione[]): DomandaQuiz[] {
  return sezioni.flatMap((s) => s.domande.map((d, i) => ({ ...d, key: chiave(s, i), sezione: s })));
}

/** Mescola l'ordine delle opzioni mantenendo corretta la risposta. */
export function mescolaOpzioni(d: DomandaQuiz, random: () => number = Math.random): DomandaQuiz {
  const idx = shuffle(d.opzioni.map((_, k) => k), random);
  return { ...d, opzioni: idx.map((k) => d.opzioni[k]), corretta: idx.indexOf(d.corretta) };
}

export interface Esito {
  giuste: number;
  errate: number;
  nonDate: number;
  voto: number;
  superata: boolean;
}

/** Voto riportato in scala `concorso.massimo`, con penalità per le risposte errate. */
export function valuta(
  concorso: Pick<Concorso, 'soglia' | 'massimo'>,
  domande: readonly DomandaQuiz[],
  risposte: readonly (number | null)[],
  penalita: number,
): Esito {
  let giuste = 0;
  let errate = 0;
  let nonDate = 0;
  domande.forEach((d, i) => {
    const r = risposte[i];
    if (r === null || r === undefined) nonDate++;
    else if (r === d.corretta) giuste++;
    else errate++;
  });
  const grezzo = giuste - errate * penalita;
  const voto = domande.length
    ? Math.max(0, Math.round((grezzo / domande.length) * concorso.massimo * 100) / 100)
    : 0;
  return { giuste, errate, nonDate, voto, superata: voto >= concorso.soglia };
}

export function etichettaSezione(s: Sezione): string {
  return s.settimana ? `Settimana ${s.settimana}` : s.titolo;
}

/** Schede di teoria collegate a una sezione di quiz. */
export function schedeDellaSezione(concorso: Pick<Concorso, 'schede'>, sezioneId: string): Scheda[] {
  return concorso.schede.filter((s) => s.quiz.includes(sezioneId));
}

/** Indirizzo (hash) di una pagina del sito. */
export function link(concorsoId: string, schedaId?: string): string {
  const base = `#/${encodeURIComponent(concorsoId)}`;
  return schedaId ? `${base}/schede/${encodeURIComponent(schedaId)}` : base;
}

/** Interpreta l'hash dell'indirizzo: `#/<concorso>` oppure `#/<concorso>/schede/<scheda>`. */
export function leggiLink(hash: string): { concorsoId: string; schedaId?: string } {
  const [concorsoId = '', tipo, schedaId] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  return tipo === 'schede' && schedaId ? { concorsoId, schedaId } : { concorsoId };
}

/** 2026-12-10 → 10/12/2026 */
export function dataItaliana(iso: string): string {
  return iso.split('-').reverse().join('/');
}
