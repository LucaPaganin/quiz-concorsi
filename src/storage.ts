import { CODICE } from './api';
import { normalizza, vuoto, type Progressi } from './progressi';

export type { Progressi, Simulazione } from './progressi';

const UTENTE = 'quiz-concorsi:utente';

/**
 * Codice personale per salvare i progressi online.
 * Arriva dal link (`?u=<codice>`) e viene ricordato nel browser, così funziona anche
 * aprendo il sito senza il link completo.
 */
export function codiceUtente(): string | undefined {
  try {
    const dalLink = new URLSearchParams(location.search).get('u')?.toLowerCase();
    if (dalLink && CODICE.test(dalLink)) {
      localStorage.setItem(UTENTE, dalLink);
      return dalLink;
    }
    const salvato = localStorage.getItem(UTENTE);
    return salvato && CODICE.test(salvato) ? salvato : undefined;
  } catch {
    return undefined;
  }
}

export type StatoSync = 'locale' | 'in-corso' | 'online' | 'errore';

/**
 * Progressi di un concorso. Sempre salvati nel browser; con un codice utente anche online
 * (funzione Netlify /api/progressi). Vince la copia modificata per ultima.
 */
export class Archivio {
  private readonly key: string;
  private invio: number | undefined;
  data: Progressi;
  stato: StatoSync;

  constructor(
    readonly concorsoId: string,
    private readonly utente?: string,
    /** Chiamata quando finisce il recupero dal server (progressi ed esito possono essere cambiati). */
    private readonly onAggiornato?: () => void,
  ) {
    this.key = `quiz-concorsi:${concorsoId}`;
    this.data = vuoto();
    this.stato = utente ? 'in-corso' : 'locale';
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) this.data = normalizza(JSON.parse(raw));
    } catch {
      // localStorage non disponibile o dati corrotti: si riparte da zero
    }
    if (utente) void this.scarica();
  }

  private get url(): string {
    return `/api/progressi?u=${encodeURIComponent(this.utente!)}&c=${encodeURIComponent(this.concorsoId)}`;
  }

  private salvaLocale(): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // ignorato: il quiz funziona anche senza salvataggio
    }
  }

  private async scarica(): Promise<void> {
    try {
      const res = await fetch(this.url, { cache: 'no-store' });
      if (res.status === 404) {
        // niente online: si caricano i progressi già presenti su questo dispositivo
        this.stato = 'online';
        if (this.data.aggiornato) await this.carica();
      } else if (!res.ok) {
        this.stato = 'errore';
      } else {
        const remoto = normalizza(await res.json());
        this.stato = 'online';
        if (remoto.aggiornato > this.data.aggiornato) {
          this.data = remoto;
          this.salvaLocale();
        } else if (remoto.aggiornato < this.data.aggiornato) {
          await this.carica();
        }
      }
    } catch {
      this.stato = 'errore';
    }
    this.onAggiornato?.();
  }

  private async carica(keepalive = false): Promise<void> {
    if (!this.utente) return;
    try {
      const res = await fetch(this.url, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(this.data),
        keepalive,
      });
      this.stato = res.ok ? 'online' : 'errore';
    } catch {
      this.stato = 'errore';
    }
  }

  salva(): void {
    this.data.aggiornato = Date.now();
    this.salvaLocale();
    if (!this.utente) return;
    if (this.invio !== undefined) window.clearTimeout(this.invio);
    this.invio = window.setTimeout(() => {
      this.invio = undefined;
      void this.carica();
    }, 800);
  }

  /** Invia subito le modifiche in sospeso (es. quando si chiude la pagina). */
  svuota(): void {
    if (this.invio === undefined) return;
    window.clearTimeout(this.invio);
    this.invio = undefined;
    void this.carica(true);
  }
}
