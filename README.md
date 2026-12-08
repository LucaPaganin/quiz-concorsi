# Quiz concorsi

Sito statico di quiz per la preparazione ai concorsi pubblici, pubblicato su Netlify (progetto `quiz-concorsi`).

- `index.html`: elenco dei concorsi.
- `app/`: motore dei quiz (`quiz.js`) e stile (`style.css`), condivisi da tutti i concorsi.
- `<concorso>/`: una cartella per concorso, con `index.html` e `domande.js` (oggetto `CONCORSO`, `SETTIMANE` e `DOMANDE`).

Per un nuovo concorso: copia una cartella esistente, cambia `CONCORSO.id` e `titolo`, sostituisci le domande e aggiungi la voce in `index.html`.
