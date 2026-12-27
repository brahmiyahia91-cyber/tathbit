import { RIWAYAT, easternParts, splitFirst, unitsFor, audioUrl, buildPlan, addDays, reviewed, isValidItem, INTERVALS } from './core.js';

const AUDIO_CACHE = 'tathbit-audio-v1'; // الاسم نفسه في sw.js
const $ = (id) => document.getElementById(id);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { setStatus('تعذّر الحفظ على الجهاز (التصفح الخاص؟)'); }
}

const DEFAULTS = {
  riwaya: 'hafs', surah: 1, from: 1, to: 7, reciters: {}, each: 3, rounds: 3, gap: 1,
  speed: 1, size: 30, cumulative: true, view: 'full', theme: '', dots: 'east',
};
const settings = { ...DEFAULTS, ...load('tathbit.settings', {}) };
// قيمة تالفة أو من إصدار قديم تعود إلى الافتراضية
const ALLOWED = { each: [1, 2, 3, 5, 7, 10, 20], rounds: [1, 2, 3, 5, 7, 10], gap: [0, 1, 1.5, 2], speed: [0.75, 0.9, 1, 1.15, 1.3], view: ['full', 'first', 'hidden'], dots: ['east', 'west'] };
for (const [key, values] of Object.entries(ALLOWED)) if (!values.includes(settings[key])) settings[key] = DEFAULTS[key];
if (!(settings.size >= 22 && settings.size <= 48)) settings.size = DEFAULTS.size;
if (typeof settings.reciters !== 'object' || !settings.reciters) settings.reciters = {};
if (typeof settings.cumulative !== 'boolean') settings.cumulative = true;
if (!RIWAYAT[settings.riwaya]) settings.riwaya = 'hafs';
const stored = load('tathbit.reviews', []);
let reviews = Array.isArray(stored) ? stored.filter(isValidItem) : [];

const texts = {};
async function getText(riwaya) {
  texts[riwaya] ??= fetch(`data/${riwaya}.json`).then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).catch((e) => { delete texts[riwaya]; throw e; });
  return texts[riwaya];
}

const reciter = () => {
  const list = RIWAYAT[settings.riwaya].reciters;
  const chosen = settings.reciters[settings.riwaya];
  return list.some(([id]) => id === chosen) ? chosen : list[0][0];
};

const isKufi = () => RIWAYAT[settings.riwaya].reciters.find(([id]) => id === reciter())[2] === 'kufi';
let kufiMap;
async function getKufiMap() {
  kufiMap ??= await fetch('data/warsh-kufi.json').then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  });
  return kufiMap;
}
const units = (surah, from, to) => unitsFor(settings.riwaya, surah, from, to, isKufi() ? kufiMap[surah - 1] : undefined);

// ---------- المشغّل ----------
const audio = new Audio();
audio.preload = 'auto';
const player = { units: [], plan: [], pos: 0, part: 0, state: 'idle', timer: 0, run: 0, lock: null };

function setStatus(msg) { $('status').textContent = msg; }
// إشعار عابر للرسائل التي تظهر خارج تبويب الحفظ أيضاً
let toastTimer = 0;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}
const progress = (ratio) => { $('bar').style.width = `${Math.round(ratio * 100)}%`; };

function setState(state) {
  player.state = state;
  $('play').setAttribute('aria-label', state === 'playing' ? 'إيقاف مؤقت' : state === 'paused' ? 'متابعة' : 'تشغيل');
  $('play').querySelector('use').setAttribute('href', state === 'playing' ? '#i-pause' : '#i-play');
  if (state === 'playing') keepAwake();
  else { player.lock?.release().catch(() => {}); player.lock = null; }
}
// المتصفح يُسقط قفل الشاشة عند مغادرة الصفحة، فيُطلب من جديد عند العودة
function keepAwake() {
  if (player.lock && !player.lock.released) return;
  navigator.wakeLock?.request('screen').then((l) => {
    if (player.state === 'playing') player.lock = l;
    else l.release().catch(() => {});
  }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && player.state === 'playing') keepAwake(); });

function halt() {
  player.run++;
  clearTimeout(player.timer);
  audio.pause();
}

function stop(message) {
  halt();
  player.pos = 0;
  player.part = 0;
  setState('idle');
  highlight(null);
  progress(0);
  setStatus(message ?? 'اختر المقطع ثم اضغط تشغيل');
}

// لا انتظار قبل audio.play(): متصفح آيفون يشترط أن يتبع التشغيلُ لمسةَ المستخدم مباشرة.
// الملفات المحفوظة يقدّمها sw.js.
async function playCurrent() {
  halt();
  const run = player.run;
  const step = player.plan[player.pos];
  const unit = player.units[step.unit];
  setState('playing');
  highlight(unit);
  describe(step, unit);
  audio.src = audioUrl(reciter(), unit.files[player.part]);
  audio.playbackRate = settings.speed;
  if (navigator.mediaSession && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: `${$('surah').selectedOptions[0].text} — ${unit.ayas.join('، ')}`, artist: $('reciter').selectedOptions[0].text, album: 'ترسيخ القرآن' });
  }
  try { await audio.play(); }
  catch (e) {
    if (run !== player.run) return;
    setState('paused');
    setStatus(e.name === 'NotAllowedError' ? 'اضغط زر التشغيل لبدء الصوت' : 'تعذّر تحميل الصوت، تحقق من الاتصال ثم اضغط زر التشغيل');
  }
}

function describe(step, unit) {
  const label = { ayah: `تكرار ${step.rep} من ${step.of}`, link: 'ربط', all: `المقطع كاملاً ${step.rep} من ${step.of}` }[step.phase];
  setStatus(`الآية ${unit.ayas.join(' و')} — ${label}`);
  progress(player.pos / player.plan.length);
}

let unitSeconds = 0;
audio.addEventListener('ended', () => {
  if (player.state !== 'playing') return;
  const unit = player.units[player.plan[player.pos].unit];
  unitSeconds += audio.duration || 0;
  if (player.part < unit.files.length - 1) { player.part++; playCurrent(); return; }
  const wait = (unitSeconds / settings.speed) * settings.gap * 1000;
  unitSeconds = 0;
  player.part = 0;
  if (player.pos >= player.plan.length - 1) {
    player.timer = setTimeout(() => stop('تمّ الورد، بارك الله فيك'), wait);
    return;
  }
  player.pos++;
  if (wait) setStatus('ردِّد الآن…');
  player.timer = setTimeout(playCurrent, wait);
});
audio.addEventListener('error', () => {
  if (player.state !== 'playing') return;
  halt();
  setState('paused');
  setStatus('تعذّر تحميل الصوت، تحقق من الاتصال ثم اضغط زر التشغيل');
});

function preparePlan() {
  player.units = units(settings.surah, settings.from, settings.to);
  player.plan = buildPlan(player.units.length, settings);
  player.pos = 0;
  player.part = 0;
  unitSeconds = 0;
}

function togglePlay() {
  if (player.state === 'playing') { halt(); setState('paused'); return; }
  if (player.state === 'idle') preparePlan();
  player.part = 0;
  unitSeconds = 0;
  playCurrent();
}

// التنقل بين الآيات: إلى أول تكرار للآية المطلوبة
function jump(delta) {
  if (player.state === 'idle') preparePlan();
  const target = Math.max(0, Math.min(player.units.length - 1, player.plan[player.pos].unit + delta));
  player.pos = player.plan.findIndex((s) => s.unit === target);
  player.part = 0;
  unitSeconds = 0;
  playCurrent();
}

// ---------- العرض ----------
function highlight(unit) {
  let first;
  for (const li of $('ayat').children) {
    const on = !!unit && unit.ayas.includes(Number(li.dataset.aya));
    li.classList.toggle('current', on);
    if (on) first ??= li;
  }
  first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function options(select, entries, value) {
  select.replaceChildren(...entries.map(([v, label]) => new Option(label, v)));
  select.value = value;
}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, a + i]);

// نص الآية في ورش بالنقط المشرقي، وفي غيره كما هو
const isWebKit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
function writeText(el, text) {
  if (settings.riwaya !== 'warsh' || settings.dots !== 'east') { el.textContent = text; return; }
  el.replaceChildren(...easternParts(text, isWebKit ? '\u200D' : '').map(({ t, kind }) => {
    if (!kind) return document.createTextNode(t);
    const span = document.createElement('span');
    span.className = kind;
    span.textContent = t;
    return span;
  }));
}

function drawAyat(ayat) {
  document.querySelector(`[name=view][value=${settings.view}]`).checked = true;
  $('ayat').replaceChildren(...range(settings.from, settings.to).map(([n]) => {
    const li = document.createElement('li');
    li.dataset.aya = n;
    const lead = document.createElement('span');
    const rest = document.createElement('span');
    rest.className = 'rest';
    if (settings.view === 'first') {
      const [head, tail] = splitFirst(ayat[n - 1]);
      writeText(lead, head + ' ');
      writeText(rest, tail);
    } else writeText(rest, ayat[n - 1].trim());
    const b = document.createElement('button');
    b.type = 'button';
    b.append(lead, rest);
    b.addEventListener('click', () => { if (settings.view !== 'full') li.classList.toggle('masked'); });
    li.classList.toggle('masked', settings.view !== 'full');
    li.append(b);
    return li;
  }));
  $('hint').hidden = settings.view === 'full';
}

let renderRun = 0;
async function render() {
  const run = ++renderRun;
  stop();
  $('play').disabled = $('prev').disabled = $('next').disabled = true;
  let data;
  try {
    data = await getText(settings.riwaya);
    if (isKufi()) await getKufiMap();
  }
  catch { setStatus('تعذّر تحميل المصحف، تحقق من الاتصال وأعد فتح الصفحة'); return; }
  if (run !== renderRun) return;

  settings.surah = Math.min(Math.max(settings.surah | 0, 1), 114);
  const ayat = data[settings.surah - 1].ayat;
  settings.from = Math.min(Math.max(settings.from | 0, 1), ayat.length);
  settings.to = Math.min(Math.max(settings.to | 0, settings.from), ayat.length);
  // لا يُقطع ملف صوتي يضم أكثر من آية
  const chosen = units(settings.surah, settings.from, settings.to);
  settings.from = chosen[0].ayas[0];
  settings.to = chosen.at(-1).ayas.at(-1);

  document.querySelector(`[name=riwaya][value=${settings.riwaya}]`).checked = true;
  options($('surah'), data.map((s, i) => [i + 1, `${i + 1}. ${s.name}`]), settings.surah);
  options($('from'), range(1, ayat.length), settings.from);
  options($('to'), range(settings.from, ayat.length), settings.to);
  options($('reciter'), RIWAYAT[settings.riwaya].reciters, reciter());
  document.body.classList.toggle('hafs', settings.riwaya === 'hafs');
  document.body.classList.toggle('warsh', settings.riwaya === 'warsh');
  document.documentElement.style.setProperty('--size', settings.size + 'px');

  drawAyat(ayat);
  $('play').disabled = $('prev').disabled = $('next').disabled = false;
  save('tathbit.settings', settings);
}

// ---------- المراجعة ----------
async function renderReviews() {
  const now = today();
  reviews.sort((a, b) => a.due.localeCompare(b.due));
  const names = reviews.length ? (await getText('hafs')).map((s) => s.name) : [];
  const due = reviews.filter((r) => r.due <= now).length;
  $('dueCount').hidden = !due;
  $('dueCount').textContent = due;
  $('sumDue').textContent = due;
  $('sumAll').textContent = reviews.length;
  $('sumSolid').textContent = reviews.filter((r) => INTERVALS[r.step] >= 30).length;
  if (!reviews.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'لا مراجعات بعد. بعد حفظ مقطع اضغط «حفظتُ هذا المقطع».';
    $('reviews').replaceChildren(li);
    return;
  }
  $('reviews').replaceChildren(...reviews.map((item) => {
    const li = document.createElement('li');
    const isDue = item.due <= now;
    li.className = isDue ? 'due' : '';
    const title = document.createElement('strong');
    title.textContent = `${names[item.surah - 1]} ${item.from}–${item.to}`;
    const meta = document.createElement('small');
    meta.textContent = `${RIWAYAT[item.riwaya].label} · ${isDue ? 'حان وقت مراجعته' : 'المراجعة ' + item.due}`;
    const row = document.createElement('div');
    row.className = 'row';
    const button = (label, fn, style = 'ghost') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn ${style}`;
      b.textContent = label;
      b.addEventListener('click', fn);
      row.append(b);
    };
    const grade = (good) => {
      reviews[reviews.indexOf(item)] = reviewed(item, good, today());
      persistReviews();
    };
    button('راجِع', () => {
      Object.assign(settings, { riwaya: item.riwaya, surah: item.surah, from: item.from, to: item.to, view: 'hidden' });
      render();
      showTab('memorize');
    }, 'primary');
    if (isDue) {
      button('أتقنتُه', () => grade(true));
      button('يحتاج تثبيتاً', () => grade(false));
    }
    button('حذف', () => {
      if (!confirm(`حذف مراجعة ${title.textContent}؟`)) return;
      reviews.splice(reviews.indexOf(item), 1);
      persistReviews();
    }, 'danger');
    const top = document.createElement('div');
    top.className = 'top';
    const avatar = document.createElement('span');
    avatar.className = 'avatar';
    avatar.textContent = item.surah;
    const info = document.createElement('div');
    info.append(title, meta);
    top.append(avatar, info);
    li.append(top, row);
    return li;
  }));
}

function persistReviews() { save('tathbit.reviews', reviews); renderReviews(); }

const same = (a, b) => ['riwaya', 'surah', 'from', 'to'].every((k) => a[k] === b[k]);

$('memorized').addEventListener('click', () => {
  const item = { riwaya: settings.riwaya, surah: settings.surah, from: settings.from, to: settings.to, step: 0, due: addDays(today(), INTERVALS[0]) };
  if (reviews.some((r) => same(r, item))) { toast('هذا المقطع في قائمة مراجعاتك'); return; }
  reviews.push(item);
  persistReviews();
  toast('أُضيف. موعد أول مراجعة غداً');
});

$('export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'tathbit', reviews }, null, 1)], { type: 'application/json' }));
  a.download = `tathbit-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const items = JSON.parse(await file.text()).reviews.filter(isValidItem);
    const added = items.filter((i) => !reviews.some((r) => same(r, i)));
    reviews.push(...added);
    persistReviews();
    toast(`استُورد ${added.length} مقطعاً`);
  } catch { toast('الملف غير صالح'); }
});

// ---------- دون إنترنت ----------
let downloading = null;

// تنزيل قابل للإيقاف والاستئناف: ما حُفظ سابقاً لا يُنزَّل ثانية
async function download(keys, what) {
  if (!window.caches) { toast('متصفحك لا يدعم الحفظ دون إنترنت'); return; }
  const id = reciter();
  const queue = keys.map((k) => audioUrl(id, k));
  const total = queue.length;
  const job = new AbortController();
  downloading = job;
  let done = 0;
  for (const b of document.querySelectorAll('[data-download]')) b.disabled = true;
  $('cancel').hidden = false;
  try {
    await navigator.storage?.persist?.();
    const cache = await caches.open(AUDIO_CACHE);
    const worker = async () => {
      while (queue.length && !job.signal.aborted) {
        const url = queue.shift();
        if (!(await cache.match(url))) {
          const res = await fetch(url, { signal: job.signal });
          if (!res.ok) throw new Error(res.status);
          await cache.put(url, res);
        }
        $('progress').textContent = `تنزيل ${what}: ${++done} من ${total}`;
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    $('progress').textContent = `حُفظ ${what} على جهازك`;
  } catch {
    $('progress').textContent = job.signal.aborted
      ? `أُوقف التنزيل عند ${done} من ${total}. اضغط الزر ثانية للمتابعة.`
      : `توقف التنزيل عند ${done} من ${total}: تحقق من الاتصال ومساحة الجهاز، ثم اضغط للمتابعة.`;
    job.abort();
  }
  downloading = null;
  for (const b of document.querySelectorAll('[data-download]')) b.disabled = false;
  $('cancel').hidden = true;
}

const filesOf = (surah, from, to) => units(surah, from, to).flatMap((u) => u.files);

$('offline').addEventListener('click', () => download(filesOf(settings.surah, settings.from, settings.to), 'المقطع'));
$('offlineSurah').addEventListener('click', async () => {
  const ayat = (await getText(settings.riwaya))[settings.surah - 1].ayat;
  download(filesOf(settings.surah, 1, ayat.length), 'السورة');
});
$('offlineAll').addEventListener('click', async () => {
  if (!confirm('تنزيل المصحف كاملاً لهذا القارئ قد يتجاوز 2 غيغابايت. يُستحسن استعمال الواي فاي وإبقاء الصفحة مفتوحة. هل تتابع؟')) return;
  const data = await getText(settings.riwaya);
  download(data.flatMap((s, i) => filesOf(i + 1, 1, s.ayat.length)), 'المصحف');
});
$('cancel').addEventListener('click', () => downloading?.abort());

// ---------- التبويبات والمظهر ----------
function showTab(name) {
  for (const b of document.querySelectorAll('[data-tab]')) {
    const on = b.dataset.tab === name;
    $(`tab-${b.dataset.tab}`).hidden = !on;
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  // المشغّل يبقى ظاهراً ما دام الصوت يعمل
  document.body.classList.toggle('no-player', name !== 'memorize' && player.state === 'idle');
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => showTab(b.dataset.tab));

const THEMES = [['brown', 'بني', '#8a5a34'], ['teal', 'زمردي', '#0d9488'], ['ocean', 'أزرق', '#2563eb'], ['sunset', 'برتقالي', '#ea580c'], ['night', 'ليلي', '#0b1220']];
function applyTheme() {
  if (!THEMES.some(([id]) => id === settings.theme)) {
    settings.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'brown';
  }
  document.documentElement.dataset.theme = settings.theme;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  for (const b of $('themes').children) b.setAttribute('aria-pressed', b.dataset.id === settings.theme);
}
function setTheme(id) { settings.theme = id; applyTheme(); save('tathbit.settings', settings); }
$('themes').replaceChildren(...THEMES.map(([id, name, color]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.id = id;
  const dot = document.createElement('i');
  dot.style.background = color;
  b.append(dot, name);
  b.addEventListener('click', () => setTheme(id));
  return b;
}));
$('themeBtn').addEventListener('click', () => {
  const i = THEMES.findIndex(([id]) => id === settings.theme);
  const [id, name] = THEMES[(i + 1) % THEMES.length];
  setTheme(id);
  toast(`اللون: ${name}`);
});
applyTheme();

// ---------- الأحداث ----------
const update = (patch) => { Object.assign(settings, patch); render(); };

for (const el of document.querySelectorAll('[name=riwaya]')) el.addEventListener('change', () => update({ riwaya: el.value }));
for (const el of document.querySelectorAll('[name=view]')) el.addEventListener('change', async () => {
  settings.view = el.value;
  save('tathbit.settings', settings);
  drawAyat((await getText(settings.riwaya))[settings.surah - 1].ayat);
  if (player.state !== 'idle') highlight(player.units[player.plan[player.pos].unit]);
});
$('surah').addEventListener('change', (e) => update({ surah: +e.target.value, from: 1, to: 7 }));
$('from').addEventListener('change', (e) => update({ from: +e.target.value }));
$('to').addEventListener('change', (e) => update({ to: +e.target.value }));
$('reciter').addEventListener('change', (e) => update({ reciters: { ...settings.reciters, [settings.riwaya]: e.target.value } }));

for (const el of document.querySelectorAll('[name=dots]')) {
  el.checked = el.value === settings.dots;
  el.addEventListener('change', async () => {
    settings.dots = el.value;
    save('tathbit.settings', settings);
    drawAyat((await getText(settings.riwaya))[settings.surah - 1].ayat);
    if (player.state !== 'idle') highlight(player.units[player.plan[player.pos].unit]);
  });
}
options($('each'), ALLOWED.each.map((n) => [n, n]), settings.each);
options($('rounds'), ALLOWED.rounds.map((n) => [n, n]), settings.rounds);
for (const key of ['each', 'rounds', 'gap', 'speed', 'size']) {
  $(key).value = settings[key];
  $(key).addEventListener('input', (e) => {
    settings[key] = +e.target.value;
    save('tathbit.settings', settings);
    if (key === 'size') document.documentElement.style.setProperty('--size', settings.size + 'px');
    else if (key === 'speed') audio.playbackRate = settings.speed;
    else if (key !== 'gap') stop();
  });
}
$('cumulative').checked = settings.cumulative;
$('cumulative').addEventListener('change', (e) => update({ cumulative: e.target.checked }));

$('play').addEventListener('click', togglePlay);
$('prev').addEventListener('click', () => jump(-1));
$('next').addEventListener('click', () => jump(1));
$('stop').addEventListener('click', () => stop());

navigator.mediaSession?.setActionHandler('play', togglePlay);
navigator.mediaSession?.setActionHandler('pause', togglePlay);
navigator.mediaSession?.setActionHandler('previoustrack', () => jump(-1));
navigator.mediaSession?.setActionHandler('nexttrack', () => jump(1));

render().then(renderReviews).catch(() => {});
navigator.serviceWorker?.register('sw.js').catch(() => {});
