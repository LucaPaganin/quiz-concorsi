export interface Simulazione {
  data: string;
  voto: number;
  giuste: number;
  errate: number;
  nonDate: number;
}

export interface Progressi {
  errori: Record<string, true>;
  sezioni: Record<string, { giuste: number; totale: number }>;
  simulazioni: Simulazione[];
}

const vuoto = (): Progressi => ({ errori: {}, sezioni: {}, simulazioni: [] });

/** Progressi salvati nel browser, separati per concorso. */
export class Archivio {
  private readonly key: string;
  data: Progressi;

  constructor(concorsoId: string) {
    this.key = `quiz-concorsi:${concorsoId}`;
    this.data = vuoto();
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) this.data = { ...vuoto(), ...JSON.parse(raw) };
    } catch {
      // localStorage non disponibile o dati corrotti: si riparte da zero
    }
  }

  salva(): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // ignorato: il quiz funziona anche senza salvataggio
    }
  }
}
