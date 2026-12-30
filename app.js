import { EXERCISES, EQUIPMENT, GROUPS, TEMPLATES, FOODS } from './data.js';
import * as I from './import.js';
import * as L from './lib.js';
import * as Y from './sync.js';

// ---------- Stato ----------
// Storico in IndexedDB; l'allenamento in corso anche in localStorage, che è immediato e resiste a una chiusura improvvisa
const LIVE = 'ghisa-live', $ = s => document.querySelector(s);
const blank = () => ({ v: 1, profile: null, weights: [], routines: [], workouts: [], active: null, foods: [], exercises: [], log: {}, rest: 90, accent: 'rosso' });
let S = blank(), db = null;
const wait = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function load() {
  const q = indexedDB.open('ghisa', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv');
  db = await wait(q); S = { ...blank(), ...await wait(db.transaction('kv').objectStore('kv').get('state')) };
  try { S.active = JSON.parse(localStorage.getItem(LIVE)); } catch { S.active = null; }
  if (S.active && S.workouts.some(w => w.id === S.active.id)) S.active = null;
}
function saveLive() { try { S.active ? localStorage.setItem(LIVE, JSON.stringify(S.active)) : localStorage.removeItem(LIVE); } catch { toast('Memoria piena: salvataggio non riuscito'); } }
function save() {
  if (S.active) saveLive();
  const fail = () => toast('Salvataggio non riuscito: controlla lo spazio libero');
  try { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put({ ...S, active: null }, 'state'); t.oncomplete = () => { if (!S.active) saveLive(); }; t.onabort = fail; } catch { fail(); }
  syncSoon();
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ui = { wtab: 'schede', week: L.monday(L.dstr()), vm: 'vol', tab: 'oggi', screen: null, day: L.dstr(), q: '', group: '', exSel: null };

// ---------- Widget ----------
// Indirizzo e chiave stanno a parte in localStorage, così non finiscono nelle copie esportate. Spento finché non lo colleghi.
const SYNC = 'ghisa-sync'; let sy = null, syT, syBusy = false;
try { sy = JSON.parse(localStorage.getItem(SYNC)); } catch { /* spento */ }
const keepSync = () => { try { sy ? localStorage.setItem(SYNC, JSON.stringify(sy)) : localStorage.removeItem(SYNC); } catch { /* memoria piena */ } };
const syncBody = () => JSON.stringify(Y.summary(S, { day: L.dstr(), target: target(), next: nextRoutine(), exOf }));
const syncCall = (c, method, body) => fetch(c.url + '/w', { method, body, keepalive: true, credentials: 'omit', signal: AbortSignal.timeout(12000), headers: { authorization: 'Bearer ' + c.key, ...(body && { 'content-type': 'application/json' }) } });
const syncSoon = () => { if (sy) { clearTimeout(syT); syT = setTimeout(syncNow, 1500); } };
async function syncNow() {
  clearTimeout(syT); if (!sy || !db || syBusy) return; const c = sy, body = syncBody(); if (body === c.sent) return;
  syBusy = true;
  try { const q = await syncCall(c, 'PUT', body); c.err = q.ok ? '' : q.status === 403 ? 'Questo spazio è già collegato a un’altra copia di Ghisa.' : 'Lo spazio online non ha accettato il riepilogo.'; if (q.ok) { c.sent = body; c.at = Date.now(); } } catch { c.err = 'Ultimo invio non riuscito. Ghisa riprova alla prossima apertura.'; }
  syBusy = false; if (sy !== c) return; keepSync(); if (ui.screen === 'settings' && !dlg.open && !$('#profile')) render(); if (!c.err && syncBody() !== c.sent) syncSoon();
}

// ---------- Utilità ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => (Number(n) || 0).toLocaleString('it-IT', { maximumFractionDigits: d, useGrouping: 'always' });
const inp = n => n == null ? '' : String(n).replace('.', ',');
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const matches = (name, q) => fold(q).split(/\s+/).every(w => fold(name).includes(w));
const clock = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const dateL = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => { const t = (typeof d === 'string' ? L.parseD(d) : new Date(d)).toLocaleDateString('it-IT', o); return t[0].toUpperCase() + t.slice(1); };
const fullDate = d => dateL(d, { weekday: 'long', day: 'numeric', month: 'long', ...(d.slice(0, 4) !== L.dstr().slice(0, 4) && { year: 'numeric' }) });
const dayName = d => d === L.dstr() ? 'Oggi' : d === L.addDays(L.dstr(), -1) ? 'Ieri' : d === L.addDays(L.dstr(), 1) ? 'Domani' : dateL(d, { weekday: 'short', day: 'numeric', month: 'short' });
const exOf = id => EXERCISES.find(e => e.id === id) || S.exercises.find(e => e.id === id) || { id, n: 'Esercizio eliminato', g: '', t: 'kg' };
const typeOf = id => exOf(id).t;
const weight = () => S.weights.at(-1)?.kg;
const target = () => L.targets(S.profile, weight());
const setTxt = (t, s) => t === 'sec' ? `${fmt(s.reps)} s` : s.kg ? `${fmt(s.kg, 2)} × ${fmt(s.reps)}` : `${fmt(s.reps)} rip.`;
const hm = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const metric = (t, v) => t === 'kg' ? fmt(v, 1) + ' kg' : t === 'sec' ? fmt(v) + ' s' : fmt(v) + ' rip.';
const P = { plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 104 0 2 2 0 10-4 0M6 17a2 2 0 104 0 2 2 0 10-4 0', check: 'M5 13l5 5L19 7', scan: 'M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M8 8v8M12 8v8M16 8v8', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', oggi: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5', workout: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12', dieta: 'M7 3v7a2.500 2.500 0 01-5 0V3M4.500 12v9M19 21V3c-3 1-5 5-5 10h5', progressi: 'M4 19h16M5 15l5-5 4 3 6-8', up: 'M12 19V5M6 11l6-6 6 6' };
Object.assign(P, { flame: 'M12 3c1 4 5 5.500 5 10a5 5 0 01-10 0c0-2 1-3 2-4 .5 1.500 1.500 2 2 2 .5-3-1-5 1-8', m0: 'M4 9h12v5a5 5 0 01-5 5H9a5 5 0 01-5-5zM16 10h2a2 2 0 010 5h-2M8 3v3M12 3v3', m1: 'M12 4a8 8 0 100 16 8 8 0 000-16M12 8a4 4 0 100 8 4 4 0 000-8', m2: 'M20 14A8.500 8.500 0 119.500 4a7 7 0 0010.500 10', m3: 'M12 8c-2-2-7-1-7 4 0 4 3 8 5 8 1 0 1-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-5-5-6-7-4M12 8c0-2 1-4 3-5', edit: 'M4 20l1-4L16 5l3 3L8 19z' });
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const ib = (icon, label, a, x = '') => `<button class="icon" aria-label="${esc(label)}" data-a="${a}" data-x="${esc(x)}">${ic(icon)}</button>`;
const btn = (label, a, x = '', cls = '', icon = '') => `<button class="btn ${cls}" data-a="${a}" data-x="${esc(x)}">${icon ? ic(icon) : ''}${esc(label)}</button>`;
let toastT; function toast(t) { const e = $('#toast'); e.textContent = t; try { e.hidePopover(); } catch { /* già chiuso */ } e.showPopover?.(); e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => { e.classList.remove('on'); e.hidePopover?.(); }, 2600); }

const dlg = $('#sheet');
function sheet(title, body, cls = '') {
  stopCam(); dlg.innerHTML = `<div class="sheetin ${cls}"><div class="row sp hd"><h2>${esc(title)}</h2>${ib('x', 'Chiudi', 'close')}</div>${body}</div>`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
const close = () => { if (dlg.open) dlg.close(); };
dlg.addEventListener('close', () => stopCam());
dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
let yes; function ask(title, text, label, fn) { yes = fn; sheet(title, `<p>${esc(text)}</p>${btn(label, 'yes', '', 'main')}<div style="height:8px"></div>${btn('Annulla', 'close')}`); }

// ---------- Grafici ----------
let charts = {};
const chartW = () => Math.max(240, Math.min(innerWidth, 640) - 64);
function lineChart(id, pts, f) { // pts: [{d, v}]
  if (!pts.length) return '';
  const W = chartW(), H = 170, l = 38, r = 10, t = 12, b = 24, last = pts.at(-1);
  const vs = pts.map(p => p.v); let lo = Math.min(...vs), hi = Math.max(...vs); const pad = (hi - lo || hi * .1 || 1) * .15; lo = Math.max(0, lo - pad); hi += pad;
  const t0 = +L.parseD(pts[0].d), t1 = +L.parseD(last.d);
  const xy = pts.map(p => ({ ...p, x: t1 === t0 ? (l + W - r) / 2 : l + (W - l - r) * (L.parseD(p.d) - t0) / (t1 - t0), y: t + (H - t - b) * (1 - (p.v - lo) / (hi - lo)) }));
  charts[id] = { xy, f };
  const grid = [0, .5, 1].map(q => { const y = t + (H - t - b) * (1 - q); return `<path class="g" d="M${l} ${y}H${W - r}"/><text x="0" y="${y + 4}">${fmt(lo + (hi - lo) * q, hi - lo < 5 ? 1 : 0)}</text>`; }).join('');
  const e = xy.at(-1), sd = t1 - t0 > 3e10 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' };
  return `<div class="read num" id="${id}-r">${f(last.v)}</div><div class="mute sm" id="${id}-d">${fullDate(last.d)}</div>
  <svg class="chart" data-chart="${id}" viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Andamento nel tempo, ultimo valore ${esc(f(last.v))}">${grid}<path class="l" d="M${xy.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L')}"/><path class="g" id="${id}-v" d=""/><circle id="${id}-c" cx="${e.x}" cy="${e.y}" r="5"/>${t1 > t0 ? `<text x="${l}" y="${H - 4}">${dateL(pts[0].d, sd)}</text><text x="${W - r}" y="${H - 4}" text-anchor="end">${dateL(last.d, sd)}</text>` : ''}</svg>
  <details><summary>Mostra i valori</summary><table>${[...pts].reverse().slice(0, 60).map(p => `<tr><td>${dateL(p.d, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${f(p.v)}</td></tr>`).join('')}</table></details>`;
}
function barChart(id, bars, f) { // bars: [{l, d, v}]
  const W = chartW(), H = 170, b = 24, t = 12, hi = Math.max(...bars.map(x => x.v), 1), w = W / bars.length;
  const xy = bars.map((x, i) => ({ ...x, x: i * w + w / 2, y: t + (H - t - b) * (1 - x.v / hi) })); charts[id] = { xy, f, bar: true };
  return `<div class="read num" id="${id}-r">${f(bars.at(-1).v)}</div><div class="mute sm" id="${id}-d">${bars.at(-1).l}</div>
  <svg class="chart" data-chart="${id}" viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Andamento per settimana"><path class="g" d="M0 ${H - b}H${W}"/>${xy.map((x, i) => { const h = H - b - x.y, bw = Math.min(26, w - 6), q = Math.min(4, h); return `${h > .5 ? `<path class="b ${i < bars.length - 1 ? 'dim' : ''}" id="${id}-b${i}" d="M${x.x - bw / 2} ${H - b}v${-(h - q)}q0 ${-q} ${q} ${-q}h${bw - 2 * q}q${q} 0 ${q} ${q}v${h - q}z"/>` : ''}<text x="${x.x}" y="${H - 6}" text-anchor="middle">${i % 2 ? dateL(x.d, { day: 'numeric', month: 'numeric' }) : ''}</text>`; }).join('')}</svg>
  <details><summary>Mostra i valori</summary><table>${[...bars].reverse().map(x => `<tr><td>${x.l}</td><td>${f(x.v)}</td></tr>`).join('')}</table></details>`;
}
function probe(e) {
  const s = e.target.closest?.('[data-chart]'); if (!s) return; const id = s.dataset.chart, c = charts[id]; if (!c) return;
  const box = s.getBoundingClientRect(), x = (e.clientX - box.left) * s.viewBox.baseVal.width / box.width;
  const p = c.xy.reduce((a, q) => Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a), i = c.xy.indexOf(p);
  $(`#${id}-r`).textContent = c.f(p.v); $(`#${id}-d`).textContent = c.bar ? p.l : fullDate(p.d);
  if (c.bar) c.xy.forEach((_, j) => $(`#${id}-b${j}`)?.classList.toggle('dim', j !== i));
  else { $(`#${id}-c`).setAttribute('cx', p.x); $(`#${id}-c`).setAttribute('cy', p.y); $(`#${id}-v`).setAttribute('d', `M${p.x} 12V146`); }
}
addEventListener('pointermove', probe); addEventListener('pointerdown', probe);

// ---------- Schermate ----------
function plate(eaten, goal) {
  const R = 104, C = 2 * Math.PI * R, q = Math.min(1, eaten / goal), left = goal - Math.round(eaten);
  return `<svg class="plate" viewBox="0 0 290 290" role="img" aria-label="${fmt(eaten)} chilocalorie su ${fmt(goal)}">
  <circle cx="145" cy="145" r="143" fill="var(--rim)"/><circle cx="145" cy="145" r="138" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="2"/>
  <circle cx="145" cy="145" r="${R}" fill="none" stroke="var(--track)" stroke-width="42"/>
  ${q > 0 ? `<circle cx="145" cy="145" r="${R}" fill="none" stroke="var(--red)" stroke-width="42" stroke-dasharray="${C * q} ${C}" transform="rotate(-90 145 145)"/>` : ''}
  <circle cx="145" cy="145" r="80" fill="#d5d7da"/><circle cx="145" cy="145" r="74" fill="#f3f3f4"/>
  <text x="145" y="150" font-size="56" fill="#17181a">${fmt(Math.abs(left))}</text><text x="145" y="176" font-size="20" fill="#4d5056">${left >= 0 ? 'kcal rimaste' : 'kcal oltre'}</text></svg>`;
}
const macros = (s, t) => `<div class="three">${[['Proteine', 'p'], ['Carboidrati', 'c'], ['Grassi', 'f']].map(([n, k]) => `<div class="mac sm" style="--k:var(--${k});--w:${t && t[k] ? Math.min(100, s[k] / t[k] * 100) : 0}%"><span class="mute">${n}</span><div><span class="num">${fmt(s[k])}</span>${t ? ` <span class="mute">/ ${fmt(t[k])} g</span>` : ' g'}</div>${t ? '<i></i>' : ''}</div>`).join('')}</div>`;
const seg = (act, cur, opts) => `<div class="seg" role="group">${Object.entries(opts).map(([k, n]) => `<button data-a="${act}" data-x="${k}" aria-pressed="${k === cur}">${n}</button>`).join('')}</div>`;
const COLORS = { rosso: ['Rosso', '#c81e2c'], lampone: ['Lampone', '#b81f62'], blu: ['Blu', '#1f5fbf'], verde: ['Verde', '#1b7a45'] };
// Riepilogo di una settimana a partire dal lunedì
function weekOf(mon) {
  const end = L.addDays(mon, 7), ws = S.workouts.filter(w => { const d = L.dstr(new Date(w.start)); return d >= mon && d < end; });
  return { ws, n: ws.length, sec: ws.reduce((a, w) => a + (w.end - w.start) / 1000, 0), vol: ws.reduce((a, w) => a + L.volume(w), 0), sets: ws.reduce((a, w) => a + L.setCount(w), 0) };
}
const weekDays = mon => { const d = L.dstr(); return `<div class="week">${[...'LMMGVSD'].map((l, i) => { const x = L.addDays(mon, i), on = S.workouts.some(w => L.dstr(new Date(w.start)) === x), n = +x.slice(8); return `<div>${l}<button data-a="dayInfo" data-x="${x}" class="${on ? 'on' : ''} ${x === d ? 'now' : ''}" aria-label="${dateL(x)}${on ? ', allenamento fatto' : ''}" ${on ? '' : 'disabled'}>${on ? ic('check') : n}</button></div>`; }).join('')}</div>`; };
const workoutCard = w => `<button class="card wk" data-a="workoutInfo" data-x="${esc(w.id)}"><b class="clamp">${esc(w.name)}</b><span class="mute sm">${dateL(w.start, { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(w.start).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })}</span><span class="stats"><span><i>Durata</i><b class="num">${hm((w.end - w.start) / 1000)}</b></span><span><i>Volume</i><b class="num">${fmt(L.volume(w))} kg</b></span><span><i>Serie</i><b class="num">${L.setCount(w)}</b></span></span><span class="sm lines">${w.ex.slice(0, 3).map(x => `<span>${x.sets.length} × ${esc(exOf(x.id).n)}</span>`).join('')}${w.ex.length > 3 ? `<span class="mute">${w.ex.length === 4 ? 'e un altro' : `e altri ${w.ex.length - 3}`}</span>` : ''}</span></button>`;
const MEALS = ['Colazione', 'Pranzo', 'Cena', 'Spuntini'];
const views = {
  oggi() {
    const d = L.dstr(), t = target(), s = L.sumFood(S.log[d] || []), mon = L.monday(d), w = weekOf(mon), nx = nextRoutine();
    return `<div class="row sp head"><div><h1>Oggi</h1><span class="mute">${dateL(d)}</span></div>${ib('gear', 'Impostazioni', 'go', 'settings')}</div>
    ${t ? `<div class="hero">${plate(s.k, t.k)}${macros(s, t)}</div>` : S.profile?.born ? `<div class="hero"><h3>Manca il tuo peso</h3><p>Registralo per calcolare calorie e macro.</p>${btn('Registra il peso', 'weigh', '', 'main')}</div>` : `<div class="hero"><h2>Calcola il tuo obiettivo</h2><p>Bastano peso, altezza ed età per stimare calorie e macro giornalieri.</p>${btn('Imposta il profilo', 'go', 'settings', 'main')}</div>${s.k ? `<div class="card">${macros(s)}</div>` : ''}`}
    ${btn('Aggiungi un alimento', 'addFood', defaultMeal(), t ? 'main' : '', 'plus')}
    <div class="row sp sec"><h2>Questa settimana</h2><button class="txt" data-a="openWeek">Dettagli</button></div><div class="card">${weekDays(mon)}<div class="stats" style="margin-top:14px"><span><i>Allenamenti</i><b class="num">${w.n}</b></span><span><i>Tempo</i><b class="num">${hm(w.sec)}</b></span><span><i>Volume</i><b class="num">${fmt(w.vol)} kg</b></span></div></div>
    <div class="row sp sec"><h2>${S.active ? 'In corso' : 'Prossimo allenamento'}</h2></div>${S.active ? btn('Torna all’allenamento in corso', 'go', 'live', 'main') : nx ? `<div class="card row"><div class="grow"><h3 class="clamp">${esc(nx.name)}</h3><span class="mute sm">${nx.ex.length} esercizi</span></div><button class="btn tint" style="width:auto" data-a="start" data-x="${esc(nx.id)}">Inizia</button></div>` : btn('Scegli o crea una scheda', 'tab', 'workout')}
    <div class="row sp sec"><h2>Peso</h2></div><button class="card item" style="border:0;padding:14px 16px" data-a="weigh"><span style="flex:1"><b>${weight() ? 'Ultima pesata' : 'Registra il tuo peso'}</b><span class="mute sm">${weight() ? dateL(S.weights.at(-1).d) : 'Serve anche per calcolare le calorie'}</span></span><span class="num">${weight() ? fmt(weight(), 1) + ' kg' : ''}</span><span class="plus">${ic('plus')}</span></button>`;
  },
  workout() {
    const tabs = { schede: 'Schede', settimana: 'Settimana', crono: 'Cronologia' }; let body;
    if (ui.wtab === 'schede') body = `<div class="row sp sec"><h2>Le tue schede</h2><span><button class="txt" data-a="pickRoutines">Importa</button><button class="txt" data-a="newRoutine">Nuova</button></span></div>
    ${S.routines.map(r => `<div class="card"><div class="row sp"><h3 class="clamp">${esc(r.name)}</h3>${ib('edit', 'Modifica ' + r.name, 'editRoutine', r.id)}</div><p class="mute sm clamp3">${r.ex.map(x => `${x.sets.filter(q => q.k !== 'w').length || x.sets.length} × ${esc(exOf(x.id).n)}`).join(', ')}</p>${S.active ? '' : `<button class="btn tint" data-a="start" data-x="${esc(r.id)}">Inizia</button>`}</div>`).join('') || `<div class="card"><h3>Non hai ancora schede</h3><p class="mute" style="margin-top:4px">Importa il file con le tue schede, creane una nuova o parti da tre già pronte: spinta, tirata e gambe.</p>${btn('Importa le tue schede', 'pickRoutines', '', 'main')}<div style="height:8px"></div>${btn('Usa le schede pronte', 'templates', '', 'tint')}</div>`}`;
    else if (ui.wtab === 'settimana') {
      const w = weekOf(ui.week), p = weekOf(L.addDays(ui.week, -7)), now = L.monday(L.dstr()), e = L.addDays(ui.week, 6), sd = { day: 'numeric', month: 'short' };
      const title = ui.week === now ? 'Questa settimana' : ui.week === L.addDays(now, -7) ? 'Settimana scorsa' : `${dateL(ui.week, sd)} – ${dateL(e, sd)}`;
      const dl = (a, b, f) => a === b ? 'come la precedente' : `${a > b ? '+' : '−'}${f(Math.abs(a - b))}`;
      body = `<div class="row sp" style="margin-top:14px">${ib('back', 'Settimana precedente', 'week', -1)}<div style="text-align:center"><h2>${title}</h2><span class="mute sm">${dateL(ui.week, sd)} – ${dateL(e, { ...sd, year: 'numeric' })}</span></div>${ui.week < now ? ib('fwd', 'Settimana successiva', 'week', 1) : '<span class="icon"></span>'}</div>
      <div class="card" style="margin-top:12px">${weekDays(ui.week)}<div class="grid4">${[['Allenamenti', w.n, dl(w.n, p.n, fmt)], ['Tempo', hm(w.sec), dl(Math.round(w.sec / 60), Math.round(p.sec / 60), m => hm(m * 60))], ['Volume', fmt(w.vol) + ' kg', dl(Math.round(w.vol), Math.round(p.vol), v => fmt(v) + ' kg')], ['Serie', w.sets, dl(w.sets, p.sets, fmt)]].map(([a, b, c]) => `<div><i>${a}</i><b class="num">${b}</b><i>${c}</i></div>`).join('')}</div><p class="mute sm" style="margin:10px 0 0">Differenze rispetto alla settimana prima.</p></div>
      ${[...w.ws].reverse().map(workoutCard).join('') || '<p class="mute" style="text-align:center;padding:20px 0">Nessun allenamento in questa settimana.</p>'}`;
    } else {
      const n = ui.hist || 15; let last = '';
      body = `<div class="row sp sec"><h2>${fmt(S.workouts.length)} allenamenti</h2><button class="txt" data-a="pastWorkout">Aggiungi passato</button></div>${[...S.workouts].reverse().slice(0, n).map(w => { const m = dateL(w.start, { month: 'long', year: 'numeric' }), h = m === last ? '' : `<h3 class="month">${m}</h3>`; last = m; return h + workoutCard(w); }).join('') || '<p class="mute">Qui troverai gli allenamenti completati.</p>'}${S.workouts.length > n ? btn('Mostra altri', 'moreHist', '', 'tint') : ''}`;
    }
    return `<div class="head"><h1>Allenamento</h1></div>${S.active ? btn('Torna all’allenamento in corso', 'go', 'live', 'main') : btn('Allenamento libero', 'start', '', 'main', 'plus')}<div style="height:12px"></div>${seg('wtab', ui.wtab, tabs)}${body}`;
  },
  dieta() {
    const l = S.log[ui.day] || [], s = L.sumFood(l), t = target(), y = S.log[L.addDays(ui.day, -1)] || [], left = t ? t.k - Math.round(s.k) : 0;
    return `<div class="row sp head">${ib('back', 'Giorno precedente', 'day', -1)}<h1 style="font-size:32px">${dayName(ui.day)}</h1>${ib('fwd', 'Giorno successivo', 'day', 1)}</div>
    <div class="hero">${t ? `<div class="eq"><span><b class="num">${fmt(t.k)}</b><i>Obiettivo</i></span><em>−</em><span><b class="num">${fmt(s.k)}</b><i>Cibo</i></span><em>=</em><span class="big"><b class="num">${fmt(Math.abs(left))}</b><i>${left >= 0 ? 'Rimaste' : 'Oltre'}</i></span></div><i class="bar2" style="--w:${Math.min(100, s.k / t.k * 100)}%"></i>${macros(s, t)}` : `<div class="eq"><span class="big"><b class="num">${fmt(s.k)}</b><i>kcal</i></span></div>${macros(s)}`}
    <button class="btn ghost" data-a="openGoals">${ic('edit')}${t ? 'Modifica calorie e macro' : 'Imposta calorie e macro'}</button></div>
    ${MEALS.map((m, i) => { const e = l.filter(x => x.meal === i), ye = y.filter(x => x.meal === i), q = L.sumFood(e); return `<div class="card meal"><div class="row"><span class="mi">${ic('m' + i)}</span><div class="grow"><h3>${m}</h3><span class="mute sm">${e.length ? `P ${fmt(q.p)} · C ${fmt(q.c)} · G ${fmt(q.f)}` : 'Niente registrato'}</span></div><span class="num">${e.length ? fmt(q.k) + ' kcal' : ''}</span><button class="plus" aria-label="Aggiungi a ${m.toLowerCase()}" data-a="addFood" data-x="${i}">${ic('plus')}</button></div>${e.map(x => `<button class="item" data-a="editEntry" data-x="${esc(x.id)}"><span style="flex:1"><b>${esc(x.n)}</b><span class="mute sm">${x.q ? 'Totale inserito' : fmt(x.g, 1) + ' g'}</span></span><span class="num">${fmt(L.portion(x).k)}</span></button>`).join('')}${!e.length && ye.length ? `<button class="txt" style="padding:0" data-a="copyMeal" data-x="${i}">Copia dal giorno prima</button>` : ''}</div>`; }).join('')}`;
  },
  progressi() {
    const done = [...new Set(S.workouts.flatMap(w => w.ex.map(x => x.id)))], id = done.includes(ui.exSel) ? ui.exSel : S.workouts.at(-1)?.ex[0]?.id;
    let exo = '';
    if (id) {
      const t = typeOf(id), by = {}; let top = null;
      for (const w of S.workouts) for (const x of w.ex) if (x.id === id) { const d = L.dstr(new Date(w.start)), v = L.best(t, x.sets); if (v) by[d] = Math.max(by[d] || 0, v); for (const s of L.work(x.sets)) if (!top || L.score(t, s) > L.score(t, top)) top = { ...s, d }; }
      top ??= { reps: 0, d: L.dstr() }; const pts = Object.keys(by).sort().map(d => ({ d, v: by[d] }));
      const heavy = Math.max(...S.workouts.flatMap(w => w.ex.filter(x => x.id === id).flatMap(x => L.work(x.sets).map(s => s.kg || 0))), 0);
      exo = `<select id="exSel" aria-label="Esercizio">${done.map(i => exOf(i)).sort((a, b) => a.n.localeCompare(b.n)).map(e => `<option value="${esc(e.id)}" ${e.id === id ? 'selected' : ''}>${esc(e.n)}</option>`).join('')}</select><div class="card" style="margin-top:12px"><p class="mute sm">${{ kg: 'Massimale stimato, dalla serie migliore di ogni giorno', bw: 'Ripetizioni nella serie migliore', sec: 'Durata della serie migliore' }[t]}</p>${pts.length ? lineChart('ex', pts, v => metric(t, v)) : '<p class="mute">Nessun valore da mostrare.</p>'}</div>
      <div class="two"><div class="card"><span class="mute sm">Serie record</span><div class="num" style="font-size:26px">${setTxt(t, top)}</div><span class="mute sm">${dateL(top.d, { day: 'numeric', month: 'short', year: 'numeric' })}</span></div><div class="card"><span class="mute sm">${t === 'bw' ? 'Zavorra massima' : 'Carico massimo'}</span><div class="num" style="font-size:26px">${heavy ? fmt(heavy, 2) + ' kg' : '–'}</div></div></div>`;
    }
    const VM = { vol: ['Volume', v => fmt(v) + ' kg'], sec: ['Durata', hm], n: ['Allenamenti', v => fmt(v)], sets: ['Serie', v => fmt(v)] };
    const mon = L.monday(L.dstr()), wk = Array.from({ length: 8 }, (_, i) => { const d = L.addDays(mon, (i - 7) * 7); return { d, l: i === 7 ? 'Questa settimana' : 'Settimana del ' + dateL(d, { day: 'numeric', month: 'long' }).toLowerCase(), v: weekOf(d)[ui.vm] }; });
    const wkNow = {}; for (const w of S.workouts) if (L.dstr(new Date(w.start)) >= mon) for (const x of w.ex) { const g = exOf(x.id).g; if (g) wkNow[g] = (wkNow[g] || 0) + L.work(x.sets).length; }
    const gs = Object.entries(wkNow).sort((a, b) => b[1] - a[1]), from = L.addDays(L.dstr(), -90), kc = Object.keys(S.log).filter(d => d >= from && d <= L.dstr() && S.log[d].length).sort().map(d => ({ d, v: L.sumFood(S.log[d]).k }));
    return `<div class="head"><h1>Progressi</h1></div><h2 style="margin-top:8px">Esercizi</h2>${exo || '<p class="mute">Completa il primo allenamento per vedere carichi e record.</p>'}
    ${S.workouts.length ? `<h2>Settimane</h2>${seg('vm', ui.vm, Object.fromEntries(Object.entries(VM).map(([k, v]) => [k, v[0]])))}<div class="card" style="margin-top:10px">${barChart('vol', wk, VM[ui.vm][1])}</div>` : ''}
    ${gs.length ? `<h2>Serie per muscolo, questa settimana</h2><div class="card">${gs.map(([g, n]) => `<div class="hb"><span>${esc(g)}</span><i style="--w:${n / gs[0][1] * 100}%"></i><b class="num">${n}</b></div>`).join('')}</div>` : ''}
    ${kc.length ? `<h2>Calorie, ultimi 90 giorni</h2><div class="card">${lineChart('kc', kc, v => fmt(v) + ' kcal')}</div>` : ''}
    <div class="row sp sec"><h2>Peso corporeo</h2><button class="txt" data-a="weigh">Registra</button></div>${S.weights.length ? `<div class="card">${lineChart('wt', S.weights.map(w => ({ d: w.d, v: w.kg })), v => fmt(v, 1) + ' kg')}</div>` : '<p class="mute">Registra il peso qualche volta a settimana, alla stessa ora, per vedere l’andamento.</p>'}`;
  },
  live() {
    const w = S.active; if (!w) { ui.screen = null; return views[ui.tab](); }
    return `<div class="top row">${ib('back', 'Riduci', 'min')}<div class="grow"><h3>${esc(w.name)}</h3><span class="mute num" id="el" style="font-size:19px"></span></div><button class="btn main" data-a="finish">Termina</button></div>
    ${w.ex.map((x, i) => exCard(x, i, true)).join('')}${btn('Aggiungi esercizio', 'pickLive', '', '', 'plus')}<div style="height:10px"></div>${btn('Annulla allenamento', 'discard', '', 'bad')}`;
  },
  routine() {
    const r = ui.draft;
    return `<div class="top row">${ib('back', 'Annulla', 'cancelRoutine')}<h3 class="grow">${ui.past ? ui.isNew ? 'Allenamento passato' : 'Modifica allenamento' : ui.isNew ? 'Nuova scheda' : 'Modifica scheda'}</h3><button class="btn main" data-a="saveRoutine">Salva</button></div>
    <label>Nome<input id="rname" maxlength="60" value="${esc(r.name)}" placeholder="Es. Parte alta"></label>${ui.past ? `<div class="two"><label>Inizio<input id="pS" type="datetime-local" value="${localDT(r.start)}"></label><label>Durata (minuti)<input id="pD" inputmode="numeric" value="${Math.round((r.end - r.start) / 6e4)}"></label></div>` : ''}${r.ex.map((x, i) => exCard(x, i, false)).join('')}${btn('Aggiungi esercizio', 'pickRoutine', '', '', 'plus')}${ui.isNew || ui.past ? '' : `<div style="height:10px"></div>${btn('Elimina scheda', 'delRoutine', '', 'bad')}`}`;
  },
  settings() {
    const p = S.profile || {}, t = target(), set = p.born && !ui.editP;
    const opt = (o, v) => Object.entries(o).map(([k, n]) => `<option value="${k}" ${String(v) === k ? 'selected' : ''}>${n}</option>`).join('');
    return `<div class="top row">${ib('back', 'Indietro', 'min')}<h3 class="grow">Profilo e impostazioni</h3></div>
    ${set ? `<div class="card"><div class="row sp"><h3>Il tuo profilo</h3><button class="txt" data-a="editP">Modifica</button></div><p style="margin:2px 0 4px">${p.sex === 'f' ? 'Donna' : 'Uomo'}, ${new Date().getFullYear() - p.born} anni · ${fmt(p.height, 1)} cm${weight() ? ` · ${fmt(weight(), 1)} kg` : ''}</p><p class="mute sm" style="margin:0">${L.GOALS[p.goal]} · ${ACT[p.activity]}</p></div>` : `<form id="profile" class="card"><div class="two"><label>Sesso biologico<select id="sex"><option value="">Scegli</option>${opt({ f: 'Donna', m: 'Uomo' }, p.sex)}</select></label><label>Anno di nascita<input id="born" inputmode="numeric" value="${p.born || ''}" placeholder="1995"></label><label>Altezza (cm)<input id="height" inputmode="decimal" value="${inp(p.height)}" placeholder="170"></label><label>Peso (kg)<input id="kg" inputmode="decimal" value="${inp(weight())}" placeholder="65"></label></div>
    <label>Attività<select id="activity">${opt(ACT, p.activity || 1.375)}</select></label><label>Obiettivo<select id="goal">${opt(L.GOALS, p.goal || 'keep')}</select></label><button class="btn main">Salva profilo</button></form>`}
    <button class="card item" style="border:0;padding:14px 16px" data-a="openGoals"><span style="flex:1"><b>Calorie e macro</b><span class="mute sm">${t ? `P ${fmt(t.p)} · C ${fmt(t.c)} · G ${fmt(t.f)} g, ${t.manual ? 'scelti da te' : 'calcolati dal profilo'}` : 'Non ancora impostati'}</span></span><span class="num">${t ? fmt(t.k) + ' kcal' : ''}</span>${ic('fwd')}</button>
    <h2>Colore dell’app</h2><div class="cols">${Object.entries(COLORS).map(([k, [n, c]]) => `<button data-a="accent" data-x="${k}" aria-pressed="${S.accent === k}"><span style="background:${c}">${S.accent === k ? ic('check') : ''}</span>${n}</button>`).join('')}</div>
    <h2>Recupero predefinito</h2><select id="restDef" aria-label="Recupero predefinito">${opt(RESTS, S.rest)}</select>
    <h2>Importa da altre app</h2><p class="mute">Porta qui lo storico degli allenamenti di Hevy, i pasti e il peso di MyFitnessPal.</p>${btn('Importa da Hevy o MyFitnessPal', 'importApp')}
    <h2>Widget</h2>${sy ? `<div class="card"><b>Collegato</b><p class="mute sm" style="margin:4px 0 12px">${sy.err ? esc(sy.err) : sy.at ? 'Ultimo invio: ' + dateL(sy.at, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'Primo invio in corso…'}</p><p class="sm">Chi ha l’indirizzo del widget può leggere il riepilogo, non modificarlo. Non condividerlo.</p><div class="two">${btn('Copia indirizzo', 'syncCopy', '', 'main')}${btn('Scollega', 'syncOff')}</div></div>` : `<p class="mute">Mostra calorie, macro e allenamenti nella schermata Home. Ghisa invia un riepilogo al tuo spazio online su Cloudflare: calorie e macro di oggi con gli obiettivi, giorni allenati questa settimana, ultimo allenamento e prossima scheda. Non invia peso, alimenti o storico.</p><form id="syncForm" class="card"><label>Indirizzo del tuo spazio<input id="syncUrl" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://ghisa-widget….workers.dev"></label><button class="btn">Collega il widget</button></form>`}
    <h2>I tuoi dati</h2><p class="mute">${sy ? 'Restano su questo telefono, tranne il riepilogo per il widget.' : 'Restano solo su questo telefono.'} Esporta una copia ogni tanto: se elimini l’app dalla schermata Home, li perdi.</p><div class="two">${btn('Esporta copia', 'export')}${btn('Importa copia', 'import')}</div><input type="file" id="file" hidden>
    <p class="mute sm" style="margin-top:24px">Prodotti confezionati da Open Food Facts (licenza ODbL). I valori degli alimenti generici sono medie indicative. L’app non sostituisce il parere di un medico o di un dietista.</p><p class="mute sm">Versione 6</p>`;
  },
  goals() {
    const c = L.targets({ ...S.profile, manual: null }, weight()), g = ui.g, pc = g.mode === 'pc';
    return `<div class="top row">${ib('back', 'Annulla', 'min')}<h3 class="grow">Obiettivi giornalieri</h3><button class="btn main" data-a="saveGoals">Salva</button></div>
    ${seg('gAuto', g.auto ? 'auto' : 'man', { man: 'Scelti da me', auto: 'Calcolati' })}
    ${g.auto ? c ? `<div class="hero" style="margin-top:14px"><div class="eq"><span class="big"><b class="num">${fmt(c.k)}</b><i>kcal al giorno</i></span></div>${macros(c)}</div><p class="mute sm">Consumo stimato ${fmt(c.tdee)} kcal, metabolismo basale ${fmt(c.bmr)} kcal. ${c.note} È una stima: correggila in base a come cambia il peso in 2–3 settimane.</p>` : `<div class="card" style="margin-top:14px"><p>Per il calcolo servono profilo e peso.</p>${btn('Imposta il profilo', 'go', 'settings', 'main')}</div>`
    : `<div class="card" style="margin-top:14px"><label style="margin:0">Calorie al giorno<input class="huge num" id="gk" data-g="k" inputmode="numeric" value="${inp(g.k)}" placeholder="2000"></label></div>
    <div class="card"><div class="row sp" style="margin-bottom:10px"><h3>Macro</h3>${seg('gMode', g.mode, { g: 'Grammi', pc: 'Percento' })}</div>
    ${[['p', 'Proteine'], ['c', 'Carboidrati'], ['f', 'Grassi']].map(([k, n]) => `<div class="mrow"><i style="background:var(--${k})"></i><label for="g${k}">${n}</label><input id="g${k}" data-g="${k}" inputmode="decimal" value="${inp(g[k])}" placeholder="0"><span>${pc ? '%' : 'g'}</span><span class="mute sm" id="o${k}"></span></div>`).join('')}<div id="gsum"></div></div>
    <p class="mute sm">1 g di proteine o carboidrati vale 4 kcal, 1 g di grassi 9 kcal.</p>`}`;
  }
};
const KC = { p: 4, c: 4, f: 9 };
// Aggiorna i conti degli obiettivi mentre si scrive, senza ridisegnare i campi
function goalSum() {
  const g = ui.g, box = $('#gsum'); if (!box) return; const k = g.k || 0, pc = g.mode === 'pc', kcal = m => pc ? k * (g[m] || 0) / 100 : (g[m] || 0) * KC[m], tot = kcal('p') + kcal('c') + kcal('f'), base = pc ? k : tot;
  for (const m of 'pcf') $('#o' + m).textContent = pc ? `${fmt(kcal(m) / KC[m])} g` : `${base ? fmt(kcal(m) / base * 100) : 0}%`;
  const perc = (g.p || 0) + (g.c || 0) + (g.f || 0), low = k && k < 1200 ? '<p class="sm" style="margin:8px 0 0">Sotto 1.200 kcal al giorno è meglio farsi seguire da un professionista.</p>' : '';
  box.innerHTML = (pc ? `<p style="margin:12px 0 0"><b>Totale ${fmt(perc, 1)}%</b>${Math.abs(perc - 100) > .5 ? ', deve fare 100%' : ''}</p>` : `<p style="margin:12px 0 0"><b>Questi macro fanno ${fmt(tot)} kcal</b>${k && Math.abs(tot - k) > 25 ? `, ${fmt(Math.abs(tot - k))} ${tot > k ? 'in più' : 'in meno'} delle calorie scelte` : ''}</p>${tot && Math.abs(tot - k) > 25 ? btn(`Usa ${fmt(tot)} kcal`, 'useSum', Math.round(tot), 'tint') : ''}`) + low;
}
const ACT = L.ACTIVITY, RESTS = { 0: 'Nessuno', 30: '30 secondi', 45: '45 secondi', 60: '1 minuto', 75: '1 minuto e 15', 90: '1 minuto e 30', 105: '1 minuto e 45', 120: '2 minuti', 150: '2 minuti e 30', 180: '3 minuti', 240: '4 minuti', 300: '5 minuti' };
const localDT = t => { const d = new Date(t); return `${L.dstr(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const defaultMeal = () => { const h = new Date().getHours(); return h < 11 ? 0 : h >= 12 && h < 15 ? 1 : h >= 19 ? 2 : 3; };
function nextRoutine() { if (!S.routines.length) return null; const last = S.workouts.findLast(w => S.routines.some(r => r.id === w.rid)), i = S.routines.findIndex(r => r.id === last?.rid); return S.routines[(i + 1) % S.routines.length]; }

function plateOut() {
  const t = L.num($('#plT').value), b = L.num($('#plB').value), o = t != null && b != null && t <= 700 ? L.plates(t, b) : null, col = { 25: '#c81e2c', 20: '#1f5fbf', 15: '#d99a00', 10: '#1d8a4e', 5: '#fff', 2.5: '#26282b', 1.25: '#8b8f96' };
  $('#plO').innerHTML = !o ? '<p>Il carico deve essere almeno pari al bilanciere.</p>' : `<p class="mute sm">Su ogni lato</p><div class="row" style="flex-wrap:wrap;gap:4px;min-height:96px">${o.out.map(p => `<span class="num" style="display:grid;place-items:center;width:44px;height:${46 + Math.sqrt(p) * 10}px;border-radius:7px;border:1px solid var(--line);font-size:18px;background:${col[p]};color:${p === 5 || p === 15 || p === 1.25 ? '#17181a' : '#fff'}">${fmt(p, 2)}</span>`).join('') || 'Solo il bilanciere'}</div>${o.rest ? `<p>Mancano ${fmt(o.rest, 2)} kg per lato, non componibili con i dischi standard.</p>` : ''}`;
}
// Carico suggerito: ultima volta con questa scheda, poi quello scritto nella scheda, poi l'ultima volta in assoluto
function hintKg(x, j) {
  const s = x.sets[j], find = ws => L.prevSet(L.lastSets(ws, x.id), x.sets, j)?.kg, rid = S.active?.rid;
  return (rid ? find(S.workouts.filter(w => w.rid === rid)) : null) ?? s.pk ?? find(S.workouts);
}
const sortW = () => S.workouts.sort((a, b) => a.start - b.start);
function exCard(x, i, live) {
  const e = exOf(x.id), prev = live ? L.lastSets(S.workouts, x.id) : [], sec = e.t === 'sec', kg = e.t === 'bw' ? '+ kg' : 'kg', cls = live ? '' : 'ed';
  return `<div class="card" data-ex="${i}"><div class="row sp"><h3>${esc(e.n)}</h3>${ib('gear', 'Opzioni di ' + e.n, 'exMenu', i)}</div>${x.note ? `<p class="mute sm" style="white-space:pre-line">${esc(x.note)}</p>` : ''}
  <div class="set hd ${cls}"><span>Serie</span>${live ? '<span>Ultima volta</span>' : ''}<span>${sec ? '' : kg}</span><span>${sec ? 'Secondi' : 'Rip.'}</span><span></span></div>
  ${x.sets.map((s, j) => { const p = L.prevSet(prev, x.sets, j), nn = s.k ? KINDS[s.k][0] : j + 1 - x.sets.slice(0, j).filter(q => q.k === 'w').length; return `<div class="set ${cls} ${s.done ? 'ok' : ''}" data-set="${j}"><button class="n" aria-label="Serie ${j + 1}, ${KINDS[s.k || ''][1]}: cambia tipo o elimina" data-a="setMenu" data-x="${i},${j}">${nn}</button>${live ? `<span class="prev">${p ? setTxt(e.t, p) : '–'}</span>` : ''}${sec ? '<span></span>' : `<input inputmode="decimal" data-f="kg" aria-label="Carico, serie ${j + 1}" value="${inp(s.kg)}" placeholder="${inp(live ? hintKg(x, j) : null) || '0'}">`}<input inputmode="numeric" data-f="reps" aria-label="${sec ? 'Secondi' : 'Ripetizioni'}, serie ${j + 1}" value="${inp(s.reps)}" placeholder="${inp(s.pr ?? p?.reps) || '0'}">${live ? `<button class="chk" aria-label="Serie ${j + 1} completata" aria-pressed="${!!s.done}" data-a="check" data-x="${i},${j}">${ic('check')}</button>` : ib('x', `Elimina la serie ${j + 1}`, 'delSet', `${i},${j}`)}</div>`; }).join('')}
  <div class="row sp"><button class="txt" style="padding:0" data-a="addSet" data-x="${i}">Aggiungi serie</button><span class="mute sm">Recupero: ${RESTS[x.rest] || x.rest + ' s'}</span></div></div>`;
}
const KINDS = { '': ['', 'Normale'], w: ['R', 'Riscaldamento'], d: ['D', 'Drop set'], f: ['C', 'A cedimento'] };
const cur = () => ui.screen === 'routine' ? ui.draft : S.active;
const keep = () => { if (ui.screen === 'live') saveLive(); };

let lastView = '';
function render() {
  charts = {}; const name = ui.screen || ui.tab, y = scrollY; $('#view').innerHTML = views[name]();
  document.documentElement.dataset.accent = S.accent; document.body.className = ui.screen === 'live' ? 'live' : ui.screen ? 'sub' : '';
  $('#tabs').innerHTML = [['oggi', 'Oggi'], ['workout', 'Allenamento'], ['dieta', 'Dieta'], ['progressi', 'Progressi']].map(([k, n]) => `<button data-a="tab" data-x="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${ic(k)}${n}</button>`).join('');
  scrollTo(0, name === lastView ? y : 0); lastView = name; dock(); tick(); if (name === 'goals') goalSum();
}

// ---------- Recupero e cronometro ----------
let audio, lock;
function dock() {
  const w = S.active, r = w?.restEnd;
  $('#dock').innerHTML = (r ? `<div class="bar"><span class="fill" id="rf"></span><span class="num" id="rt" style="flex:1"></span><button data-a="rest" data-x="-15">−15</button><button data-a="rest" data-x="15">+15</button><button data-a="rest" data-x="0">Salta</button></div>` : '') + (w && !ui.screen ? `<button class="bar" data-a="go" data-x="live"><span style="flex:1;font-weight:600">${esc(w.name)}</span><span class="num" id="el2"></span></button>` : '');
}
function beep() { try { [0, .25, .5].forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.value = .25; o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .15); }); } catch { /* audio non disponibile */ } navigator.vibrate?.([200, 100, 200]); }
function tick() {
  const w = S.active; if (!w) return; const e = clock((Date.now() - w.start) / 1000);
  for (const i of ['#el', '#el2']) if ($(i)) $(i).textContent = e;
  if (w.restEnd) {
    const left = (w.restEnd - Date.now()) / 1000;
    if (left <= 0) { if (left > -3) beep(); toast('Recupero finito'); w.restEnd = null; saveLive(); dock(); tick(); }
    else if ($('#rt')) { $('#rt').textContent = clock(Math.ceil(left)); $('#rf').style.width = Math.min(100, left / w.restTot * 100) + '%'; }
  }
}
setInterval(tick, 250);
async function wake() { try { if (S.active && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* facoltativo */ } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); tick(); if (!ui.screen && !dlg.open) render(); } });

// ---------- Fogli ----------
function picker(fn) { ui.pick = fn; ui.q = ''; ui.group = ''; ui.eq = ''; sheet('Scegli un esercizio', `<input id="exq" type="search" placeholder="Cerca, anche in inglese" aria-label="Cerca un esercizio" autocomplete="off"><div class="chips" id="grp" style="margin-bottom:0"></div><label style="margin:4px 0 8px"><select id="eqSel" aria-label="Attrezzo"><option value="">Tutti gli attrezzi</option>${equip().map(a => `<option>${esc(a)}</option>`).join('')}</select></label><div id="exl"></div>`, 'tall'); exList(); }
function exForm(e) {
  ui.edEx = e; const v = e || { n: ui.q, g: ui.group, a: ui.eq || 'Macchina', t: 'kg' }, sel = (l, x) => l.map(o => `<option ${o === x ? 'selected' : ''}>${esc(o)}</option>`).join('');
  sheet(e ? 'Modifica esercizio' : 'Nuovo esercizio', `<form id="exForm"><label>Nome<input id="en" maxlength="60" value="${esc(v.n)}" placeholder="Es. Belt squat presa larga"></label><label>Attrezzo<select id="ea">${sel(equip(), v.a)}<option value="+">Nuovo attrezzo…</option></select></label><label id="newA" hidden>Nome del nuovo attrezzo<input id="ean" maxlength="30" placeholder="Es. Slitta"></label><label>Gruppo muscolare<select id="eg">${sel(GROUPS, v.g)}</select></label><label>Come lo misuri<select id="et">${Object.entries({ kg: 'Carico e ripetizioni', bw: 'Corpo libero', sec: 'A tempo' }).map(([k, n]) => `<option value="${k}" ${k === v.t ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button class="btn main">${e ? 'Salva' : 'Crea e aggiungi'}</button></form>${e ? `<div style="height:8px"></div>${btn('Elimina esercizio', 'delEx', '', 'bad')}<p class="mute sm" style="margin-top:8px">Gli allenamenti già registrati restano nella cronologia.</p>` : ''}`);
}
const equip = () => [...new Set([...EQUIPMENT, ...S.exercises.filter(e => !e.del).map(e => e.a).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'it'));
function exList() {
  const sc = $('#grp').scrollLeft;
  $('#grp').innerHTML = GROUPS.map(g => `<button data-a="grp" data-x="${g}" aria-pressed="${ui.group === g}">${g}</button>`).join('');
  $('#grp').scrollLeft = sc;
  const l = [...S.exercises.filter(e => !e.del), ...EXERCISES].filter(e => (!ui.group || e.g === ui.group) && (!ui.eq || e.a === ui.eq) && (!ui.q || matches([e.n, e.a, ...(e.en || [])].join(' '), ui.q)));
  $('#exl').innerHTML = l.map(e => `<div class="row" style="border-top:1px solid var(--line)"><button class="item" style="border:0" data-a="picked" data-x="${esc(e.id)}"><span style="flex:1"><b>${esc(e.n)}</b><span class="mute sm">${esc([e.g, e.a].filter(Boolean).join(' · '))}</span></span></button>${EXERCISES.includes(e) ? '' : `<button class="txt" data-a="editEx" data-x="${esc(e.id)}">Modifica</button>`}</div>`).join('') + `<div style="margin-top:10px">${btn('Crea un esercizio nuovo', 'newEx', '', '', 'plus')}</div>`;
}
const recents = () => { const seen = new Set(), out = []; for (const d of Object.keys(S.log).sort().reverse()) { for (const e of [...S.log[d]].reverse()) if (!e.q && !seen.has(e.n)) { seen.add(e.n); out.push({ ...e, s: e.g }); } if (out.length > 25) break; } return out; };
function foodSheet(meal) {
  ui.meal = +meal; ui.q = ''; ui.found = [];
  sheet(MEALS[ui.meal], `<input id="fq" type="search" placeholder="Cerca un alimento" aria-label="Cerca un alimento" autocomplete="off" enterkeyhint="search"><div class="two" style="margin:10px 0">${btn('Scansiona', 'scan', '', '', 'scan')}${btn('Crea alimento', 'newFood', '', '', 'plus')}</div>${btn('Inserisci solo le calorie', 'quick')}<div id="fl"></div>`, 'tall'); foodList();
}
function foodList() {
  const q = ui.q.trim(); let l = q ? [...S.foods, ...FOODS].filter(f => matches(f.n, q)).sort((a, b) => (fold(b.n).startsWith(fold(q)) - fold(a.n).startsWith(fold(q)))).slice(0, 40) : recents(); if (!q && !l.length) l = FOODS.filter(f => /^(Fiocchi d'avena|Uovo intero|Banana|Petto di pollo cotto|Riso basmati|Pasta di semola|Yogurt greco 0|Olio extra|Tonno al nat|Pane int)/.test(f.n));
  ui.found = l;
  $('#fl').innerHTML = `<p class="mute sm" style="margin:6px 0 0">${q ? 'Valori per 100 g' : recents().length ? 'Usati di recente' : 'Alimenti comuni'}</p>` + (l.map((f, i) => `<button class="item" data-a="food" data-x="${i}"><span style="flex:1"><b>${esc(f.n)}</b><span class="mute sm">P ${fmt(f.p, 1)} · C ${fmt(f.c, 1)} · G ${fmt(f.f, 1)}</span></span><span class="num">${fmt(f.k)} kcal</span></button>`).join('') || '<p style="margin-top:10px">Nessun risultato.</p>') + (q ? '<p class="mute sm" style="margin-top:12px">Per un prodotto confezionato usa Scansiona: i valori arrivano dal codice a barre.</p>' : '');
}
function amount(f, entry) {
  ui.food = f; ui.entry = entry; const g = entry?.g ?? f.s ?? 100;
  sheet(f.n, `<label>Quantità in grammi (o ml)<input id="g" inputmode="decimal" value="${inp(g)}" style="font-size:22px;font-weight:600"></label><div class="chips">${[...new Set([f.s || 100, 50, 100, 150, 200])].map(x => `<button data-a="grams" data-x="${x}">${fmt(x, 1)} g</button>`).join('')}</div><div id="prev" style="margin:14px 0"></div>${entry ? `<label>Pasto<select id="emeal">${MEALS.map((m, i) => `<option value="${i}" ${entry.meal === i ? 'selected' : ''}>${m}</option>`).join('')}</select></label>` : ''}${btn(entry ? 'Salva' : 'Aggiungi a ' + MEALS[ui.meal].toLowerCase(), 'saveEntry', '', 'main')}${entry ? `<div style="height:8px"></div>${btn('Elimina', 'delEntry', '', 'bad')}` : f.code || S.foods.some(q => q.id === f.id) ? `<div style="height:8px"></div>${btn('Correggi i valori', 'fixFood')}` : ''}`); amountPrev();
}
function amountPrev() { const x = L.portion(ui.food, L.num($('#g').value) || 0); $('#prev').innerHTML = `<div class="num" style="font-size:42px;margin-bottom:8px">${fmt(x.k)} kcal</div>${macros(x)}`; }
function quickForm(e) {
  ui.entry = e; const v = e ? { ...e, ...L.portion(e) } : {};
  sheet(e ? 'Modifica' : MEALS[ui.meal], `<form id="quickForm"><label>Descrizione<input id="qn" maxlength="90" value="${esc(v.n || '')}" placeholder="Es. Cena al ristorante"></label><div class="two">${[['k', 'Calorie (kcal)'], ['p', 'Proteine (g)'], ['c', 'Carboidrati (g)'], ['f', 'Grassi (g)']].map(([k, n]) => `<label>${n}<input id="q${k}" inputmode="decimal" value="${inp(v[k] == null ? null : Math.round(v[k] * 10) / 10)}"></label>`).join('')}</div><button class="btn main">${e ? 'Salva' : 'Aggiungi'}</button></form>${e ? `<div style="height:8px"></div>${btn('Elimina', 'delEntry', '', 'bad')}` : ''}`);
}
function foodForm(f = {}, msg = '') {
  ui.code = f.code || ''; ui.edFood = S.foods.find(q => q.id === f.id && f.id || f.code && q.code === f.code);
  sheet('Crea alimento', `${msg ? `<p>${esc(msg)}</p>` : ''}<form id="foodForm"><label>Nome<input id="fn" maxlength="90" value="${esc(f.n || '')}"></label><p class="mute sm">Valori per 100 g, come sull’etichetta</p><div class="two">${[['k', 'Calorie (kcal)'], ['p', 'Proteine (g)'], ['c', 'Carboidrati (g)'], ['f', 'Grassi (g)']].map(([k, n]) => `<label>${n}<input id="f${k}" inputmode="decimal" value="${inp(f[k] || (f.id ? 0 : null))}"></label>`).join('')}</div><label>Porzione abituale (g)<input id="fs" inputmode="decimal" value="${inp(f.s || 100)}"></label><button class="btn main">Salva e continua</button></form>`);
}

// ---------- Open Food Facts e scanner ----------
const OFF = 'https://world.openfoodfacts.org', FIELDS = 'code,product_name,product_name_it,brands,nutriments,serving_quantity';
async function get(url) { const r = await fetch(url, { signal: AbortSignal.timeout(12000) }); if (!r.ok && r.status !== 404) throw Error(r.status); return r.json(); }
async function lookup(code) {
  const own = S.foods.find(f => f.code === code); if (own) return amount(own);
  sheet('Cerco il prodotto', `<p class="mute">Codice ${esc(code)}</p>`); const box = dlg.firstChild;
  let r; try { r = await get(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`); } catch { if (dlg.firstChild === box && dlg.open) foodForm({ code }, 'Non riesco a raggiungere Open Food Facts. Puoi inserire i valori dall’etichetta.'); return; }
  if (dlg.firstChild !== box || !dlg.open) return;
  const { food, ok } = L.fromOFF(r.product, code);
  ok ? amount(food) : foodForm(food, r.product ? 'Il prodotto c’è, ma i dati sono incompleti: completali dall’etichetta.' : 'Prodotto non trovato. Inserisci i valori dall’etichetta e lo ritroverai alla prossima scansione.');
}
let stream, camOn = 0;
function stopCam() { camOn++; stream?.getTracks().forEach(t => t.stop()); stream = null; }
const libZX = () => window.ZXingWASM ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/zxing.js'; s.onload = () => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: p => new URL('vendor/' + p, document.baseURI).href } }); ok(); }; s.onerror = no; document.head.append(s); });
const decode = async src => { await libZX(); const r = await ZXingWASM.readBarcodes(src, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 }); return r.find(x => x.isValid !== false && /^\d{8,14}$/.test(x.text))?.text; };
async function scan() {
  sheet('Scansiona', `<div class="cam"><video id="cam" playsinline muted></video></div><p class="mute sm" id="cams">Inquadra il codice a barre.</p>${btn('Usa una foto del codice', 'photo')}<input type="file" id="photo" accept="image/*" hidden><form id="codeForm" class="row" style="margin-top:12px"><input id="code" inputmode="numeric" placeholder="Oppure scrivi il codice" aria-label="Codice a barre"><button class="btn" style="width:auto">Cerca</button></form>`);
  const me = camOn, v = $('#cam');
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
    if (me !== camOn) return st.getTracks().forEach(t => t.stop()); stream = st; v.srcObject = st; await v.play();
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    while (me === camOn) {
      if (v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0); const code = await decode(x.getImageData(0, 0, c.width, c.height)); if (me !== camOn) return; if (code) { navigator.vibrate?.(60); return lookup(code); } }
      await new Promise(r => setTimeout(r, 180));
    }
  } catch { if (me === camOn && $('#cams')) $('#cams').textContent = 'Fotocamera non disponibile. Controlla il permesso in Impostazioni, oppure usa una foto o scrivi il codice.'; }
}

// ---------- Azioni ----------
const pair = x => x.split(',').map(Number);
const newEx = (id, rest = S.rest) => ({ id, rest, sets: [{}, {}, {}] });
const logOf = d => S.log[d] ??= [];
const A = {
  close, yes() { const f = yes; close(); f?.(); },
  tab(x) { if (ui.tab !== x) { ui.day = L.dstr(); if (x === 'workout') ui.wtab = 'schede'; } ui.tab = x; ui.screen = null; render(); },
  go(x) { ui.screen = x; render(); }, min() { ui.screen = null; ui.editP = false; render(); },
  moreHist() { ui.hist = (ui.hist || 20) + 30; render(); },
  openWeek() { ui.tab = 'workout'; ui.wtab = 'settimana'; ui.week = L.monday(L.dstr()); ui.screen = null; render(); scrollTo(0, 0); },
  wtab(x) { ui.wtab = x; if (x === 'settimana') ui.week = L.monday(L.dstr()); render(); }, week(x) { ui.week = L.addDays(ui.week, x * 7); render(); }, vm(x) { ui.vm = x; render(); },
  dayInfo(x) { const l = S.workouts.filter(w => L.dstr(new Date(w.start)) === x); l.length === 1 ? A.workoutInfo(l[0].id) : sheet(dateL(x), l.map(w => `<button class="item" data-a="workoutInfo" data-x="${esc(w.id)}"><span style="flex:1"><b>${esc(w.name)}</b><span class="mute sm">${hm((w.end - w.start) / 1000)}</span></span><span class="num">${fmt(L.volume(w))} kg</span></button>`).join('')); },
  async syncCopy() { const u = `${sy.url}/r/${await Y.readId(sy.key)}`; try { await navigator.clipboard.writeText(u); toast('Indirizzo copiato'); } catch { sheet('Indirizzo del widget', `<p style="word-break:break-all;user-select:all;-webkit-user-select:all">${esc(u)}</p>`); } },
  syncOff() { ask('Scollegare il widget?', 'Il riepilogo online verrà cancellato e il widget smetterà di aggiornarsi. I dati di Ghisa restano sul telefono.', 'Scollega', async () => { try { const q = await syncCall(sy, 'DELETE'); if (!q.ok && q.status !== 403) throw 0; } catch { close(); return toast('Non riesco a cancellare il riepilogo: riprova con internet'); } sy = null; clearTimeout(syT); keepSync(); close(); render(); toast('Widget scollegato'); }); },
  accent(x) { S.accent = x; save(); render(); }, editP() { ui.editP = true; render(); },
  openGoals() { const t = target() || {}; ui.g = { auto: !!target() && !t.manual, mode: 'g', k: t.k, p: t.p, c: t.c, f: t.f }; ui.screen = 'goals'; render(); },
  gAuto(x) { ui.g.auto = x === 'auto'; render(); }, useSum(x) { ui.g.k = +x; $('#gk').value = x; goalSum(); },
  gMode(x) {
    const g = ui.g; if (g.mode === x) return; const tot = (g.p || 0) * 4 + (g.c || 0) * 4 + (g.f || 0) * 9;
    if (x === 'pc') { if (!g.k) g.k = Math.round(tot) || undefined; if (tot) { g.p = Math.round((g.p || 0) * 400 / tot); g.f = Math.round((g.f || 0) * 900 / tot); g.c = 100 - g.p - g.f; } }
    else for (const m of 'pcf') g[m] = Math.round((g.k || 0) * (g[m] || 0) / 100 / KC[m]);
    g.mode = x; render();
  },
  saveGoals() {
    const g = ui.g; if (g.auto) { if (!S.profile?.born || !weight()) return toast('Prima imposta il profilo'); S.profile.manual = null; }
    else {
      if (!g.k || g.k < 500 || g.k > 9000) return toast('Controlla le calorie'); if (g.mode === 'pc' && Math.abs((g.p || 0) + (g.c || 0) + (g.f || 0) - 100) > .5) return toast('Le percentuali devono fare 100');
      const v = m => Math.round(g.mode === 'pc' ? g.k * (g[m] || 0) / 100 / KC[m] : g[m] || 0); if (!(v('p') + v('c') + v('f'))) return toast('Inserisci i macro');
      S.profile = { ...S.profile, manual: { k: Math.round(g.k), p: v('p'), c: v('c'), f: v('f') } };
    }
    save(); ui.screen = null; render(); toast('Obiettivi salvati');
  },
  // allenamento
  templates() { S.routines = TEMPLATES.map(t => ({ id: uid(), name: t.name, ex: t.ex.map(([id, n, reps, rest]) => ({ id, rest, sets: Array.from({ length: n }, () => ({ reps })) })) })); save(); render(); },
  start(x) {
    const r = S.routines.find(q => q.id === x);
    // I valori della scheda diventano suggerimenti: spuntando la serie si confermano
    S.active = { id: uid(), rid: r?.id, name: r?.name || 'Allenamento libero', start: Date.now(), ex: (r?.ex || []).map(e => ({ id: e.id, rest: e.rest, note: e.note, sets: e.sets.map(s => ({ pk: s.kg, pr: s.reps, ...(s.k && { k: s.k }) })) })) };
    ui.screen = 'live'; save(); render(); wake(); if (!r) A.pickLive();
  },
  pickLive() { picker(id => { S.active.ex.push(newEx(id)); saveLive(); render(); }); },
  pickRoutine() { picker(id => { ui.draft.ex.push(newEx(id)); render(); }); },
  picked(x) { close(); ui.pick(x); scrollTo(0, document.body.scrollHeight); },
  grp(x) { ui.group = ui.group === x ? '' : x; exList(); },
  newEx() { exForm(null); }, editEx(x) { exForm(exOf(x)); },
  delEx() { const e = ui.edEx; e.del = true; save(); picker(ui.pick); toast('Esercizio eliminato'); },
  check(x) {
    const [i, j] = pair(x), e = S.active.ex[i], s = e.sets[j], p = L.prevSet(L.lastSets(S.workouts, e.id), e.sets, j), t = typeOf(e.id);
    if (s.done) s.done = false;
    else {
      const reps = s.reps ?? s.pr ?? p?.reps, kg = s.kg ?? hintKg(e, j);
      if (!reps) return toast(t === 'sec' ? 'Inserisci i secondi' : 'Inserisci le ripetizioni');
      if (t === 'kg' && kg == null) return toast('Inserisci il carico');
      s.reps = reps; if (t !== 'sec' && kg != null) s.kg = kg; s.done = true;
      try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* senza suono */ }
      const rest = s.k === 'w' ? Math.min(e.rest, 90) : e.rest; if (rest) { S.active.restTot = rest; S.active.restEnd = Date.now() + rest * 1000; }
    }
    saveLive(); render();
  },
  addSet(x) { const e = cur().ex[+x], l = e.sets.at(-1) || {}; e.sets.push(ui.screen === 'routine' ? { kg: l.kg, reps: l.reps } : { pk: l.kg ?? l.pk, pr: l.reps ?? l.pr }); keep(); render(); },
  delSet(x) { const [i, j] = pair(x), go = () => { cur().ex[i].sets.splice(j, 1); keep(); close(); render(); }; go(); },
  setMenu(x) { const [i, j] = pair(x), k = cur().ex[i].sets[j].k || ''; sheet(`Serie ${j + 1}`, `${Object.entries(KINDS).map(([q, [, n]]) => btn(n, 'setKind', `${x},${q}`, q === k ? 'main' : '')).join('<div style="height:8px"></div>')}<p class="mute sm" style="margin-top:10px">Le serie di riscaldamento non contano per record e volume.</p>${btn('Elimina la serie', 'delSet', x, 'bad')}`); },
  setKind(x) { const [i, j, k] = x.split(','), s = cur().ex[i].sets[j]; if (k) s.k = k; else delete s.k; keep(); close(); render(); },
  exMenu(x) { const e = cur().ex[+x]; ui.exi = +x; sheet(exOf(e.id).n, `<label>Recupero tra le serie<select id="exRest">${Object.entries(RESTS).map(([k, n]) => `<option value="${k}" ${+k === e.rest ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Nota<textarea id="exNote" rows="2" maxlength="500" placeholder="Es. regolazione del sedile, presa">${esc(e.note)}</textarea></label>${/Bilanciere$/.test(exOf(e.id).a || '') ? btn('Calcola i dischi', 'plates', x) + '<div style="height:8px"></div>' : ''}${+x ? btn('Sposta in alto', 'exUp', '', '', 'up') + '<div style="height:8px"></div>' : ''}${btn('Togli esercizio', 'exDel', '', 'bad')}`); },
  plates(x) { const l = cur().ex[+x].sets, s = l.find(q => !q.done && q.k !== 'w') || l.at(-1) || {}; sheet('Calcola i dischi', `<div class="two"><label>Carico totale (kg)<input id="plT" inputmode="decimal" value="${inp(s.kg ?? s.pk ?? L.lastSets(S.workouts, cur().ex[+x].id).at(-1)?.kg ?? 60)}"></label><label>Bilanciere (kg)<input id="plB" inputmode="decimal" value="20"></label></div><div id="plO"></div>`); plateOut(); },
  exUp() { const l = cur().ex, i = ui.exi; [l[i - 1], l[i]] = [l[i], l[i - 1]]; keep(); close(); render(); },
  exDel() { cur().ex.splice(ui.exi, 1); keep(); close(); render(); },
  rest(x) { const w = S.active; if (!w?.restEnd) return; if (+x) { w.restEnd += x * 1000; w.restTot = Math.max(w.restTot, (w.restEnd - Date.now()) / 1000); } else w.restEnd = null; saveLive(); dock(); tick(); },
  discard() { ask('Annullare l’allenamento?', 'Le serie registrate in questo allenamento andranno perse.', 'Annulla allenamento', () => { S.active = null; ui.screen = null; lock?.release?.(); save(); render(); }); },
  finish() {
    const w = S.active, n = w.ex.reduce((a, x) => a + x.sets.filter(s => s.done).length, 0), tot = L.setCount(w);
    if (!n) return toast('Spunta almeno una serie per terminare');
    const end = () => {
      const d = { id: w.id, rid: w.rid, name: w.name, start: w.start, end: Date.now(), ex: w.ex.map(x => ({ id: x.id, rest: x.rest, ...(x.note && { note: x.note }), sets: x.sets.filter(s => s.done).map(s => ({ kg: s.kg ?? null, reps: s.reps, ...(s.k && { k: s.k }) })) })).filter(x => x.sets.length) };
      const pr = L.records(S.workouts, d, typeOf); S.workouts.push(d); sortW(); S.active = null; ui.screen = null; ui.tab = 'workout'; ui.wtab = 'settimana'; ui.week = L.monday(L.dstr()); lock?.release?.(); save(); render();
      sheet('Allenamento completato', `<div class="three" style="margin:10px 0 18px">${[['Durata', clock((d.end - d.start) / 1000)], ['Serie', n], ['Volume', fmt(L.volume(d)) + ' kg']].map(([a, b]) => `<div><span class="mute sm">${a}</span><div class="num" style="font-size:27px">${b}</div></div>`).join('')}</div>${pr.length ? `<h3>Nuovi record</h3>${pr.map(r => `<div class="item"><span style="flex:1"><b>${esc(exOf(r.id).n)}</b><span class="mute sm">${r.t === 'kg' ? 'Massimale stimato' : 'Serie migliore'}</span></span><span class="num">${metric(r.t, r.v)}</span></div>`).join('')}` : ''}<div style="height:12px"></div>${btn('Chiudi', 'close', '', 'main')}`);
    };
    n < tot ? ask('Terminare l’allenamento?', `Hai completato ${n} serie su ${tot}. Le altre non verranno salvate.`, 'Termina', end) : end();
  },
  workoutInfo(x) { const w = S.workouts.find(q => q.id === x); sheet(w.name, `<p class="mute">${dateL(w.start)} · ${clock((w.end - w.start) / 1000)} · ${fmt(L.volume(w))} kg</p>${w.note ? `<p style="white-space:pre-line">${esc(w.note)}</p>` : ''}${w.ex.map(e => `<div style="margin:14px 0"><h3>${esc(exOf(e.id).n)}</h3><span class="mute">${e.sets.map(s => setTxt(typeOf(e.id), s) + (s.k ? ` (${KINDS[s.k][1].toLowerCase()})` : '')).join(', ')}</span>${e.note ? `<p class="mute sm" style="white-space:pre-line;margin:2px 0 0">${esc(e.note)}</p>` : ''}</div>`).join('')}${btn('Modifica', 'editWorkout', x)}<div style="height:8px"></div>${btn('Salva come scheda', 'toRoutine', x)}<div style="height:8px"></div>${btn('Elimina allenamento', 'delWorkout', x, 'bad')}`); },
  toRoutine(x) { const w = S.workouts.find(q => q.id === x); S.routines.push({ id: uid(), name: w.name, ex: w.ex.map(e => ({ id: e.id, rest: e.rest ?? S.rest, sets: e.sets.map(s => ({ ...s })) })) }); save(); close(); render(); toast('Scheda creata'); },
  delWorkout(x) { ask('Eliminare l’allenamento?', 'Verrà tolto anche dai grafici e dai record.', 'Elimina', () => { S.workouts = S.workouts.filter(w => w.id !== x); save(); render(); }); },
  pastWorkout() { const t = Date.now() - 36e5; ui.draft = { id: uid(), name: 'Allenamento', start: t, end: t + 36e5, ex: [] }; ui.isNew = ui.past = true; A.go('routine'); },
  editWorkout(x) { ui.draft = structuredClone(S.workouts.find(w => w.id === x)); ui.isNew = false; ui.past = true; ui.orig = JSON.stringify(ui.draft); close(); A.go('routine'); },
  newRoutine() { ui.past = false; ui.draft = { id: uid(), name: '', ex: [] }; ui.isNew = true; A.go('routine'); },
  editRoutine(x) { ui.past = false; ui.draft = structuredClone(S.routines.find(r => r.id === x)); ui.isNew = false; ui.orig = JSON.stringify(ui.draft); A.go('routine'); },
  cancelRoutine() { const ch = ui.isNew ? ui.draft.ex.length || ui.draft.name : JSON.stringify(ui.draft) !== ui.orig; ch ? ask('Uscire senza salvare?', 'Le modifiche andranno perse.', 'Esci', A.min) : A.min(); },
  saveRoutine() { const r = ui.draft; r.name = r.name.trim(); if (!r.name) { toast('Scrivi un nome'); return $('#rname').focus(); } r.ex = r.ex.filter(x => x.sets.length); if (!r.ex.length) { render(); return toast('Aggiungi almeno un esercizio'); } if (ui.past) {
      const sets = r.ex.map(x => ({ ...x, sets: x.sets.filter(s => s.reps).map(s => ({ ...s, kg: s.kg ?? null })) })).filter(x => x.sets.length); if (!sets.length) return toast('Inserisci le ripetizioni di almeno una serie');
      if (sets.some(x => typeOf(x.id) === 'kg' && x.sets.some(s => s.kg == null))) return toast('Completa i carichi mancanti');
      r.ex = sets; S.workouts = [...S.workouts.filter(w => w.id !== r.id), r]; sortW(); save(); ui.tab = 'workout'; return A.min();
    }
    const i = S.routines.findIndex(q => q.id === r.id); i < 0 ? S.routines.push(r) : S.routines[i] = r; save(); ui.tab = 'workout'; A.min(); },
  delRoutine() { ask('Eliminare la scheda?', 'Gli allenamenti già fatti restano nella cronologia.', 'Elimina', () => { S.routines = S.routines.filter(r => r.id !== ui.draft.id); save(); A.min(); }); },
  // dieta
  day(x) { ui.day = L.addDays(ui.day, +x); render(); },
  addFood(x) { foodSheet(x); }, food(x) { amount(ui.found[+x]); }, grams(x) { $('#g').value = inp(+x); amountPrev(); },
  newFood() { foodForm({ n: ui.q }); }, scan, photo() { $('#photo').click(); },
  saveEntry() {
    const g = L.num($('#g').value), f = ui.food; if (!g || g > 5000) return toast('Inserisci una quantità valida');
    if (ui.entry) Object.assign(ui.entry, { g, meal: +$('#emeal').value });
    else { logOf(ui.day).push({ id: uid(), meal: ui.meal, n: f.n, g, k: f.k, p: f.p, c: f.c, f: f.f }); if (f.code && !S.foods.some(x => x.code === f.code)) S.foods.push({ ...f, id: uid() }); }
    save(); toast(ui.entry ? 'Salvato' : 'Aggiunto a ' + MEALS[ui.meal].toLowerCase()); close(); render();
  },
  editEntry(x) { const e = S.log[ui.day].find(q => q.id === x); e.q ? quickForm(e) : amount({ ...e, s: e.g }, e); }, quick() { quickForm(); },
  fixFood() { foodForm(ui.food, 'Correggi i valori: varranno per le prossime volte.'); },
  delEntry() { S.log[ui.day] = S.log[ui.day].filter(e => e !== ui.entry); save(); close(); render(); },
  copyMeal(x) { logOf(ui.day).push(...S.log[L.addDays(ui.day, -1)].filter(e => e.meal === +x).map(e => ({ ...e, id: uid() }))); save(); render(); },
  // peso e dati
  weigh() { sheet('Registra il peso', `<form id="weighForm"><div class="two"><label>Peso (kg)<input id="wkg" inputmode="decimal" placeholder="${inp(weight()) || '70'}"></label><label>Giorno<input id="wd" type="date" value="${L.dstr()}" max="${L.dstr()}"></label></div><button class="btn main">Salva</button></form>${S.weights.length ? `<h3 style="margin-top:18px">Ultime pesate</h3>${S.weights.slice(-8).reverse().map(w => `<div class="item"><span style="flex:1">${dateL(w.d)}</span><span class="num">${fmt(w.kg, 1)} kg</span>${ib('trash', 'Elimina la pesata', 'delWeight', w.d)}</div>`).join('')}` : ''}`); },
  delWeight(x) { S.weights = S.weights.filter(w => w.d !== x); save(); render(); A.weigh(); },
  async export() {
    const f = new File([JSON.stringify(S)], `ghisa-${L.dstr()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import() { $('#file').click(); },
  importApp() { ui.imp = null; sheet('Importa da altre app', `<h3>Hevy</h3><p>Profilo → Impostazioni → Export & Import Data → Export Data → Export Workouts. Ottieni un file CSV.</p><h3>MyFitnessPal</h3><p>Dal sito myfitnesspal.com, nella sezione Report, scegli l’esportazione dei dati. Arriva via email, di solito come ZIP, e può richiedere l’abbonamento Premium.</p><p class="mute sm">Puoi scegliere più file insieme, CSV o ZIP. Vedrai un’anteprima prima di salvare. I file vengono letti sul telefono e non vengono inviati a nessuno.</p>${btn('Scegli i file', 'pickImport', '', 'main')}<input type="file" id="impFile" multiple hidden>`); },
  pickRoutines() { sheet('Importa schede', `<p>Scegli il file delle schede, oppure incolla qui sotto il suo testo.</p>${btn('Scegli il file', 'pickRoutFile', '', 'main')}<input type="file" id="routFile" hidden><form id="routForm" style="margin-top:16px"><label>Testo delle schede<textarea id="routText" rows="4" placeholder="Tieni premuto e scegli Incolla"></textarea></label><button class="btn">Importa il testo</button></form>`); },
  pickRoutFile() { $('#routFile').click(); }, doRoutines,
  pickImport() { $('#impFile').click(); }, doImport,
  undoImport() { S = ui.undo; ui.undo = null; save(); close(); render(); toast('Importazione annullata'); }
};
// File di schede: { tipo: 'ghisa-schede', schede: [{ id, name, ex: [{ n: [nomi], g, a, t, rest, note, sets: [{ kg, reps, k }] }] }] }
function routinesSheet(d) {
  const ok = Array.isArray(d.schede) && d.schede.length && d.schede.every(q => typeof q.id === 'string' && typeof q.name === 'string' && Array.isArray(q.ex) && q.ex.every(x => Array.isArray(x.n) && x.n.length && x.n.every(n => typeof n === 'string') && Array.isArray(x.sets) && x.sets.length));
  if (!ok) return toast('Questo file di schede non è valido'); ui.rout = d.schede;
  sheet('Importa schede', `${d.schede.map(q => `<div class="item"><span style="flex:1"><b>${esc(q.name)}</b><span class="mute sm">${q.ex.length} esercizi${S.routines.some(y => y.id === q.id) ? ', aggiorna quella già importata' : ''}</span></span></div>`).join('')}<p class="mute sm" style="margin-top:10px">Le altre schede e la cronologia non cambiano.</p>${btn('Importa', 'doRoutines', '', 'main')}`);
}
function doRoutines() {
  const one = (v, l, d) => l.includes(v) ? v : d, pos = v => typeof v === 'number' && v >= 0 && v < 5000 ? v : undefined;
  for (const q of ui.rout) {
    const ex = q.ex.map(x => {
      const mine = [...S.exercises.filter(e => !e.del), ...EXERCISES]; let id = null; for (const n of x.n) id ??= I.matchExercise(n, mine);
      if (!id) { const e = { id: 'u' + uid(), n: x.n[0].slice(0, 60), en: x.n.slice(1), g: one(x.g, GROUPS, GROUPS.at(-1)), a: String(x.a || 'Altro').slice(0, 30), t: one(x.t, ['kg', 'bw', 'sec'], 'kg') }; S.exercises.push(e); id = e.id; }
      return { id, rest: pos(x.rest) ?? S.rest, ...(x.note && { note: String(x.note).slice(0, 500) }), sets: x.sets.map(s => ({ kg: pos(s.kg), reps: pos(s.reps), ...(['w', 'd', 'f'].includes(s.k) && { k: s.k }) })) };
    });
    const n = { id: q.id, name: q.name.slice(0, 60), ex }, i = S.routines.findIndex(y => y.id === q.id); i < 0 ? S.routines.push(n) : S.routines[i] = n;
  }
  save(); close(); ui.screen = null; ui.tab = 'workout'; ui.wtab = 'schede'; render(); toast('Schede importate');
}
async function readImport(files) {
  const imp = { workouts: [], days: {}, weights: [], unit: 'kg', askUnit: false, map: {}, bad: 0, empty: 0, unknown: [] };
  for (const f of files) {
    let parts; try { parts = /\.zip$/i.test(f.name) ? await I.unzip(await f.arrayBuffer()) : [{ name: f.name, text: await f.text() }]; } catch { imp.unknown.push(f.name); continue; }
    if (!parts.length) imp.unknown.push(f.name);
    for (const p of parts) {
      const r = I.readFile(p.text); imp.bad += r.bad || 0; imp.empty += r.empty || 0;
      if (r.type === 'hevy') imp.workouts.push(...r.workouts);
      else if (r.type === 'mfp') for (const d in r.days) (imp.days[d] ??= []).push(...r.days[d]);
      else if (r.type === 'weights') { if (!r.unit) { imp.askUnit = true; const m = r.weights.map(w => w.v).sort((a, b) => a - b)[r.weights.length >> 1]; if (weight() ? m / weight() > 1.6 : m > 130) imp.unit = 'lb'; } imp.weights.push(...r.weights.map(w => ({ ...w, u: r.unit }))); }
      else imp.unknown.push(p.name);
    }
  }
  const mine = [...S.exercises.filter(e => !e.del), ...EXERCISES]; for (const w of imp.workouts) for (const x of w.ex) if (!(x.name in imp.map)) imp.map[x.name] = I.matchExercise(x.name, mine) || '';
  ui.imp = imp; importSheet();
}
function importPlan() {
  const i = ui.imp, ids = new Set(S.workouts.map(w => w.id)), mins = new Set(S.workouts.map(w => Math.floor(w.start / 6e4)));
  const ws = i.workouts.filter(w => !ids.has(w.id) && !mins.has(Math.floor(w.start / 6e4)) && ids.add(w.id));
  // I giorni in cui hai già registrato pasti qui non si toccano: eviterebbe solo doppi conteggi
  const days = Object.keys(i.days).filter(d => !(S.log[d] || []).length), have = new Set(S.weights.map(w => w.d));
  const kg = i.weights.map(w => ({ d: w.d, kg: I.toKg(w.v, w.u || i.unit) })).filter(w => okKg(w.kg) && w.d <= L.dstr() && !have.has(w.d) && have.add(w.d));
  return { ws, days, kg };
}
function importSheet() {
  const i = ui.imp, p = importPlan(), names = [...new Set(p.ws.flatMap(w => w.ex.map(x => x.name)))].sort((a, b) => !!i.map[a] - !!i.map[b] || a.localeCompare(b)), nu = names.filter(n => !i.map[n]).length, open = dlg.querySelector('details')?.open ?? nu > 0;
  const sd = { day: 'numeric', month: 'short', year: 'numeric' }, line = (n, a, b, tot) => `<div class="item"><span style="flex:1"><b>${a}</b><span class="mute sm">${b}${tot > n ? `${b ? '. ' : ''}${fmt(tot - n)} già presenti o non validi, saltati` : ''}</span></span><span class="num">${fmt(n)}</span></div>`;
  const all = [...S.exercises.filter(e => !e.del), ...EXERCISES].sort((a, b) => a.n.localeCompare(b.n, 'it')), some = p.ws.length + p.days.length + p.kg.length;
  const nd = Object.keys(i.days).length, ds = [...p.days].sort();
  sheet('Anteprima', `${i.workouts.length ? line(p.ws.length, 'Allenamenti', p.ws.length ? `Dal ${dateL(Math.min(...p.ws.map(w => w.start)), sd)} al ${dateL(Math.max(...p.ws.map(w => w.start)), sd)}` : '', i.workouts.length) : ''}${nd ? line(ds.length, 'Giorni di dieta', ds.length ? `Dal ${dateL(ds[0], sd)} al ${dateL(ds.at(-1), sd)}, con i totali di ogni pasto` : '', nd) : ''}${i.weights.length ? line(p.kg.length, 'Pesate', p.kg.length ? `Ultima: ${fmt([...p.kg].sort((a, b) => a.d < b.d ? -1 : 1).at(-1).kg, 1)} kg` : '', i.weights.length) : ''}
  ${i.askUnit ? `<label style="margin-top:12px">Il file del peso non indica l’unità<select id="unit"><option value="kg">Chilogrammi</option><option value="lb" ${i.unit === 'lb' ? 'selected' : ''}>Libbre</option></select></label>` : ''}
  ${i.bad ? `<p style="margin-top:10px"><b>Righe non leggibili: ${fmt(i.bad)}</b> (data o valori non riconosciuti). Non verranno importate.</p>` : ''}${i.empty ? `<p class="mute sm" style="margin-top:10px">Serie senza ripetizioni né durata, saltate: ${fmt(i.empty)}.</p>` : ''}${i.unknown.length ? `<p style="margin-top:10px">File che Ghisa non importa: ${esc(i.unknown.join(', '))}</p>` : ''}
  ${names.length ? `<details ${open ? 'open' : ''}><summary>Esercizi: ${names.length - nu} riconosciuti, ${nu} da creare</summary><p class="mute sm">Quelli da creare vengono aggiunti con il loro nome. Se esistono già in Ghisa, scegli tu a quale corrispondono.</p>${names.map(n => `<label>${esc(n)}<select data-map="${esc(n)}"><option value="">Crea nuovo</option>${all.map(e => `<option value="${esc(e.id)}" ${i.map[n] === e.id ? 'selected' : ''}>${esc(e.n)}</option>`).join('')}</select></label>`).join('')}</details>` : ''}
  <div style="height:12px"></div>${some ? btn('Importa', 'doImport', '', 'main') : '<p>Non c’è nulla di nuovo da importare.</p>' + btn('Scegli altri file', 'importApp')}`, 'imp');
}
function doImport() {
  const i = ui.imp, p = importPlan(); ui.undo = structuredClone(S); const made = {};
  const idOf = n => i.map[n] || (made[n] ??= (() => { const e = { id: 'u' + uid(), ...I.guessExercise(n, i.workouts.flatMap(w => w.ex).filter(x => x.name === n).flatMap(x => x.sets)) }; S.exercises.push(e); return e.id; })());
  for (const w of p.ws) S.workouts.push({ ...w, ex: w.ex.map(x => { const id = idOf(x.name), sec = typeOf(id) === 'sec'; return { id, rest: S.rest, ...(x.note && { note: x.note }), sets: x.sets.map(s => ({ kg: s.kg, reps: (sec ? s.sec ?? s.reps : s.reps ?? s.sec), ...(s.k && { k: s.k }) })) }; }) });
  sortW(); for (const d of p.days) S.log[d] = i.days[d]; for (const w of p.kg) setWeight(w.d, w.kg);
  save(); ui.screen = null; render();
  sheet('Importazione completata', `<p>Aggiunti ${fmt(p.ws.length)} allenamenti, ${fmt(p.days.length)} giorni di dieta e ${fmt(p.kg.length)} pesate.</p>${btn('Va bene', 'close', '', 'main')}<div style="height:8px"></div>${btn('Annulla l’importazione', 'undoImport')}`);
}
function setWeight(d, kg) { S.weights = [...S.weights.filter(w => w.d !== d), { d, kg }].sort((a, b) => a.d < b.d ? -1 : 1); }
const okKg = v => v >= 25 && v <= 350;

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset.x, b); });
document.addEventListener('input', e => {
  const t = e.target, f = t.dataset.f;
  if (f) { const s = cur().ex[+t.closest('[data-ex]').dataset.ex].sets[+t.closest('[data-set]').dataset.set], v = L.num(t.value); if (v == null) { delete s[f]; if (s.done && f === 'reps') { s.done = false; t.closest('.set').classList.remove('ok'); } } else s[f] = f === 'reps' ? Math.round(v) : v; keep(); }
  else if (t.id === 'exNote') { cur().ex[ui.exi].note = t.value; keep(); }
  else if (t.dataset.g) { ui.g[t.dataset.g] = L.num(t.value) ?? undefined; goalSum(); }
  else if (t.id === 'rname') ui.draft.name = t.value;
  else if (t.id === 'pS' || t.id === 'pD') { const d = ui.draft, a = $('#pS').value ? +new Date($('#pS').value) : d.start, m = L.num($('#pD').value); if (a <= Date.now()) d.start = a; d.end = d.start + Math.min(m ?? 0, 1440) * 6e4; }
  else if (t.id === 'exq') { ui.q = t.value; exList(); } else if (t.id === 'fq') { ui.q = t.value; foodList(); } else if (t.id === 'g') amountPrev(); else if (t.id === 'plT' || t.id === 'plB') plateOut();
});
document.addEventListener('focusin', e => { if (e.target.dataset?.f || e.target.dataset?.g || e.target.id === 'g') setTimeout(() => e.target.select?.()); });
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'eqSel') { ui.eq = t.value; exList(); }
  if (t.id === 'exSel') { ui.exSel = t.value; render(); }
  if (t.id === 'restDef') { S.rest = +t.value; save(); }
  if (t.id === 'exRest') { cur().ex[ui.exi].rest = +t.value; keep(); render(); }
  if (t.id === 'exNote') render();
  if (t.id === 'ea') $('#newA').hidden = t.value !== '+';
  if (t.id === 'impFile' && t.files.length) readImport([...t.files]);
  if (t.dataset.map) { ui.imp.map[t.dataset.map] = t.value; }
  if (t.id === 'unit') { ui.imp.unit = t.value; importSheet(); }
  if (t.id === 'photo' && t.files[0]) { let c; try { c = await decode(t.files[0]); } catch { /* sotto */ } c ? lookup(c) : toast('Codice non leggibile: prova con una foto più vicina'); }
  if ((t.id === 'file' || t.id === 'routFile') && t.files[0]) {
    try {
      const d = JSON.parse(await t.files[0].text()); if (d.tipo === 'ghisa-schede') { t.value = ''; return routinesSheet(d); }
      const x0 = t.id === 'routFile'; if (x0) { t.value = ''; return toast('Questo non è un file di schede'); }
      const arr = ['weights', 'routines', 'workouts', 'foods', 'exercises'];
      if (d.v !== 1 || !arr.every(k => Array.isArray(d[k])) || typeof d.log !== 'object' || ![...d.routines, ...d.workouts].every(w => Array.isArray(w.ex) && w.ex.every(x => Array.isArray(x.sets)))) throw 0;
      ask('Sostituire i dati?', `La copia contiene ${d.workouts.length} allenamenti e ${Object.keys(d.log).length} giorni di dieta. I dati attuali verranno sostituiti.`, 'Sostituisci', () => { S = { ...blank(), ...d }; save(); ui.screen = null; render(); toast('Dati importati'); });
    } catch { toast('Questo file non è una copia di Ghisa'); } t.value = '';
  }
});
const forms = {
  routForm() { let d; try { d = JSON.parse($('#routText').value.trim()); } catch { return toast('Il testo è vuoto o incompleto: copialo tutto'); } d?.tipo === 'ghisa-schede' ? routinesSheet(d) : toast('Questo non è un testo di schede'); },
  profile() {
    const born = L.num($('#born').value), height = L.num($('#height').value), kg = L.num($('#kg').value), y = new Date().getFullYear(), sex = $('#sex').value;
    if (!sex) return toast('Scegli il sesso biologico'); if (!(born >= y - 100 && born <= y - 14)) return toast('Controlla l’anno di nascita'); if (!(height >= 120 && height <= 230)) return toast('Controlla l’altezza, in centimetri'); if (!okKg(kg)) return toast('Controlla il peso');
    S.profile = { sex, born, height, activity: +$('#activity').value, goal: $('#goal').value, manual: S.profile?.manual || null }; if (kg !== weight()) setWeight(L.dstr(), kg);
    save(); ui.editP = false; ui.screen = null; ui.tab = 'oggi'; render(); toast('Profilo salvato');
  },
  syncForm() { const url = Y.cleanUrl($('#syncUrl').value); if (!url) return toast('Controlla l’indirizzo: finisce con workers.dev'); sy = { url, key: Y.newKey() }; keepSync(); render(); syncNow(); },
  weighForm() { const kg = L.num($('#wkg').value), d = $('#wd').value; if (!okKg(kg)) return toast('Inserisci un peso valido'); if (!d || d > L.dstr()) return toast('Scegli un giorno valido'); setWeight(d, kg); save(); close(); render(); },
  foodForm() { const v = Object.fromEntries(['k', 'p', 'c', 'f', 's'].map(k => [k, L.num($('#f' + k).value)])), n = $('#fn').value.trim(); if (!n) return toast('Dai un nome all’alimento'); if (v.k == null || v.k > 950) return toast('Controlla le calorie per 100 g'); if ((v.p || 0) + (v.c || 0) + (v.f || 0) > 101) return toast('I macro superano i 100 g'); const f = { id: uid(), n, k: v.k, p: v.p || 0, c: v.c || 0, f: v.f || 0, s: v.s || 100, ...(ui.code && { code: ui.code }) }; if (ui.edFood) { f.id = ui.edFood.id; S.foods[S.foods.indexOf(ui.edFood)] = f; } else S.foods.push(f); save(); amount(f); },
  quickForm() { const v = Object.fromEntries(['k', 'p', 'c', 'f'].map(k => [k, L.num($('#q' + k).value)])); if (!v.k || v.k > 10000) return toast('Inserisci le calorie'); const e = { n: $('#qn').value.trim() || 'Calorie inserite', g: 100, q: 1, k: v.k, p: v.p || 0, c: v.c || 0, f: v.f || 0 }; ui.entry ? Object.assign(ui.entry, e) : logOf(ui.day).push({ id: uid(), meal: ui.meal, ...e }); save(); close(); render(); },
  exForm() {
    const n = $('#en').value.trim(), a = $('#ea').value === '+' ? $('#ean').value.trim() : $('#ea').value; if (!n) return toast('Dai un nome all’esercizio'); if (!a) return toast('Dai un nome all’attrezzo');
    const v = { n, a: equip().find(q => fold(q) === fold(a)) || a, g: $('#eg').value, t: $('#et').value };
    if (ui.edEx) { Object.assign(ui.edEx, v); save(); return picker(ui.pick); }
    const e = { id: 'u' + uid(), ...v }; S.exercises.push(e); save(); A.picked(e.id);
  },
  codeForm() { const c = $('#code').value.trim(); /^\d{8,14}$/.test(c) ? lookup(c) : toast('Il codice ha da 8 a 14 cifre'); }
};
document.addEventListener('submit', e => { e.preventDefault(); forms[e.target.id]?.(); });
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; if (!ui.screen) render(); } });

try { await load(); } catch { db = null; toast('Archivio non disponibile: i dati non verranno salvati'); }
render(); wake(); syncSoon();
addEventListener('online', syncSoon);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? syncSoon() : syncNow());
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) {
  // Nuova versione installata: ricarica subito, a meno che si stia facendo qualcosa
  const had = !!navigator.serviceWorker.controller; let pend = false; const go = () => { if (pend && !dlg.open && !ui.screen && !S.active) { pend = false; location.reload(); } };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { pend = true; go(); } });
  dlg.addEventListener('close', () => setTimeout(go, 300)); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') navigator.serviceWorker.getRegistration().then(g => g?.update()).catch(() => {}); });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
