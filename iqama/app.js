import {
  STATUSES, EMPTY_STATUSES, MOVE_TYPES, FAULT_KINDS, ISSUE_STATUS, emptyState, clean, sameText, findRoom, compareText, roomRange,
  countRooms, sortMoves, ROTATION_DAYS, rotation, changeover, residents, stock, allowedChange, movementTotals, parseRooms, toCsv, isValidState, upgrade, batchStatus, inLaundry,
} from './core.js';
import { t, setLang, LANGS, FR } from './i18n.js';
import { startSync } from './sync.js';

const KEY = 'iqama.data';
const $ = (id) => document.getElementById(id);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
const raw = localStorage.getItem(KEY);
const saved = upgrade(load(KEY));
let db = isValidState(saved) ? saved : emptyState();
// بيانات تالفة لا تُمحى: تُحفظ نسخة منها قبل البدء من جديد
if (raw && !isValidState(saved)) localStorage.setItem(`${KEY}.broken`, raw);
const prefs = { me: '', base: '', theme: 'brown', lastBackup: '', ...load('iqama.prefs') };
const config = window.IQAMA_FIREBASE;
let sync = null;
let user = null;
let syncState = config ? 'connecting' : 'local';
const ui = { storeTab: 'stock', open: new Set(), redraw: null, loginError: '', issueStatus: 'open', tab: 'home', base: '', block: '', company: '', status: '', q: '', group: 'block', selecting: false, selected: new Set(), reqStatus: 'pending', from: '', to: '', moveItem: '' };

function mirror() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch {
    toast(t('تعذّر الحفظ على الجهاز! صدّر نسخة احتياطية الآن'));
    return false;
  }
}
function save() {
  const ok = mirror();
  sync?.push();
  return ok;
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
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}
const btn = (label, onclick, cls = 'ghost', attrs = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...attrs }, label);
const field = (label, control, cls) => h('label', { class: cls }, label, control);
const input = (attrs) => h('input', { autocomplete: 'off', ...attrs });
// لا تظهر الاقتراحات إلا أثناء الكتابة، وتختفي عند الاختيار أو مغادرة الخانة
function combo(attrs, options) {
  const el = input(attrs);
  const list = h('div', { class: 'suggest', hidden: true });
  const close = () => { list.hidden = true; };
  el.addEventListener('input', () => {
    const q = clean(el.value).toLowerCase();
    const found = q ? options().filter((o) => o.toLowerCase().includes(q) && o !== el.value).slice(0, 6) : [];
    list.replaceChildren(...found.map((o) => h('button', {
      type: 'button', onpointerdown: (e) => e.preventDefault(), onclick: () => { el.value = o; close(); },
    }, o)));
    list.hidden = !found.length;
  });
  el.addEventListener('blur', close);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); close(); } });
  return [el, h('div', { class: 'combo' }, el, list)];
}
function select(options, value, attrs = {}) {
  const el = h('select', attrs, options.map(([v, label]) => h('option', { value: v }, label)));
  el.value = value;
  return el;
}
// لوحة مطوية تبقى على حالها بعد إعادة الرسم
function fold(id, title, ...children) {
  const el = h('details', { class: 'panel fold', open: ui.open.has(id) }, h('summary', null, title), children);
  el.addEventListener('toggle', () => ui.open[el.open ? 'add' : 'delete'](id));
  return el;
}
const panel = (title, ...children) => h('div', { class: 'panel' }, title && h('h2', null, title), children);
const emptyNote = (text, action) => h('div', { class: 'empty' }, h('p', null, text), action);
const table = (head, rows) => h('div', { class: 'scroll' }, h('table', null,
  h('thead', null, h('tr', null, head.map((label) => h('th', null, label)))),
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
function openDialog(title, body, submit, submitLabel = t('حفظ')) {
  const d = $('dialog');
  document.body.append($('toast'));
  const form = h('form', { method: 'dialog' },
    h('div', { class: 'dhead' }, h('h2', null, title), btn('✕', () => d.close(), 'ghost icon', { 'aria-label': t('إغلاق') })),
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
const companyName = (id) => db.companies.find((c) => c.id === id)?.name ?? t('بدون شركة');
const itemName = (id) => t(db.items.find((i) => i.id === id)?.name ?? id);
const roomById = (id) => db.rooms.find((r) => r.id === id);
const roomLabel = (r) => `${r.num} — ${r.block}`;
const companyById = (id) => db.companies.find((c) => c.id === id);
const teamName = (team) => (team === 0 ? t('الفوج أ') : t('الفوج ب'));
// من في الغرفة هذه الأيام؟ null إن لم يُحدَّد تاريخ التبديل للشركة
const presentNow = (room) => {
  const r = rotation(companyById(room.company)?.rotation, today());
  return r && { team: r.team, name: residents(room)[r.team] };
};
const multiBase = () => db.bases.length > 1;
const sortedBases = () => [...db.bases].sort((a, b) => compareText(a.name, b.name));
const inBase = (list) => list.filter((x) => x.base === ui.base);
const hasIssue = (roomId) => db.issues.some((f) => f.room === roomId && f.status !== 'done');
const blocks = (base) => [...new Set(db.rooms.filter((r) => !base || r.base === base).map((r) => r.block))].sort(compareText);
const sortRooms = (list) => [...list].sort((a, b) => compareText(baseName(a.base), baseName(b.base)) || compareText(a.block, b.block) || compareText(a.num, b.num));
const lowItems = () => { const { balance } = stock(db.moves); return db.items.filter((i) => i.min > 0 && (balance[i.id] ?? 0) <= i.min); };
const linesText = (q) => [...q.lines.map((l) => `${itemName(l.item)} ×${l.qty}`), q.other].filter(Boolean).join(t('، '));

// آخر 20 تغييراً تُحفظ مع الغرفة نفسها
// يُعرف من سجّل العملية، لأن المشرفين يشتركون في حساب واحد
const stamp = () => (prefs.me ? { sup: prefs.me } : {});
function logRoom(room, text) {
  room.history = [...room.history, { date: today(), text, ...stamp() }].slice(-20);
}

const baseOptions = () => sortedBases().map((b) => [b.id, b.name]);
const baseField = (control, cls) => multiBase() && field(t('القاعدة'), control, cls);
const companyOptions = () => [['', t('بدون شركة')], ...[...db.companies].sort((a, b) => compareText(a.name, b.name)).map((c) => [c.id, c.name])];
const statusOptions = () => Object.entries(STATUSES).map(([k, name]) => [k, t(name)]);

// ---------- الرئيسية ----------
const go = (tab, patch = {}) => { Object.assign(ui, patch, { tab, selecting: false }); ui.selected.clear(); render(); window.scrollTo(0, 0); };
const goRooms = (status = '', extra = {}) => go('rooms', { status, block: '', company: '', q: '', ...extra });

const tile = (label, value, cls, onclick) => h('button', { type: 'button', class: `sum ${cls}`, onclick }, h('span', null, label), h('b', null, String(value)));

function bar(c) {
  const el = h('div', { class: 'meter', role: 'img', 'aria-label': t`نسبة الإشغال ${c.total ? Math.round((c.occupied / c.total) * 100) : 0}%` });
  for (const key of Object.keys(STATUSES)) {
    if (!c[key]) continue;
    const part = h('i', { class: `s-${key}`, title: `${t(STATUSES[key])}: ${c[key]}` });
    part.style.flexGrow = c[key];
    el.append(part);
  }
  return el;
}

function renderHome() {
  const rooms = inBase(db.rooms);
  const c = countRooms(rooms);
  const parts = [baseSwitch(), h('div', { class: 'quick' }, btn(t('🛠 تسجيل بلاغ عطل'), () => editIssue(), 'primary big'), btn(t('📋 تقرير اليوم'), dailyReport, 'ghost big'))];
  if (!db.rooms.length) {
    parts.splice(1, 1);
    parts.push(panel(t('ابدأ في ثلاث خطوات'),
      h('ol', { class: 'steps' },
        h('li', null, t('من «الإعدادات» أضف أسماء الشركات المتعاقدة.')),
        h('li', null, t('من «الغرف» أضف غرف كل بلوك دفعة واحدة (مثلاً من 801 إلى 840).')),
        h('li', null, t('من «المخزن» سجّل العدد الموجود حالياً بعملية «جرد».'))),
      h('div', { class: 'row' }, btn(t('إضافة الشركات'), () => go('settings'), 'ghost'), btn(t('إضافة الغرف'), () => { go('rooms'); addRooms(); }, 'primary'))));
    return parts;
  }
  const backupAge = prefs.lastBackup ? (Date.parse(today()) - Date.parse(prefs.lastBackup)) / 86400000 : Infinity;
  if (!config && backupAge >= 7) parts.push(h('div', { class: 'alert' }, h('span', null, prefs.lastBackup ? t`آخر نسخة احتياطية: ${prefs.lastBackup}` : t('لم تحفظ نسخة احتياطية بعد')), btn(t('حفظ نسخة'), backup, 'primary')));

  parts.push(
    h('div', { class: 'summary two' },
      tile(t('عدد الغرف'), c.total, 'hl', () => goRooms()),
      tile(t`المشغولة (${c.total ? Math.round((c.occupied / c.total) * 100) : 0}%)`, c.occupied, 'b-occupied', () => goRooms('occupied'))),
    panel(t`الغرف الفارغة: ${c.empty}`,
      bar(c),
      h('div', { class: 'summary four' }, EMPTY_STATUSES.map((k) => tile(t(STATUSES[k]), c[k], `b-${k}`, () => goRooms(k))))));

  const pending = inBase(db.requests).filter((q) => q.status === 'pending');
  const faults = inBase(db.issues).filter((f) => f.status !== 'done');
  const low = lowItems();
  parts.push(h('div', { class: 'summary three' },
    tile(t('بلاغات لم تُصلَح'), faults.length, faults.length ? 'warn' : '', () => go('issues', { issueStatus: faults.some((f) => f.status === 'open') ? 'open' : 'progress' })),
    tile(t('طلبات منتظرة'), pending.length, '', () => go('store', { storeTab: 'requests', reqStatus: 'pending' })),
    tile(t('أصناف قاربت على النفاد'), low.length, low.length ? 'warn' : '', () => go('store', { storeTab: 'stock' }))));
  if (low.length) parts.push(h('p', { class: 'alert' }, t`تنبيه المخزن: ${low.map((i) => t(i.name)).join(t('، '))}`));

  const changes = changeovers(ui.base);
  const noDate = db.companies.filter((co) => !rotation(co.rotation, today()) && rooms.some((r) => r.company === co.id && r.status === 'occupied'));
  if (changes.length || noDate.length) {
    parts.push(panel(t('🔄 تبديل الأفواج (كل 4 أسابيع)'),
      changes.map(({ company, next, list }) => h('div', { class: `change${next.daysLeft <= 3 ? ' soon' : ''}` },
        h('div', null, h('strong', null, company.name), h('small', null, t`الحاضر: ${teamName(next.daysLeft ? next.leaving : next.arriving)} · التبديل ${next.date}`)),
        h('b', null, next.daysLeft ? t`بعد ${next.daysLeft} يوم` : t('اليوم')),
        btn(t`القائمة (${list.length})`, () => changeDialog(company, next, list), 'ghost small'))),
      noDate.length > 0 && h('p', { class: 'hint' }, t`حدّد يوم التبديل لـ: ${noDate.map((co) => co.name).join(t('، '))} `,
        h('button', { type: 'button', class: 'link', onclick: () => { ui.open.add('companies'); go('settings'); } }, t('من الإعدادات')))));
  }

  const summaryRows = (groups) => groups.map(([name, list, open]) => {
    const n = countRooms(list);
    return [h('button', { type: 'button', class: 'link', onclick: open }, name), n.total, n.occupied, n.ready, n.needs, n.repair, n.unusable];
  });
  const head = (first) => [first, t('الكل'), t('مشغولة'), t('جاهزة'), t('تحتاج'), t('قيد الصيانة'), t('غير صالحة')];
  parts.push(
    panel(t('حسب البلوك'), table(head(t('البلوك')), summaryRows(blocks(ui.base).map((name) => [
      name, rooms.filter((r) => r.block === name), () => goRooms('', { block: name }),
    ])))),
    panel(t('حسب الشركة'), table(head(t('الشركة')), summaryRows([...db.companies, { id: '', name: t('بدون شركة') }]
      .map((co) => [co.name, rooms.filter((r) => r.company === co.id), () => goRooms('', { company: co.id || 'none' })])
      .filter(([, list]) => list.length)))));
  return parts;
}

function baseSwitch() {
  if (!multiBase()) return null;
  return h('div', { class: 'segmented', role: 'group', 'aria-label': t('القاعدة') }, baseOptions().map(([id, name]) => h('button', {
    type: 'button', 'aria-pressed': String(ui.base === id), onclick: () => { ui.base = id; prefs.base = id; savePrefs(); ui.block = ''; ui.selected.clear(); render(); },
  }, name)));
}

// ---------- الغرف ----------
function filteredRooms() {
  const q = clean(ui.q).toLowerCase();
  return sortRooms(db.rooms.filter((r) => r.base === ui.base
    && (!ui.block || r.block === ui.block)
    && (!ui.company || r.company === (ui.company === 'none' ? '' : ui.company))
    && (!ui.status || (ui.status === 'empty' ? r.status !== 'occupied' : r.status === ui.status))
    && (!q || `${r.num} ${r.block} ${residents(r).join(' ')}`.toLowerCase().includes(q))));
}

function renderRooms() {
  const list = h('div');
  const draw = () => {
    const rooms = filteredRooms();
    const pending = new Set(db.requests.filter((q) => q.status === 'pending').map((q) => q.room));
    const groups = new Map();
    for (const r of rooms) {
      const key = ui.group === 'company' ? companyName(r.company) : r.block;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    const names = ui.group === 'company' ? [...groups.keys()].sort(compareText) : [...groups.keys()];
    list.replaceChildren(
      h('p', { class: 'hint' }, t`${rooms.length} غرفة`),
      ...names.map((name) => {
        const group = groups.get(name);
        const c = countRooms(group);
        return panel(null,
          h('div', { class: 'ghead' }, h('h2', null, name), h('small', null, t`${c.total} غرفة · ${c.occupied} مشغولة · ${c.empty} فارغة`),
            ui.selecting && btn(t('تحديد الكل'), () => { for (const r of group) ui.selected.add(r.id); draw(); }, 'ghost small')),
          h('div', { class: 'rooms' }, group.map((r) => h('button', {
            type: 'button', class: `room b-${r.status}`, 'aria-pressed': ui.selecting ? String(ui.selected.has(r.id)) : null,
            onclick: () => {
              if (!ui.selecting) return editRoom(r);
              if (!ui.selected.delete(r.id)) ui.selected.add(r.id);
              draw();
            },
          }, h('strong', null, r.num), h('span', null, t(STATUSES[r.status])),
          h('small', null, ui.group === 'company' ? r.block : companyName(r.company)),
          r.status === 'occupied' && h('small', { class: 'who' }, presentNow(r)?.name || residents(r).filter(Boolean).join(' / ')),
          hasIssue(r.id) ? h('i', { class: 'dot', title: t('عليها بلاغ عطل') }, '🛠') : pending.has(r.id) && h('i', { class: 'dot', title: t('لديها طلب منتظر') }, '!')))));
      }),
      ...(rooms.length ? [] : [emptyNote(inBase(db.rooms).length ? t('لا توجد غرف مطابقة') : t('لم تُضف أي غرفة بعد'))]),
    );
    const n = $('selCount');
    if (n) n.textContent = t`${ui.selected.size} محددة`;
  };
  const bind = (key) => (e) => { ui[key] = e.target.value; ui.selected.clear(); draw(); };
  const filters = panel(null,
    h('div', { class: 'fields' },
      field(t('بحث برقم الغرفة أو اسم المقيم'), input({ type: 'search', value: ui.q, oninput: bind('q') }), 'wide'),
      field(t('البلوك'), select([['', t('الكل')], ...blocks(ui.base).map((b) => [b, b])], ui.block, { onchange: bind('block') })),
      field(t('الشركة'), select([['', t('الكل')], ...db.companies.map((c) => [c.id, c.name]), ['none', t('بدون شركة')]], ui.company, { onchange: bind('company') })),
      field(t('الحالة'), select([['', t('الكل')], ['empty', t('كل الفارغة')], ...statusOptions()], ui.status, { onchange: bind('status') })),
      field(t('الترتيب'), select([['block', t('حسب البلوك')], ['company', t('حسب الشركة')]], ui.group, { onchange: bind('group') }))),
    h('div', { class: 'row tools' },
      btn(t('+ إضافة غرف'), addRooms, 'primary'),
      btn(ui.selecting ? t('إنهاء التحديد') : t('تعديل جماعي'), () => { ui.selecting = !ui.selecting; ui.selected.clear(); render(); }),
      btn(t('لصق من إكسل'), importRooms),
      btn(t('تصدير'), () => exportCsv('rooms', [[t('القاعدة'), t('البلوك'), t('رقم الغرفة'), t('الشركة'), t('الحالة'), teamName(0), teamName(1), t('الحاضر الآن'), t('ملاحظة'), t('آخر تغيير')],
        ...filteredRooms().map((r) => [baseName(r.base), r.block, r.num, r.company ? companyName(r.company) : '', t(STATUSES[r.status]), ...residents(r), presentNow(r)?.name ?? '', r.note, r.since])]))));
  const selection = ui.selecting && h('div', { class: 'alert sticky' }, h('b', { id: 'selCount' }),
    btn(t('تغيير الحالة أو الشركة'), bulkEdit, 'primary'), btn(t('حذف'), bulkDelete, 'danger'));
  draw();
  ui.redraw = draw;
  queueMicrotask(() => { const n = $('selCount'); if (n) n.textContent = t`${ui.selected.size} محددة`; });
  return [baseSwitch(), filters, selection, list];
}

function addRooms() {
  const base = select(baseOptions(), ui.base);
  const [block, blockBox] = combo({ required: true, placeholder: 'Block E', value: ui.block }, () => blocks(''));
  const prefix = input({ placeholder: 'b', maxlength: 8 });
  const from = input({ required: true, inputmode: 'numeric', placeholder: '801' });
  const to = input({ inputmode: 'numeric', placeholder: '840' });
  const company = select(companyOptions(), '');
  const status = select(statusOptions(), 'ready');
  openDialog(t('إضافة غرف'), [
    h('div', { class: 'fields' }, baseField(base, 'wide'), field(t('البلوك'), blockBox, 'wide'),
      field(t('حرف قبل الرقم (اختياري)'), prefix, 'wide'), field(t('من رقم'), from), field(t('إلى رقم (اتركه لغرفة واحدة)'), to),
      field(t('الشركة'), company), field(t('الحالة'), status)),
  ], () => {
    const nums = roomRange(prefix.value, from.value, to.value);
    const name = clean(block.value);
    if (!nums || !name) { toast(t('تأكد من اسم البلوك والأرقام (500 غرفة كحد أقصى في المرة)')); return false; }
    let added = 0;
    for (const num of nums) {
      if (findRoom(db.rooms, base.value, name, num)) continue;
      db.rooms.push({ id: uid(), base: base.value, block: name, num, company: company.value, status: status.value, occupant: '', occupant2: '', note: '', since: today(), history: [] });
      added++;
    }
    save();
    toast(t`أُضيفت ${added} غرفة${added < nums.length ? t`، و${nums.length - added} موجودة من قبل` : ''}`);
  }, t('إضافة'));
}

const importError = ([line, kind, value]) => ({
  base: t`السطر ${line}: القاعدة «${value}» غير معروفة`,
  room: t`السطر ${line}: البلوك أو رقم الغرفة ناقص`,
  status: t`السطر ${line}: الحالة «${value}» غير معروفة`,
})[kind];

function importRooms() {
  const area = h('textarea', { rows: 8, required: true, placeholder: t('Base 1\tBlock E\tb820\tاسم الشركة\tمشغولة\tمقيم الفوج أ\tمقيم الفوج ب'), dir: 'auto' });
  openDialog(t('لصق من إكسل'), [
    h('p', { class: 'hint' }, t`انسخ الأعمدة بهذا الترتيب: القاعدة، البلوك، رقم الغرفة، الشركة، الحالة، مقيم الفوج أ، مقيم الفوج ب. الأربعة الأخيرة اختيارية. الحالات: ${Object.values(STATUSES).map((n) => t(n)).join(t('، '))}. الغرفة الموجودة تُحدَّث.`),
    area,
  ], () => {
    const { rows, errors } = parseRooms(area.value, db.bases, Object.fromEntries(Object.entries(STATUSES).map(([k, name]) => [k, FR[name]])));
    if (errors.length) { alert(t`لم يُستورد شيء. صحّح:\n${errors.slice(0, 10).map(importError).join('\n')}`); return false; }
    for (const { given, ...row } of rows) {
      let company = '';
      if (row.company) {
        let c = db.companies.find((x) => sameText(x.name, row.company));
        if (!c) db.companies.push(c = { id: uid(), name: row.company });
        company = c.id;
      }
      const old = findRoom(db.rooms, row.base, row.block, row.num);
      const occupant = row.status === 'occupied' ? row.occupant : '';
      const occupant2 = row.status === 'occupied' ? row.occupant2 : '';
      // الخانة الفارغة لا تغيّر ما هو مسجل
      if (old) applyRoom(old, { status: given ? row.status : old.status, company: row.company ? company : old.company, occupant: occupant || old.occupant, occupant2: occupant2 || old.occupant2 || '' });
      else db.rooms.push({ id: uid(), ...row, company, occupant, occupant2, note: '', since: today(), history: [] });
    }
    save();
    toast(t`تم استيراد ${rows.length} غرفة`);
  }, t('استيراد'));
}

// يطبّق التغييرات ويسجّلها في تاريخ الغرفة
function applyRoom(room, next) {
  const changes = [];
  if (next.status && next.status !== room.status) { changes.push(t`الحالة: ${t(STATUSES[room.status])} ← ${t(STATUSES[next.status])}`); room.since = today(); }
  if (next.company !== undefined && next.company !== room.company) changes.push(t`الشركة: ${companyName(next.company)}`);
  for (const [key, team] of [['occupant', 0], ['occupant2', 1]]) {
    const before = room[key] || '';
    if (next[key] !== undefined && next[key] !== before) changes.push(`${teamName(team)} — ${next[key] ? t`المقيم: ${next[key]}` : t`مغادرة: ${before}`}`);
  }
  Object.assign(room, next);
  if (room.status !== 'occupied') { room.occupant = ''; room.occupant2 = ''; }
  if (changes.length) logRoom(room, changes.join(' · '));
}

function editRoom(room) {
  let status = room.status;
  const num = input({ required: true, value: room.num });
  const block = input({ required: true, value: room.block });
  const base = select(baseOptions(), room.base);
  const company = select(companyOptions(), room.company);
  const occupant = input({ value: room.occupant, placeholder: t('الاسم (اختياري)') });
  const occupant2 = input({ value: room.occupant2 || '', placeholder: t('الاسم (اختياري)') });
  const present = presentNow(room);
  const teamField = (team, control) => field(present?.team === team ? `${teamName(team)} — ${t('حاضر الآن')} ✅` : teamName(team), control, 'wide');
  const note = h('textarea', { rows: 2, placeholder: t('مثلاً: المكيف معطل') });
  note.value = room.note;
  const occField = h('div', { class: 'fields wide' }, teamField(0, occupant), teamField(1, occupant2));
  const choices = h('div', { class: 'choices', role: 'group', 'aria-label': t('حالة الغرفة') }, statusOptions().map(([k, label]) => h('button', {
    type: 'button', class: `b-${k}`, 'aria-pressed': String(k === status),
    onclick: (e) => {
      status = k;
      for (const b of choices.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      occField.hidden = k !== 'occupied';
    },
  }, label)));
  occField.hidden = status !== 'occupied';
  const history = [...room.history].reverse();
  const faults = db.issues.filter((f) => f.room === room.id && f.status !== 'done');
  const requests = db.requests.filter((q) => q.room === room.id && q.status === 'pending');
  openDialog(t`غرفة ${room.num}`, [
    choices,
    h('p', { class: 'hint' }, t`${t(STATUSES[room.status])} منذ ${room.since}`),
    h('div', { class: 'fields' }, occField, field(t('الشركة'), company, 'wide'), field(t('ملاحظة / سبب العطل'), note, 'wide')),
    requests.length > 0 && h('p', { class: 'alert' }, t`طلبات منتظرة: ${requests.map(linesText).join(' | ')}`),
    faults.length > 0 && h('p', { class: 'alert' }, t`🛠 بلاغات: ${faults.map((f) => `${t(f.kind)}: ${f.text} (${t(ISSUE_STATUS[f.status])})`).join(' | ')}`),
    h('div', { class: 'row' }, btn(t('+ بلاغ عطل'), () => { $('dialog').close(); editIssue(room); }), btn(t('+ طلب للمقيم'), () => { $('dialog').close(); editRequest(room); })),
    h('details', null, h('summary', null, t('رقم الغرفة وموقعها')), h('div', { class: 'fields' }, field(t('رقم الغرفة'), num), field(t('البلوك'), block), baseField(base, 'wide')),
      btn(t('حذف الغرفة'), () => {
        if (!confirm(t`حذف الغرفة ${room.num} نهائياً؟`)) return;
        removeRooms(new Set([room.id]));
        $('dialog').close();
        render();
      }, 'danger block')),
    history.length > 0 && h('details', null, h('summary', null, t('سجل الغرفة')), h('ul', { class: 'history' }, history.map((l) => h('li', null, h('small', null, [l.date, l.sup].filter(Boolean).join(' · ')), ` ${l.text}`)))),
  ], () => {
    const next = { num: clean(num.value), block: clean(block.value), base: base.value };
    if (!next.num || !next.block) return false;
    if (findRoom(db.rooms, next.base, next.block, next.num, room.id)) { toast(t('هذا الرقم موجود في نفس البلوك')); return false; }
    applyRoom(room, { ...next, status, company: company.value, occupant: clean(occupant.value), occupant2: clean(occupant2.value), note: note.value.trim() });
    save();
  });
}

function removeRooms(ids) {
  db.rooms = db.rooms.filter((r) => !ids.has(r.id));
  db.requests = db.requests.filter((q) => !(ids.has(q.room) && q.status === 'pending'));
  db.issues = db.issues.filter((f) => !(ids.has(f.room) && f.status !== 'done'));
  save();
}

function bulkEdit() {
  if (!ui.selected.size) return toast(t('حدد الغرف أولاً'));
  const status = select([['', t('بدون تغيير')], ...statusOptions()], '');
  const company = select([['keep', t('بدون تغيير')], ...companyOptions()], 'keep');
  openDialog(t`تعديل ${ui.selected.size} غرفة`, h('div', { class: 'fields' }, field(t('الحالة'), status, 'wide'), field(t('الشركة'), company, 'wide')), () => {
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
  if (!ui.selected.size) return toast(t('حدد الغرف أولاً'));
  if (!confirm(t`حذف ${ui.selected.size} غرفة نهائياً؟`)) return;
  removeRooms(ui.selected);
  ui.selected.clear();
  ui.selecting = false;
  render();
}

// ---------- الطلبات ----------
const REQ = { pending: 'منتظرة', done: 'تم تسليمها', cancelled: 'ملغاة' };

function editRequest(room) {
  const rooms = sortRooms(inBase(db.rooms));
  if (!rooms.length) return toast(t('أضف الغرف أولاً'));
  const [pick, pickBox] = combo({ required: true, placeholder: t('اكتب رقم الغرفة واختر'), value: room ? roomLabel(room) : '' }, () => rooms.map(roomLabel));
  const qtys = db.items.map((i) => [i.id, input({ type: 'number', min: 0, max: 999, inputmode: 'numeric', placeholder: '0' })]);
  const other = input({ placeholder: t('مثلاً: مصباح، خزانة…') });
  const date = input({ type: 'date', value: today(), required: true });
  openDialog(t('طلب جديد'), [
    h('div', { class: 'fields' }, field(t('الغرفة'), pickBox, 'wide'),
      qtys.map(([id, el]) => field(itemName(id), el)),
      field(t('أشياء أخرى'), other, 'wide'), field(t('تاريخ الطلب'), date, 'wide')),
  ], () => {
    const text = clean(pick.value);
    const matches = matchRooms(rooms, text);
    if (matches.length !== 1) { toast(matches.length ? t('الرقم موجود في أكثر من بلوك، اختر من القائمة') : t('الغرفة غير موجودة')); return false; }
    const lines = qtys.map(([item, el]) => ({ item, qty: Math.floor(Number(el.value)) })).filter((l) => l.qty > 0);
    if (!lines.length && !clean(other.value)) { toast(t('أدخل كمية أو اكتب الطلب')); return false; }
    db.requests.push({ id: uid(), base: matches[0].base, room: matches[0].id, label: roomLabel(matches[0]), lines, other: clean(other.value), date: date.value, status: 'pending', doneDate: '', ...stamp() });
    logRoom(matches[0], t`طلب: ${linesText(db.requests.at(-1))}`);
    save();
    toast(t('سُجّل الطلب'));
  });
}

function deliver(q) {
  const date = input({ type: 'date', value: today(), required: true });
  const deduct = input({ type: 'checkbox' });
  deduct.checked = q.lines.length > 0;
  const { balance } = stock(db.moves);
  openDialog(t('تسليم الطلب'), [
    h('p', null, `${q.label}: ${linesText(q)}`),
    q.lines.length > 0 && table([t('الصنف'), t('المطلوب'), t('في المخزن')], q.lines.map((l) => [itemName(l.item), l.qty, balance[l.item] ?? 0])),
    h('div', { class: 'fields' }, field(t('تاريخ التسليم'), date, 'wide')),
    q.lines.length > 0 && h('label', { class: 'check' }, deduct, t('خصم الكمية من المخزن')),
  ], () => {
    if (deduct.checked) {
      const room = roomById(q.room);
      const moves = q.lines.map((l, i) => ({ id: uid(), item: l.item, type: 'out', qty: l.qty, date: date.value, ts: Date.now() + i, base: room?.base ?? '', note: t`غرفة ${q.label}`, req: q.id, ...stamp() }));
      if (!allowedChange(db.moves, [...db.moves, ...moves])) { toast(t('الرصيد لا يكفي. سجّل الدخول للمخزن، أو ألغِ الخصم')); return false; }
      db.moves.push(...moves);
    }
    q.status = 'done';
    q.doneDate = date.value;
    const room = roomById(q.room);
    if (room) logRoom(room, t`تسليم: ${linesText(q)}`);
    save();
  }, t('تأكيد التسليم'));
}

function requestsView() {
  const list = inBase(db.requests).filter((q) => q.status === ui.reqStatus)
    .sort((a, b) => b.date.localeCompare(a.date));
  const company = (q) => { const r = roomById(q.room); return r ? companyName(r.company) : ''; };
  const need = {};
  if (ui.reqStatus === 'pending') for (const q of list) for (const l of q.lines) need[l.item] = (need[l.item] ?? 0) + l.qty;
  const { balance } = stock(db.moves);
  const undo = (q) => {
    if (!confirm(t('إرجاع الطلب إلى المنتظرة؟ تُلغى حركات المخزن المرتبطة به.'))) return;
    const moves = db.moves.filter((m) => m.req !== q.id);
    if (!allowedChange(db.moves, moves)) return toast(t('لا يمكن التراجع: الرصيد سيصبح سالباً'));
    db.moves = moves;
    q.status = 'pending';
    q.doneDate = '';
    save();
    render();
  };
  return [
    baseSwitch(),
    h('div', { class: 'segmented', role: 'group' }, Object.entries(REQ).map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(ui.reqStatus === k), onclick: () => { ui.reqStatus = k; render(); } }, t(label)))),
    h('div', { class: 'row tools' }, btn(t('+ طلب جديد'), () => editRequest(), 'primary'),
      btn(t('تصدير'), () => exportCsv('requests', [[t('التاريخ'), t('الغرفة والبلوك'), t('الشركة'), t('الطلب'), t('الحالة'), t('تاريخ التسليم')], ...list.map((q) => [q.date, q.label, company(q), linesText(q), t(REQ[q.status]), q.doneDate])]))),
    Object.keys(need).length > 0 && panel(t('مجموع المطلوب مقارنة بالمخزن'), table([t('الصنف'), t('المطلوب'), t('في المخزن'), t('الناقص')],
      Object.entries(need).map(([id, n]) => [itemName(id), n, balance[id] ?? 0, Math.max(0, n - (balance[id] ?? 0)) || '—']))),
    ...list.map((q) => h('div', { class: 'panel card' },
      h('div', null, h('strong', null, q.label), h('small', null, `${company(q)} · ${q.date}${q.doneDate ? t` · سُلّم ${q.doneDate}` : ''}${q.sup ? ` · ${q.sup}` : ''}`)),
      h('p', null, linesText(q)),
      h('div', { class: 'row' },
        q.status === 'pending' && btn(t('تسليم'), () => deliver(q), 'primary'),
        q.status === 'pending' && btn(t('إلغاء'), () => { if (confirm(t('إلغاء هذا الطلب؟'))) { q.status = 'cancelled'; save(); render(); } }, 'danger'),
        q.status !== 'pending' && btn(t('إرجاع إلى المنتظرة'), () => undo(q))))),
    !list.length && emptyNote(t`لا توجد طلبات ${t(REQ[ui.reqStatus])}`),
  ];
}

// ---------- المخزن ----------
function addMove(type, itemId) {
  const item = select(db.items.map((i) => [i.id, t(i.name)]), itemId ?? db.items[0]?.id);
  const qty = input({ type: 'number', min: type === 'count' ? 0 : 1, max: 100000, required: true, inputmode: 'numeric' });
  const date = input({ type: 'date', value: today(), max: today(), required: true });
  const base = select([['', '—'], ...baseOptions()], '');
  const note = input({ placeholder: { in: t('المورّد أو رقم الوصل'), out: t('إلى أين؟ من استلم؟'), count: t('من قام بالجرد') }[type] });
  const title = { in: t('دخول للمخزن'), out: t('خروج من المخزن'), count: t('جرد (العدد الموجود فعلاً)') }[type];
  openDialog(title, h('div', { class: 'fields' }, field(t('الصنف'), item, 'wide'), field(t('العدد'), qty), field(t('التاريخ'), date),
    type === 'out' && baseField(base, 'wide'), field(t('ملاحظة'), note, 'wide')), () => {
    const n = Math.floor(Number(qty.value));
    const move = { id: uid(), item: item.value, type, qty: n, date: date.value, ts: Date.now(), base: type === 'out' ? base.value : '', note: clean(note.value), req: '', ...stamp() };
    if (!allowedChange(db.moves, [...db.moves, move])) { toast(t('العدد أكبر من الموجود في المخزن')); return false; }
    db.moves.push(move);
    save();
    toast(t('سُجّلت العملية'));
  });
}

function renderStore() {
  const { balance, after } = stock(db.moves);
  const washing = inLaundry(db.washes);
  const totals = movementTotals(db.moves, ui.from, ui.to);
  const moves = sortMoves(db.moves).reverse().filter((m) => (!ui.moveItem || m.item === ui.moveItem)
    && (!ui.from || m.date >= ui.from) && (!ui.to || m.date <= ui.to));
  const bind = (key) => (e) => { ui[key] = e.target.value; render(); };
  const row = (m) => [m.date, itemName(m.item), h('span', { class: `tag t-${m.type}` }, t(MOVE_TYPES[m.type])), m.qty, after[m.id],
    [m.base && baseName(m.base), m.note, m.sup].filter(Boolean).join(' · '),
    !m.wash && btn(t('حذف'), () => {
      if (!confirm(t`حذف حركة «${t(MOVE_TYPES[m.type])} ${itemName(m.item)} ${m.qty}»؟`)) return;
      const rest = db.moves.filter((x) => x.id !== m.id);
      if (!allowedChange(db.moves, rest)) return toast(t('لا يمكن الحذف: الرصيد سيصبح سالباً'));
      db.moves = rest;
      save();
      render();
    }, 'danger small')];
  const pending = inBase(db.requests).filter((q) => q.status === 'pending').length;
  const sections = [['stock', t('المخزون'), lowItems().length], ['requests', t('الطلبات'), pending], ['laundry', t('المغسلة'), openBatches().length], ['moves', t('الحركة'), 0]];
  const head = h('div', { class: 'segmented', role: 'group' }, sections.map(([k, label, n]) => h('button', {
    type: 'button', 'data-section': k, 'aria-pressed': String(ui.storeTab === k), onclick: () => { ui.storeTab = k; render(); },
  }, label, n > 0 && h('span', { class: 'badge' }, String(n)))));
  if (ui.storeTab === 'requests') return [head, ...requestsView()];
  if (ui.storeTab === 'laundry') return [head, ...laundryView()];
  const alerts = Object.values(balance).some((n) => n < 0) && h('p', { class: 'alert' }, t('رصيد سالب: غالباً أخرج جهازان من نفس الصنف. قم بعملية «جرد» لتصحيحه.'));
  if (ui.storeTab === 'moves') return [head, alerts,
    panel(t('حركة المخزن'),
      h('div', { class: 'fields three' },
        field(t('من تاريخ'), input({ type: 'date', value: ui.from, onchange: bind('from') })),
        field(t('إلى تاريخ'), input({ type: 'date', value: ui.to, onchange: bind('to') })),
        field(t('الصنف'), select([['', t('كل الأصناف')], ...db.items.map((i) => [i.id, t(i.name)])], ui.moveItem, { onchange: bind('moveItem') }))),
      table([t('الصنف'), t('دخل'), t('خرج'), t('الرصيد الآن')], db.items.filter((i) => !ui.moveItem || i.id === ui.moveItem)
        .map((i) => [t(i.name), totals[i.id]?.in ?? 0, totals[i.id]?.out ?? 0, balance[i.id] ?? 0])),
      h('h2', { class: 'sub' }, t('سجل العمليات')),
      moves.length ? table([t('التاريخ'), t('الصنف'), t('العملية'), t('العدد'), t('الرصيد'), t('ملاحظة'), ''], moves.slice(0, 200).map(row)) : emptyNote(t('لا توجد عمليات')),
      moves.length > 200 && h('p', { class: 'hint' }, t('تظهر آخر 200 عملية. حدّد تاريخاً، أو صدّر الملف لرؤية الكل.')),
      btn(t('تصدير السجل'), () => exportCsv('store', [[t('التاريخ'), t('الصنف'), t('العملية'), t('العدد'), t('الرصيد'), t('القاعدة'), t('ملاحظة')],
        ...moves.map((m) => [m.date, itemName(m.item), t(MOVE_TYPES[m.type]), m.qty, after[m.id], m.base ? baseName(m.base) : '', m.note])]), 'ghost block')),
  ];
  return [head, alerts,
    h('p', { class: 'hint' }, t('مخزن مشترك بين كل القواعد.')),
    h('div', { class: 'row tools' }, btn(t('+ دخول'), () => addMove('in'), 'primary'), btn(t('− خروج'), () => addMove('out')), btn(t('جرد'), () => addMove('count'))),
    h('div', { class: 'stock' }, db.items.map((i) => {
      const n = balance[i.id] ?? 0;
      return h('div', { class: `sum${i.min > 0 && n <= i.min ? ' warn' : ''}` }, h('span', null, t(i.name)), h('b', null, String(n)),
        washing.store[i.id] > 0 && h('small', null, t`في المغسلة: ${washing.store[i.id]}`),
        i.min > 0 && n <= i.min && h('small', null, t`الحد الأدنى ${i.min}`));
    })),
    nameList('items', t('أصناف المخزن (والحد الأدنى للتنبيه)'), db.items, {
      show: (v) => t(v),
      add: { min: 0 },
      used: (i) => db.moves.some((m) => m.item === i.id) || db.washes.some((w) => w.lines.some((l) => l.item === i.id)) || db.requests.some((q) => q.lines.some((l) => l.item === i.id)),
      extra: (i) => input({ type: 'number', class: 'min', min: 0, value: i.min, 'aria-label': t`الحد الأدنى: ${t(i.name)}`, onchange: (e) => { i.min = Math.max(0, Math.floor(Number(e.target.value)) || 0); e.target.value = i.min; save(); render(); } }),
    }),
  ];
}

// ---------- تبديل الأفواج ----------
// لكل شركة: موعد التبديل والغرف المعنية به
function changeovers(base) {
  return db.companies.map((company) => {
    const next = changeover(company.rotation, today());
    const list = next ? sortRooms(db.rooms.filter((r) => r.base === base && r.company === company.id && r.status === 'occupied' && residents(r).some(Boolean))) : [];
    return { company, next, list };
  }).filter((c) => c.list.length).sort((a, b) => a.next.daysLeft - b.next.daysLeft);
}

const LINEN = ['sheet', 'pillowcase', 'towel-l', 'towel-s'];

function changeDialog(company, next, list) {
  const rows = list.map((r) => [roomLabel(r), residents(r)[next.leaving] || '—', residents(r)[next.arriving] || '—']);
  const arriving = list.filter((r) => residents(r)[next.arriving]).length;
  const { balance } = stock(db.moves);
  const items = db.items.filter((i) => LINEN.includes(i.id));
  const text = [t`تبديل ${company.name} — ${baseName(ui.base)} — ${next.date}`, ...rows.map(([room, out, come]) => `${room}: ${out} ← ${come}`)].join('\n');
  openDialog(t`تبديل ${company.name}`, [
    h('p', { class: 'hint' }, t`يوم التبديل: ${next.date}`),
    table([t('الغرفة'), t('يغادر'), t('يصل')], rows),
    arriving > 0 && items.length > 0 && [h('h2', { class: 'sub' }, t`للتحضير (قطعة لكل واصل: ${arriving})`),
      table([t('الصنف'), t('المطلوب'), t('في المخزن'), t('الناقص')], items.map((i) => [t(i.name), arriving, balance[i.id] ?? 0, Math.max(0, arriving - (balance[i.id] ?? 0)) || '—']))],
    h('div', { class: 'row tools' }, btn(t('نسخ'), () => copyText(text), 'primary'),
      btn(t('تصدير'), () => exportCsv('changeover', [[t('الغرفة'), t('يغادر'), t('يصل')], ...rows]))),
  ]);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast(t('تم النسخ')); }
  catch { toast(t('تعذّر النسخ على هذا الجهاز')); }
}

// ---------- المغسلة ----------
const openBatches = () => db.washes.filter((w) => w.kind === 'send' && batchStatus(w, db.washes).open);
const sourceName = (source) => (source === 'store' ? t('من المخزن') : t('من الغرف'));

function sendWash(source) {
  const qtys = db.items.map((i) => [i.id, input({ type: 'number', min: 0, max: 100000, inputmode: 'numeric', placeholder: '0' })]);
  const date = input({ type: 'date', value: today(), max: today(), required: true });
  const note = input({ placeholder: t('المغسلة أو رقم الوصل') });
  const base = select(baseOptions(), ui.base);
  const rooms = input({ placeholder: t('مثلاً: b809, b810') });
  const picks = h('div', { class: 'picks' });
  // اختيار الغرف الفارغة باللمس بدل كتابتها
  const drawPicks = () => picks.replaceChildren(...sortRooms(db.rooms.filter((r) => r.base === base.value && r.status !== 'occupied'))
    .map((r) => h('label', null, h('input', { type: 'checkbox', value: r.id }), r.num)));
  base.addEventListener('change', drawPicks);
  drawPicks();
  const balance = stock(db.moves).balance;
  openDialog(source === 'store' ? t('إرسال أفرشة من المخزن') : t('إرسال أفرشة من الغرف'), [
    source === 'rooms' && h('div', { class: 'fields' }, baseField(base, 'wide'), field(t('أرقام الغرف (اختياري)'), rooms, 'wide')),
    source === 'rooms' && h('details', null, h('summary', null, t('اختر من الغرف الفارغة')), picks),
    h('p', { class: 'hint' }, source === 'store' ? t('تُنقص من رصيد المخزن، وتعود إليه عند استلامها.') : t('لا تغيّر رصيد المخزن، إلا إذا وضعتها فيه عند استلامها.')),
    h('div', { class: 'fields' }, qtys.map(([id, el]) => field(source === 'store' ? `${itemName(id)} (${balance[id] ?? 0})` : itemName(id), el)),
      field(t('التاريخ'), date, 'wide'), field(t('ملاحظة'), note, 'wide')),
  ], () => {
    const lines = qtys.map(([item, el]) => ({ item, qty: Math.floor(Number(el.value)) })).filter((l) => l.qty > 0);
    if (!lines.length) { toast(t('أدخل كمية واحدة على الأقل')); return false; }
    const id = uid();
    const picked = source === 'rooms' ? [...picks.querySelectorAll('input:checked')].map((el) => roomById(el.value)) : [];
    const moves = source === 'store' ? lines.map((l, i) => ({ id: uid(), item: l.item, type: 'wash', qty: l.qty, date: date.value, ts: Date.now() + i, base: '', note: clean(note.value), req: '', wash: id, ...stamp() })) : [];
    if (!allowedChange(db.moves, [...db.moves, ...moves])) { toast(t('العدد أكبر من الموجود في المخزن')); return false; }
    const names = [...picked.map((r) => r.num), source === 'rooms' ? clean(rooms.value) : ''].filter(Boolean).join(', ');
    db.washes.push({ id, kind: 'send', source, base: source === 'rooms' ? base.value : '', rooms: names, note: clean(note.value), date: date.value, lines, ...stamp() });
    db.moves.push(...moves);
    for (const room of picked) logRoom(room, t('أُرسلت أفرشتها إلى المغسلة'));
    save();
    toast(t('سُجّلت العملية'));
  }, t('إرسال'));
}

function receiveWash(send) {
  const status = batchStatus(send, db.washes);
  const rows = status.lines.filter((l) => l.left > 0).map((l) => ({
    ...l,
    backIn: input({ type: 'number', min: 0, max: l.left, value: l.left, inputmode: 'numeric', 'aria-label': `${itemName(l.item)}: ${t('رجع')}` }),
    badIn: input({ type: 'number', min: 0, max: l.left, value: 0, inputmode: 'numeric', 'aria-label': `${itemName(l.item)}: ${t('تالف أو مفقود')}` }),
  }));
  const date = input({ type: 'date', value: today(), min: send.date, required: true });
  const to = select([['store', t('إلى المخزن')], ['rooms', t('إلى الغرف مباشرة')]], send.source);
  openDialog(t('استلام من المغسلة'), [
    table([t('الصنف'), t('الباقي'), t('رجع'), t('تالف أو مفقود')], rows.map((r) => [itemName(r.item), r.left, r.backIn, r.badIn])),
    h('p', { class: 'hint' }, t('ما لم يرجع ولم يتلف يبقى في المغسلة لاستلامه لاحقاً.')),
    h('div', { class: 'fields' }, send.source === 'rooms' && field(t('أين وُضعت؟'), to, 'wide'), field(t('تاريخ الاستلام'), date, 'wide')),
  ], () => {
    const lines = rows.map((r) => ({ item: r.item, back: Math.floor(Number(r.backIn.value)) || 0, bad: Math.floor(Number(r.badIn.value)) || 0, left: r.left }));
    if (lines.some((l) => l.back < 0 || l.bad < 0 || l.back + l.bad > l.left)) { toast(t('الراجع والتالف أكثر من الباقي')); return false; }
    const got = lines.filter((l) => l.back + l.bad > 0).map(({ item, back, bad }) => ({ item, back, bad }));
    if (!got.length) { toast(t('أدخل كمية واحدة على الأقل')); return false; }
    const id = uid();
    const dest = send.source === 'store' ? 'store' : to.value;
    db.washes.push({ id, kind: 'receive', batch: send.id, to: dest, date: date.value, lines: got, ...stamp() });
    if (dest === 'store') {
      db.moves.push(...got.filter((l) => l.back).map((l, i) => ({ id: uid(), item: l.item, type: 'back', qty: l.back, date: date.value, ts: Date.now() + i, base: '', note: send.note, req: '', wash: id, ...stamp() })));
    }
    save();
    toast(t('سُجّلت العملية'));
  }, t('تأكيد الاستلام'));
}

function deleteBatch(send) {
  if (!confirm(t('حذف هذه الدفعة مع استلاماتها وحركاتها في المخزن؟'))) return;
  const ids = new Set(db.washes.filter((w) => w.id === send.id || w.batch === send.id).map((w) => w.id));
  const moves = db.moves.filter((m) => !ids.has(m.wash));
  if (!allowedChange(db.moves, moves)) return toast(t('لا يمكن الحذف: الرصيد سيصبح سالباً'));
  db.moves = moves;
  db.washes = db.washes.filter((w) => !ids.has(w.id));
  save();
  render();
}

function batchCard(send) {
  const { lines, open } = batchStatus(send, db.washes);
  const title = [sourceName(send.source), send.base && multiBase() && baseName(send.base)].filter(Boolean).join(' — ');
  const days = Math.round((Date.parse(today()) - Date.parse(send.date)) / 86400000);
  const slip = [t`وصل مغسلة — ${send.date} — ${title}`, send.rooms && t`الغرف: ${send.rooms}`, ...lines.map((l) => `${itemName(l.item)}: ${l.sent}`), send.note].filter(Boolean).join('\n');
  return h('div', { class: `panel card${open && days >= 7 ? ' urgent' : ''}` },
    h('div', null, h('strong', null, title), h('small', null, [send.date, open && age(send.date), send.note, send.sup].filter(Boolean).join(' · '))),
    send.rooms && h('p', { class: 'hint' }, t`الغرف: ${send.rooms}`),
    table([t('الصنف'), t('أُرسل'), t('رجع'), t('تالف أو مفقود'), t('الباقي')], lines.map((l) => [itemName(l.item), l.sent, l.back, l.bad || '—', l.left])),
    h('div', { class: 'row tools' },
      open && btn(t('استلام'), () => receiveWash(send), 'primary'),
      btn(t('نسخ الوصل'), () => copyText(slip)),
      btn(t('حذف'), () => deleteBatch(send), 'danger')));
}

function laundryView() {
  const sends = db.washes.filter((w) => w.kind === 'send').sort((a, b) => a.date.localeCompare(b.date));
  const open = sends.filter((w) => batchStatus(w, db.washes).open);
  const closed = sends.filter((w) => !open.includes(w)).reverse();
  const washing = inLaundry(db.washes);
  const month = today().slice(0, 7);
  const lost = {};
  for (const r of db.washes) if (r.kind === 'receive' && r.date.startsWith(month)) for (const l of r.lines) if (l.bad) lost[l.item] = (lost[l.item] ?? 0) + l.bad;
  const waiting = db.items.filter((i) => washing.store[i.id] || washing.rooms[i.id]);
  return [
    h('div', { class: 'row tools' }, btn(t('+ من المخزن'), () => sendWash('store'), 'primary'), btn(t('+ من الغرف'), () => sendWash('rooms'), 'primary')),
    waiting.length > 0 && panel(t('في المغسلة الآن'), table([t('الصنف'), t('من المخزن'), t('من الغرف'), t('المجموع')],
      waiting.map((i) => [t(i.name), washing.store[i.id] ?? 0, washing.rooms[i.id] ?? 0, (washing.store[i.id] ?? 0) + (washing.rooms[i.id] ?? 0)]))),
    Object.keys(lost).length > 0 && h('p', { class: 'alert' }, t`تالف أو مفقود هذا الشهر: ${Object.entries(lost).map(([id, n]) => `${itemName(id)} ×${n}`).join(t('، '))}`),
    ...open.map(batchCard),
    !open.length && emptyNote(t('لا يوجد شيء في المغسلة')),
    closed.length > 0 && fold('washed', t`الدفعات المستلمة (${closed.length})`, closed.slice(0, 30).map(batchCard)),
    sends.length > 0 && btn(t('تصدير سجل المغسلة'), () => exportCsv('laundry', [[t('التاريخ'), t('المصدر'), t('القاعدة'), t('الغرف'), t('الصنف'), t('أُرسل'), t('رجع'), t('تالف أو مفقود'), t('الباقي'), t('ملاحظة')],
      ...sends.flatMap((w) => batchStatus(w, db.washes).lines.map((l) => [w.date, sourceName(w.source), w.base ? baseName(w.base) : '', w.rooms, itemName(l.item), l.sent, l.back, l.bad, l.left, w.note]))]), 'ghost block'),
  ];
}

// ---------- تقرير اليوم ----------
// بلا أسماء المقيمين: التقرير يخرج من التطبيق
function reportText() {
  const lines = [t`تقرير الإقامة — ${today()}`];
  for (const base of sortedBases()) {
    const c = countRooms(db.rooms.filter((r) => r.base === base.id));
    lines.push('', `▪️ ${base.name}`, t`الغرف: ${c.total} · مشغولة: ${c.occupied} · فارغة: ${c.empty}`,
      Object.entries(STATUSES).filter(([k]) => k !== 'occupied').map(([k, name]) => `${t(name)}: ${c[k]}`).join(' · '));
    const faults = db.issues.filter((f) => f.base === base.id && f.status !== 'done');
    if (faults.length) lines.push(t`أعطال لم تُصلَح (${faults.length}):`, ...faults.map((f) => `- ${f.urgent ? '⚠️ ' : ''}${f.label}: ${t(f.kind)} — ${f.text} (${t(ISSUE_STATUS[f.status])})`));
    for (const { company, next, list } of changeovers(base.id)) lines.push(t`🔄 تبديل ${company.name}: ${next.date} (${list.length} غرفة)`);
    const requests = db.requests.filter((q) => q.base === base.id && q.status === 'pending');
    if (requests.length) lines.push(t`طلبات منتظرة (${requests.length}):`, ...requests.map((q) => `- ${q.label}: ${linesText(q)}`));
  }
  const { balance } = stock(db.moves);
  const low = lowItems();
  if (low.length) lines.push('', t`أصناف قاربت على النفاد: ${low.map((i) => `${t(i.name)} (${balance[i.id] ?? 0})`).join(t('، '))}`);
  const washing = inLaundry(db.washes);
  for (const [source, label] of [['store', t('في المغسلة من المخزن')], ['rooms', t('في المغسلة من الغرف')]]) {
    const list = db.items.filter((i) => washing[source][i.id]).map((i) => `${t(i.name)} ×${washing[source][i.id]}`);
    if (list.length) lines.push(`${label}: ${list.join(t('، '))}`);
  }
  return lines.join('\n');
}

function dailyReport() {
  const area = h('textarea', { rows: 14, readonly: true, dir: 'auto', 'aria-label': t('📋 تقرير اليوم') });
  area.value = reportText();
  openDialog(t('📋 تقرير اليوم'), [area, h('div', { class: 'row tools' },
    btn(t('نسخ'), async () => {
      try { await navigator.clipboard.writeText(area.value); toast(t('تم النسخ')); }
      catch { area.select(); toast(t('حُدِّد النص، انسخه يدوياً')); }
    }, 'primary'),
    h('a', { class: 'btn ghost', href: `https://wa.me/?text=${encodeURIComponent(area.value)}`, target: '_blank', rel: 'noopener' }, t('إرسال عبر واتساب')))]);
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
  try { data = upgrade(JSON.parse(await file.text())); } catch { data = null; }
  if (!isValidState(data)) return toast(t('الملف ليس نسخة احتياطية صالحة'));
  if (!confirm(t`استبدال كل البيانات الحالية (${db.rooms.length} غرفة) بالنسخة (${data.rooms.length} غرفة)${config ? t(' على كل الأجهزة') : ''}؟`)) return;
  db = data;
  save();
  render();
  toast(t('تمت الاستعادة'));
}

function nameList(id, title, list, { used, extra, add, remove, sorted, show = (v) => v }) {
  const name = input({ placeholder: t('الاسم'), required: true });
  return fold(id, `${title} (${list.length})`,
    h('ul', { class: 'names' }, (sorted ? sorted() : list).map((x) => h('li', null,
      input({ value: show(x.name), 'aria-label': t`${title}: الاسم`, onchange: (e) => {
        const v = clean(e.target.value);
        if (v === show(x.name)) return;
        if (!v || list.some((y) => y !== x && sameText(y.name, v))) { e.target.value = show(x.name); return toast(t('الاسم فارغ أو مكرر')); }
        x.name = v;
        save();
        toast(t('حُفظ'));
      } }),
      extra?.(x),
      used && btn(t('حذف'), () => {
        if (used(x)) return toast(t('لا يمكن الحذف: مستعمل في غرف أو طلبات أو في المخزن'));
        if (!confirm(t`حذف «${show(x.name)}»؟`)) return;
        list.splice(list.indexOf(x), 1);
        save();
        render();
      }, 'danger small'),
      remove && list.length > 1 && btn(t('حذف'), () => remove(x), 'danger small')))),
    add && h('form', { class: 'row addline', onsubmit: (e) => {
      e.preventDefault();
      const v = clean(name.value);
      if (!v || list.some((y) => sameText(y.name, v))) return toast(t('الاسم فارغ أو مكرر'));
      list.push({ id: uid(), name: v, ...add });
      save();
      render();
    } }, name, h('button', { type: 'submit', class: 'btn primary' }, t('إضافة'))));
}

const THEMES = { brown: 'بنّي', teal: 'زمردي', ocean: 'محيط', sunset: 'غروب', night: 'ليلي 🌙' };
function applyTheme() {
  if (!Object.hasOwn(THEMES, prefs.theme)) prefs.theme = 'brown';
  document.documentElement.dataset.theme = prefs.theme;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}

function removeBase(base) {
  const rooms = new Set(db.rooms.filter((r) => r.base === base.id).map((r) => r.id));
  if (!confirm(rooms.size ? t`حذف «${base.name}» ومعها ${rooms.size} غرفة وطلباتها وبلاغاتها؟ لا يمكن التراجع.` : t`حذف «${base.name}»؟`)) return;
  removeRooms(rooms);
  db.bases.splice(db.bases.indexOf(base), 1);
  db.requests = db.requests.filter((q) => q.base !== base.id);
  db.issues = db.issues.filter((f) => f.base !== base.id);
  save();
  render();
}

function syncPanel() {
  if (!config) return panel(t('المزامنة بين الأجهزة'), h('p', { class: 'hint' }, t('غير مفعّلة بعد: البيانات على هذا الجهاز فقط. خطوات التفعيل في ملف README.')));
  return panel(t('المزامنة بين الأجهزة'),
    h('p', null, t`✅ متصل بحساب: ${user?.email ?? ''}`),
    btn(t('تسجيل الخروج من هذا الجهاز'), async () => {
      if (syncState !== 'online' && !confirm(t('قد توجد تعديلات لم تُرفع بعد وستضيع. متابعة؟'))) return;
      if (syncState === 'online' && !confirm(t('تسجيل الخروج؟ تُمسح البيانات من هذا الجهاز وتبقى في الحساب.'))) return;
      await sync.logout();
      localStorage.removeItem(KEY);
      localStorage.removeItem('iqama.linked');
      location.reload();
    }, 'danger block'));
}

function devicePanel() {
  const name = input({ value: prefs.me, placeholder: t('اكتب اسمك'), maxlength: 30, onchange: (e) => { prefs.me = clean(e.target.value); savePrefs(); toast(t('حُفظ')); } });
  return panel(t('هذا الجهاز'), h('div', { class: 'fields' }, field(t('اسم المشرف (يظهر بجانب ما تسجله)'), name, 'wide')));
}

function renderSettings() {
  return [
    devicePanel(),
    syncPanel(),
    nameList('companies', t('الشركات المتعاقدة'), db.companies, { add: { rotation: '' }, extra: (c) => field(t('يوم وصول الفوج أ'), input({ type: 'date', value: c.rotation || '', onchange: (e) => { c.rotation = e.target.value; save(); toast(t('حُفظ')); } }), 'anchor'), used: (c) => db.rooms.some((r) => r.company === c.id) }),
    nameList('bases', t('القواعد (Base)'), db.bases, { add: {}, remove: removeBase, sorted: sortedBases }),
    panel(t('النسخ الاحتياطي'),
      h('p', { class: 'hint' }, config ? t('احفظ نسخة من حين لآخر تحسباً لحذف بالخطأ.') : t('البيانات محفوظة على هذا الجهاز فقط. احفظ نسخة كل أسبوع وأرسلها إلى بريدك.')),
      h('div', { class: 'row' }, btn(t('حفظ نسخة احتياطية'), backup, 'primary'),
        h('label', { class: 'btn ghost' }, t('استعادة نسخة'), h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: restore })))),
  ];
}

// ---------- العرض ----------
// ---------- بلاغات الأعطال ----------
const matchRooms = (rooms, text) => rooms.filter((r) => sameText(roomLabel(r), text) || sameText(r.num, text));

function editIssue(room) {
  const rooms = sortRooms(inBase(db.rooms));
  const [pick, pickBox] = combo({ required: true, placeholder: t('رقم الغرفة'), value: room ? roomLabel(room) : '' }, () => rooms.map(roomLabel));
  const kind = select(FAULT_KINDS.map((k) => [k, t(k)]), FAULT_KINDS[0]);
  const text = h('textarea', { rows: 3, required: true, placeholder: t('ما هو الخلل؟') });
  const by = input({ placeholder: t('من أخبرك؟ (اختياري)') });
  const date = input({ type: 'date', value: today(), max: today(), required: true });
  const urgent = input({ type: 'checkbox' });
  const mark = input({ type: 'checkbox' });
  mark.checked = true;
  openDialog(t('بلاغ عطل'), [
    h('div', { class: 'fields' }, field(t('الغرفة'), pickBox, 'wide'), field(t('نوع الخلل'), kind, 'wide'), field(t('الوصف'), text, 'wide'), field(t('المُبلِّغ'), by), field(t('التاريخ'), date)),
    h('label', { class: 'check' }, urgent, t('⚠️ عاجل')),
    h('label', { class: 'check' }, mark, t('إن كانت الغرفة فارغة جاهزة، ضعها «تحتاج صيانة»')),
  ], () => {
    const value = clean(pick.value);
    const matches = matchRooms(rooms, value);
    if (matches.length > 1) { toast(t('الرقم موجود في أكثر من بلوك، اختر من القائمة')); return false; }
    if (!value || !text.value.trim()) return false;
    const found = matches[0];
    // لا يضيع البلاغ إن كانت الغرفة غير مسجلة
    if (!found && !confirm(t`الغرفة «${value}» غير مسجلة. حفظ البلاغ على أي حال؟`)) return false;
    db.issues.push({ id: uid(), base: ui.base, room: found?.id ?? '', label: found ? roomLabel(found) : value, kind: kind.value, text: text.value.trim(), by: clean(by.value), date: date.value, urgent: urgent.checked, status: 'open', doneDate: '', ...stamp() });
    if (found) {
      logRoom(found, t`بلاغ عطل: ${t(kind.value)} — ${text.value.trim()}`);
      if (mark.checked && found.status === 'ready') applyRoom(found, { status: 'needs' });
    }
    save();
    toast(t('سُجّل البلاغ'));
  });
}

// الغرفة الفارغة تتبع حالة بلاغاتها؛ المشغولة تبقى مشغولة
function moveIssue(issue, status) {
  issue.status = status;
  issue.doneDate = status === 'done' ? today() : '';
  const room = roomById(issue.room);
  if (room) {
    logRoom(room, `${t(ISSUE_STATUS[status])}: ${t(issue.kind)} — ${issue.text}`);
    if (status === 'progress' && room.status === 'needs') applyRoom(room, { status: 'repair' });
    if (status === 'done' && (room.status === 'needs' || room.status === 'repair') && !hasIssue(room.id)
      && confirm(t`هل أصبحت الغرفة ${room.num} فارغة جاهزة؟`)) applyRoom(room, { status: 'ready' });
  }
  save();
  render();
}

const age = (date) => {
  const days = Math.round((Date.parse(today()) - Date.parse(date)) / 86400000);
  return days > 0 ? t`منذ ${days} يوم` : t('اليوم');
};

function renderIssues() {
  const all = inBase(db.issues);
  const list = all.filter((f) => f.status === ui.issueStatus)
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.date.localeCompare(a.date));
  return [
    baseSwitch(),
    h('div', { class: 'segmented', role: 'group' }, Object.entries(ISSUE_STATUS).map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(ui.issueStatus === k), onclick: () => { ui.issueStatus = k; render(); } }, `${t(label)} (${all.filter((f) => f.status === k).length})`))),
    h('div', { class: 'row tools' }, btn(t('🛠 بلاغ جديد'), () => editIssue(), 'primary'),
      btn(t('تصدير'), () => exportCsv('faults', [[t('التاريخ'), t('الغرفة'), t('النوع'), t('الوصف'), t('المبلّغ'), t('عاجل'), t('الحالة'), t('تاريخ الإصلاح')], ...all.map((f) => [f.date, f.label, t(f.kind), f.text, f.by, f.urgent ? t('نعم') : '', t(ISSUE_STATUS[f.status]), f.doneDate])]))),
    ...list.map((f) => h('div', { class: `panel card${f.urgent && f.status !== 'done' ? ' urgent' : ''}` },
      h('div', null, h('strong', null, `${f.urgent ? '⚠️ ' : ''}${f.label} — ${t(f.kind)}`), h('small', null, [f.date, f.status !== 'done' && age(f.date), f.by && t`المبلّغ: ${f.by}`, f.sup && t`سجّله: ${f.sup}`, f.doneDate && t`أُصلح ${f.doneDate}`].filter(Boolean).join(' · '))),
      h('p', null, f.text),
      h('div', { class: 'row' },
        f.status === 'open' && btn(t('بدأ الإصلاح'), () => moveIssue(f, 'progress')),
        f.status !== 'done' && btn(t('تم الإصلاح ✅'), () => moveIssue(f, 'done'), 'primary'),
        f.status === 'done' && btn(t('إعادة فتح'), () => moveIssue(f, 'open')),
        btn(t('حذف'), () => { if (confirm(t('حذف هذا البلاغ؟'))) { db.issues.splice(db.issues.indexOf(f), 1); save(); render(); } }, 'danger')))),
    !list.length && emptyNote(t('لا توجد بلاغات هنا')),
  ];
}

// ---------- الدخول ----------
function renderLogin() {
  const email = input({ type: 'email', required: true, placeholder: t('البريد الإلكتروني'), autocomplete: 'username', dir: 'ltr' });
  const password = input({ type: 'password', required: true, placeholder: t('كلمة المرور'), autocomplete: 'current-password', dir: 'ltr' });
  const name = input({ required: true, placeholder: t('اسمك (المشرف أو الاستقبال)'), value: prefs.me, maxlength: 30 });
  return [h('form', { class: 'panel login', onsubmit: (e) => { e.preventDefault(); ui.loginError = ''; prefs.me = clean(name.value); savePrefs(); sync?.login(email.value.trim(), password.value); } },
    h('h2', null, t('☁️ الدخول')),
    h('p', { class: 'hint' }, t('أدخل إيميل الشركة وكلمة المرور مرة واحدة، ويبقى هذا الجهاز متزامناً. بلا كود تفعيل.')),
    ui.loginError && h('p', { class: 'alert' }, ui.loginError),
    email, password, name,
    h('button', { type: 'submit', class: 'btn primary block', disabled: !sync }, sync ? t('تسجيل الدخول') : t('جارٍ التحميل…')))];
}

// ---------- قائمتا اللغة والألوان ----------
function popup(button, items) {
  const menu = button.nextElementSibling;
  button.addEventListener('click', () => {
    const show = menu.hidden;
    for (const m of document.querySelectorAll('.menu')) m.hidden = true;
    menu.replaceChildren(...items());
    menu.hidden = !show;
  });
}
document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) for (const m of document.querySelectorAll('.menu')) m.hidden = true; });
const menuItem = (label, active, onclick) => h('button', { type: 'button', 'aria-pressed': String(active), onclick: (e) => { e.currentTarget.parentElement.hidden = true; onclick(); } }, label);

popup($('themeBtn'), () => Object.entries(THEMES).map(([k, name]) => {
  const item = menuItem(t(name), prefs.theme === k, () => { prefs.theme = k; savePrefs(); applyTheme(); });
  item.prepend(h('i', { class: `swatch sw-${k}` }));
  return item;
}));
popup($('langBtn'), () => Object.entries(LANGS).map(([k, name]) => menuItem(name, prefs.lang === k, () => { prefs.lang = k; savePrefs(); applyLang(); setSyncState(syncState); render(); })));

// النصوص الثابتة في الصفحة، واتجاهها
function applyLang() {
  prefs.lang = setLang(prefs.lang);
  document.documentElement.lang = prefs.lang;
  document.documentElement.dir = prefs.lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('إدارة الإقامة — الغرف والمخزن');
  for (const el of document.querySelectorAll('[data-i]')) el.textContent = t(el.dataset.i);
  for (const el of document.querySelectorAll('[data-label]')) { el.setAttribute('aria-label', t(el.dataset.label)); el.title = t(el.dataset.label); }
}

const VIEWS = { home: renderHome, rooms: renderRooms, issues: renderIssues, store: renderStore, settings: renderSettings };
const SYNC_LABEL = { local: 'على هذا الجهاز', signedout: 'غير مسجّل', connecting: 'جارٍ الاتصال…', online: 'متزامن', syncing: 'جارٍ الرفع…', offline: 'دون إنترنت', error: 'خطأ في المزامنة' };
function setSyncState(state) {
  syncState = state;
  $('syncDot').className = `sync-dot ${state}`;
  $('syncText').textContent = t(SYNC_LABEL[state]);
  $('syncText').parentElement.title = t(SYNC_LABEL[state]);
}
const badge = (id, n) => { $(id).hidden = !n; $(id).textContent = n; };
function render() {
  if (!db.bases.some((b) => b.id === ui.base)) ui.base = sortedBases()[0]?.id ?? '';
  const locked = config && (!user || syncState === 'connecting' || syncState === 'error');
  $('tabs').hidden = Boolean(locked);
  $('printBtn').hidden = Boolean(locked);
  ui.redraw = null;
  if (locked) {
    $('view').replaceChildren(...(user && syncState === 'connecting' ? [emptyNote(t('جارٍ تحميل البيانات…'))]
      : user ? [emptyNote(ui.loginError, btn(t('تسجيل الخروج'), async () => { await sync.logout(); location.reload(); }))] : renderLogin()));
    return;
  }
  for (const b of document.querySelectorAll('.tabs button')) b.toggleAttribute('aria-current', b.dataset.tab === ui.tab);
  badge('pendingCount', db.requests.filter((q) => q.status === 'pending').length);
  badge('issueCount', db.issues.filter((f) => f.status !== 'done').length);
  $('printTitle').textContent = `${document.querySelector(`[data-tab=${ui.tab}] [data-i]`).textContent} — ${ui.tab === 'store' && ui.storeTab !== 'requests' ? t('المخزن المشترك') : baseName(ui.base)} — ${today()}`;
  $('view').replaceChildren(...VIEWS[ui.tab]().flat().filter(Boolean));
}

// الإشعار يعود إلى الصفحة عند إغلاق النافذة حتى يبقى ظاهراً
$('dialog').addEventListener('close', () => { if (!$('dialog').open) document.body.append(document.querySelector('.toast')); });
for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => go(b.dataset.tab));
$('printBtn').addEventListener('click', () => window.print());
// تعديل في نافذة أخرى للتطبيق: نعتمد أحدث البيانات بدل الكتابة فوقها
window.addEventListener('storage', (e) => {
  if (config || e.key !== KEY) return;
  const next = upgrade(load(KEY));
  if (!isValidState(next)) return;
  db = next;
  $('dialog').close();
  ui.selected.clear();
  render();
});
// تغيير قادم من جهاز آخر: لا نقطع كتابة المستخدم في خانة
function refresh() {
  mirror();
  const el = document.activeElement;
  if (el && $('view').contains(el) && el.matches('input, textarea, select')) {
    if (ui.redraw) ui.redraw();
    else el.addEventListener('blur', () => setTimeout(refresh), { once: true });
    return;
  }
  render();
}

let shownDay = today();
const newDay = () => {
  if (document.hidden || today() === shownDay || $('dialog').open) return;
  shownDay = today();
  render();
};
setInterval(newDay, 60000);
document.addEventListener('visibilitychange', newDay);
ui.base = prefs.base;
applyTheme();
applyLang();
setSyncState(syncState);
render();
if (config) {
  startSync(config, {
    getDb: () => db,
    changed: refresh,
    status: (state) => { const was = syncState; setSyncState(state); if (was === 'connecting' || was === 'error') render(); },
    user: (u) => { user = u; setSyncState(u ? 'connecting' : 'signedout'); $('dialog').close(); render(); },
    error: (msg) => { ui.loginError = msg; if (user) setSyncState('error'); toast(msg); render(); },
    beforeReplace: () => {
      if (!db.rooms.length && !db.moves.length && !db.issues.length) return;
      download(`iqama-before-sync-${today()}.json`, JSON.stringify(db), 'application/json');
      alert(t('ستظهر الآن بيانات الحساب. نُزّلت نسخة من البيانات التي كانت على هذا الجهاز.'));
    },
  }).then((s) => { sync = s; render(); }).catch((e) => { ui.loginError = e.message; render(); });
}
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
