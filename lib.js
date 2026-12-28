// Calcoli puri, senza interfaccia (vedi test/lib.test.mjs)
export const dstr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); };
export const monday = s => addDays(s, -((parseD(s).getDay() + 6) % 7));
// Accetta la virgola decimale; restituisce null se vuoto, negativo o non numerico
export const num = v => { const s = String(v ?? '').trim().replace(',', '.'); if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null; return Number(s); };

export const ACTIVITY = { 1.2: 'Sedentario', 1.375: 'Leggero (1–3 allenamenti a settimana)', 1.55: 'Moderato (3–5 allenamenti a settimana)', 1.725: 'Intenso (6–7 allenamenti a settimana)' };
export const GOALS = { cut: 'Perdere grasso', keep: 'Mantenere il peso', bulk: 'Aumentare la massa' };

// Mifflin-St Jeor. Il deficit non scende mai sotto il metabolismo basale né sotto 1200/1500 kcal; nessun deficit sotto i 18 anni.
export function targets(p, kg, year = new Date().getFullYear()) {
  if (p?.manual) return { ...p.manual, manual: true };
  if (!p || !kg || !p.height || !p.born) return null;
  const age = year - p.born, bmr = 10 * kg + 6.25 * p.height - 5 * age + (p.sex === 'm' ? 5 : -161), tdee = bmr * p.activity;
  let k = tdee * ({ cut: 0.85, bulk: 1.08 }[p.goal] || 1), note = '';
  if (p.goal === 'cut') {
    const floor = Math.min(tdee, Math.max(bmr, p.sex === 'm' ? 1500 : 1200));
    if (age < 18) { k = tdee; note = 'Sotto i 18 anni l’app non applica un deficit: per dimagrire parlane con un medico.'; }
    else if (k < floor) { k = floor; note = 'Deficit ridotto per non scendere troppo con le calorie.'; }
  }
  k = Math.round(k / 10) * 10;
  // Sopra BMI 30 le proteine si calcolano sul peso corrispondente a BMI 30
  const ref = Math.min(kg, 30 * (p.height / 100) ** 2);
  const pr = Math.round(ref * (p.goal === 'cut' ? 2 : 1.8)), f = Math.round(k * 0.27 / 9);
  return { k, p: pr, f, c: Math.max(0, Math.round((k - pr * 4 - f * 9) / 4)), bmr: Math.round(bmr), tdee: Math.round(tdee), note };
}
export const portion = (e, g = e.g) => ({ k: e.k * g / 100, p: e.p * g / 100, c: e.c * g / 100, f: e.f * g / 100 });
export const sumFood = list => list.reduce((a, e) => { const x = portion(e); for (const m in a) a[m] += x[m]; return a; }, { k: 0, p: 0, c: 0, f: 0 });

// Massimale stimato (Epley)
export const e1rm = (kg, reps) => !kg || !reps ? 0 : reps === 1 ? kg : kg * (1 + reps / 30);
// Tipo di serie s.k: 'w' riscaldamento (escluso da record e volume), 'd' drop set, 'f' a cedimento, assente = normale
export const work = sets => sets.filter(s => s.k !== 'w');
// La serie dell'ultima volta che corrisponde alla j-esima, contando a parte i riscaldamenti
export const prevSet = (prev, sets, j) => { const w = sets[j].k === 'w', same = s => (s.k === 'w') === w; return prev.filter(same)[sets.slice(0, j).filter(same).length]; };
// Punteggio con cui si confrontano le serie: massimale stimato, oppure ripetizioni/secondi se non c'è carico
export const score = (type, s) => type === 'kg' ? e1rm(s.kg, s.reps) : s.reps || 0;
export const best = (type, sets) => work(sets).reduce((m, s) => Math.max(m, score(type, s)), 0);
export const volume = w => w.ex.reduce((t, x) => t + work(x.sets).reduce((a, s) => a + (s.kg || 0) * (s.reps || 0), 0), 0);
export const setCount = w => w.ex.reduce((t, x) => t + x.sets.length, 0);
export const lastSets = (workouts, id) => { for (let i = workouts.length - 1; i >= 0; i--) { const x = workouts[i].ex.filter(e => e.id === id); if (x.length) return x.flatMap(e => e.sets); } return []; };
export function records(prev, w, typeOf) {
  return [...new Set(w.ex.map(x => x.id))].flatMap(id => {
    const of = ws => ws.flatMap(v => v.ex).filter(x => x.id === id).flatMap(x => x.sets);
    const old = of(prev), t = typeOf(id), v = best(t, of([w]));
    return old.length && v > best(t, old) + 1e-9 ? [{ id, t, v }] : [];
  });
}

// Prodotto Open Food Facts -> alimento per 100 g; null se mancano le calorie
export function fromOFF(p, code) {
  const n = p?.nutriments || {}, v = k => { const x = Number(n[k + '_100g']); return Number.isFinite(x) && x >= 0 ? Math.round(x * 10) / 10 : null; };
  const kj = v('energy-kj') ?? v('energy'), k = v('energy-kcal') ?? (kj != null ? Math.round(kj / 4.184) : null);
  const brand = Array.isArray(p?.brands) ? p.brands[0] : String(p?.brands || '').split(',')[0].trim();
  const name = String(p?.product_name_it || p?.product_name || '').trim(), s = Number(p?.serving_quantity);
  const food = { code: String(code || p?.code || ''), n: [name, brand && !name.toLowerCase().includes(brand.toLowerCase()) ? brand : ''].filter(Boolean).join(' · ').slice(0, 90), k, p: v('proteins') ?? 0, c: v('carbohydrates') ?? 0, f: v('fat') ?? 0, s: s > 0 && s < 1000 ? Math.round(s) : 100 };
  return { food, ok: k != null && !!name };
}

// Dischi per lato dal più grande; rest = carico che non si riesce a comporre
export function plates(total, bar = 20, sizes = [25, 20, 15, 10, 5, 2.5, 1.25]) {
  let side = (total - bar) / 2; if (side < 0) return null; const out = [];
  for (const p of sizes) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return { out, rest: Math.round(side * 200) / 100 };
}
