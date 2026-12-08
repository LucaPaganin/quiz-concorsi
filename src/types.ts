export interface Domanda {
  domanda: string;
  opzioni: string[];
  /** Indice (da 0) dell'opzione corretta. Nei file YAML si scrive da 1. */
  corretta: number;
  spiegazione: string;
}

export interface Sezione {
  id: string;
  titolo: string;
  settimana?: number;
  ordine: number;
  domande: Domanda[];
}

export interface Concorso {
  id: string;
  titolo: string;
  descrizione: string;
  nota: string;
  soglia: number;
  massimo: number;
  ordine: number;
  sezioni: Sezione[];
}

/** Domanda con riferimenti alla sezione, usata durante il quiz. */
export interface DomandaQuiz extends Domanda {
  key: string;
  sezione: Sezione;
}
