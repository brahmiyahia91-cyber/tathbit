// منطق التطبيق الصِّرف (بلا واجهة) حتى يسهل اختباره
export const STATUSES = {
  occupied: 'مشغولة',
  ready: 'فارغة جاهزة',
  needs: 'تحتاج صيانة',
  repair: 'قيد الصيانة',
  unusable: 'غير صالحة',
};
export const EMPTY_STATUSES = ['ready', 'needs', 'repair', 'unusable'];
export const MOVE_TYPES = { in: 'دخول', out: 'خروج', count: 'جرد', wash: 'إلى المغسلة', back: 'من المغسلة' };
export const FAULT_KINDS = ['كهرباء', 'سباكة وماء', 'مكيف / تدفئة', 'باب / قفل / نافذة', 'أثاث', 'نظافة / حشرات', 'أخرى'];
export const ISSUE_STATUS = { open: 'جديد', progress: 'قيد الإصلاح', done: 'تم الإصلاح' };
export const COLLECTIONS = ['bases', 'companies', 'rooms', 'requests', 'issues', 'items', 'moves', 'washes'];

export const DEFAULT_ITEMS = [
  ['pillow', 'وسادة'], ['mattress', 'مطرح'], ['sheet', 'غطاء مطرح'], ['duvet', 'كوات'],
  ['pillowcase', 'غطاء وسادة'], ['towel-l', 'منشفة كبيرة'], ['towel-s', 'منشفة صغيرة'], ['bed', 'سرير'],
];

export const emptyState = () => ({
  v: 1,
  bases: [{ id: 'b1', name: 'Base 1' }, { id: 'b2', name: 'Base 2' }],
  companies: [],
  rooms: [],
  requests: [],
  issues: [],
  items: DEFAULT_ITEMS.map(([id, name]) => ({ id, name, min: 0 })),
  moves: [],
  washes: [],
});

// بيانات محفوظة قبل إضافة المغسلة
export function upgrade(s) {
  if (s && typeof s === 'object' && s.washes === undefined) s.washes = [];
  return s;
}

// الأرقام المشرقية إلى لاتينية، وحذف الفراغات الزائدة
export const clean = (s) => String(s ?? '')
  .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660)
  .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
  .replace(/\s+/g, ' ')
  .trim();

export const sameText = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();
export const findRoom = (rooms, base, block, num, except) => rooms.find(
  (r) => r.id !== except && r.base === base && sameText(r.block, block) && sameText(r.num, num),
);
export const compareText = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

// «من 801 إلى 840» مع بادئة اختيارية، مع الحفاظ على الأصفار البادئة (001)
export function roomRange(prefix, from, to) {
  const a = clean(from);
  const b = clean(to) || a;
  if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return null;
  const start = Number(a);
  const end = Number(b);
  if (end < start || end - start >= 500) return null;
  const width = a.startsWith('0') ? a.length : 0;
  return Array.from({ length: end - start + 1 }, (_, i) => clean(prefix) + String(start + i).padStart(width, '0'));
}

// ---------- نظام 4 أسابيع ----------
export const ROTATION_DAYS = 28;
const dayNumber = (date) => (/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? Date.parse(date) / 86400000 : NaN);
const isoDay = (n) => new Date(n * 86400000).toISOString().slice(0, 10);

// anchor: يوم وصول الفوج أ (أي يوم وصول سابق أو قادم). team: 0 = أ ، 1 = ب
export function rotation(anchor, today) {
  const start = dayNumber(anchor);
  const now = dayNumber(today);
  if (Number.isNaN(start) || Number.isNaN(now)) return null;
  const period = Math.floor((now - start) / ROTATION_DAYS);
  const since = start + period * ROTATION_DAYS;
  return { team: ((period % 2) + 2) % 2, changeDay: since === now, since: isoDay(since), next: isoDay(since + ROTATION_DAYS), daysLeft: since + ROTATION_DAYS - now };
}

// التبديل المطلوب تحضيره: تبديل اليوم إن كان اليوم يوم تبديل، وإلا القادم
export function changeover(anchor, today) {
  const r = rotation(anchor, today);
  if (!r) return null;
  return r.changeDay
    ? { date: r.since, daysLeft: 0, leaving: 1 - r.team, arriving: r.team }
    : { date: r.next, daysLeft: r.daysLeft, leaving: r.team, arriving: 1 - r.team };
}

export const residents = (room) => [room.occupant || '', room.occupant2 || ''];

export function countRooms(rooms) {
  const out = { total: rooms.length, empty: 0 };
  for (const key of Object.keys(STATUSES)) out[key] = 0;
  for (const r of rooms) out[r.status]++;
  out.empty = out.total - out.occupied;
  return out;
}

// ---------- المخزن ----------
export const sortMoves = (moves) => [...moves].sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);

// الرصيد الحالي لكل صنف، و negatives = عدد المرات التي نزل فيها الرصيد تحت الصفر
// (قد يحدث إذا أخرج جهازان من نفس الصنف دون إنترنت؛ ويُصحَّح بجرد)
export function stock(moves) {
  const balance = {};
  const after = {}; // الرصيد بعد كل حركة
  let negatives = 0;
  for (const m of sortMoves(moves)) {
    const now = balance[m.item] ?? 0;
    const adds = m.type === 'in' || m.type === 'back';
    balance[m.item] = m.type === 'count' ? m.qty : adds ? now + m.qty : now - m.qty;
    after[m.id] = balance[m.item];
    if (balance[m.item] < 0) negatives++;
  }
  return { balance, after, negatives };
}

// التغيير مقبول إذا لم يُنشئ رصيداً سالباً جديداً
export const allowedChange = (before, after) => stock(after).negatives <= stock(before).negatives;

// ---------- المغسلة ----------
// كل دفعة مُرسلة (send) لها استلامات (receive) مستقلة، فلا يمسح جهازٌ استلامَ جهازٍ آخر
export function batchStatus(send, washes) {
  const lines = send.lines.map((l) => ({ item: l.item, sent: l.qty, back: 0, bad: 0 }));
  for (const r of washes) {
    if (r.kind !== 'receive' || r.batch !== send.id) continue;
    for (const got of r.lines) {
      const line = lines.find((l) => l.item === got.item);
      if (line) { line.back += got.back; line.bad += got.bad; }
    }
  }
  for (const l of lines) l.left = Math.max(0, l.sent - l.back - l.bad);
  return { lines, open: lines.some((l) => l.left > 0) };
}

// ما هو في المغسلة الآن، حسب المصدر
export function inLaundry(washes) {
  const out = { store: {}, rooms: {} };
  for (const send of washes) {
    if (send.kind !== 'send') continue;
    for (const l of batchStatus(send, washes).lines) {
      if (l.left) out[send.source][l.item] = (out[send.source][l.item] ?? 0) + l.left;
    }
  }
  return out;
}

// ---------- المزامنة ----------
// نص ثابت للمقارنة مهما كان ترتيب المفاتيح
const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));

export const snapshot = (db) => Object.fromEntries(COLLECTIONS.map((c) => [c, new Map((db[c] ?? []).map((d) => [d.id, stable(d)]))]));

// ما يجب رفعه: المستندات الجديدة أو المتغيرة، والمحذوفة
export function diff(shadow, db) {
  const sets = [];
  const dels = [];
  for (const c of COLLECTIONS) {
    const now = new Set();
    for (const d of db[c]) {
      now.add(d.id);
      if (shadow[c].get(d.id) !== stable(d)) sets.push([c, d.id, d]);
    }
    for (const id of shadow[c].keys()) if (!now.has(id)) dels.push([c, id]);
  }
  return { sets, dels };
}

// يحدّث القائمة في مكانها (تبقى المراجع المفتوحة في الواجهة صالحة) ويخبر إن تغيّر شيء
export function mergeRemote(list, remote) {
  const incoming = new Map(remote.map((d) => [d.id, d]));
  let changed = false;
  for (let i = list.length - 1; i >= 0; i--) {
    const next = incoming.get(list[i].id);
    if (!next) { list.splice(i, 1); changed = true; continue; }
    incoming.delete(next.id);
    if (stable(next) === stable(list[i])) continue;
    for (const key of Object.keys(list[i])) delete list[i][key];
    Object.assign(list[i], next);
    changed = true;
  }
  if (incoming.size) { list.push(...incoming.values()); changed = true; }
  return changed;
}

// مجموع الداخل والخارج لكل صنف بين تاريخين (الحدود داخلة)
export function movementTotals(moves, from, to) {
  const out = {};
  for (const m of moves) {
    // المغسلة تدوير داخلي، فلا تُحسب دخولاً جديداً ولا خروجاً
    if ((m.type !== 'in' && m.type !== 'out') || (from && m.date < from) || (to && m.date > to)) continue;
    out[m.item] ??= { in: 0, out: 0 };
    out[m.item][m.type] += m.qty;
  }
  return out;
}

// ---------- الاستيراد من إكسل ----------
// الأعمدة: القاعدة، البلوك، رقم الغرفة، الشركة، الحالة، مقيم الفوج أ، مقيم الفوج ب
// statusNames: أسماء إضافية للحالات (الفرنسية). الأخطاء: [رقم السطر، النوع، القيمة]
export function parseRooms(textIn, bases, statusNames = {}) {
  const rows = [];
  const errors = [];
  textIn.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const [base = '', block = '', num = '', company = '', status = '', occupant = '', occupant2 = ''] = line.split(sep).map(clean);
    if (i === 0 && (base === 'القاعدة' || (sameText(base, 'base') && !/\d/.test(num)))) return;
    const found = bases.find((b) => sameText(b.name, base));
    const key = status ? Object.keys(STATUSES).find((k) => STATUSES[k] === status || sameText(statusNames[k] ?? '', status)) : occupant || occupant2 ? 'occupied' : 'ready';
    if (!found) errors.push([i + 1, 'base', base]);
    else if (!block || !num) errors.push([i + 1, 'room', '']);
    else if (!key) errors.push([i + 1, 'status', status]);
    else rows.push({ base: found.id, block, num, company, status: key, occupant, occupant2, given: Boolean(status || occupant || occupant2) });
  });
  return { rows, errors };
}

// ---------- التصدير ----------
// علامة BOM والفاصلة المنقوطة ليفتحه إكسل بالعربية مباشرة؛ والخلايا التي تبدأ برمز معادلة تُعطَّل
export const toCsv = (rows) => '\ufeff' + rows.map((row) => row.map((cell) => {
  let s = String(cell ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}).join(';')).join('\r\n');

// التحقق من نسخة احتياطية قبل اعتمادها
export function isValidState(s) {
  // المعرّف يصبح اسم مستند في السحابة، فلا يُقبل فيه إلا حروف وأرقام وشرطات
  const list = (x, test) => Array.isArray(x) && x.every((e) => e && typeof e === 'object' && /^[\w-]{1,64}$/.test(e.id) && test(e));
  const str = (...v) => v.every((x) => typeof x === 'string');
  const optional = (x) => x === undefined || typeof x === 'string';
  const qty = (n) => Number.isInteger(n) && n >= 0;
  return !!s && s.v === 1
    && list(s.bases, (b) => str(b.id, b.name))
    && list(s.companies, (c) => str(c.id, c.name) && optional(c.rotation))
    && s.bases.length > 0
    && list(s.rooms, (r) => str(r.id, r.base, r.block, r.num, r.company, r.occupant, r.note) && Object.hasOwn(STATUSES, r.status) && optional(r.occupant2)
      && Array.isArray(r.history) && r.history.every((l) => str(l?.date, l?.text)))
    && list(s.issues, (f) => str(f.id, f.base, f.room, f.label, f.kind, f.text, f.by, f.date, f.doneDate) && Object.hasOwn(ISSUE_STATUS, f.status))
    && list(s.items, (i) => str(i.id, i.name) && qty(i.min))
    && list(s.requests, (q) => str(q.id, q.base, q.room, q.label, q.date, q.other) && list(q.lines, (l) => str(l.item) && qty(l.qty)))
    && list(s.moves, (m) => str(m.id, m.item, m.date) && Object.hasOwn(MOVE_TYPES, m.type) && qty(m.qty))
    && list(s.washes, (w) => str(w.date) && Array.isArray(w.lines) && (
      (w.kind === 'send' && ['store', 'rooms'].includes(w.source) && str(w.base, w.rooms, w.note) && w.lines.every((l) => str(l?.item) && qty(l.qty)))
      || (w.kind === 'receive' && ['store', 'rooms'].includes(w.to) && str(w.batch) && w.lines.every((l) => str(l?.item) && qty(l.back) && qty(l.bad)))));
}
