import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { t, setLang, FR } from '../iqama/i18n.js';
import { batchStatus, inLaundry, upgrade, rotation, changeover, STATUSES, MOVE_TYPES, ISSUE_STATUS, FAULT_KINDS, DEFAULT_ITEMS, snapshot, diff, mergeRemote, allowedChange, emptyState, clean, findRoom, roomRange, countRooms, stock, movementTotals, parseRooms, toCsv, isValidState } from '../iqama/core.js';

const move = (id, type, qty, date, ts = 0, item = 'pillow') => ({ id, item, type, qty, date, ts });

test('الأرقام المشرقية ونطاق الغرف', () => {
  assert.equal(clean('  b٨٢٠ '), 'b820');
  assert.deepEqual(roomRange('b', '801', '803'), ['b801', 'b802', 'b803']);
  assert.deepEqual(roomRange('', '001', ''), ['001']);
  assert.equal(roomRange('', '10', '5'), null);
  assert.equal(roomRange('', '1', '900'), null);
});

test('الغرفة مميزة بالقاعدة والبلوك والرقم', () => {
  const rooms = [{ id: 'x', base: 'b1', block: 'Block E', num: 'b820' }];
  assert.ok(findRoom(rooms, 'b1', 'block e', 'B820'));
  assert.ok(!findRoom(rooms, 'b2', 'Block E', 'b820'));
  assert.ok(!findRoom(rooms, 'b1', 'Block E', 'b820', 'x'));
});

test('عدّ الغرف: الفارغة تشمل الصيانة وغير الصالحة', () => {
  const c = countRooms(['occupied', 'ready', 'needs', 'repair', 'unusable'].map((status) => ({ status })));
  assert.deepEqual([c.total, c.occupied, c.empty, c.needs], [5, 1, 4, 1]);
});

test('رصيد المخزن: جرد ثم دخول وخروج حسب التاريخ', () => {
  const moves = [move('c', 'out', 3, '2027-01-03'), move('a', 'count', 10, '2027-01-01'), move('b', 'in', 5, '2027-01-02')];
  assert.equal(stock(moves).balance.pillow, 12);
  assert.equal(stock(moves).after.b, 15);
  assert.equal(stock(moves).negatives, 0);
  // خروج بتاريخ سابق لأي دخول مرفوض
  assert.ok(!allowedChange(moves, [...moves, move('d', 'out', 1, '2026-12-31')]));
  // رصيد سالب قديم (جهازان دون إنترنت) لا يمنع تسجيل الدخول بعده
  const bad = [move('x', 'out', 1, '2027-01-01')];
  assert.ok(allowedChange(bad, [...bad, move('y', 'in', 5, '2027-01-02')]));
  assert.deepEqual(movementTotals(moves, '2027-01-02', '2027-01-02').pillow, { in: 5, out: 0 });
});

test('المغسلة: دفعات من المخزن ومن الغرف، مع التالف والاستلام الجزئي', () => {
  const send = (id, source, qty) => ({ id, kind: 'send', source, base: '', rooms: '', note: '', date: '2027-01-01', lines: [{ item: 'pillow', qty }] });
  const washes = [send('s', 'store', 10), send('r', 'rooms', 4),
    { id: 'g', kind: 'receive', batch: 's', to: 'store', date: '2027-01-02', lines: [{ item: 'pillow', back: 6, bad: 1 }] }];
  assert.deepEqual(batchStatus(washes[0], washes).lines[0], { item: 'pillow', sent: 10, back: 6, bad: 1, left: 3 });
  assert.deepEqual(inLaundry(washes), { store: { pillow: 3 }, rooms: { pillow: 4 } });
  assert.ok(isValidState({ ...emptyState(), washes }));
  assert.ok(!isValidState({ ...emptyState(), washes: [{ id: 'x', kind: 'send', lines: [] }] }));
  // المخزن: الإرسال ينقص والرجوع يزيد
  const moves = [move('a', 'count', 20, '2027-01-01'), move('b', 'wash', 10, '2027-01-01', 1), move('c', 'back', 6, '2027-01-02')];
  assert.equal(stock(moves).balance.pillow, 16);
  assert.deepEqual(movementTotals(moves), {});
  const old = emptyState(); delete old.washes;
  assert.deepEqual(upgrade(old).washes, []);
});

test('اللصق من إكسل', () => {
  const { bases } = emptyState();
  const ok = parseRooms('القاعدة\tالبلوك\tرقم الغرفة\nbase 1\tBlock E\tb820\tشركة\t\tأحمد\nBase 2;Block A;101', bases);
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.rows.map((r) => [r.base, r.num, r.status]), [['b1', 'b820', 'occupied'], ['b2', '101', 'ready']]);
  assert.deepEqual(parseRooms('Base 9,A,1\nBase 1,A,1,,خطأ', bases).errors, [[1, 'base', 'Base 9'], [2, 'status', 'خطأ']]);
  assert.equal(parseRooms('Base 1,A,1,,Occupée', bases, { occupied: 'Occupée' }).rows[0].status, 'occupied');
});

test('التصدير يعطّل المعادلات', () => {
  assert.equal(toCsv([['=1+1', 'a;b', 'x"y']]), '\ufeff\'=1+1;"a;b";"x""y"');
});

test('التحقق من النسخة الاحتياطية', () => {
  assert.ok(isValidState(emptyState()));
  assert.ok(!isValidState({ ...emptyState(), rooms: [{ status: 'x' }] }));
  assert.ok(!isValidState(null));
});

test('المزامنة ترفع المتغيّر والمحذوف فقط', () => {
  const db = emptyState();
  const shadow = snapshot(db);
  assert.deepEqual(diff(shadow, db), { sets: [], dels: [] });
  db.bases.pop();
  db.items[0].min = 3;
  const { sets, dels } = diff(shadow, db);
  assert.deepEqual(sets.map(([c, id]) => [c, id]), [['items', 'pillow']]);
  assert.deepEqual(dels, [['bases', 'b2']]);
});

test('دمج القادم من السحابة في مكانه', () => {
  const a = { id: 'a', n: 1 };
  const list = [a, { id: 'b', n: 2 }];
  assert.ok(mergeRemote(list, [{ id: 'a', n: 5 }, { id: 'c', n: 3 }]));
  assert.equal(list[0], a);
  assert.deepEqual(list, [{ id: 'a', n: 5 }, { id: 'c', n: 3 }]);
  assert.ok(!mergeRemote(list, [{ n: 5, id: 'a' }, { id: 'c', n: 3 }]));
});

test('كل نص في الواجهة له ترجمة فرنسية', () => {
  const src = ['app.js', 'sync.js'].map((f) => readFileSync(new URL(`../iqama/${f}`, import.meta.url), 'utf8')).join('\n');
  // النصوص المباشرة t('…') والنصوص الثابتة في الصفحة والثوابت
  const plain = [...src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'\)/g)].map((m) => m[1].replaceAll('\\n', '\n').replaceAll('\\t', '\t'));
  const html = [...readFileSync(new URL('../iqama/index.html', import.meta.url), 'utf8').matchAll(/data-(?:i|label)="([^"]+)"/g)].map((m) => m[1]);
  const constants = [...Object.values(STATUSES), ...Object.values(MOVE_TYPES), ...Object.values(ISSUE_STATUS), ...FAULT_KINDS, ...DEFAULT_ITEMS.map(([, n]) => n)];
  const missing = [...plain, ...html, ...constants].filter((k) => /[\u0600-\u06FF]/.test(k) && !FR[k]);
  assert.deepEqual(missing, []);
  setLang('fr');
  const n = 3;
  assert.equal(t`${n} غرفة`, '3 chambre(s)');
  setLang('ar');
  assert.equal(t`${n} غرفة`, '3 غرفة');
});

test('نظام 4 أسابيع: الفوج الحاضر وموعد التبديل', () => {
  const anchor = '2027-01-01';
  assert.deepEqual(rotation(anchor, '2027-01-01'), { team: 0, changeDay: true, since: '2027-01-01', next: '2027-01-29', daysLeft: 28 });
  assert.equal(rotation(anchor, '2027-01-28').team, 0);
  assert.equal(rotation(anchor, '2027-01-29').team, 1);
  assert.equal(rotation(anchor, '2027-02-26').team, 0);
  // تاريخ مرجعي في المستقبل
  assert.equal(rotation(anchor, '2026-12-31').team, 1);
  assert.equal(rotation('', '2027-01-01'), null);
  assert.deepEqual(changeover(anchor, '2027-01-27'), { date: '2027-01-29', daysLeft: 2, leaving: 0, arriving: 1 });
  assert.deepEqual(changeover(anchor, '2027-01-29'), { date: '2027-01-29', daysLeft: 0, leaving: 0, arriving: 1 });
});
