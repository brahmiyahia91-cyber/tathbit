# إدارة الإقامة

بدون إعداد: يعمل على الجهاز الواحد، وبياناته محفوظة فيه.
بعد الإعداد التالي (مرة واحدة، مجاني ضمن حدود خطة Firebase المجانية): تتزامن البيانات بين كل الأجهزة.

## تفعيل المزامنة
1. افتح https://console.firebase.google.com ثم **Create a project** (لا تحتاج Google Analytics).
2. **Build ← Authentication ← Get started ← Email/Password** وفعّله.
3. من تبويب **Users ← Add user** أنشئ حساباً واحداً بإيميل الشركة وكلمة مرور. يُستعمل على كل الأجهزة (هواتف المشرفين وحاسوبي الاستقبال)، ويُكتب مرة واحدة على كل جهاز.
4. **Build ← Firestore Database ← Create database** (وضع production، وأقرب منطقة مثل `europe-west`).
5. تبويب **Rules**: الصق محتوى [`firestore.rules`](firestore.rules) وضع بريدك مكان `supervisor@example.com` ثم **Publish**.
6. **Project settings ← Your apps ← Web (`</>`)** وسجّل تطبيقاً، ثم انسخ `firebaseConfig`.
7. ضع القيم في [`config.js`](config.js):

```js
window.IQAMA_FIREBASE = {
  apiKey: '…',
  authDomain: '….firebaseapp.com',
  projectId: '…',
  appId: '…',
};
```

أول جهاز يسجل الدخول يرفع بياناته إلى الحساب الفارغ؛ والأجهزة التالية تأخذ بيانات الحساب
(وتُنزَّل نسخة من بياناتها القديمة إن وُجدت).

## ملاحظات
- على حاسوب الاستقبال: افتح الرابط في Chrome أو Edge ثم «تثبيت التطبيق»، واختر قاعدته مرة واحدة ويتذكرها.
- إذا غادر مشرف العمل أو ضاع هاتف: غيّر كلمة مرور الحساب (Authentication ← Users ← Reset password)، فيُطلب من كل الأجهزة إدخال الكلمة الجديدة بعد ساعة تقريباً.
- يعمل دون إنترنت، وتُرفع التعديلات عند رجوعه. إذا عُدّلت **نفس الغرفة** على جهازين، يبقى آخر تعديل.
- المستخدم الجديد: أضفه في Authentication وأضف بريده في Rules.
- غيّر رقم `SHELL` في `sw.js` عند كل تحديث.
- الاختبار: `node --test tests/iqama.test.mjs`.
