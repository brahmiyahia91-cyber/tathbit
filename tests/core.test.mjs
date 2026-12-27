import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RIWAYAT, easternParts, splitFirst, unitsFor, buildPlan, reviewed, isValidItem } from '../core.js';

const text = (r) => JSON.parse(readFileSync(new URL(`../data/${r}.json`, import.meta.url)));

test('عدد السور والآيات', () => {
  for (const [r, total] of [['hafs', 6236], ['warsh', 6214]]) {
    const d = text(r);
    assert.equal(d.length, 114);
    assert.equal(d.reduce((n, s) => n + s.ayat.length, 0), total);
  }
});

test('كل آية مغطاة مرة واحدة، ولا ملف صوتي مكرر', () => {
  for (const r of Object.keys(RIWAYAT)) {
    const files = new Set();
    let count = 0;
    text(r).forEach((s, i) => {
      const units = unitsFor(r, i + 1, 1, s.ayat.length);
      assert.deepEqual(units.flatMap((u) => u.ayas), s.ayat.map((_, j) => j + 1));
      for (const f of units.flatMap((u) => u.files)) { assert.ok(!files.has(f), f); files.add(f); count++; }
    });
    // ورش: ملف الملك الجامع لآيتين (-1) وآية الشعراء المقسومة (+1)
    assert.equal(count, r === 'hafs' ? 6236 : 6214);
  }
});

test('استثناءات ترقيم ورش', () => {
  assert.deepEqual(unitsFor('warsh', 67, 10, 11), [{ ayas: [9, 10], files: ['067009'] }, { ayas: [11], files: ['067010'] }]);
  assert.deepEqual(unitsFor('warsh', 67, 31, 31)[0].files, ['067030']);
  assert.deepEqual(unitsFor('warsh', 26, 209, 211).map((u) => u.files), [['026209'], ['026210', '026211'], ['026212']]);
  assert.deepEqual(unitsFor('warsh', 26, 226, 226)[0].files, ['026227']);
});

test('خطة التكرار', () => {
  const seq = (o, n = 3) => buildPlan(n, o).map((s) => s.unit).join('');
  assert.equal(seq({ each: 2, rounds: 1, cumulative: false }), '001122' + '012');
  assert.equal(seq({ each: 1, rounds: 2, cumulative: false }), '012' + '012012');
  assert.equal(seq({ each: 1, rounds: 1, cumulative: true }), '0101' + '2012');
  assert.equal(seq({ each: 1, rounds: 2, cumulative: true }), '01012012012');
  assert.equal(seq({ each: 2, rounds: 3, cumulative: true }, 1), '00000');
});

test('المراجعة المتباعدة', () => {
  const item = { riwaya: 'warsh', surah: 1, from: 1, to: 7, step: 0, due: '2026-12-31' };
  assert.ok(isValidItem(item));
  assert.equal(reviewed(item, true, '2026-12-31').due, '2027-01-03');
  assert.equal(reviewed({ ...item, step: 4 }, false, '2026-12-31').due, '2027-01-01');
  assert.ok(!isValidItem({ ...item, riwaya: 'toString' }));
});

test('ربط ورش بملفات مرقمة بعدّ حفص', () => {
  const map = JSON.parse(readFileSync(new URL('../data/warsh-kufi.json', import.meta.url)));
  const hafs = text('hafs');
  text('warsh').forEach((s, i) => {
    const units = unitsFor('warsh', i + 1, 1, s.ayat.length, map[i]);
    assert.deepEqual(units.flatMap((u) => u.ayas), s.ayat.map((_, j) => j + 1));
    // كل ملفات حفص للسورة مرة واحدة بالترتيب، إلا بسملة الفاتحة
    const expected = hafs[i].ayat.map((_, j) => String(i + 1).padStart(3, '0') + String(j + 1).padStart(3, '0'));
    assert.deepEqual(units.flatMap((u) => u.files), expected.slice(i === 0 ? 1 : 0));
  });
  assert.deepEqual(unitsFor('warsh', 1, 7, 7, map[0]), [{ ayas: [6, 7], files: ['001007'] }]);
});

test('أول كلمة ظاهرة دائماً في كل آية', () => {
  for (const r of ['hafs', 'warsh']) {
    text(r).forEach((s, i) => s.ayat.forEach((a, j) => {
      const [head, tail] = splitFirst(a);
      assert.match(head, /[\u0621-\u064a\u0671]/, `${r} ${i + 1}:${j + 1}`);
      assert.equal(`${head} ${tail}`.replace(/[\s\u200f]+/g, ''), a.replace(/[\s\u200f]+/g, ''));
    }));
  }
});

test('كل آية منتهية برقمها الصحيح', () => {
  for (const r of ['hafs', 'warsh']) {
    text(r).forEach((s, i) => s.ayat.forEach((a, j) => {
      const digits = a.trim().match(/[\u0660-\u0669]+$/)[0];
      assert.equal(Number([...digits].map((d) => d.charCodeAt(0) - 0x660).join('')), j + 1, `${r} ${i + 1}:${j + 1}`);
    }));
  }
});

test('النقط المشرقي لا يغيّر من نص ورش شيئاً', () => {
  text('warsh').forEach((s, i) => s.ayat.forEach((a, j) => {
    const parts = easternParts(a, '\u200D');
    assert.equal(easternParts(a).map((p) => p.t).join(''), parts.map((p) => p.t).join('').replace(/\u200D/g, ''));
    const joined = parts.map((p) => p.t).join('').replace(/\u200D/g, '');
    // علامة الوقف وحدها قد تنتقل بعد حركة الحرف
    const bare = (t) => t.replace(/\u06D6/g, '');
    assert.equal(bare(joined), bare(a), `${i + 1}:${j + 1}`);
    assert.equal(joined.split('\u06D6').length, a.split('\u06D6').length, `${i + 1}:${j + 1}`);
    for (const p of parts) if (p.kind === 'fq') assert.doesNotMatch(p.t, /[\u06D6\u06DF\u06EC]/);
  }));
});
