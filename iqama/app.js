import {
  STATUSES, EMPTY_STATUSES, MOVE_TYPES, emptyState, clean, sameText, findRoom, compareText, roomRange,
  countRooms, sortMoves, stock, movementTotals, parseRooms, toCsv, isValidState,
} from './core.js';

const KEY = 'iqama.data';
const $ = (id) => document.getElementById(id);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
const raw = localStorage.getItem(KEY);
const saved = load(KEY);
let db = isValidState(saved) ? saved : emptyState();
// بيانات تالفة لا تُمحى: تُحفظ نسخة منها قبل البدء من جديد
if (raw && !isValidState(saved)) localStorage.setItem(`${KEY}.broken`, raw);
const prefs = { theme: 'teal', lastBackup: '', ...load('iqama.prefs') };
const ui = { tab: 'home', base: '', block: '', company: '', status: '', q: '', group: 'block', selecting: false, selected: new Set(), reqStatus: 'pending', from: '', to: '', moveItem: '' };

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch {
    toast('تعذّر الحفظ على الجهاز! صدّر نسخة احتياطية الآن');
    return false;
  }
}
const savePrefs = () => { try { localStorage.setItem('iqama.prefs', JSON.stringify(prefs)); } catch { /* التصفح الخاص */ } };

// ---------- أدوات الواجهة ----------
// كل النصوص تُضاف كعقد نصية، فلا يُفسَّر ما يكتبه المستخدم على أنه HTML
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}
const btn = (label, onclick, cls = 'ghost', attrs = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...attrs }, label);
const field = (label, control, cls) => h('label', { class: cls }, label, control);
const input = (attrs) => h('input', { autocomplete: 'off', ...attrs });
function select(options, value, attrs = {}) {
  const el = h('select', attrs, options.map(([v, t]) => h('option', { value: v }, t)));
  el.value = value;
  return el;
}
const panel = (title, ...children) => h('div', { class: 'panel' }, title && h('h2', null, title), children);
const emptyNote = (text, action) => h('div', { class: 'empty' }, h('p', null, text), action);
const table = (head, rows) => h('div', { class: 'scroll' }, h('table', null,
  h('thead', null, h('tr', null, head.map((t) => h('th', null, t)))),
  h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, c)))))));

let toastTimer = 0;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  // داخل النافذة المنبثقة حتى لا تحجبه
  ($('dialog').open ? $('dialog') : document.body).append($('toast'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}

// نافذة: submit تُعيد false لإبقائها مفتوحة
function openDialog(title, body, submit, submitLabel = 'حفظ') {
  const d = $('dialog');
  document.body.append($('toast'));
  const form = h('form', { method: 'dialog' },
    h('div', { class: 'dhead' }, h('h2', null, title), btn('✕', () => d.close(), 'ghost icon', { 'aria-label': 'إغلاق' })),
    body,
    submit && h('div', { class: 'row dfoot' }, h('button', { type: 'submit', class: 'btn primary' }, submitLabel)));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (submit && submit() !== false) { d.close(); render(); }
  });
  d.replaceChildren(form);
  if (!d.open) d.showModal();
}

function download(name, content, type) {
  const a = h('a', { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const exportCsv = (name, rows) => download(`${name}-${today()}.csv`, toCsv(rows), 'text/csv;charset=utf-8');

// ---------- استعلامات ----------
const baseName = (id) => db.bases.find((b) => b.id === id)?.name ?? '—';
const companyName = (id) => db.companies.find((c) => c.id === id)?.name ?? 'بدون شركة';
const itemName = (id) => db.items.find((i) => i.id === id)?.name ?? id;
const roomById = (id) => db.rooms.find((r) => r.id === id);
const roomLabel = (r) => `${r.num} — ${r.block} — ${baseName(r.base)}`;
const blocks = (base) => [...new Set(db.rooms.filter((r) => !base || r.base === base).map((r) => r.block))].sort(compareText);
const sortRooms = (list) => [...list].sort((a, b) => compareText(baseName(a.base), baseName(b.base)) || compareText(a.block, b.block) || compareText(a.num, b.num));
const lowItems = () => { const { balance } = stock(db.moves); return db.items.filter((i) => i.min > 0 && (balance[i.id] ?? 0) <= i.min); };
const linesText = (q) => [...q.lines.map((l) => `${itemName(l.item)} ×${l.qty}`), q.other].filter(Boolean).join('، ');

function logRoom(room, text) {
  db.log.push({ room: room.id, date: today(), text });
  if (db.log.length > 3000) db.log.splice(0, db.log.length - 3000);
}

const baseOptions = (all) => [...(all ? [['', 'كل القواعد']] : []), ...db.bases.map((b) => [b.id, b.name])];
const companyOptions = () => [['', 'بدون شركة'], ...[...db.companies].sort((a, b) => compareText(a.name, b.name)).map((c) => [c.id, c.name])];
const statusOptions = () => Object.entries(STATUSES);

// ---------- الرئيسية ----------
const go = (tab, patch = {}) => { Object.assign(ui, patch, { tab, selecting: false }); ui.selected.clear(); render(); window.scrollTo(0, 0); };
const goRooms = (status = '', base = ui.base, extra = {}) => go('rooms', { status, base, block: '', company: '', q: '', ...extra });

const tile = (label, value, cls, onclick) => h('button', { type: 'button', class: `sum ${cls}`, onclick }, h('span', null, label), h('b', null, String(value)));

function bar(c) {
  const el = h('div', { class: 'meter', role: 'img', 'aria-label': `نسبة الإشغال ${c.total ? Math.round((c.occupied / c.total) * 100) : 0}%` });
  for (const key of Object.keys(STATUSES)) {
    if (!c[key]) continue;
    const part = h('i', { class: `s-${key}`, title: `${STATUSES[key]}: ${c[key]}` });
    part.style.flexGrow = c[key];
    el.append(part);
  }
  return el;
}

function renderHome() {
  const rooms = db.rooms.filter((r) => !ui.base || r.base === ui.base);
  const c = countRooms(rooms);
  const parts = [baseSwitch()];
  if (!db.rooms.length) {
    parts.push(panel('ابدأ في ثلاث خطوات',
      h('ol', { class: 'steps' },
        h('li', null, 'من «الإعدادات» أضف أسماء الشركات المتعاقدة.'),
        h('li', null, 'من «الغرف» أضف غرف كل بلوك دفعة واحدة (مثلاً من 801 إلى 840).'),
        h('li', null, 'من «المخزن» سجّل العدد الموجود حالياً بعملية «جرد».')),
      h('div', { class: 'row' }, btn('إضافة الشركات', () => go('settings'), 'ghost'), btn('إضافة الغرف', () => { go('rooms'); addRooms(); }, 'primary'))));
    return parts;
  }
  const backupAge = prefs.lastBackup ? (Date.parse(today()) - Date.parse(prefs.lastBackup)) / 86400000 : Infinity;
  if (backupAge >= 7) parts.push(h('div', { class: 'alert' }, h('span', null, prefs.lastBackup ? `آخر نسخة احتياطية: ${prefs.lastBackup}` : 'لم تحفظ نسخة احتياطية بعد'), btn('حفظ نسخة', backup, 'primary')));

  parts.push(
    h('div', { class: 'summary two' },
      tile('عدد الغرف', c.total, 'hl', () => goRooms()),
      tile(`المشغولة (${c.total ? Math.round((c.occupied / c.total) * 100) : 0}%)`, c.occupied, 'b-occupied', () => goRooms('occupied'))),
    panel(`الغرف الفارغة: ${c.empty}`,
      bar(c),
      h('div', { class: 'summary four' }, EMPTY_STATUSES.map((k) => tile(STATUSES[k], c[k], `b-${k}`, () => goRooms(k))))));

  const pending = db.requests.filter((q) => q.status === 'pending' && (!ui.base || roomById(q.room)?.base === ui.base));
  const low = lowItems();
  parts.push(h('div', { class: 'summary two' },
    tile('طلبات المقيمين المنتظرة', pending.length, '', () => go('requests', { reqStatus: 'pending' })),
    tile('أصناف قاربت على النفاد', low.length, low.length ? 'warn' : '', () => go('store'))));
  if (low.length) parts.push(h('p', { class: 'alert' }, `تنبيه المخزن: ${low.map((i) => i.name).join('، ')}`));

  const summaryRows = (groups) => groups.map(([name, list, open]) => {
    const n = countRooms(list);
    return [h('button', { type: 'button', class: 'link', onclick: open }, name), n.total, n.occupied, n.ready, n.needs, n.repair, n.unusable];
  });
  const head = (first) => [first, 'الكل', 'مشغولة', 'جاهزة', 'تحتاج', 'قيد الصيانة', 'غير صالحة'];
  const bases = db.bases.filter((b) => !ui.base || b.id === ui.base);
  parts.push(
    panel('حسب القاعدة والبلوك', table(head('البلوك'), summaryRows(bases.flatMap((b) => blocks(b.id).map((name) => [
      ui.base ? name : `${name} (${b.name})`, rooms.filter((r) => r.base === b.id && r.block === name), () => goRooms('', b.id, { block: name }),
    ]))))),
    panel('حسب الشركة', table(head('الشركة'), summaryRows([...db.companies, { id: '', name: 'بدون شركة' }]
      .map((co) => [co.name, rooms.filter((r) => r.company === co.id), () => goRooms('', ui.base, { company: co.id || 'none' })])
      .filter(([, list]) => list.length)))));
  return parts;
}

function baseSwitch() {
  return h('div', { class: 'segmented', role: 'group', 'aria-label': 'القاعدة' }, baseOptions(true).map(([id, name]) => h('button', {
    type: 'button', 'aria-pressed': String(ui.base === id), onclick: () => { ui.base = id; ui.block = ''; ui.selected.clear(); render(); },
  }, name)));
}

// ---------- الغرف ----------
function filteredRooms() {
  const q = clean(ui.q).toLowerCase();
  return sortRooms(db.rooms.filter((r) => (!ui.base || r.base === ui.base)
    && (!ui.block || r.block === ui.block)
    && (!ui.company || r.company === (ui.company === 'none' ? '' : ui.company))
    && (!ui.status || (ui.status === 'empty' ? r.status !== 'occupied' : r.status === ui.status))
    && (!q || `${r.num} ${r.block} ${r.occupant}`.toLowerCase().includes(q))));
}

function renderRooms() {
  const list = h('div');
  const draw = () => {
    const rooms = filteredRooms();
    const pending = new Set(db.requests.filter((q) => q.status === 'pending').map((q) => q.room));
    const groups = new Map();
    for (const r of rooms) {
      const key = ui.group === 'company' ? companyName(r.company) : `${r.block} — ${baseName(r.base)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    const names = ui.group === 'company' ? [...groups.keys()].sort(compareText) : [...groups.keys()];
    list.replaceChildren(
      h('p', { class: 'hint' }, `${rooms.length} غرفة`),
      ...names.map((name) => {
        const group = groups.get(name);
        const c = countRooms(group);
        return panel(null,
          h('div', { class: 'ghead' }, h('h2', null, name), h('small', null, `${c.total} غرفة · ${c.occupied} مشغولة · ${c.empty} فارغة`),
            ui.selecting && btn('تحديد الكل', () => { for (const r of group) ui.selected.add(r.id); draw(); }, 'ghost small')),
          h('div', { class: 'rooms' }, group.map((r) => h('button', {
            type: 'button', class: `room b-${r.status}`, 'aria-pressed': ui.selecting ? String(ui.selected.has(r.id)) : null,
            onclick: () => {
              if (!ui.selecting) return editRoom(r);
              if (!ui.selected.delete(r.id)) ui.selected.add(r.id);
              draw();
            },
          }, h('strong', null, r.num), h('span', null, STATUSES[r.status]),
          h('small', null, ui.group === 'company' ? r.block : companyName(r.company)),
          pending.has(r.id) && h('i', { class: 'dot', title: 'لديها طلب منتظر' }, '!')))));
      }),
      ...(rooms.length ? [] : [emptyNote(db.rooms.length ? 'لا توجد غرف مطابقة' : 'لم تُضف أي غرفة بعد')]),
    );
    const n = $('selCount');
    if (n) n.textContent = `${ui.selected.size} محددة`;
  };
  const bind = (key) => (e) => { ui[key] = e.target.value; ui.selected.clear(); draw(); };
  const filters = panel(null,
    h('div', { class: 'fields' },
      field('بحث برقم الغرفة أو اسم المقيم', input({ type: 'search', value: ui.q, oninput: bind('q') }), 'wide'),
      field('البلوك', select([['', 'الكل'], ...blocks(ui.base).map((b) => [b, b])], ui.block, { onchange: bind('block') })),
      field('الشركة', select([['', 'الكل'], ...db.companies.map((c) => [c.id, c.name]), ['none', 'بدون شركة']], ui.company, { onchange: bind('company') })),
      field('الحالة', select([['', 'الكل'], ['empty', 'كل الفارغة'], ...statusOptions()], ui.status, { onchange: bind('status') })),
      field('الترتيب', select([['block', 'حسب البلوك'], ['company', 'حسب الشركة']], ui.group, { onchange: bind('group') }))),
    h('div', { class: 'row tools' },
      btn('+ إضافة غرف', addRooms, 'primary'),
      btn(ui.selecting ? 'إنهاء التحديد' : 'تعديل جماعي', () => { ui.selecting = !ui.selecting; ui.selected.clear(); render(); }),
      btn('لصق من إكسل', importRooms),
      btn('تصدير', () => exportCsv('rooms', [['القاعدة', 'البلوك', 'رقم الغرفة', 'الشركة', 'الحالة', 'المقيم', 'ملاحظة', 'آخر تغيير'],
        ...filteredRooms().map((r) => [baseName(r.base), r.block, r.num, r.company ? companyName(r.company) : '', STATUSES[r.status], r.occupant, r.note, r.since])]))));
  const selection = ui.selecting && h('div', { class: 'alert sticky' }, h('b', { id: 'selCount' }),
    btn('تغيير الحالة أو الشركة', bulkEdit, 'primary'), btn('حذف', bulkDelete, 'danger'));
  draw();
  queueMicrotask(() => { const n = $('selCount'); if (n) n.textContent = `${ui.selected.size} محددة`; });
  return [baseSwitch(), filters, selection, list];
}

function datalist(id, values) {
  return h('datalist', { id }, values.map((v) => h('option', { value: v })));
}

function addRooms() {
  const base = select(baseOptions(false), ui.base || db.bases[0].id);
  const block = input({ required: true, list: 'blockList', placeholder: 'Block E', value: ui.block });
  const prefix = input({ placeholder: 'b', maxlength: 8 });
  const from = input({ required: true, inputmode: 'numeric', placeholder: '801' });
  const to = input({ inputmode: 'numeric', placeholder: '840' });
  const company = select(companyOptions(), '');
  const status = select(statusOptions(), 'ready');
  openDialog('إضافة غرف', [
    datalist('blockList', blocks('')),
    h('div', { class: 'fields' }, field('القاعدة', base), field('البلوك', block),
      field('حرف قبل الرقم (اختياري)', prefix, 'wide'), field('من رقم', from), field('إلى رقم (اتركه لغرفة واحدة)', to),
      field('الشركة', company), field('الحالة', status)),
  ], () => {
    const nums = roomRange(prefix.value, from.value, to.value);
    const name = clean(block.value);
    if (!nums || !name) { toast('تأكد من اسم البلوك والأرقام (500 غرفة كحد أقصى في المرة)'); return false; }
    let added = 0;
    for (const num of nums) {
      if (findRoom(db.rooms, base.value, name, num)) continue;
      db.rooms.push({ id: uid(), base: base.value, block: name, num, company: company.value, status: status.value, occupant: '', note: '', since: today() });
      added++;
    }
    save();
    toast(`أُضيفت ${added} غرفة${added < nums.length ? `، و${nums.length - added} موجودة من قبل` : ''}`);
  }, 'إضافة');
}

function importRooms() {
  const area = h('textarea', { rows: 8, required: true, placeholder: 'Base 1\tBlock E\tb820\tاسم الشركة\tمشغولة\tاسم المقيم', dir: 'auto' });
  openDialog('لصق من إكسل', [
    h('p', { class: 'hint' }, `انسخ الأعمدة بهذا الترتيب: القاعدة، البلوك، رقم الغرفة، الشركة، الحالة، المقيم. الثلاثة الأخيرة اختيارية. الحالات: ${Object.values(STATUSES).join('، ')}. الغرفة الموجودة تُحدَّث.`),
    area,
  ], () => {
    const { rows, errors } = parseRooms(area.value, db.bases);
    if (errors.length) { alert(`لم يُستورد شيء. صحّح:\n${errors.slice(0, 10).join('\n')}`); return false; }
    for (const { given, ...row } of rows) {
      let company = '';
      if (row.company) {
        let c = db.companies.find((x) => sameText(x.name, row.company));
        if (!c) db.companies.push(c = { id: uid(), name: row.company });
        company = c.id;
      }
      const old = findRoom(db.rooms, row.base, row.block, row.num);
      const occupant = row.status === 'occupied' ? row.occupant : '';
      // الخانة الفارغة لا تغيّر ما هو مسجل
      if (old) applyRoom(old, { status: given ? row.status : old.status, company: row.company ? company : old.company, occupant: occupant || old.occupant });
      else db.rooms.push({ id: uid(), ...row, company, occupant, note: '', since: today() });
    }
    save();
    toast(`تم استيراد ${rows.length} غرفة`);
  }, 'استيراد');
}

// يطبّق التغييرات ويسجّلها في تاريخ الغرفة
function applyRoom(room, next) {
  const changes = [];
  if (next.status && next.status !== room.status) { changes.push(`الحالة: ${STATUSES[room.status]} ← ${STATUSES[next.status]}`); room.since = today(); }
  if (next.company !== undefined && next.company !== room.company) changes.push(`الشركة: ${companyName(next.company)}`);
  if (next.occupant !== undefined && next.occupant !== room.occupant) changes.push(next.occupant ? `المقيم: ${next.occupant}` : `مغادرة: ${room.occupant}`);
  Object.assign(room, next);
  if (room.status !== 'occupied') room.occupant = '';
  if (changes.length) logRoom(room, changes.join(' · '));
}

function editRoom(room) {
  let status = room.status;
  const num = input({ required: true, value: room.num });
  const block = input({ required: true, value: room.block });
  const base = select(baseOptions(false), room.base);
  const company = select(companyOptions(), room.company);
  const occupant = input({ value: room.occupant, placeholder: 'الاسم (اختياري)' });
  const note = h('textarea', { rows: 2, placeholder: 'مثلاً: المكيف معطل' });
  note.value = room.note;
  const occField = field('اسم المقيم', occupant, 'wide');
  const choices = h('div', { class: 'choices', role: 'group', 'aria-label': 'حالة الغرفة' }, statusOptions().map(([k, t]) => h('button', {
    type: 'button', class: `b-${k}`, 'aria-pressed': String(k === status),
    onclick: (e) => {
      status = k;
      for (const b of choices.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      occField.hidden = k !== 'occupied';
    },
  }, t)));
  occField.hidden = status !== 'occupied';
  const history = db.log.filter((l) => l.room === room.id).slice(-15).reverse();
  const requests = db.requests.filter((q) => q.room === room.id && q.status === 'pending');
  openDialog(`غرفة ${room.num}`, [
    choices,
    h('p', { class: 'hint' }, `${STATUSES[room.status]} منذ ${room.since}`),
    h('div', { class: 'fields' }, occField, field('الشركة', company, 'wide'), field('ملاحظة / سبب العطل', note, 'wide')),
    requests.length > 0 && h('p', { class: 'alert' }, `طلبات منتظرة: ${requests.map(linesText).join(' | ')}`),
    btn('+ طلب للمقيم', () => { $('dialog').close(); editRequest(room); }, 'ghost block'),
    h('details', null, h('summary', null, 'رقم الغرفة وموقعها'), h('div', { class: 'fields' }, field('رقم الغرفة', num), field('البلوك', block), field('القاعدة', base, 'wide')),
      btn('حذف الغرفة', () => {
        if (!confirm(`حذف الغرفة ${room.num} نهائياً؟`)) return;
        removeRooms(new Set([room.id]));
        $('dialog').close();
        render();
      }, 'danger block')),
    history.length > 0 && h('details', null, h('summary', null, 'سجل الغرفة'), h('ul', { class: 'history' }, history.map((l) => h('li', null, h('small', null, l.date), ` ${l.text}`)))),
  ], () => {
    const next = { num: clean(num.value), block: clean(block.value), base: base.value };
    if (!next.num || !next.block) return false;
    if (findRoom(db.rooms, next.base, next.block, next.num, room.id)) { toast('هذا الرقم موجود في نفس البلوك'); return false; }
    applyRoom(room, { ...next, status, company: company.value, occupant: clean(occupant.value), note: note.value.trim() });
    save();
  });
}

function removeRooms(ids) {
  db.rooms = db.rooms.filter((r) => !ids.has(r.id));
  db.requests = db.requests.filter((q) => !(ids.has(q.room) && q.status === 'pending'));
  db.log = db.log.filter((l) => !ids.has(l.room));
  save();
}

function bulkEdit() {
  if (!ui.selected.size) return toast('حدد الغرف أولاً');
  const status = select([['', 'بدون تغيير'], ...statusOptions()], '');
  const company = select([['keep', 'بدون تغيير'], ...companyOptions()], 'keep');
  openDialog(`تعديل ${ui.selected.size} غرفة`, h('div', { class: 'fields' }, field('الحالة', status, 'wide'), field('الشركة', company, 'wide')), () => {
    const next = {};
    if (status.value) next.status = status.value;
    if (company.value !== 'keep') next.company = company.value;
    for (const id of ui.selected) applyRoom(roomById(id), { ...next });
    ui.selected.clear();
    ui.selecting = false;
    save();
  });
}

function bulkDelete() {
  if (!ui.selected.size) return toast('حدد الغرف أولاً');
  if (!confirm(`حذف ${ui.selected.size} غرفة نهائياً؟`)) return;
  removeRooms(ui.selected);
  ui.selected.clear();
  ui.selecting = false;
  render();
}

// ---------- الطلبات ----------
const REQ = { pending: 'منتظرة', done: 'تم تسليمها', cancelled: 'ملغاة' };

function editRequest(room) {
  if (!db.rooms.length) return toast('أضف الغرف أولاً');
  const rooms = sortRooms(db.rooms);
  const pick = input({ required: true, list: 'roomList', placeholder: 'اكتب رقم الغرفة واختر', value: room ? roomLabel(room) : '' });
  const qtys = db.items.map((i) => [i.id, input({ type: 'number', min: 0, max: 999, inputmode: 'numeric', placeholder: '0' })]);
  const other = input({ placeholder: 'مثلاً: إصلاح المكيف، مصباح…' });
  const date = input({ type: 'date', value: today(), required: true });
  openDialog('طلب جديد', [
    h('datalist', { id: 'roomList' }, rooms.map((r) => h('option', { value: roomLabel(r) }))),
    h('div', { class: 'fields' }, field('الغرفة', pick, 'wide'),
      qtys.map(([id, el]) => field(itemName(id), el)),
      field('أشياء أخرى', other, 'wide'), field('تاريخ الطلب', date, 'wide')),
  ], () => {
    const text = clean(pick.value);
    const matches = rooms.filter((r) => sameText(roomLabel(r), text) || sameText(r.num, text));
    if (matches.length !== 1) { toast(matches.length ? 'الرقم موجود في أكثر من بلوك، اختر من القائمة' : 'الغرفة غير موجودة'); return false; }
    const lines = qtys.map(([item, el]) => ({ item, qty: Math.floor(Number(el.value)) })).filter((l) => l.qty > 0);
    if (!lines.length && !clean(other.value)) { toast('أدخل كمية أو اكتب الطلب'); return false; }
    db.requests.push({ id: uid(), room: matches[0].id, label: roomLabel(matches[0]), lines, other: clean(other.value), date: date.value, status: 'pending', doneDate: '' });
    logRoom(matches[0], `طلب: ${linesText(db.requests.at(-1))}`);
    save();
    toast('سُجّل الطلب');
  });
}

function deliver(q) {
  const date = input({ type: 'date', value: today(), required: true });
  const deduct = input({ type: 'checkbox' });
  deduct.checked = q.lines.length > 0;
  const { balance } = stock(db.moves);
  openDialog('تسليم الطلب', [
    h('p', null, `${q.label}: ${linesText(q)}`),
    q.lines.length > 0 && table(['الصنف', 'المطلوب', 'في المخزن'], q.lines.map((l) => [itemName(l.item), l.qty, balance[l.item] ?? 0])),
    h('div', { class: 'fields' }, field('تاريخ التسليم', date, 'wide')),
    q.lines.length > 0 && h('label', { class: 'check' }, deduct, 'خصم الكمية من المخزن'),
  ], () => {
    if (deduct.checked) {
      const room = roomById(q.room);
      const moves = q.lines.map((l, i) => ({ id: uid(), item: l.item, type: 'out', qty: l.qty, date: date.value, ts: Date.now() + i, base: room?.base ?? '', note: `غرفة ${q.label}`, req: q.id }));
      if (!stock([...db.moves, ...moves]).ok) { toast('الرصيد لا يكفي. سجّل الدخول للمخزن، أو ألغِ الخصم'); return false; }
      db.moves.push(...moves);
    }
    q.status = 'done';
    q.doneDate = date.value;
    const room = roomById(q.room);
    if (room) logRoom(room, `تسليم: ${linesText(q)}`);
    save();
  }, 'تأكيد التسليم');
}

function renderRequests() {
  const list = db.requests.filter((q) => q.status === ui.reqStatus && (!ui.base || roomById(q.room)?.base === ui.base))
    .sort((a, b) => b.date.localeCompare(a.date));
  const company = (q) => { const r = roomById(q.room); return r ? companyName(r.company) : ''; };
  const need = {};
  if (ui.reqStatus === 'pending') for (const q of list) for (const l of q.lines) need[l.item] = (need[l.item] ?? 0) + l.qty;
  const { balance } = stock(db.moves);
  const undo = (q) => {
    if (!confirm('إرجاع الطلب إلى المنتظرة؟ تُلغى حركات المخزن المرتبطة به.')) return;
    const moves = db.moves.filter((m) => m.req !== q.id);
    if (!stock(moves).ok) return toast('لا يمكن التراجع: الرصيد سيصبح سالباً');
    db.moves = moves;
    q.status = 'pending';
    q.doneDate = '';
    save();
    render();
  };
  return [
    baseSwitch(),
    h('div', { class: 'segmented', role: 'group' }, Object.entries(REQ).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(ui.reqStatus === k), onclick: () => { ui.reqStatus = k; render(); } }, t))),
    h('div', { class: 'row tools' }, btn('+ طلب جديد', () => editRequest(), 'primary'),
      btn('تصدير', () => exportCsv('requests', [['التاريخ', 'القاعدة/البلوك/الغرفة', 'الشركة', 'الطلب', 'الحالة', 'تاريخ التسليم'], ...list.map((q) => [q.date, q.label, company(q), linesText(q), REQ[q.status], q.doneDate])]))),
    Object.keys(need).length > 0 && panel('مجموع المطلوب مقارنة بالمخزن', table(['الصنف', 'المطلوب', 'في المخزن', 'الناقص'],
      Object.entries(need).map(([id, n]) => [itemName(id), n, balance[id] ?? 0, Math.max(0, n - (balance[id] ?? 0)) || '—']))),
    ...list.map((q) => h('div', { class: 'panel card' },
      h('div', null, h('strong', null, q.label), h('small', null, `${company(q)} · ${q.date}${q.doneDate ? ` · سُلّم ${q.doneDate}` : ''}`)),
      h('p', null, linesText(q)),
      h('div', { class: 'row' },
        q.status === 'pending' && btn('تسليم', () => deliver(q), 'primary'),
        q.status === 'pending' && btn('إلغاء', () => { if (confirm('إلغاء هذا الطلب؟')) { q.status = 'cancelled'; save(); render(); } }, 'danger'),
        q.status !== 'pending' && btn('إرجاع إلى المنتظرة', () => undo(q))))),
    !list.length && emptyNote(`لا توجد طلبات ${REQ[ui.reqStatus]}`),
  ];
}

// ---------- المخزن ----------
function addMove(type, itemId) {
  const item = select(db.items.map((i) => [i.id, i.name]), itemId ?? db.items[0]?.id);
  const qty = input({ type: 'number', min: type === 'count' ? 0 : 1, max: 100000, required: true, inputmode: 'numeric' });
  const date = input({ type: 'date', value: today(), max: today(), required: true });
  const base = select([['', '—'], ...baseOptions(false)], '');
  const note = input({ placeholder: type === 'in' ? 'المورّد أو رقم الوصل' : type === 'out' ? 'إلى أين؟ من استلم؟' : 'من قام بالجرد' });
  const title = { in: 'دخول للمخزن', out: 'خروج من المخزن', count: 'جرد (العدد الموجود فعلاً)' }[type];
  openDialog(title, h('div', { class: 'fields' }, field('الصنف', item, 'wide'), field('العدد', qty), field('التاريخ', date),
    type === 'out' && field('القاعدة', base, 'wide'), field('ملاحظة', note, 'wide')), () => {
    const n = Math.floor(Number(qty.value));
    const move = { id: uid(), item: item.value, type, qty: n, date: date.value, ts: Date.now(), base: type === 'out' ? base.value : '', note: clean(note.value), req: '' };
    if (!stock([...db.moves, move]).ok) { toast('العدد أكبر من الموجود في المخزن'); return false; }
    db.moves.push(move);
    save();
    toast('سُجّلت العملية');
  });
}

function renderStore() {
  const { balance, after } = stock(db.moves);
  const totals = movementTotals(db.moves, ui.from, ui.to);
  const moves = sortMoves(db.moves).reverse().filter((m) => (!ui.moveItem || m.item === ui.moveItem)
    && (!ui.from || m.date >= ui.from) && (!ui.to || m.date <= ui.to));
  const bind = (key) => (e) => { ui[key] = e.target.value; render(); };
  const row = (m) => [m.date, itemName(m.item), h('span', { class: `tag t-${m.type}` }, MOVE_TYPES[m.type]), m.qty, after[m.id],
    [m.base && baseName(m.base), m.note].filter(Boolean).join(' · '),
    btn('حذف', () => {
      if (!confirm(`حذف حركة «${MOVE_TYPES[m.type]} ${itemName(m.item)} ${m.qty}»؟`)) return;
      const rest = db.moves.filter((x) => x.id !== m.id);
      if (!stock(rest).ok) return toast('لا يمكن الحذف: الرصيد سيصبح سالباً');
      db.moves = rest;
      save();
      render();
    }, 'danger small')];
  return [
    h('p', { class: 'hint' }, 'مخزن مشترك بين القاعدتين.'),
    h('div', { class: 'row tools' }, btn('+ دخول', () => addMove('in'), 'primary'), btn('− خروج', () => addMove('out')), btn('جرد', () => addMove('count'))),
    h('div', { class: 'stock' }, db.items.map((i) => {
      const n = balance[i.id] ?? 0;
      return h('div', { class: `sum${i.min > 0 && n <= i.min ? ' warn' : ''}` }, h('span', null, i.name), h('b', null, String(n)),
        i.min > 0 && n <= i.min && h('small', null, `الحد الأدنى ${i.min}`));
    })),
    panel('حركة المخزن',
      h('div', { class: 'fields three' },
        field('من تاريخ', input({ type: 'date', value: ui.from, onchange: bind('from') })),
        field('إلى تاريخ', input({ type: 'date', value: ui.to, onchange: bind('to') })),
        field('الصنف', select([['', 'كل الأصناف'], ...db.items.map((i) => [i.id, i.name])], ui.moveItem, { onchange: bind('moveItem') }))),
      table(['الصنف', 'دخل', 'خرج', 'الرصيد الآن'], db.items.filter((i) => !ui.moveItem || i.id === ui.moveItem)
        .map((i) => [i.name, totals[i.id]?.in ?? 0, totals[i.id]?.out ?? 0, balance[i.id] ?? 0])),
      h('h2', { class: 'sub' }, 'سجل العمليات'),
      moves.length ? table(['التاريخ', 'الصنف', 'العملية', 'العدد', 'الرصيد', 'ملاحظة', ''], moves.slice(0, 200).map(row)) : emptyNote('لا توجد عمليات'),
      moves.length > 200 && h('p', { class: 'hint' }, 'تظهر آخر 200 عملية. حدّد تاريخاً، أو صدّر الملف لرؤية الكل.'),
      btn('تصدير السجل', () => exportCsv('store', [['التاريخ', 'الصنف', 'العملية', 'العدد', 'الرصيد', 'القاعدة', 'ملاحظة'],
        ...moves.map((m) => [m.date, itemName(m.item), MOVE_TYPES[m.type], m.qty, after[m.id], m.base ? baseName(m.base) : '', m.note])]), 'ghost block')),
  ];
}

// ---------- الإعدادات ----------
function backup() {
  prefs.lastBackup = today();
  savePrefs();
  download(`iqama-backup-${today()}.json`, JSON.stringify(db), 'application/json');
  render();
}

async function restore(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  if (!isValidState(data)) return toast('الملف ليس نسخة احتياطية صالحة');
  if (!confirm(`استبدال كل البيانات الحالية (${db.rooms.length} غرفة) بالنسخة (${data.rooms.length} غرفة)؟`)) return;
  db = data;
  save();
  render();
  toast('تمت الاستعادة');
}

function nameList(title, list, { used, extra, add }) {
  const name = input({ placeholder: 'الاسم', required: true });
  return panel(title,
    h('ul', { class: 'names' }, list.map((x) => h('li', null,
      input({ value: x.name, 'aria-label': `${title}: الاسم`, onchange: (e) => {
        const v = clean(e.target.value);
        if (!v || list.some((y) => y !== x && sameText(y.name, v))) { e.target.value = x.name; return toast('الاسم فارغ أو مكرر'); }
        x.name = v;
        save();
        toast('حُفظ');
      } }),
      extra?.(x),
      used && btn('حذف', () => {
        if (used(x)) return toast('لا يمكن الحذف: مستعمل في غرف أو طلبات أو في المخزن');
        if (!confirm(`حذف «${x.name}»؟`)) return;
        list.splice(list.indexOf(x), 1);
        save();
        render();
      }, 'danger small')))),
    add && h('form', { class: 'row addline', onsubmit: (e) => {
      e.preventDefault();
      const v = clean(name.value);
      if (!v || list.some((y) => sameText(y.name, v))) return toast('الاسم فارغ أو مكرر');
      list.push({ id: uid(), name: v, ...add });
      save();
      render();
    } }, name, h('button', { type: 'submit', class: 'btn primary' }, 'إضافة')));
}

const THEMES = { teal: 'فيروزي', ocean: 'أزرق', brown: 'بني', sunset: 'برتقالي', night: 'ليلي' };
function applyTheme() {
  if (!Object.hasOwn(THEMES, prefs.theme)) prefs.theme = 'teal';
  document.documentElement.dataset.theme = prefs.theme;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}

function renderSettings() {
  return [
    nameList('الشركات المتعاقدة', db.companies, { add: {}, used: (c) => db.rooms.some((r) => r.company === c.id) }),
    nameList('أسماء القواعد', db.bases, {}),
    nameList('أصناف المخزن (والحد الأدنى للتنبيه)', db.items, {
      add: { min: 0 },
      used: (i) => db.moves.some((m) => m.item === i.id) || db.requests.some((q) => q.lines.some((l) => l.item === i.id)),
      extra: (i) => input({ type: 'number', class: 'min', min: 0, value: i.min, 'aria-label': `الحد الأدنى: ${i.name}`, onchange: (e) => { i.min = Math.max(0, Math.floor(Number(e.target.value)) || 0); e.target.value = i.min; save(); render(); } }),
    }),
    panel('النسخ الاحتياطي',
      h('p', { class: 'hint' }, 'البيانات محفوظة على هذا الجهاز فقط. احفظ نسخة كل أسبوع وأرسلها إلى بريدك، ومنها تنقل العمل إلى جهاز آخر.'),
      h('div', { class: 'row' }, btn('حفظ نسخة احتياطية', backup, 'primary'),
        h('label', { class: 'btn ghost' }, 'استعادة نسخة', h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: restore })))),
    panel('الألوان', h('div', { class: 'row' }, Object.entries(THEMES).map(([k, t]) => btn(t, () => { prefs.theme = k; savePrefs(); applyTheme(); render(); }, prefs.theme === k ? 'primary' : 'ghost')))),
  ];
}

// ---------- العرض ----------
const VIEWS = { home: renderHome, rooms: renderRooms, requests: renderRequests, store: renderStore, settings: renderSettings };
const badge = (id, n) => { $(id).hidden = !n; $(id).textContent = n; };
function render() {
  for (const b of document.querySelectorAll('.tabs button')) b.toggleAttribute('aria-current', b.dataset.tab === ui.tab);
  badge('pendingCount', db.requests.filter((q) => q.status === 'pending').length);
  badge('lowCount', lowItems().length);
  $('printTitle').textContent = `${document.querySelector(`[data-tab=${ui.tab}]`).firstChild.textContent.trim()} — ${ui.tab === 'store' ? 'المخزن المشترك' : ui.base ? baseName(ui.base) : 'كل القواعد'} — ${today()}`;
  $('view').replaceChildren(...VIEWS[ui.tab]().flat().filter(Boolean));
}

// الإشعار يعود إلى الصفحة عند إغلاق النافذة حتى يبقى ظاهراً
$('dialog').addEventListener('close', () => { if (!$('dialog').open) document.body.append(document.querySelector('.toast')); });
for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => go(b.dataset.tab));
$('printBtn').addEventListener('click', () => window.print());
// تعديل في نافذة أخرى للتطبيق: نعتمد أحدث البيانات بدل الكتابة فوقها
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  const next = load(KEY);
  if (!isValidState(next)) return;
  db = next;
  $('dialog').close();
  ui.selected.clear();
  render();
});
applyTheme();
render();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
