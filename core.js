// المنطق الخالص: ربط الآيات بملفات الصوت، وخطة التكرار، وجدول المراجعة. لا يلمس الصفحة.

export const RIWAYAT = {
  hafs: {
    label: 'حفص عن عاصم',
    reciters: [
      ['Husary_128kbps', 'محمود خليل الحصري'],
      ['Husary_Muallim_128kbps', 'الحصري (المصحف المعلِّم)'],
      ['Minshawy_Murattal_128kbps', 'محمد صديق المنشاوي'],
      ['Abdul_Basit_Murattal_64kbps', 'عبد الباسط عبد الصمد'],
      ['Hudhaify_128kbps', 'علي الحذيفي'],
      ['Alafasy_128kbps', 'مشاري العفاسي'],
    ],
  },
  warsh: {
    label: 'ورش عن نافع',
    // لا يُضاف قارئ هنا قبل التحقق من أن ترقيم ملفاته مدني (6214) لا كوفي.
    // العنصر الثالث 'kufi': ملفاته مقطّعة على عدّ حفص، وتُربط عبر data/warsh-kufi.json
    reciters: [
      ['warsh/warsh_ibrahim_aldosary_128kbps', 'إبراهيم الدوسري', 'kufi'],
      ['warsh/warsh_Abdul_Basit_128kbps', 'عبد الباسط عبد الصمد'],
    ],
  },
};

const pad = (n) => String(n).padStart(3, '0');
export const fileKey = (surah, n) => pad(surah) + pad(n);

// الوحدة: أصغر مقطع صوتي مستقل، وهي آية واحدة إلا حيث يخالف تقسيمُ التسجيل عدَّ المصحف.
function unitFor(riwaya, surah, aya) {
  let ayas = [aya];
  let nums = [aya];
  if (riwaya === 'warsh' && surah === 67) {
    // الملف 009 يضم الآيتين 9 و10
    if (aya === 9 || aya === 10) { ayas = [9, 10]; nums = [9]; }
    else if (aya > 10) nums = [aya - 1];
  } else if (riwaya === 'warsh' && surah === 26) {
    // الآية 210 مقسومة على الملفين 210 و211
    if (aya === 210) nums = [210, 211];
    else if (aya > 210) nums = [aya + 1];
  }
  return { ayas, files: nums.map((n) => fileKey(surah, n)) };
}

// map: ربط السورة من data/warsh-kufi.json للقرّاء المرقمين بعدّ حفص
function mapped(map, surah, from, to) {
  const units = [];
  let start = 1;
  for (const [end, first, last] of map) {
    if (end >= from && start <= to) {
      const ayas = Array.from({ length: end - start + 1 }, (_, i) => start + i);
      const files = Array.from({ length: last - first + 1 }, (_, i) => fileKey(surah, first + i));
      units.push({ ayas, files });
    }
    start = end + 1;
  }
  return units;
}

export function unitsFor(riwaya, surah, from, to, map) {
  if (map) return mapped(map, surah, from, to);
  const units = [];
  for (let a = from; a <= to; a++) {
    const u = unitFor(riwaya, surah, a);
    units.push(u);
    a = u.ayas[u.ayas.length - 1];
  }
  return units;
}

export const audioUrl = (reciter, key) => `https://everyayah.com/data/${reciter}/${key}.mp3`;

// خطة التشغيل: قائمة أرقام الوحدات بالترتيب.
// التراكمي: كل وحدة تُكرر وحدها، ثم يُعاد المقطع من أوله إليها (طريقة الربط).
export function buildPlan(count, { each, rounds, cumulative }) {
  const plan = [];
  const push = (unit, rep, of, phase) => plan.push({ unit, rep, of, phase });
  for (let i = 0; i < count; i++) {
    for (let r = 1; r <= each; r++) push(i, r, each, 'ayah');
    if (cumulative && i > 0) for (let j = 0; j <= i; j++) push(j, 1, 1, 'link');
  }
  // في التراكمي تكون جولة الربط الأخيرة هي الجولة الأولى للمقطع كاملاً
  const done = cumulative && count > 1 ? 1 : 0;
  for (let r = 1 + done; r <= rounds; r++) {
    for (let j = 0; j < count; j++) push(j, r, rounds, 'all');
  }
  return plan;
}

// المراجعة المتباعدة بالأيام
export const INTERVALS = [1, 3, 7, 14, 30, 60];

export function addDays(isoDate, days) {
  const d = new Date(isoDate + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function reviewed(item, good, today) {
  const step = good ? Math.min(item.step + 1, INTERVALS.length - 1) : 0;
  return { ...item, step, due: addDays(today, INTERVALS[step]) };
}

export const isValidItem = (i) =>
  !!i && Object.hasOwn(RIWAYAT, i.riwaya) &&
  Number.isInteger(i.surah) && i.surah >= 1 && i.surah <= 114 &&
  Number.isInteger(i.from) && Number.isInteger(i.to) && i.from >= 1 && i.to >= i.from && i.to <= 286 &&
  Number.isInteger(i.step) && i.step >= 0 && i.step < INTERVALS.length &&
  /^\d{4}-\d{2}-\d{2}$/.test(i.due);

// يفصل أول كلمة من الآية، وتُلحق بها علامة الحزب «۞» إن سبقتها
export function splitFirst(text) {
  const words = text.split(/[ \u200f]+/).filter(Boolean);
  const n = /[\u0621-\u064a\u0671]/.test(words[0]) ? 1 : 2;
  return [words.slice(0, n).join(' '), words.slice(n).join(' ')];
}

// ---------- رسم ورش بالنقط المشرقي ----------
// خط المجمع لورش يرسم الفاء بنقطة من تحت والقاف بواحدة والنون المتطرفة بلا نقط.
// لا يُعدَّل النص ولا الخط: هذه الحروف وحدها (مع حركاتها) تُرسم بخط المجمع لحفص.
const MARKS = '\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED';
const DOTTED = new RegExp(`(?:[فق]|ن(?=[${MARKS}\u06E5\u06E6\u06E9]*(?:[\\s\u00A0\u200F]|$)))[${MARKS}]*`, 'g');
const STRIP = new RegExp(`[${MARKS}]`, 'g');
// حروف لا تتصل بما بعدها
const NO_JOIN_NEXT = /[\s\u00A0\u200Fءآأؤإاةدذرزوٱے\u06DE\u06E5\u06E9]$/;
const JOINS_PREV = /^[\u0622-\u064A\u0671\u06D2]/;

// يقسّم النص إلى أجزاء: kind = '' (خط ورش) أو 'fq' (الخط المنقوط) أو 'waqf' (علامة الوقف بخط ورش)
// zwj: واصل يُضاف عند حدّ الخطين للمتصفحات التي لا تصل الحروف عبرهما (سفاري).
// لا يُضاف لغيرها لأن خطَّي المجمع يرسمانه وصلةً ظاهرة تُطيل الكلمة.
export function easternParts(text, zwj = '') {
  const parts = [];
  let at = 0;
  let joined = false; // هل الجزء السابق متصل بما يليه؟
  const push = (t, kind) => { if (t) parts.push({ t, kind }); };
  for (const m of text.matchAll(DOTTED)) {
    const before = text.slice(at, m.index);
    const after = text.slice(m.index + m[0].length);
    const prev = text.slice(0, m.index).replace(STRIP, '');
    const joinPrev = prev !== '' && !NO_JOIN_NEXT.test(prev);
    const nextLetter = after.replace(STRIP, '');
    const joinNext = JOINS_PREV.test(nextLetter) && nextLetter[0] !== 'ء';
    push((joined ? zwj : '') + before + (joinPrev ? zwj : ''), '');
    push((joinPrev ? zwj : '') + m[0].replace('\u06D6', '') + (joinNext ? zwj : ''), 'fq');
    // علامة الوقف في خط حفص «صلى»، وهي في ورش «صه»: تبقى بخط ورش
    if (m[0].includes('\u06D6')) push('\u06D6', 'waqf');
    joined = joinNext;
    at = m.index + m[0].length;
  }
  push((joined ? zwj : '') + text.slice(at), '');
  return parts;
}
