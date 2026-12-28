// Lettura dei file esportati da Hevy e MyFitnessPal. Nessuna modifica ai dati: restituisce solo ciò che ha letto.
import { dstr } from './lib.js';
export const fold = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const key = s => fold(s).replace(/[^a-z0-9]+/g, ' ').trim();

export function parseCSV(text) {
  text = text.replace(/^\uFEFF/, ''); const first = text.slice(0, text.search(/\r?\n/) + 1 || undefined);
  const d = [',', ';', '\t'].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f === '') q = true;
    else if (c === d) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
  const [head = [], ...body] = rows.filter(r => r.some(x => x.trim()));
  return { head: head.map(key), body };
}
export function csvNum(v) {
  let s = String(v ?? '').trim(); if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf('.') > s.lastIndexOf(',') ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, ''); else s = s.replace(',', '.');
  return /^\d*\.?\d+$|^\d+\.$/.test(s) ? Number(s) : null;
}
const MONTHS = [['gen', 'jan', 'ene'], ['feb', 'fev'], ['mar', 'mrz'], ['apr', 'abr', 'avr'], ['mag', 'may', 'mai'], ['giu', 'jun', 'juin'], ['lug', 'jul', 'juil'], ['ago', 'aug', 'aou'], ['set', 'sep'], ['ott', 'oct', 'okt', 'out'], ['nov'], ['dic', 'dec', 'dez']];
const month = w => { const f = fold(w); return MONTHS.findIndex(l => l.some(m => f.startsWith(m))); };
export const dateOrder = list => { let mdy = false; for (const s of list) { const m = String(s).match(/^\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}/); if (m) { if (+m[1] > 12) return 'dmy'; if (+m[2] > 12) mdy = true; } } return mdy ? 'mdy' : 'dmy'; };
export function parseDate(s, order = 'dmy') {
  s = String(s ?? '').trim(); let y, mo, d, m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, mo, d] = [+m[1], m[2] - 1, +m[3]];
  else if ((m = s.match(/^(?:\p{L}+\.?,?\s+)?(\d{1,2})[.\s-]+(?:de\s+)?(\p{L}+)\.?,?[\s-]+(?:de\s+)?(\d{4})/u))) [y, mo, d] = [+m[3], month(m[2]), +m[1]];
  else if ((m = s.match(/^(\p{L}+)\.?\s+(\d{1,2}),?\s+(\d{4})/u))) [y, mo, d] = [+m[3], month(m[1]), +m[2]];
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/))) [y, mo, d] = order === 'mdy' ? [+m[3], m[1] - 1, +m[2]] : [+m[3], m[2] - 1, +m[1]];
  else return null;
  let h = 0, mi = 0, se = 0; const t = s.slice(m[0].length).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?\.?m?/i);
  if (t) { h = +t[1]; mi = +t[2]; se = +(t[3] || 0); if (t[4]) h = h % 12 + (t[4].toLowerCase() === 'p' ? 12 : 0); }
  const r = new Date(y, mo, d, h, mi, se); return mo >= 0 && r.getMonth() === mo && r.getDate() === d && h < 24 ? r : null;
}

const col = (head, ...names) => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } for (const n of names) { const i = head.findIndex(h => h.startsWith(n + ' ')); if (i >= 0) return i; } return -1; };
const LB = 0.45359237, r2 = x => Math.round(x * 100) / 100;
export function readFile(text) {
  const { head, body } = parseCSV(text), c = (...n) => col(head, ...n);
  if (c('exercise title') >= 0 && c('start time') >= 0) return hevy(head, body);
  const date = c('date', 'data'), kcal = c('calories', 'calorie', 'energia'), meal = c('meal', 'pasto');
  if (date >= 0 && kcal >= 0 && meal >= 0) return nutrition(body, { date, kcal, meal, p: c('protein', 'proteine'), c: c('carbohydrates', 'carbs', 'carboidrati'), f: c('fat', 'grassi'), food: c('food', 'food name', 'alimento') });
  const w = c('weight', 'peso', 'weight kg', 'weight lbs');
  if (date >= 0 && w >= 0 && c('exercise', 'esercizio') < 0) return weights(body, date, w, head[w]);
  return { type: null };
}
function hevy(head, body) {
  const c = (...n) => col(head, ...n), I = { s: c('start time'), e: c('end time'), n: c('title'), d: c('description'), x: c('exercise title'), xn: c('exercise notes'), i: c('set index'), k: c('set type'), kg: c('weight kg'), lb: c('weight lbs', 'weight lb'), r: c('reps'), t: c('duration seconds') };
  const order = dateOrder(body.map(r => r[I.s])), map = new Map(); let bad = 0, empty = 0;
  for (const r of body) {
    const start = parseDate(r[I.s], order), name = (r[I.x] || '').trim(); if (!start || !name) { bad++; continue; }
    const id = 'hv' + +start + '-' + key(r[I.n]).replace(/ /g, '-').slice(0, 30); let w = map.get(id);
    if (!w) { const end = parseDate(r[I.e], order); map.set(id, w = { id, name: (r[I.n] || 'Allenamento').trim().slice(0, 80), start: +start, end: end && end >= start ? +end : +start, note: (r[I.d] || '').trim().slice(0, 500), ex: [] }); }
    let x = w.ex.at(-1); const idx = csvNum(r[I.i]);
    if (!x || x.name !== name || (idx != null && idx <= x.i)) w.ex.push(x = { name, note: (r[I.xn] || '').trim().slice(0, 500), sets: [] });
    x.i = idx ?? x.i;
    const kg = I.kg >= 0 ? csvNum(r[I.kg]) : I.lb >= 0 && csvNum(r[I.lb]) != null ? csvNum(r[I.lb]) * LB : null, reps = csvNum(r[I.r]), sec = csvNum(r[I.t]);
    if (!reps && !sec) { empty++; continue; }
    const k = { warmup: 'w', dropset: 'd', failure: 'f' }[key(r[I.k]).replace(/ /g, '')];
    x.sets.push({ kg: kg == null ? null : r2(kg), reps: reps ? Math.round(reps) : null, sec: sec ? Math.round(sec) : null, ...(k && { k }) });
  }
  const workouts = [...map.values()].map(w => ({ ...w, ex: w.ex.filter(x => x.sets.length).map(({ i, ...x }) => x) })).filter(w => w.ex.length).sort((a, b) => a.start - b.start);
  return { type: 'hevy', workouts, bad, empty };
}
const MEAL = [['breakfast', 'colazione'], ['lunch', 'pranzo'], ['dinner', 'cena']];
function nutrition(body, I) {
  const order = dateOrder(body.map(r => r[I.date])), days = {}, seen = {}; let bad = 0;
  for (const r of body) {
    const d = parseDate(r[I.date], order), k = csvNum(r[I.kcal]); if (!d || k == null) { bad++; continue; }
    const v = i => i < 0 ? 0 : csvNum(r[i]) ?? 0, p = v(I.p), c = v(I.c), f = v(I.f); if (!k && !p && !c && !f) continue;
    const day = dstr(d), name = (r[I.meal] || '').trim(), mk = key(name), m = MEAL.findIndex(l => l.some(x => mk.startsWith(x))), base = `mfp-${day}-${mk.replace(/ /g, '-')}`;
    const n = seen[base] = (seen[base] || 0) + 1, food = I.food >= 0 ? (r[I.food] || '').trim() : '';
    (days[day] ??= []).push({ id: `${base}-${n}`, meal: m < 0 ? 3 : m, n: (food || `${name || 'Pasto'} da MyFitnessPal`).slice(0, 90), g: 100, k, p, c, f, q: 1 });
  }
  return { type: 'mfp', days, bad };
}
function weights(body, date, w, head) {
  const order = dateOrder(body.map(r => r[date])), by = {}; let bad = 0;
  for (const r of body) { const d = parseDate(r[date], order), v = csvNum(r[w]); if (v == null && !String(r[w] ?? '').trim()) continue; if (!d || !v) { bad++; continue; } by[dstr(d)] = v; }
  return { type: 'weights', weights: Object.keys(by).sort().map(d => ({ d, v: by[d] })), unit: /\blbs?\b/.test(head) ? 'lb' : /\bkg\b/.test(head) ? 'kg' : null, bad };
}
export const toKg = (v, unit) => Math.round((unit === 'lb' ? v * LB : v) * 10) / 10;

// Corrispondenza solo esatta (nome italiano, inglese o esercizio personale): il resto lo decide l'utente in anteprima
export function matchExercise(name, list) { const k = key(name); return list.find(e => key(e.n) === k || e.en?.some(x => key(x) === k))?.id ?? null; }
export function guessExercise(name, sets) {
  const f = fold(name), g = [['Addome', /crunch|plank|sit ?up|\bab\b|abs|core|leg raise|knee raise|addom/], ['Gambe', /squat|leg|lunge|calf|glute|hip|deadlift|hamstring|quad|affond|gamb|step up/], ['Spalle', /shoulder|overhead press|lateral raise|front raise|rear delt|shrug|upright|spall|alzate/], ['Braccia', /curl|tricep|bicep|skull|forearm|wrist/], ['Petto', /bench|chest|fly|push ?up|dip|pec|panca|petto/], ['Schiena', /row|pull|lat\b|chin|back|remat|traz|schien/]].find(([, r]) => r.test(f))?.[0] || 'Cardio e altro';
  const a = [['Bilanciere EZ', /ez bar/], ['Bilanciere', /barbell|bilanciere/], ['Manubri', /dumbbell|manubri/], ['Multipower', /smith|multipower/], ['Cavi', /cable|cav[oi]\b/], ['Kettlebell', /kettlebell/], ['Macchina', /machine|macchina/], ['Elastici', /band\b|elastic/], ['Corpo libero', /bodyweight|corpo libero/]].find(([, r]) => r.test(f))?.[0] || 'Altro';
  return { n: name.slice(0, 60), g, a, t: sets.some(s => s.kg) && sets.some(s => s.reps) ? 'kg' : sets.some(s => s.reps) ? 'bw' : 'sec' };
}

// ZIP: MyFitnessPal può consegnare un archivio. Restituisce i testi dei CSV contenuti
export async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), out = []; let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw Error('zip');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    if (v.getUint32(p, true) !== 0x02014b50) throw Error('zip');
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), raw = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!/\.(csv|tsv)$/i.test(name) || /__MACOSX/.test(name)) continue; if (raw > 6e7) throw Error('troppo grande');
    const s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = u.subarray(s, s + size);
    out.push({ name, text: method === 0 ? new TextDecoder().decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() });
  }
  return out;
}
