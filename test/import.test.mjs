import test from 'node:test'; import assert from 'node:assert/strict';
import * as I from '../import.js'; import { EXERCISES } from '../data.js'; import * as L from '../lib.js';
const H = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"\n';
const row = (ex, i, k, kg, r, s = '', at = '28 Mar 2025, 17:29') => `"Push, A","${at}","28 Mar 2025, 18:35","","${ex}",,"nota ""x""\nriga 2",${i},"${k}",${kg},${r},,${s},8\n`;
test('Hevy: serie, tipi, note e virgolette', () => {
  const r = I.readFile('\uFEFF' + H + row('Bench Press (Barbell)', 0, 'warmup', 40, 10) + row('Bench Press (Barbell)', 1, 'normal', 82.5, 6) + row('Plank', 0, 'normal', '', '', 60) + row('Plank', 1, 'normal', '', ''));
  assert.equal(r.type, 'hevy'); assert.equal(r.workouts.length, 1); assert.equal(r.empty, 1); const w = r.workouts[0];
  assert.equal(w.name, 'Push, A'); assert.equal(w.end - w.start, 66 * 6e4); assert.equal(w.ex.length, 2); assert.equal(w.ex[0].sets[0].k, 'w'); assert.equal(w.ex[0].note, 'nota "x"\nriga 2'); assert.equal(w.ex[1].sets[0].sec, 60);
});
test('Hevy: libbre e righe non leggibili contate', () => { const r = I.readFile(H.replace('weight_kg', 'weight_lbs') + row('Squat (Barbell)', 0, 'normal', 225, 5) + row('Squat (Barbell)', 1, 'normal', 225, 5, '', 'boh')); assert.equal(r.workouts[0].ex[0].sets[0].kg, 102.06); assert.equal(r.bad, 1); });
test('date in più lingue', () => {
  const e = +new Date(2025, 4, 3, 17, 5);
  for (const s of ['3 May 2025, 17:05', '3 mag 2025, 17:05', '3 mai 2025 17:05', 'May 3, 2025, 5:05 PM', '2025-05-03 17:05:00', '2025-05-03T17:05', '03/05/2025 17:05', '3. Mai 2025, 17:05', '3 de mayo de 2025, 17:05']) assert.equal(+I.parseDate(s), e, s);
  assert.equal(I.parseDate('28 juin 2025').getMonth(), 5); assert.equal(I.parseDate('28 juil. 2025').getMonth(), 6); assert.equal(I.parseDate('31/02/2025'), null); assert.equal(I.parseDate('12 xyz 2025'), null);
  assert.equal(I.dateOrder(['03/05/2025', '03/28/2025']), 'mdy'); assert.equal(I.parseDate('03/05/2025', 'mdy').getMonth(), 2);
});
test('MyFitnessPal: totali per pasto', () => {
  const r = I.readFile('Date,Meal,Calories,Fat (g),Saturated Fat,Polyunsaturated Fat,Cholesterol,Carbohydrates (g),Fiber,Sugar,Protein (g),Note\n2025-01-02,Breakfast,420.5,12,3,1,0,55,4,10,21,\n2025-01-02,Snacks,"1,020",10,3,1,0,30,4,10,5,\n2025-01-03,Cena,0,0,0,0,0,0,0,0,0,\n');
  assert.equal(r.type, 'mfp'); assert.deepEqual(Object.keys(r.days), ['2025-01-02']); const [a, b] = r.days['2025-01-02']; assert.deepEqual([a.meal, a.k, a.p, a.c, a.f], [0, 420.5, 21, 55, 12]); assert.deepEqual([b.meal, b.k], [3, 1020]); assert.equal(L.sumFood([a]).k, 420.5);
});
test('peso da MyFitnessPal e Hevy', () => { const a = I.readFile('Date,Weight\n2025-01-02,176.4\n2025-01-03,\n'); assert.equal(a.unit, null); assert.equal(a.weights.length, 1); assert.equal(I.toKg(176.4, 'lb'), 80); assert.equal(I.readFile('date,weight_kg,fat_percent\n"2 Jan 2025, 08:00",80,15\n').unit, 'kg'); });
test('file estraneo o vuoto', () => { assert.equal(I.readFile('a,b\n1,2').type, null); assert.equal(I.readFile('').type, null); assert.equal(I.readFile('Date,Exercise,Type,Weight\n2025-01-01,x,y,3').type, null); });
test('corrispondenza esercizi', () => { assert.equal(I.matchExercise('Bench Press (Barbell)', EXERCISES), 'panca'); assert.equal(I.matchExercise('belt squat (machine)', EXERCISES), 'belt-squat'); assert.equal(I.matchExercise('Zercher Squat', EXERCISES), null); assert.deepEqual(I.guessExercise('Zercher Squat (Barbell)', [{ kg: 50, reps: 5 }]), { n: 'Zercher Squat (Barbell)', g: 'Gambe', a: 'Bilanciere', t: 'kg' }); const all = EXERCISES.flatMap(e => e.en); assert.equal(new Set(all).size, all.length); });
test('riscaldamento escluso, dischi', () => { const s = [{ kg: 100, reps: 5, k: 'w' }, { kg: 50, reps: 1 }]; assert.equal(L.best('kg', s), 50); assert.equal(L.volume({ ex: [{ sets: s }] }), 50); assert.equal(L.prevSet(s, [{}], 0).kg, 50); assert.deepEqual(L.plates(102.5), { out: [25, 15, 1.25], rest: 0 }); assert.equal(L.plates(10), null); assert.equal(L.plates(101).rest, 1); });
