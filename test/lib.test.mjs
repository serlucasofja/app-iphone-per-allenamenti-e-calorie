import test from 'node:test'; import assert from 'node:assert/strict';
import * as L from '../lib.js'; import { FOODS, EXERCISES, TEMPLATES } from '../data.js';
test('numeri con virgola', () => { assert.equal(L.num('62,5'), 62.5); assert.equal(L.num(' 8 '), 8); assert.equal(L.num(''), null); assert.equal(L.num('-3'), null); assert.equal(L.num('1e5'), null); assert.equal(L.num('.'), null); });
test('date locali, anche a cavallo dell’ora legale', () => { assert.equal(L.addDays('2026-03-28', 2), '2026-03-30'); assert.equal(L.addDays('2026-12-31', 1), '2027-01-01'); assert.equal(L.monday('2026-12-27'), '2026-12-21'); assert.equal(L.monday('2026-12-28'), '2026-12-28'); });
const m = { sex: 'm', born: 1996, height: 180, activity: 1.55, goal: 'keep' };
test('fabbisogno Mifflin-St Jeor', () => { const t = L.targets(m, 80, 2026); assert.equal(t.bmr, 1780); assert.equal(t.k, 2760); assert.ok(Math.abs(t.p * 4 + t.c * 4 + t.f * 9 - t.k) < 10); });
test('limiti del deficit', () => {
  const f = { sex: 'f', born: 1990, height: 155, activity: 1.2, goal: 'cut' }, t = L.targets(f, 48, 2026); assert.ok(t.k >= 1200 || t.k >= t.tdee - 5); assert.ok(t.note);
  const y = L.targets({ ...m, born: 2010, goal: 'cut' }, 70, 2026); assert.ok(Math.abs(y.k - y.tdee) <= 5); assert.ok(y.note);
});
test('obiettivo manuale e dati mancanti', () => { assert.equal(L.targets({ manual: { k: 2000, p: 1, c: 1, f: 1 } }, null).k, 2000); assert.equal(L.targets(null, 80), null); });
test('massimale stimato', () => { assert.equal(L.e1rm(100, 1), 100); assert.equal(L.e1rm(90, 10), 120); assert.equal(L.e1rm(0, 10), 0); });
test('record solo rispetto a uno storico', () => {
  const w = (id, kg, reps) => ({ ex: [{ id, sets: [{ kg, reps }] }] }), t = () => 'kg';
  assert.equal(L.records([], w('a', 50, 5), t).length, 0); assert.equal(L.records([w('a', 50, 5)], w('a', 55, 5), t).length, 1); assert.equal(L.records([w('a', 50, 5)], w('a', 50, 5), t).length, 0);
});
test('volume e somma pasti', () => { assert.equal(L.volume({ ex: [{ sets: [{ kg: 50, reps: 10 }, { kg: null, reps: 8 }] }] }), 500); assert.equal(L.sumFood([{ k: 350, p: 10, c: 70, f: 1, g: 80 }]).k, 280); });
test('Open Food Facts', () => {
  const a = L.fromOFF({ product_name: 'Biscotti', brands: 'Marca,Altra', nutriments: { 'energy-kcal_100g': 480, proteins_100g: '7.26', carbohydrates_100g: 60, fat_100g: 20 }, serving_quantity: '25' }, '800');
  assert.ok(a.ok); assert.equal(a.food.n, 'Biscotti · Marca'); assert.equal(a.food.p, 7.3); assert.equal(a.food.s, 25);
  assert.equal(L.fromOFF({ product_name: 'X', nutriments: { energy_100g: 418.4 } }).food.k, 100); assert.equal(L.fromOFF({ product_name: 'X' }).ok, false);
});
test('archivio alimenti coerente (4/4/9)', () => {
  for (const x of FOODS) { const est = x.p * 4 + x.c * 4 + x.f * 9; if (/Birra|Vino|Spritz/.test(x.n)) continue; assert.ok(Math.abs(est - x.k) <= Math.max(14, x.k * 0.12), `${x.n}: ${x.k} contro ${est.toFixed(0)}`); }
  assert.equal(new Set(FOODS.map(f => f.n)).size, FOODS.length);
});
test('schede ed esercizi', () => { const ids = new Set(EXERCISES.map(e => e.id)); assert.equal(ids.size, EXERCISES.length); for (const t of TEMPLATES) for (const x of t.ex) assert.ok(ids.has(x[0]), x[0]); });
