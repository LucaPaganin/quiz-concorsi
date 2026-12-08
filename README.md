# Quiz concorsi

Sito di quiz per la preparazione ai concorsi pubblici. Vite + TypeScript, domande in YAML, pubblicato su Netlify (progetto `quiz-concorsi`) a ogni push su `main`.

## Comandi

```bash
npm install
npm run dev      # sito in locale con ricarica automatica
npm test         # test e validazione di tutte le domande
npm run build    # controllo dei tipi, validazione delle domande e build in dist/
```

## Struttura

```
concorsi/
  <id-concorso>/
    concorso.yaml        # titolo, descrizione, nota, soglia, massimo, ordine
    domande/
      01-materia.yaml    # una sezione (materia o settimana del piano) per file
src/
  loader.ts              # legge e valida i YAML (gira in build, non nel browser)
  quiz.ts                # logica: mescolamento, punteggio
  storage.ts             # progressi nel browser, separati per concorso
  main.ts                # interfaccia e routing (#/<id-concorso>)
```

## Aggiungere domande

```yaml
titolo: Ordinamento enti locali
settimana: 1          # facoltativo: se c'è, la sezione appare come "Settimana 1"
ordine: 1
domande:
  - domanda: "Quanto dura il mandato del sindaco?"
    opzioni:
      - 4 anni
      - 5 anni
    corretta: 2       # numero dell'opzione giusta, da 1
    spiegazione: "Art. 51 TUEL."
```

La build fallisce, con l'elenco degli errori, se un file non è valido: opzioni mancanti o duplicate, `corretta` fuori intervallo, domande ripetute.

## Nuovo concorso

Crea `concorsi/<id>/concorso.yaml` e almeno un file in `concorsi/<id>/domande/`. Compare da solo nella pagina iniziale, all'indirizzo `#/<id>`.
