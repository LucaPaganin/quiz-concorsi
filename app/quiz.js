const app = document.getElementById('app');
const LS = 'quiz_' + CONCORSO.id;
const store = JSON.parse(localStorage.getItem(LS) || '{"errori":{},"stats":{},"storico":[]}');
const save = () => localStorage.setItem(LS, JSON.stringify(store));
DOMANDE.forEach((d,i) => d.id = i);

let sess = null;
let timerId = null;

const shuffle = a => { a = a.slice(); for (let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const prep = d => { const idx = shuffle(d.o.map((_,k)=>k)); return {...d, o: idx.map(k=>d.o[k]), a: idx.indexOf(d.a)}; };
const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function home() {
  clearInterval(timerId);
  const nErr = Object.keys(store.errori).length;
  const ordine = [1,2,3,4,5,6,7,0];
  let html = `<p class="muted" style="margin:0 0 6px"><a href="../">← Tutti i concorsi</a></p><h1>${CONCORSO.titolo}</h1>
  <p class="sub">${DOMANDE.length} domande sulle materie del bando, divise come nel piano di studio. I progressi restano salvati su questo dispositivo.</p>
  <h2>Allenamento per settimana</h2>
  <p class="muted">Correzione e spiegazione subito dopo ogni risposta.</p><div class="weeks">`;
  for (const w of ordine) {
    const n = DOMANDE.filter(d=>d.w===w).length;
    const s = store.stats[w];
    const label = w===0 ? 'Logica (ogni giorno)' : `Settimana ${w}`;
    html += `<button class="week" onclick="startTraining(${w})"><span><b>${label}</b><small>${SETTIMANE[w]} · ${n} domande</small></span><span class="badge">${s ? 'ultimo: '+s.ok+'/'+s.tot : 'da fare'}</span></button>`;
  }
  html += `</div>
  <h2>Simulazione d'esame</h2>
  <div class="card">
    <p class="muted" style="margin-top:0">Domande miste a tempo, punteggio in trentesimi e correzione alla fine. I punteggi ufficiali per risposte errate e non date li pubblicherà il Comune prima della prova: finché non ci sono, scegli tu la penalità.</p>
    <div class="row" style="margin-bottom:10px">
      <label>Domande <input type="number" id="simN" value="30" min="5" max="${DOMANDE.length}" style="width:70px"></label>
      <label>Minuti <input type="number" id="simT" value="30" min="5" max="120" style="width:70px"></label>
      <label>Errata <select id="simP"><option value="0">0</option><option value="0.25" selected>−0,25</option><option value="0.33">−0,33</option><option value="0.5">−0,5</option></select></label>
    </div>
    <div class="row" style="margin-bottom:12px"><label>Fino alla settimana <select id="simW">${[1,2,3,4,5,6,7].map(w=>`<option value="${w}" ${w===7?'selected':''}>${w}</option>`).join('')}</select></label>
    <label><input type="checkbox" id="simL" checked> includi logica</label></div>
    <button class="main" onclick="startSim()">Inizia simulazione</button>
  </div>
  <h2>Ripasso errori</h2>
  <div class="card row" style="justify-content:space-between">
    <span>${nErr ? nErr+' domande sbagliate da ripassare' : 'Nessun errore da ripassare'}</span>
    <button class="sec" ${nErr?'':'disabled'} onclick="startErrors()">Ripassa</button>
  </div>`;
  if (store.storico.length) {
    html += `<h2>Ultime simulazioni</h2><div class="card">` + store.storico.slice(-5).reverse().map(s=>`<div>${s.data}: <b>${s.voto}/30</b> <span class="muted">(${s.ok} giuste, ${s.ko} errate, ${s.nd} non date)</span></div>`).join('') + `</div>`;
  }
  html += `<p class="muted" style="margin-top:28px">${CONCORSO.nota} Se trovi una risposta che non ti convince, segnalala a Luca.</p>`;
  app.innerHTML = html;
}

function startTraining(w) {
  sess = { mode:'train', w, list: shuffle(DOMANDE.filter(d=>d.w===w)).map(prep), i:0, ok:0, answers:[] };
  showQ();
}
function startErrors() {
  sess = { mode:'err', list: shuffle(DOMANDE.filter(d=>store.errori[d.id])).map(prep), i:0, ok:0, answers:[] };
  showQ();
}
function startSim() {
  const n = +document.getElementById('simN').value || 30;
  const t = +document.getElementById('simT').value || 30;
  const p = +document.getElementById('simP').value;
  const maxW = +document.getElementById('simW').value;
  const withL = document.getElementById('simL').checked;
  const pool = DOMANDE.filter(d => (d.w>=1 && d.w<=maxW) || (withL && d.w===0));
  const list = shuffle(pool).slice(0, Math.min(n, pool.length)).map(prep);
  sess = { mode:'sim', list, i:0, answers: new Array(list.length).fill(null), pen:p, end: Date.now()+t*60000 };
  timerId = setInterval(tick, 1000);
  showQ();
}
function tick() {
  const el = document.getElementById('timer');
  const left = Math.max(0, sess.end - Date.now());
  if (el) el.textContent = Math.floor(left/60000)+':'+String(Math.floor(left%60000/1000)).padStart(2,'0');
  if (left<=0) finishSim();
}

function showQ() {
  if (!sess.list.length) { home(); return; }
  const d = sess.list[sess.i];
  const tot = sess.list.length;
  let head = `<div class="top"><span>Domanda ${sess.i+1} di ${tot}</span>`;
  if (sess.mode==='sim') head += `<span>Tempo: <b id="timer"></b></span>`;
  else head += `<span>${d.w===0?'Logica':'Settimana '+d.w}</span>`;
  head += `</div>`;
  let html = head + `<div class="card"><div class="q">${esc(d.q)}</div>`;
  d.o.forEach((o,k) => {
    let cls = 'opt';
    if (sess.mode==='sim' && sess.answers[sess.i]===k) cls += ' sel';
    html += `<button class="${cls}" id="o${k}" onclick="answer(${k})">${String.fromCharCode(65+k)}. ${esc(o)}</button>`;
  });
  html += `<div id="fb"></div></div><div class="row" style="justify-content:space-between">`;
  if (sess.mode==='sim') {
    html += `<span class="row"><button class="sec" ${sess.i?'':'disabled'} onclick="go(-1)">Indietro</button><button class="sec" onclick="go(1)">${sess.i<tot-1?'Avanti':'Fine lista'}</button></span><button class="main" onclick="if(confirmEnd())finishSim()">Consegna</button>`;
  } else {
    html += `<button class="sec" onclick="home()">Esci</button><button class="main" id="next" style="visibility:hidden" onclick="next()">${sess.i<tot-1?'Prossima':'Risultato'}</button>`;
  }
  html += `</div>`;
  app.innerHTML = html;
  if (sess.mode==='sim') tick();
}
function confirmEnd() {
  const nd = sess.answers.filter(a=>a===null).length;
  const fb = document.getElementById('fb');
  if (nd && !sess.confirm) { sess.confirm = true; fb.innerHTML = `<div class="expl">Hai ${nd} domande senza risposta. Premi di nuovo "Consegna" per confermare.</div>`; return false; }
  return true;
}
function go(step) { sess.confirm=false; sess.i = Math.min(sess.list.length-1, Math.max(0, sess.i+step)); showQ(); }

function answer(k) {
  const d = sess.list[sess.i];
  if (sess.mode==='sim') {
    sess.answers[sess.i] = sess.answers[sess.i]===k ? null : k;
    sess.confirm = false;
    showQ(); return;
  }
  if (sess.answers[sess.i]!==undefined) return;
  sess.answers[sess.i] = k;
  const right = k===d.a;
  if (right) { sess.ok++; if (sess.mode==='err') delete store.errori[d.id]; }
  else store.errori[d.id] = 1;
  save();
  d.o.forEach((_,j) => { const b=document.getElementById('o'+j); b.disabled=true; if(j===d.a) b.classList.add('ok'); else if(j===k) b.classList.add('ko'); });
  document.getElementById('fb').innerHTML = `<div class="expl"><b>${right?'Giusta.':'Sbagliata.'}</b> ${esc(d.e)}</div>`;
  document.getElementById('next').style.visibility='visible';
}
function next() {
  if (sess.i < sess.list.length-1) { sess.i++; showQ(); return; }
  const tot = sess.list.length;
  if (sess.mode==='train') { store.stats[sess.w] = {ok:sess.ok, tot}; save(); }
  app.innerHTML = `<h1>Risultato</h1><div class="card"><div class="score">${sess.ok}/${tot}</div><p class="muted">${sess.mode==='err'?'Le domande indovinate sono state tolte dal ripasso errori.':'Le domande sbagliate sono finite nel ripasso errori.'}</p><button class="main" onclick="home()">Torna all'inizio</button></div>`;
}

function finishSim() {
  clearInterval(timerId);
  const tot = sess.list.length;
  let ok=0, ko=0, nd=0, rev='';
  sess.list.forEach((d,i) => {
    const a = sess.answers[i];
    if (a===null) nd++; else if (a===d.a) ok++; else ko++;
    if (a===d.a) { delete store.errori[d.id]; }
    else {
      store.errori[d.id]=1;
      rev += `<div class="review"><b>${esc(d.q)}</b><br>${a===null?'<span class="muted">Non data</span>':'<span class="fail">Tua: '+esc(d.o[a])+'</span>'}<br><span class="pass">Giusta: ${esc(d.o[d.a])}</span><div class="muted">${esc(d.e)}</div></div>`;
    }
  });
  const raw = ok - ko*sess.pen;
  const voto = Math.max(0, Math.round(raw/tot*30*100)/100);
  store.storico.push({data:new Date().toLocaleDateString('it-IT'), voto, ok, ko, nd});
  save();
  const pass = voto>=21;
  app.innerHTML = `<h1>Simulazione completata</h1><div class="card"><div class="score ${pass?'pass':'fail'}">${voto.toString().replace('.',',')}/30</div>
  <p>${ok} giuste, ${ko} errate, ${nd} non date. ${pass?'Sopra la soglia di 21/30.':'Sotto la soglia di 21/30.'}</p>
  <button class="main" onclick="home()">Torna all'inizio</button></div>
  ${rev?'<h2>Da rivedere</h2><div class="card">'+rev+'</div>':''}`;
}

home();
