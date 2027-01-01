// المزامنة عبر Firebase: كل سجل مستند مستقل، فلا يمسح تعديلُ جهازٍ تعديلَ جهازٍ آخر على غرفة أخرى.
import { COLLECTIONS, snapshot, diff, mergeRemote } from './core.js';
import { t } from './i18n.js';

const SDK = ['app', 'auth', 'firestore'].map((n) => `vendor/firebase-${n}-compat.js`);
const script = (src) => new Promise((resolve, reject) => {
  const el = document.createElement('script');
  el.src = src;
  el.onload = resolve;
  el.onerror = () => reject(new Error(t`تعذّر تحميل ${src}`));
  document.head.append(el);
});

// hooks: getDb(), changed(), user(user), status(state), error(msg), beforeReplace()
export async function startSync(config, hooks) {
  for (const src of SDK) await script(src);
  const fb = window.firebase;
  fb.initializeApp(config);
  const auth = fb.auth();
  const store = fb.firestore();
  if (config.emulator) {
    auth.useEmulator(`http://127.0.0.1:${config.emulator.auth}`, { disableWarnings: true });
    store.useEmulator('127.0.0.1', config.emulator.firestore);
  }
  await store.enablePersistence({ synchronizeTabs: true }).catch(() => {});
  const root = store.collection('iqama').doc('main');
  let shadow = snapshot({});
  let stops = [];
  let ready = false;

  const fail = (e) => {
    hooks.error(e.code === 'permission-denied'
      ? t('هذا الحساب غير مسموح له. أضف بريده في قواعد Firebase.')
      : t`خطأ في المزامنة: ${e.code ?? e.message}`);
  };

  // يرفع ما تغيّر فقط؛ الكتابة تُحفظ محلياً فوراً وتصل للسحابة عند توفر الإنترنت
  function push() {
    if (!ready) return;
    const db = hooks.getDb();
    const { sets, dels } = diff(shadow, db);
    const ops = [...sets.map(([c, id, data]) => (b) => b.set(root.collection(c).doc(id), data)),
      ...dels.map(([c, id]) => (b) => b.delete(root.collection(c).doc(id)))];
    for (let i = 0; i < ops.length; i += 400) {
      const batch = store.batch();
      for (const op of ops.slice(i, i + 400)) op(batch);
      batch.commit().catch(fail);
    }
    shadow = snapshot(db);
  }

  // أول ربط لهذا الجهاز: السحابة الفارغة تأخذ بيانات الجهاز، وإلا يأخذ الجهاز بيانات السحابة
  async function link(uid) {
    let linked = '';
    try { linked = localStorage.getItem('iqama.linked'); } catch { /* التصفح الخاص */ }
    if (linked === uid) return;
    const docs = await Promise.all(COLLECTIONS.map((c) => root.collection(c).get({ source: 'server' })));
    const db = hooks.getDb();
    if (docs.some((s) => !s.empty)) {
      hooks.beforeReplace();
      COLLECTIONS.forEach((c, i) => { db[c] = docs[i].docs.map((d) => d.data()); });
      shadow = snapshot(db);
    }
    ready = true;
    push();
    try { localStorage.setItem('iqama.linked', uid); } catch { /* التصفح الخاص */ }
  }

  function listen() {
    const waiting = new Set(COLLECTIONS);
    const pending = new Set();
    const offline = new Set();
    stops = COLLECTIONS.map((c) => root.collection(c).onSnapshot({ includeMetadataChanges: true }, (snap) => {
      const db = hooks.getDb();
      const remote = snap.docs.map((d) => d.data());
      const changed = mergeRemote(db[c], remote);
      shadow[c] = snapshot({ [c]: remote })[c];
      pending[snap.metadata.hasPendingWrites ? 'add' : 'delete'](c);
      offline[snap.metadata.fromCache ? 'add' : 'delete'](c);
      const first = waiting.delete(c) && !waiting.size;
      if (!waiting.size) {
        ready = true;
        hooks.status(offline.size ? 'offline' : pending.size ? 'syncing' : 'online');
        if (changed || first) hooks.changed();
      }
    }, fail));
  }

  auth.onAuthStateChanged(async (user) => {
    for (const stop of stops) stop();
    stops = [];
    ready = false;
    hooks.user(user);
    if (!user) return;
    try {
      await link(user.uid);
      ready = false; // لا يُرفع شيء قبل وصول أول نسخة من كل المجموعات
      listen();
    } catch (e) {
      if (e.code === 'unavailable') hooks.error(t('أول تسجيل دخول على هذا الجهاز يحتاج إلى الإنترنت.'));
      else fail(e);
    }
  });

  const AUTH_ERRORS = {
    'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة',
    'auth/wrong-password': 'البريد أو كلمة المرور غير صحيحة',
    'auth/user-not-found': 'البريد أو كلمة المرور غير صحيحة',
    'auth/invalid-email': 'البريد الإلكتروني غير صحيح',
    'auth/too-many-requests': 'محاولات كثيرة، انتظر قليلاً',
    'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت',
  };

  return {
    push,
    async login(email, password) {
      try { await auth.signInWithEmailAndPassword(email, password); }
      catch (e) { hooks.error(AUTH_ERRORS[e.code] ? t(AUTH_ERRORS[e.code]) : t`تعذّر الدخول: ${e.code}`); }
    },
    // الخروج يمسح نسخة البيانات من الجهاز؛ تبقى كاملة في السحابة
    async logout() {
      for (const stop of stops) stop();
      stops = [];
      ready = false;
      await auth.signOut();
      await store.terminate();
      await store.clearPersistence().catch(() => {});
    },
  };
}
