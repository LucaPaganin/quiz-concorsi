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
  schede: Scheda[];
  /** Piano di studio settimanale (facoltativo). */
  piano: Settimana[];
}

/** Una settimana del piano di studio. */
export interface Settimana {
  /** Primo e ultimo giorno, AAAA-MM-GG. */
  dal: string;
  al: string;
  titolo: string;
  /** Id delle sezioni di quiz da completare in questa settimana. */
  sezioni: string[];
  nota: string;
}

/** Scheda di teoria: riassunto di un argomento, collegato alle sezioni di quiz. */
export interface Scheda {
  id: string;
  titolo: string;
  ordine: number;
  /** Data di verifica dei contenuti (AAAA-MM-GG). */
  aggiornata: string;
  /** Id delle sezioni di quiz sullo stesso argomento. */
  quiz: string[];
  /** Norme e fonti su cui si basa la scheda. */
  fonti: string[];
  /** Testo già convertito in HTML in fase di build. */
  html: string;
}

/** Domanda con riferimenti alla sezione, usata durante il quiz. */
export interface DomandaQuiz extends Domanda {
  key: string;
  sezione: Sezione;
}
