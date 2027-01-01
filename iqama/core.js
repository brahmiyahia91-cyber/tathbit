// منطق التطبيق الصِّرف (بلا واجهة) حتى يسهل اختباره
export const STATUSES = {
  occupied: 'مشغولة',
  ready: 'فارغة جاهزة',
  needs: 'تحتاج صيانة',
  repair: 'قيد الصيانة',
  unusable: 'غير صالحة',
};
export const EMPTY_STATUSES = ['ready', 'needs', 'repair', 'unusable'];
export const MOVE_TYPES = { in: 'دخول', out: 'خروج', count: 'جرد' };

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
  items: DEFAULT_ITEMS.map(([id, name]) => ({ id, name, min: 0 })),
  moves: [],
  log: [],
});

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

export function countRooms(rooms) {
  const out = { total: rooms.length, empty: 0 };
  for (const key of Object.keys(STATUSES)) out[key] = 0;
  for (const r of rooms) out[r.status]++;
  out.empty = out.total - out.occupied;
  return out;
}

// ---------- المخزن ----------
export const sortMoves = (moves) => [...moves].sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);

// الرصيد الحالي لكل صنف، و ok = لم ينزل الرصيد تحت الصفر في أي وقت
export function stock(moves) {
  const balance = {};
  const after = {}; // الرصيد بعد كل حركة
  let ok = true;
  for (const m of sortMoves(moves)) {
    const now = balance[m.item] ?? 0;
    balance[m.item] = m.type === 'count' ? m.qty : m.type === 'in' ? now + m.qty : now - m.qty;
    after[m.id] = balance[m.item];
    if (balance[m.item] < 0) ok = false;
  }
  return { balance, after, ok };
}

// مجموع الداخل والخارج لكل صنف بين تاريخين (الحدود داخلة)
export function movementTotals(moves, from, to) {
  const out = {};
  for (const m of moves) {
    if (m.type === 'count' || (from && m.date < from) || (to && m.date > to)) continue;
    out[m.item] ??= { in: 0, out: 0 };
    out[m.item][m.type] += m.qty;
  }
  return out;
}

// ---------- الاستيراد من إكسل ----------
// الأعمدة: القاعدة، البلوك، رقم الغرفة، الشركة، الحالة، المقيم
export function parseRooms(textIn, bases) {
  const rows = [];
  const errors = [];
  textIn.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const [base = '', block = '', num = '', company = '', status = '', occupant = ''] = line.split(sep).map(clean);
    if (i === 0 && (base === 'القاعدة' || sameText(base, 'base'))) return;
    const found = bases.find((b) => sameText(b.name, base));
    const key = status ? Object.keys(STATUSES).find((k) => STATUSES[k] === status) : occupant ? 'occupied' : 'ready';
    if (!found) errors.push(`السطر ${i + 1}: القاعدة «${base}» غير معروفة`);
    else if (!block || !num) errors.push(`السطر ${i + 1}: البلوك أو رقم الغرفة ناقص`);
    else if (!key) errors.push(`السطر ${i + 1}: الحالة «${status}» غير معروفة`);
    else rows.push({ base: found.id, block, num, company, status: key, occupant, given: Boolean(status || occupant) });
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
  const list = (x, test) => Array.isArray(x) && x.every((e) => e && typeof e === 'object' && test(e));
  const str = (...v) => v.every((x) => typeof x === 'string');
  const qty = (n) => Number.isInteger(n) && n >= 0;
  return !!s && s.v === 1
    && list(s.bases, (b) => str(b.id, b.name))
    && list(s.companies, (c) => str(c.id, c.name))
    && list(s.rooms, (r) => str(r.id, r.base, r.block, r.num, r.company, r.occupant, r.note) && Object.hasOwn(STATUSES, r.status))
    && list(s.items, (i) => str(i.id, i.name) && qty(i.min))
    && list(s.requests, (q) => str(q.id, q.room, q.label, q.date, q.other) && list(q.lines, (l) => str(l.item) && qty(l.qty)))
    && list(s.moves, (m) => str(m.id, m.item, m.date) && Object.hasOwn(MOVE_TYPES, m.type) && qty(m.qty))
    && list(s.log, (l) => str(l.room, l.date, l.text));
}
