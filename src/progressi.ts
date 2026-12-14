import type { Concorso, Sezione, Settimana } from './types';
import { chiave } from './quiz';

export interface Simulazione {
  data: string;
  voto: number;
  giuste: number;
  errate: number;
  nonDate: number;
}

export interface Progressi {
  errori: Record<string, true>;
  /** Ultimo esito di ogni domanda già fatta: 1 giusta, 0 sbagliata. */
  risposte: Record<string, 0 | 1>;
  /** Ultimo allenamento completo per sezione. */
  sezioni: Record<string, { giuste: number; totale: number }>;
  simulazioni: Simulazione[];
  /** Settimane del piano segnate a mano come fatte (chiave = data di inizio). */
  settimane: Record<string, true>;
  /** Ultima modifica (ms): serve a capire quale copia è più recente. */
  aggiornato: number;
}

export const vuoto = (): Progressi => ({
  errori: {},
  risposte: {},
  sezioni: {},
  simulazioni: [],
  settimane: {},
  aggiornato: 0,
});

/** Completa dati salvati da versioni precedenti del sito. */
export function normalizza(raw: unknown): Progressi {
  const r = raw && typeof raw === 'object' ? (raw as Partial<Progressi>) : {};
  return { ...vuoto(), ...r };
}

/** Quota di risposte giuste per considerare un argomento "fatto". */
export const OBIETTIVO = 0.8;

export interface StatoSezione {
  totale: number;
  fatte: number;
  giuste: number;
  completata: boolean;
}

export function statoSezione(s: Sezione, p: Progressi): StatoSezione {
  let fatte = 0;
  let giuste = 0;
  s.domande.forEach((_, i) => {
    const r = p.risposte[chiave(s, i)];
    if (r === undefined) return;
    fatte++;
    giuste += r;
  });
  const totale = s.domande.length;
  return { totale, fatte, giuste, completata: totale > 0 && fatte === totale && giuste >= OBIETTIVO * totale };
}

export type Fase = 'passata' | 'corrente' | 'futura';

export interface StatoSettimana {
  fase: Fase;
  /** Da 0 a 1: quota di domande giuste sulle sezioni della settimana. */
  avanzamento: number;
  completata: boolean;
  manuale: boolean;
}

/** Data locale di oggi in formato AAAA-MM-GG. */
export function oggi(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function statoSettimana(
  w: Settimana,
  c: Pick<Concorso, 'sezioni'>,
  p: Progressi,
  giorno: string = oggi(),
): StatoSettimana {
  const fase: Fase = giorno < w.dal ? 'futura' : giorno > w.al ? 'passata' : 'corrente';
  const stati = c.sezioni.filter((s) => w.sezioni.includes(s.id)).map((s) => statoSezione(s, p));
  const tot = stati.reduce((a, s) => a + s.totale, 0);
  const giuste = stati.reduce((a, s) => a + s.giuste, 0);
  const manuale = !!p.settimane[w.dal];
  const automatica = stati.length > 0 && stati.every((s) => s.completata);
  return {
    fase,
    avanzamento: tot ? giuste / tot : manuale ? 1 : 0,
    completata: manuale || automatica,
    manuale,
  };
}
