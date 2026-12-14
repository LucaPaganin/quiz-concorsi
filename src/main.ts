import './style.css';
import concorsi from 'virtual:concorsi';
import type { Concorso, DomandaQuiz, Scheda, Settimana } from './types';
import {
  dataItaliana,
  domandeDi,
  etichettaSezione,
  leggiLink,
  link,
  mescolaOpzioni,
  schedeDellaSezione,
  shuffle,
  valuta,
} from './quiz';
import { Archivio, codiceUtente } from './storage';
import { OBIETTIVO, statoSettimana, statoSezione } from './progressi';

type Modo = 'allenamento' | 'errori' | 'simulazione';

interface Sessione {
  modo: Modo;
  sezioneId?: string;
  domande: DomandaQuiz[];
  i: number;
  risposte: (number | null)[];
  penalita: number;
  fine?: number;
  conferma?: boolean;
}

const app = document.getElementById('app')!;
let concorso: Concorso | undefined;
let archivio: Archivio | undefined;
let sess: Sessione | undefined;
let timer: number | undefined;
let pagina: 'concorso' | 'altro' = 'altro';
const utente = codiceUtente();

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// ---------- routing ----------

function route(): void {
  stopTimer();
  sess = undefined;
  const { concorsoId, schedaId } = leggiLink(location.hash);
  concorso = concorsi.find((c) => c.id === concorsoId);
  pagina = 'altro';
  if (concorso) {
    if (archivio?.concorsoId !== concorso.id) {
      archivio?.svuota();
      // se arrivano dal server progressi più recenti, aggiorna la pagina del concorso
      archivio = new Archivio(concorso.id, utente, () => {
        if (pagina === 'concorso' && !sess) renderConcorso();
      });
    }
    const scheda = concorso.schede.find((s) => s.id === schedaId);
    document.title = `${scheda ? scheda.titolo : 'Quiz'} – ${concorso.titolo}`;
    if (scheda) renderScheda(scheda);
    else renderConcorso();
    window.scrollTo(0, 0);
  } else {
    document.title = 'Quiz concorsi';
    renderElenco();
  }
}

function renderElenco(): void {
  app.innerHTML = `
    <h1>Quiz concorsi</h1>
    <p class="sub">Scegli il concorso per cui ti stai preparando.</p>
    <div class="list">
      ${concorsi
        .map((c) => {
          const n = domandeDi(c.sezioni).length;
          return `<a class="item" href="${link(c.id)}">
            <span><b>${esc(c.titolo)}</b><small>${esc(c.descrizione)}${c.descrizione ? ' · ' : ''}${n} domande</small></span>
            <span class="badge">Apri →</span></a>`;
        })
        .join('')}
    </div>`;
}

// ---------- pagina del concorso ----------

function renderConcorso(): void {
  const c = concorso!;
  const p = archivio!.data;
  const nErr = Object.keys(p.errori).filter((k) => domandeDi(c.sezioni).some((d) => d.key === k)).length;
  const totale = domandeDi(c.sezioni).length;
  pagina = 'concorso';
  app.innerHTML = `
    <p class="back"><a href="#/">← Tutti i concorsi</a></p>
    <h1>${esc(c.titolo)}</h1>
    <p class="sub">${totale} domande. ${statoSalvataggio()}</p>
    ${renderPiano(c)}
    ${renderElencoSchede(c)}

    <h2>Allenamento per materia</h2>
    <p class="muted">Correzione e spiegazione subito dopo ogni risposta.</p>
    <div class="list">
      ${c.sezioni
        .map((s) => {
          const st = statoSezione(s, p);
          const label = s.settimana ? `Settimana ${s.settimana}` : s.titolo;
          const sub = s.settimana ? `${s.titolo} · ${s.domande.length} domande` : `${s.domande.length} domande`;
          const badge = !st.fatte
            ? 'da fare'
            : `${st.completata ? '✓ ' : ''}fatte ${st.fatte}/${st.totale} · giuste ${percento(st.giuste / st.totale)}`;
          return `<button class="item${st.completata ? ' done' : ''}" data-action="allenamento" data-sezione="${esc(s.id)}">
            <span><b>${esc(label)}</b><small>${esc(sub)}</small>${barra(st.giuste / st.totale)}</span>
            <span class="badge">${badge}</span></button>`;
        })
        .join('')}
    </div>

    <h2>Simulazione d'esame</h2>
    <div class="card">
      <p class="muted first">Domande miste a tempo, voto in ${c.massimo}esimi e correzione alla fine. Soglia: ${c.soglia}/${c.massimo}.</p>
      <div class="row">
        <label>Domande <input type="number" id="simN" value="30" min="5" max="${totale}"></label>
        <label>Minuti <input type="number" id="simT" value="30" min="5" max="180"></label>
        <label>Risposta errata <select id="simP">
          <option value="0">0</option>
          <option value="0.25" selected>−0,25</option>
          <option value="0.33">−0,33</option>
          <option value="0.5">−0,5</option>
        </select></label>
      </div>
      <fieldset><legend>Materie incluse</legend>
        ${c.sezioni
          .map(
            (s) =>
              `<label class="check"><input type="checkbox" name="simS" value="${esc(s.id)}" checked> ${esc(etichettaSezione(s))}${s.settimana ? ` · ${esc(s.titolo)}` : ''}</label>`,
          )
          .join('')}
      </fieldset>
      <button class="main" data-action="simulazione">Inizia simulazione</button>
    </div>

    <h2>Ripasso errori</h2>
    <div class="card row between">
      <span>${nErr ? `${nErr} domande sbagliate da ripassare` : 'Nessun errore da ripassare'}</span>
      <button class="sec" data-action="errori" ${nErr ? '' : 'disabled'}>Ripassa</button>
    </div>

    ${
      p.simulazioni.length
        ? `<h2>Ultime simulazioni</h2><div class="card">${p.simulazioni
            .slice(-5)
            .reverse()
            .map(
              (s) =>
                `<div>${esc(s.data)}: <b>${fmt(s.voto)}/${c.massimo}</b> <span class="muted">(${s.giuste} giuste, ${s.errate} errate, ${s.nonDate} non date)</span></div>`,
            )
            .join('')}</div>`
        : ''
    }
    ${c.nota ? `<p class="muted foot">${esc(c.nota)}</p>` : ''}`;
}

function statoSalvataggio(): string {
  switch (archivio!.stato) {
    case 'online':
      return 'I progressi sono salvati online: aprendo il tuo link li ritrovi su qualsiasi dispositivo.';
    case 'in-corso':
      return 'Sto recuperando i progressi salvati online…';
    case 'errore':
      return 'Non riesco a raggiungere il salvataggio online: per ora i progressi restano su questo dispositivo.';
    default:
      return 'I progressi restano salvati su questo dispositivo.';
  }
}

const percento = (x: number) => `${Math.round(x * 100)}%`;
const barra = (x: number) => `<span class="bar"><i style="width:${Math.round(Math.min(1, x) * 100)}%"></i></span>`;
const giorno = (iso: string) => dataItaliana(iso).slice(0, 5);

function renderPiano(c: Concorso): string {
  if (!c.piano.length) return '';
  const p = archivio!.data;
  const fatte = c.piano.filter((w) => statoSettimana(w, c, p).completata).length;
  return `
    <h2>Il tuo piano</h2>
    <p class="muted">${fatte} settimane su ${c.piano.length} completate. Un argomento è fatto quando hai risposto a tutte le domande
      e almeno l'${percento(OBIETTIVO)} è giusto (conta l'ultima risposta a ogni domanda).</p>
    <div class="list">${c.piano.map((w) => renderSettimana(c, w)).join('')}</div>`;
}

function renderSettimana(c: Concorso, w: Settimana): string {
  const st = statoSettimana(w, c, archivio!.data);
  const stato = st.completata ? '✓ Fatta' : st.fase === 'corrente' ? 'Questa settimana' : st.fase === 'passata' ? 'In ritardo' : 'Da fare';
  const sezioni = c.sezioni.filter((s) => w.sezioni.includes(s.id));
  const quiz = sezioni
    .map((s) => {
      const ss = statoSezione(s, archivio!.data);
      return `<button class="sec small" data-action="allenamento" data-sezione="${esc(s.id)}">${ss.completata ? '✓ ' : ''}${esc(s.titolo)} · ${percento(ss.giuste / ss.totale)}</button>`;
    })
    .join('');
  const manuale = sezioni.length
    ? ''
    : `<button class="sec small" data-action="settimana" data-dal="${esc(w.dal)}">${st.manuale ? 'Segna come da fare' : 'Segna come fatta'}</button>`;
  return `<div class="week ${st.fase}${st.completata ? ' done' : ''}">
    <div class="row between"><b>${giorno(w.dal)}–${giorno(w.al)} · ${esc(w.titolo)}</b><span class="badge">${stato}</span></div>
    ${w.nota ? `<small>${esc(w.nota)}</small>` : ''}
    ${sezioni.length ? barra(st.avanzamento) : ''}
    <div class="row">${quiz}${manuale}</div></div>`;
}

function segnaSettimana(dal: string): void {
  const s = archivio!.data.settimane;
  if (s[dal]) delete s[dal];
  else s[dal] = true;
  archivio!.salva();
  renderConcorso();
}

// ---------- schede di teoria ----------

function renderElencoSchede(c: Concorso): string {
  if (!c.schede.length) return '';
  return `
    <h2>Teoria</h2>
    <p class="muted">Una scheda per materia, con gli articoli da ricordare. Ogni scheda porta al quiz sullo stesso argomento.</p>
    <div class="list">
      ${c.schede
        .map(
          (s) => `<a class="item" href="${link(c.id, s.id)}">
            <span><b>${esc(s.titolo)}</b><small>${esc(s.fonti.join(' · '))}</small></span>
            <span class="badge">Leggi →</span></a>`,
        )
        .join('')}
    </div>
    <p class="muted"><a href="/schede/${encodeURIComponent(c.id)}.md" download>Scarica tutte le schede in un file</a> (per stamparle).</p>`;
}

function renderScheda(s: Scheda): void {
  const c = concorso!;
  const sezioni = c.sezioni.filter((x) => s.quiz.includes(x.id));
  const quiz = sezioni.length
    ? `<h2>Mettiti alla prova</h2><div class="list">${sezioni
        .map(
          (x) => `<button class="item" data-action="allenamento" data-sezione="${esc(x.id)}">
            <span><b>${esc(etichettaSezione(x))}</b><small>${esc(x.titolo)} · ${x.domande.length} domande</small></span>
            <span class="badge">Quiz →</span></button>`,
        )
        .join('')}</div>`
    : '';
  // L'HTML della scheda è generato in build dai file Markdown del repository: non contiene input esterni.
  app.innerHTML = `
    <p class="back"><a href="${link(c.id)}">← ${esc(c.titolo)}</a></p>
    <h1>${esc(s.titolo)}</h1>
    <p class="sub">Fonti: ${esc(s.fonti.join('; '))}. Verificata il ${esc(dataItaliana(s.aggiornata))}.</p>
    <article class="card scheda">${s.html}</article>
    ${quiz}`;
}

// ---------- avvio sessioni ----------

function avviaAllenamento(sezioneId: string): void {
  const s = concorso!.sezioni.find((x) => x.id === sezioneId);
  if (!s) return;
  sess = nuovaSessione('allenamento', domandeDi([s]));
  sess.sezioneId = s.id;
  renderDomanda();
}

function avviaErrori(): void {
  const errori = archivio!.data.errori;
  sess = nuovaSessione('errori', domandeDi(concorso!.sezioni).filter((d) => errori[d.key]));
  renderDomanda();
}

function avviaSimulazione(): void {
  const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
  const scelte = new Set(
    [...document.querySelectorAll<HTMLInputElement>('input[name=simS]:checked')].map((x) => x.value),
  );
  const pool = domandeDi(concorso!.sezioni.filter((s) => scelte.has(s.id)));
  if (!pool.length) return;
  const n = Math.min(Number(val('simN')) || 30, pool.length);
  const minuti = Number(val('simT')) || 30;
  sess = nuovaSessione('simulazione', pool, n);
  sess.penalita = Number(val('simP'));
  sess.fine = Date.now() + minuti * 60_000;
  timer = window.setInterval(tick, 1000);
  renderDomanda();
}

function nuovaSessione(modo: Modo, pool: DomandaQuiz[], n = pool.length): Sessione {
  const domande = shuffle(pool).slice(0, n).map((d) => mescolaOpzioni(d));
  return { modo, domande, i: 0, risposte: domande.map(() => null), penalita: 0 };
}

// ---------- domanda ----------

function renderDomanda(): void {
  const s = sess!;
  if (!s.domande.length) return renderConcorso();
  const d = s.domande[s.i];
  const tot = s.domande.length;
  const sim = s.modo === 'simulazione';
  const risposta = s.risposte[s.i];
  const risposto = !sim && risposta !== null;

  const opzioni = d.opzioni
    .map((o, k) => {
      let cls = 'opt';
      if (sim && risposta === k) cls += ' sel';
      if (risposto && k === d.corretta) cls += ' ok';
      else if (risposto && k === risposta) cls += ' ko';
      return `<button class="${cls}" data-action="rispondi" data-k="${k}" ${risposto ? 'disabled' : ''}>${String.fromCharCode(65 + k)}. ${esc(o)}</button>`;
    })
    .join('');

  const ripasso =
    risposto && risposta !== d.corretta
      ? schedeDellaSezione(concorso!, d.sezione.id)
          .map((sc) => `<a href="${link(concorso!.id, sc.id)}">Ripassa la scheda «${esc(sc.titolo)}»</a>`)
          .join('')
      : '';
  const feedback = risposto
    ? `<div class="expl"><b>${risposta === d.corretta ? 'Giusta.' : 'Sbagliata.'}</b> ${esc(d.spiegazione)}${ripasso}</div>`
    : s.conferma
      ? `<div class="expl">Hai ${s.risposte.filter((r) => r === null).length} domande senza risposta. Premi di nuovo "Consegna" per confermare.</div>`
      : '';

  const comandi = sim
    ? `<span class="row"><button class="sec" data-action="indietro" ${s.i ? '' : 'disabled'}>Indietro</button>
       <button class="sec" data-action="avanti" ${s.i < tot - 1 ? '' : 'disabled'}>Avanti</button></span>
       <button class="main" data-action="consegna">Consegna</button>`
    : `<button class="sec" data-action="esci">Esci</button>
       ${risposto ? `<button class="main" data-action="prossima">${s.i < tot - 1 ? 'Prossima' : 'Risultato'}</button>` : ''}`;

  app.innerHTML = `
    <div class="top"><span>Domanda ${s.i + 1} di ${tot}</span>
      <span>${sim ? 'Tempo: <b id="timer"></b>' : esc(etichettaSezione(d.sezione))}</span></div>
    <div class="card"><div class="q">${esc(d.domanda)}</div>${opzioni}${feedback}</div>
    <div class="row between">${comandi}</div>`;
  if (sim) tick();
}

function rispondi(k: number): void {
  const s = sess!;
  if (s.modo === 'simulazione') {
    s.risposte[s.i] = s.risposte[s.i] === k ? null : k;
    s.conferma = false;
    return renderDomanda();
  }
  if (s.risposte[s.i] !== null) return;
  s.risposte[s.i] = k;
  const d = s.domande[s.i];
  const errori = archivio!.data.errori;
  archivio!.data.risposte[d.key] = k === d.corretta ? 1 : 0;
  if (k === d.corretta) {
    if (s.modo === 'errori') delete errori[d.key];
  } else {
    errori[d.key] = true;
  }
  archivio!.salva();
  renderDomanda();
}

function prossima(): void {
  const s = sess!;
  if (s.i < s.domande.length - 1) {
    s.i++;
    return renderDomanda();
  }
  const giuste = s.domande.filter((d, i) => s.risposte[i] === d.corretta).length;
  if (s.modo === 'allenamento' && s.sezioneId) {
    archivio!.data.sezioni[s.sezioneId] = { giuste, totale: s.domande.length };
    archivio!.salva();
  }
  app.innerHTML = `<h1>Risultato</h1><div class="card"><div class="score">${giuste}/${s.domande.length}</div>
    <p class="muted">${s.modo === 'errori' ? 'Le domande indovinate sono state tolte dal ripasso errori.' : 'Le domande sbagliate sono finite nel ripasso errori.'}</p>
    <button class="main" data-action="esci">Torna al concorso</button></div>`;
}

// ---------- simulazione ----------

function tick(): void {
  const s = sess;
  if (!s?.fine) return;
  const left = Math.max(0, s.fine - Date.now());
  const el = document.getElementById('timer');
  if (el) el.textContent = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;
  if (left <= 0) consegna(true);
}

function stopTimer(): void {
  if (timer !== undefined) window.clearInterval(timer);
  timer = undefined;
}

function consegna(forzata = false): void {
  const s = sess!;
  if (!forzata && !s.conferma && s.risposte.some((r) => r === null)) {
    s.conferma = true;
    return renderDomanda();
  }
  stopTimer();
  const c = concorso!;
  const esito = valuta(c, s.domande, s.risposte, s.penalita);
  const errori = archivio!.data.errori;
  let revisione = '';
  s.domande.forEach((d, i) => {
    const r = s.risposte[i];
    if (r !== null) archivio!.data.risposte[d.key] = r === d.corretta ? 1 : 0;
    if (r === d.corretta) {
      delete errori[d.key];
      return;
    }
    errori[d.key] = true;
    revisione += `<div class="review"><b>${esc(d.domanda)}</b><br>
      ${r === null ? '<span class="muted">Non data</span>' : `<span class="fail">Tua: ${esc(d.opzioni[r])}</span>`}<br>
      <span class="pass">Giusta: ${esc(d.opzioni[d.corretta])}</span>
      <div class="muted">${esc(d.spiegazione)}</div></div>`;
  });
  archivio!.data.simulazioni.push({
    data: new Date().toLocaleDateString('it-IT'),
    voto: esito.voto,
    giuste: esito.giuste,
    errate: esito.errate,
    nonDate: esito.nonDate,
  });
  archivio!.salva();
  app.innerHTML = `<h1>Simulazione completata</h1>
    <div class="card"><div class="score ${esito.superata ? 'pass' : 'fail'}">${fmt(esito.voto)}/${c.massimo}</div>
    <p>${esito.giuste} giuste, ${esito.errate} errate, ${esito.nonDate} non date.
      ${esito.superata ? `Sopra la soglia di ${c.soglia}/${c.massimo}.` : `Sotto la soglia di ${c.soglia}/${c.massimo}.`}</p>
    <button class="main" data-action="esci">Torna al concorso</button></div>
    ${revisione ? `<h2>Da rivedere</h2><div class="card">${revisione}</div>` : ''}`;
}

const fmt = (n: number) => n.toString().replace('.', ',');

// ---------- eventi ----------

app.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el || (el as HTMLButtonElement).disabled) return;
  switch (el.dataset.action) {
    case 'allenamento':
      return avviaAllenamento(el.dataset.sezione!);
    case 'errori':
      return avviaErrori();
    case 'simulazione':
      return avviaSimulazione();
    case 'rispondi':
      return rispondi(Number(el.dataset.k));
    case 'prossima':
      return prossima();
    case 'indietro':
      sess!.conferma = false;
      sess!.i = Math.max(0, sess!.i - 1);
      return renderDomanda();
    case 'avanti':
      sess!.conferma = false;
      sess!.i = Math.min(sess!.domande.length - 1, sess!.i + 1);
      return renderDomanda();
    case 'consegna':
      return consegna();
    case 'settimana':
      return segnaSettimana(el.dataset.dal!);
    case 'esci':
      // torna alla pagina di partenza (concorso o scheda)
      return route();
  }
});

window.addEventListener('hashchange', route);
window.addEventListener('pagehide', () => archivio?.svuota());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') archivio?.svuota();
});
route();
