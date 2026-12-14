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
    schede/
      01-materia.md      # scheda di teoria in Markdown, collegata alle sezioni di quiz
src/
  loader.ts              # legge e valida i YAML (gira in build, non nel browser)
  schede.ts              # legge, valida e converte in HTML le schede; crea il file unico da scaricare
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

## Aggiungere una scheda di teoria

Un file Markdown in `concorsi/<id>/schede/`, con un'intestazione YAML tra due righe `---`:

```markdown
---
titolo: Ordinamento degli enti locali
ordine: 1
aggiornata: 2026-12-10        # data in cui hai verificato il contenuto
quiz: [01-enti-locali]        # nomi dei file in domande/ (senza .yaml) sullo stesso argomento
fonti:
  - D.lgs. 267/2000 (TUEL)
---
## Gli organi

Testo in Markdown: elenchi, **grassetto**, tabelle, citazioni (`>`) per le trappole frequenti.
```

La scheda compare nella sezione "Teoria" del concorso, all'indirizzo `#/<id>/schede/<nome-file>`, con i pulsanti per il quiz collegato. Quando si sbaglia una domanda di quella sezione, il quiz propone il link alla scheda.

La build controlla intestazione, data, fonti e che le sezioni in `quiz` esistano. Pubblica anche `/schede/<id>.md`, tutte le schede del concorso in un unico file, da stampare o caricare in un assistente AI.

## Nuovo concorso

Crea `concorsi/<id>/concorso.yaml` e almeno un file in `concorsi/<id>/domande/`. Compare da solo nella pagina iniziale, all'indirizzo `#/<id>`.

## Piano di studio e progressi

- `concorso.yaml` può avere un `piano`: una voce per settimana con `dal`, `al` (AAAA-MM-GG), `titolo`, `sezioni` (file in `domande/` senza `.yaml`) e `nota`. Il loader controlla date e sezioni.
- Un argomento è completato quando tutte le sue domande hanno una risposta e almeno l'80% delle ultime risposte è giusto; una settimana quando lo sono tutti i suoi argomenti. Le settimane senza argomenti si segnano a mano.
- I progressi stanno nel browser (localStorage) e, se il link contiene `?u=<codice>` (8-40 caratteri `a-z0-9-`), anche online: funzione Netlify `netlify/functions/progressi.mts` su Netlify Blobs, chiave `<concorso>/<codice>`. Vince la copia modificata per ultima. Il codice resta ricordato nel browser.
- Link personale: `https://quiz-concorsi.netlify.app/?u=<codice>#/<concorso>`.
