// Riepilogo per il widget: funzioni pure, senza interfaccia (vedi test/sync.test.mjs)
import * as L from './lib.js';
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const newKey = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const readId = async key => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
// Accetta solo un indirizzo workers.dev; restituisce l'origine pulita oppure null
export const cleanUrl = s => { let t = String(s ?? '').trim().toLowerCase(); if (t && !/^[a-z]+:\/\//.test(t)) t = 'https://' + t; try { const u = new URL(t); return u.protocol === 'https:' && !u.port && !u.username && /^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(u.hostname) ? u.origin : null; } catch { return null; } };
const r0 = o => o && { k: Math.round(o.k), p: Math.round(o.p), c: Math.round(o.c), f: Math.round(o.f) };
const setsTxt = (type, sets) => { const w = L.work(sets), l = w.length ? w : sets, r = l[0]?.reps; return l.length + (r ? ` × ${r}${type === 'sec' ? ' s' : ''}` : ' serie'); };
// Mai nome, peso, alimenti o storico: solo oggi, i giorni allenati questa settimana, l'ultimo allenamento e la prossima scheda
export function summary(S, { day, target, next, exOf }) {
  const mon = L.monday(day), last = S.workouts.at(-1), of = w => L.dstr(new Date(w.start));
  return {
    v: 1, day, accent: S.accent, ...r0(L.sumFood(S.log[day] || [])), t: target ? r0(target) : null,
    week: [...new Set(S.workouts.map(of).filter(d => d >= mon && d <= day))].sort(),
    last: last ? { name: String(last.name).slice(0, 40), day: of(last), min: Math.max(0, Math.round((last.end - last.start) / 60000)), sets: L.setCount(last) } : null,
    next: next ? { name: String(next.name).slice(0, 40), ex: next.ex.slice(0, 14).map(x => { const e = exOf(x.id); return [String(e.n).slice(0, 48), setsTxt(e.t, x.sets)]; }) } : null,
  };
}
