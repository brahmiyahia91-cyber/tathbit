// الترجمة: النص العربي نفسه هو المفتاح، والفرنسية في FR. يُستعمل دالةً t('حفظ') أو وسماً t`حذف «${name}»؟`
export const LANGS = { ar: '🇩🇿 العربية', fr: '🇫🇷 Français' };
let lang = 'ar';
export const setLang = (next) => { lang = Object.hasOwn(LANGS, next) ? next : 'ar'; return lang; };

export function t(text, ...values) {
  const tag = Array.isArray(text);
  const key = tag ? text.reduce((out, part, i) => `${out}{${i - 1}}${part}`) : String(text);
  const found = lang === 'fr' && Object.hasOwn(FR, key) ? FR[key] : key;
  // النصوص العادية (كأسماء يكتبها المستخدم) تبقى كما هي
  return tag ? found.replace(/\{(\d)\}/g, (m, i) => String(values[i])) : found;
}

export const FR = {
  // الثوابت
  'مشغولة': 'Occupée', 'فارغة جاهزة': 'Libre (prête)', 'تحتاج صيانة': 'À réparer', 'قيد الصيانة': 'En réparation', 'غير صالحة': 'Hors service',
  'دخول': 'Entrée', 'خروج': 'Sortie', 'جرد': 'Inventaire',
  'جديد': 'Nouveau', 'قيد الإصلاح': 'En cours', 'تم الإصلاح': 'Réparé',
  'كهرباء': 'Électricité', 'سباكة وماء': 'Plomberie et eau', 'مكيف / تدفئة': 'Climatisation / chauffage', 'باب / قفل / نافذة': 'Porte / serrure / fenêtre', 'أثاث': 'Mobilier', 'نظافة / حشرات': 'Hygiène / insectes', 'أخرى': 'Autre',
  'وسادة': 'Oreiller', 'مطرح': 'Matelas', 'غطاء مطرح': 'Drap / housse de matelas', 'كوات': 'Couette', 'غطاء وسادة': 'Taie d’oreiller', 'منشفة كبيرة': 'Grande serviette', 'منشفة صغيرة': 'Petite serviette', 'سرير': 'Lit',
  'منتظرة': 'En attente', 'تم تسليمها': 'Livrées', 'ملغاة': 'Annulées',
  'على هذا الجهاز': 'Sur cet appareil', 'غير مسجّل': 'Non connecté', 'جارٍ الاتصال…': 'Connexion…', 'متزامن': 'Synchronisé', 'جارٍ الرفع…': 'Envoi…', 'دون إنترنت': 'Hors ligne', 'خطأ في المزامنة': 'Erreur de synchro',
  'بنّي': 'Marron', 'زمردي': 'Émeraude', 'محيط': 'Océan', 'غروب': 'Coucher de soleil', 'ليلي 🌙': 'Nuit 🌙',
  // نظام 4 أسابيع
  'الفوج أ': 'Équipe A', 'الفوج ب': 'Équipe B', 'حاضر الآن': 'présent', 'الحاضر الآن': 'Présent actuellement',
  'Base 1\tBlock E\tb820\tاسم الشركة\tمشغولة\tمقيم الفوج أ\tمقيم الفوج ب': 'Base 1\tBlock E\tb820\tNom société\tOccupée\tRésident A\tRésident B',
  '🔄 تبديل الأفواج (كل 4 أسابيع)': '🔄 Relèves (toutes les 4 semaines)', 'الحاضر: {0} · التبديل {1}': 'Sur site : {0} · relève le {1}', 'بعد {0} يوم': 'dans {0} j',
  'القائمة ({0})': 'Liste ({0})', 'حدّد يوم التبديل لـ: {0} ': 'Indiquez le jour de relève de : {0} ', 'من الإعدادات': 'dans les réglages',
  'تبديل {0} — {1} — {2}': 'Relève {0} — {1} — {2}', 'تبديل {0}': 'Relève {0}', 'يوم التبديل: {0}': 'Jour de relève : {0}', 'يغادر': 'Part', 'يصل': 'Arrive',
  'للتحضير (قطعة لكل واصل: {0})': 'À préparer (une pièce par arrivant : {0})', 'تعذّر النسخ على هذا الجهاز': 'Copie impossible sur cet appareil',
  '🔄 تبديل {0}: {1} ({2} غرفة)': '🔄 Relève {0} : {1} ({2} ch.)', 'يوم وصول الفوج أ': 'Jour d’arrivée de l’équipe A',
  // الأجهزة والمشرفون
  'أدخل إيميل الشركة وكلمة المرور مرة واحدة، ويبقى هذا الجهاز متزامناً. بلا كود تفعيل.': 'Saisissez l’e-mail de l’entreprise et le mot de passe une seule fois : l’appareil reste synchronisé. Sans code d’activation.',
  'اسمك (المشرف أو الاستقبال)': 'Votre nom (superviseur ou réception)', 'اكتب اسمك': 'Votre nom', 'هذا الجهاز': 'Cet appareil', 'اسم المشرف (يظهر بجانب ما تسجله)': 'Nom du superviseur (affiché sur vos saisies)', 'سجّله: {0}': 'Saisi par : {0}',
  // المغسلة (الدفعات)
  'المغسلة': 'Laverie', 'من المخزن': 'Du stock', 'من الغرف': 'Des chambres', '+ من المخزن': '+ Du stock', '+ من الغرف': '+ Des chambres',
  'إرسال أفرشة من المخزن': 'Envoi de literie du stock', 'إرسال أفرشة من الغرف': 'Envoi de literie des chambres', 'مثلاً: b809, b810': 'Ex. : b809, b810',
  'أرقام الغرف (اختياري)': 'N° des chambres (facultatif)', 'اختر من الغرف الفارغة': 'Choisir parmi les chambres libres',
  'تُنقص من رصيد المخزن، وتعود إليه عند استلامها.': 'Déduit du stock ; y revient à la réception.', 'لا تغيّر رصيد المخزن، إلا إذا وضعتها فيه عند استلامها.': 'Ne change pas le stock, sauf si vous la rangez au stock à la réception.',
  'أدخل كمية واحدة على الأقل': 'Saisissez au moins une quantité', 'أُرسلت أفرشتها إلى المغسلة': 'Literie envoyée à la laverie', 'إرسال': 'Envoyer',
  'رجع': 'Revenu', 'تالف أو مفقود': 'Abîmé / perdu', 'إلى المخزن': 'Au stock', 'إلى الغرف مباشرة': 'Directement aux chambres', 'الباقي': 'Reste', 'أُرسل': 'Envoyé',
  'ما لم يرجع ولم يتلف يبقى في المغسلة لاستلامه لاحقاً.': 'Ce qui n’est ni revenu ni abîmé reste à la laverie.', 'أين وُضعت؟': 'Rangée où ?', 'تاريخ الاستلام': 'Date de réception',
  'الراجع والتالف أكثر من الباقي': 'Revenu + abîmé dépasse le reste', 'تأكيد الاستلام': 'Confirmer la réception', 'حذف هذه الدفعة مع استلاماتها وحركاتها في المخزن؟': 'Supprimer cet envoi, ses réceptions et ses mouvements de stock ?',
  'وصل مغسلة — {0} — {1}': 'Bon de laverie — {0} — {1}', 'الغرف: {0}': 'Chambres : {0}', 'استلام': 'Réceptionner', 'نسخ الوصل': 'Copier le bon',
  'في المغسلة الآن': 'Actuellement à la laverie', 'المجموع': 'Total', 'تالف أو مفقود هذا الشهر: {0}': 'Abîmé / perdu ce mois : {0}', 'لا يوجد شيء في المغسلة': 'Rien à la laverie',
  'الدفعات المستلمة ({0})': 'Envois réceptionnés ({0})', 'تصدير سجل المغسلة': 'Exporter le journal de laverie', 'المصدر': 'Origine', 'القواعد': 'Bases',
  'في المغسلة من المخزن': 'À la laverie (du stock)', 'في المغسلة من الغرف': 'À la laverie (des chambres)',
  // المغسلة والتقرير
  'إلى المغسلة': 'Vers la laverie', 'من المغسلة': 'Retour laverie', 
  'استلام من المغسلة': 'Réception de la laverie', 'المغسلة أو رقم الوصل': 'Laverie ou n° de bon', 'من استلم؟': 'Reçu par ?',
  'في المغسلة: {0}': 'En laverie : {0}',
  'المخزون': 'Quantités', 'الحركة': 'Mouvements', 'منذ {0} يوم': 'depuis {0} j', 'اليوم': 'aujourd’hui',
  '📋 تقرير اليوم': '📋 Rapport du jour', 'تقرير الإقامة — {0}': 'Rapport de la résidence — {0}', 'الغرف: {0} · مشغولة: {1} · فارغة: {2}': 'Chambres : {0} · occupées : {1} · libres : {2}',
  'أعطال لم تُصلَح ({0}):': 'Pannes non réparées ({0}) :', 'طلبات منتظرة ({0}):': 'Demandes en attente ({0}) :', 'أصناف قاربت على النفاد: {0}': 'Articles presque épuisés : {0}',
  'نسخ': 'Copier', 'تم النسخ': 'Copié', 'حُدِّد النص، انسخه يدوياً': 'Texte sélectionné, copiez-le', 'إرسال عبر واتساب': 'Envoyer par WhatsApp',
  // الرأس والتبويبات
  'إدارة الإقامة': 'Gestion de résidence', 'إدارة الإقامة — الغرف والمخزن': 'Gestion de résidence — chambres et stock', 'الغرف والأعطال والمخزن': 'Chambres, pannes et stock',
  'الرئيسية': 'Accueil', 'الغرف': 'Chambres', 'الأعطال': 'Pannes', 'الطلبات': 'Demandes', 'المخزن': 'Stock', 'الإعدادات': 'Réglages',
  'الأقسام': 'Sections', 'اللغة': 'Langue', 'الألوان': 'Thème', 'طباعة': 'Imprimer', 'القاعدة': 'Base',
  // عامة
  'حفظ': 'Enregistrer', 'إغلاق': 'Fermer', 'إضافة': 'Ajouter', 'حذف': 'Supprimer', 'إلغاء': 'Annuler', 'تصدير': 'Exporter', 'استيراد': 'Importer',
  'بدون شركة': 'Sans société', 'بدون تغيير': 'Sans changement', '، ': ', ', 'الاسم': 'Nom', 'الكل': 'Tout', 'نعم': 'Oui',
  'التاريخ': 'Date', 'الحالة': 'État', 'الشركة': 'Société', 'البلوك': 'Bloc', 'ملاحظة': 'Note', 'العدد': 'Quantité', 'الصنف': 'Article',
  'تعذّر الحفظ على الجهاز! صدّر نسخة احتياطية الآن': 'Échec de l’enregistrement ! Exportez une sauvegarde maintenant',
  // الرئيسية
  'نسبة الإشغال {0}%': 'Taux d’occupation {0} %', '🛠 تسجيل بلاغ عطل': '🛠 Signaler une panne',
  'ابدأ في ثلاث خطوات': 'Commencez en trois étapes',
  'من «الإعدادات» أضف أسماء الشركات المتعاقدة.': 'Dans « Réglages », ajoutez les sociétés sous contrat.',
  'من «الغرف» أضف غرف كل بلوك دفعة واحدة (مثلاً من 801 إلى 840).': 'Dans « Chambres », ajoutez d’un coup les chambres de chaque bloc (ex. 801 à 840).',
  'من «المخزن» سجّل العدد الموجود حالياً بعملية «جرد».': 'Dans « Stock », saisissez les quantités actuelles avec « Inventaire ».',
  'إضافة الشركات': 'Ajouter les sociétés', 'إضافة الغرف': 'Ajouter les chambres',
  'آخر نسخة احتياطية: {0}': 'Dernière sauvegarde : {0}', 'لم تحفظ نسخة احتياطية بعد': 'Aucune sauvegarde pour l’instant', 'حفظ نسخة': 'Sauvegarder',
  'عدد الغرف': 'Chambres', 'المشغولة ({0}%)': 'Occupées ({0} %)', 'الغرف الفارغة: {0}': 'Chambres libres : {0}',
  'بلاغات لم تُصلَح': 'Pannes non réparées', 'طلبات منتظرة': 'Demandes en attente', 'أصناف قاربت على النفاد': 'Articles presque épuisés', 'تنبيه المخزن: {0}': 'Alerte stock : {0}',
  'جاهزة': 'Prêtes', 'تحتاج': 'À réparer', 'حسب البلوك': 'Par bloc', 'حسب الشركة': 'Par société',
  // الغرف
  '{0} غرفة': '{0} chambre(s)', '{0} غرفة · {1} مشغولة · {2} فارغة': '{0} ch. · {1} occupées · {2} libres',
  'تحديد الكل': 'Tout cocher', 'عليها بلاغ عطل': 'Panne signalée', 'لديها طلب منتظر': 'Demande en attente',
  'لا توجد غرف مطابقة': 'Aucune chambre ne correspond', 'لم تُضف أي غرفة بعد': 'Aucune chambre ajoutée', '{0} محددة': '{0} cochée(s)',
  'بحث برقم الغرفة أو اسم المقيم': 'Rechercher (chambre ou résident)', 'كل الفارغة': 'Toutes les libres', 'الترتيب': 'Classement',
  '+ إضافة غرف': '+ Chambres', 'إنهاء التحديد': 'Terminer', 'تعديل جماعي': 'Modifier en lot', 'لصق من إكسل': 'Coller d’Excel',
  'رقم الغرفة': 'N° de chambre', 'المقيم': 'Résident', 'آخر تغيير': 'Dernier changement', 'تغيير الحالة أو الشركة': 'Changer état ou société',
  'إضافة غرف': 'Ajouter des chambres', 'حرف قبل الرقم (اختياري)': 'Lettre avant le numéro (facultatif)', 'من رقم': 'Du numéro', 'إلى رقم (اتركه لغرفة واحدة)': 'Au numéro (vide = une seule)',
  'تأكد من اسم البلوك والأرقام (500 غرفة كحد أقصى في المرة)': 'Vérifiez le bloc et les numéros (500 chambres max. à la fois)',
  'أُضيفت {0} غرفة{1}': '{0} chambre(s) ajoutée(s){1}', '، و{0} موجودة من قبل': ', {0} existaient déjà',
    'انسخ الأعمدة بهذا الترتيب: القاعدة، البلوك، رقم الغرفة، الشركة، الحالة، مقيم الفوج أ، مقيم الفوج ب. الأربعة الأخيرة اختيارية. الحالات: {0}. الغرفة الموجودة تُحدَّث.': 'Copiez les colonnes dans cet ordre : base, bloc, n° de chambre, société, état, résident A, résident B (les quatre dernières sont facultatives). États : {0}. Une chambre existante est mise à jour.',
  'لم يُستورد شيء. صحّح:\n{0}': 'Rien n’a été importé. Corrigez :\n{0}', 'تم استيراد {0} غرفة': '{0} chambre(s) importée(s)',
  'السطر {0}: القاعدة «{1}» غير معروفة': 'Ligne {0} : base « {1} » inconnue', 'السطر {0}: البلوك أو رقم الغرفة ناقص': 'Ligne {0} : bloc ou numéro manquant', 'السطر {0}: الحالة «{1}» غير معروفة': 'Ligne {0} : état « {1} » inconnu',
  'الحالة: {0} ← {1}': 'État : {0} → {1}', 'الشركة: {0}': 'Société : {0}', 'المقيم: {0}': 'Résident : {0}', 'مغادرة: {0}': 'Départ : {0}',
  'الاسم (اختياري)': 'Nom (facultatif)', 'مثلاً: المكيف معطل': 'Ex. : climatiseur en panne', 'اسم المقيم': 'Nom du résident', 'حالة الغرفة': 'État de la chambre',
  'غرفة {0}': 'Chambre {0}', '{0} منذ {1}': '{0} depuis le {1}', 'ملاحظة / سبب العطل': 'Note / cause de la panne', 'طلبات منتظرة: {0}': 'Demandes en attente : {0}',
  '🛠 بلاغات: {0}': '🛠 Pannes : {0}', '+ بلاغ عطل': '+ Panne', '+ طلب للمقيم': '+ Demande', 'رقم الغرفة وموقعها': 'Numéro et emplacement',
  'حذف الغرفة': 'Supprimer la chambre', 'حذف الغرفة {0} نهائياً؟': 'Supprimer définitivement la chambre {0} ?', 'سجل الغرفة': 'Historique',
  'هذا الرقم موجود في نفس البلوك': 'Ce numéro existe déjà dans ce bloc', 'حدد الغرف أولاً': 'Cochez d’abord des chambres',
  'تعديل {0} غرفة': 'Modifier {0} chambre(s)', 'حذف {0} غرفة نهائياً؟': 'Supprimer définitivement {0} chambre(s) ?', 'أضف الغرف أولاً': 'Ajoutez d’abord des chambres',
  // الطلبات
  'اكتب رقم الغرفة واختر': 'Tapez le numéro et choisissez', 'مثلاً: مصباح، خزانة…': 'Ex. : lampe, armoire…', 'طلب جديد': 'Nouvelle demande', 'الغرفة': 'Chambre',
  'أشياء أخرى': 'Autres choses', 'تاريخ الطلب': 'Date de la demande', 'الرقم موجود في أكثر من بلوك، اختر من القائمة': 'Numéro présent dans plusieurs blocs : choisissez dans la liste',
  'الغرفة غير موجودة': 'Chambre introuvable', 'أدخل كمية أو اكتب الطلب': 'Saisissez une quantité ou la demande', 'طلب: {0}': 'Demande : {0}', 'سُجّل الطلب': 'Demande enregistrée',
  'تسليم الطلب': 'Livraison', 'المطلوب': 'Demandé', 'في المخزن': 'En stock', 'تاريخ التسليم': 'Date de livraison', 'خصم الكمية من المخزن': 'Déduire du stock',
  'الرصيد لا يكفي. سجّل الدخول للمخزن، أو ألغِ الخصم': 'Stock insuffisant. Saisissez une entrée ou décochez la déduction', 'تسليم: {0}': 'Livré : {0}', 'تأكيد التسليم': 'Confirmer la livraison',
  'إرجاع الطلب إلى المنتظرة؟ تُلغى حركات المخزن المرتبطة به.': 'Remettre en attente ? Les mouvements de stock liés seront annulés.',
  'لا يمكن التراجع: الرصيد سيصبح سالباً': 'Impossible : le stock deviendrait négatif', '+ طلب جديد': '+ Demande', 'الغرفة والبلوك': 'Chambre et bloc', 'الطلب': 'Demande',
  'مجموع المطلوب مقارنة بالمخزن': 'Total demandé / stock', 'الناقص': 'Manque', ' · سُلّم {0}': ' · livrée le {0}', 'تسليم': 'Livrer', 'إلغاء هذا الطلب؟': 'Annuler cette demande ?',
  'إرجاع إلى المنتظرة': 'Remettre en attente', 'لا توجد طلبات {0}': 'Aucune demande ({0})',
  // المخزن
  'المورّد أو رقم الوصل': 'Fournisseur ou n° de bon', 'إلى أين؟ من استلم؟': 'Destination ? Reçu par ?', 'من قام بالجرد': 'Inventaire fait par',
  'دخول للمخزن': 'Entrée en stock', 'خروج من المخزن': 'Sortie du stock', 'جرد (العدد الموجود فعلاً)': 'Inventaire (quantité réelle)',
  'العدد أكبر من الموجود في المخزن': 'Quantité supérieure au stock', 'سُجّلت العملية': 'Opération enregistrée', 'حذف حركة «{0} {1} {2}»؟': 'Supprimer « {0} {1} {2} » ?',
  'لا يمكن الحذف: الرصيد سيصبح سالباً': 'Impossible : le stock deviendrait négatif', 'مخزن مشترك بين كل القواعد.': 'Stock commun à toutes les bases.',
  'رصيد سالب: غالباً أخرج جهازان من نفس الصنف. قم بعملية «جرد» لتصحيحه.': 'Stock négatif : deux appareils ont sans doute sorti le même article. Corrigez avec un inventaire.',
  '+ دخول': '+ Entrée', '− خروج': '− Sortie', 'الحد الأدنى {0}': 'Seuil {0}', 'حركة المخزن': 'Mouvements', 'من تاريخ': 'Du', 'إلى تاريخ': 'Au', 'كل الأصناف': 'Tous les articles',
  'دخل': 'Entré', 'خرج': 'Sorti', 'الرصيد الآن': 'Stock actuel', 'سجل العمليات': 'Journal', 'العملية': 'Opération', 'الرصيد': 'Solde', 'لا توجد عمليات': 'Aucune opération',
  'تظهر آخر 200 عملية. حدّد تاريخاً، أو صدّر الملف لرؤية الكل.': 'Les 200 dernières opérations. Filtrez par date ou exportez pour tout voir.', 'تصدير السجل': 'Exporter le journal',
  'أصناف المخزن (والحد الأدنى للتنبيه)': 'Articles et seuils d’alerte', 'الحد الأدنى: {0}': 'Seuil : {0}',
  // الإعدادات
  'الملف ليس نسخة احتياطية صالحة': 'Ce fichier n’est pas une sauvegarde valide',
  'استبدال كل البيانات الحالية ({0} غرفة) بالنسخة ({1} غرفة){2}؟': 'Remplacer toutes les données ({0} chambres) par la sauvegarde ({1} chambres){2} ?', ' على كل الأجهزة': ' sur tous les appareils',
  'تمت الاستعادة': 'Restauration terminée', '{0}: الاسم': '{0} : nom', 'الاسم فارغ أو مكرر': 'Nom vide ou déjà utilisé', 'حُفظ': 'Enregistré',
  'لا يمكن الحذف: مستعمل في غرف أو طلبات أو في المخزن': 'Suppression impossible : utilisé (chambres, demandes ou stock)', 'حذف «{0}»؟': 'Supprimer « {0} » ?',
  'حذف «{0}» ومعها {1} غرفة وطلباتها وبلاغاتها؟ لا يمكن التراجع.': 'Supprimer « {0} » avec {1} chambre(s), leurs demandes et pannes ? Action irréversible.',
  'المزامنة بين الأجهزة': 'Synchronisation entre appareils', 'غير مفعّلة بعد: البيانات على هذا الجهاز فقط. خطوات التفعيل في ملف README.': 'Pas encore activée : les données restent sur cet appareil. Voir le fichier README.',
  '✅ متصل بحساب: {0}': '✅ Connecté : {0}', 'تسجيل الخروج من هذا الجهاز': 'Se déconnecter de cet appareil',
  'قد توجد تعديلات لم تُرفع بعد وستضيع. متابعة؟': 'Des modifications non envoyées seront perdues. Continuer ?', 'تسجيل الخروج؟ تُمسح البيانات من هذا الجهاز وتبقى في الحساب.': 'Se déconnecter ? Les données seront effacées de cet appareil et conservées dans le compte.',
  'الشركات المتعاقدة': 'Sociétés sous contrat', 'القواعد (Base)': 'Bases', 'النسخ الاحتياطي': 'Sauvegarde',
  'احفظ نسخة من حين لآخر تحسباً لحذف بالخطأ.': 'Sauvegardez de temps en temps en cas de suppression par erreur.',
  'البيانات محفوظة على هذا الجهاز فقط. احفظ نسخة كل أسبوع وأرسلها إلى بريدك.': 'Les données sont uniquement sur cet appareil. Sauvegardez chaque semaine et envoyez le fichier à votre e-mail.',
  'حفظ نسخة احتياطية': 'Sauvegarder', 'استعادة نسخة': 'Restaurer',
  // الأعطال
  'ما هو الخلل؟': 'Quel est le problème ?', 'من أخبرك؟ (اختياري)': 'Qui l’a signalé ? (facultatif)', 'بلاغ عطل': 'Signalement de panne', 'نوع الخلل': 'Type de panne', 'الوصف': 'Description', 'المُبلِّغ': 'Signalé par', '⚠️ عاجل': '⚠️ Urgent',
  'إن كانت الغرفة فارغة جاهزة، ضعها «تحتاج صيانة»': 'Si la chambre est libre, la marquer « À réparer »',
  'الغرفة «{0}» غير مسجلة. حفظ البلاغ على أي حال؟': 'La chambre « {0} » n’existe pas. Enregistrer quand même ?', 'بلاغ عطل: {0} — {1}': 'Panne : {0} — {1}', 'سُجّل البلاغ': 'Panne enregistrée',
  'هل أصبحت الغرفة {0} فارغة جاهزة؟': 'La chambre {0} est-elle maintenant prête ?', '🛠 بلاغ جديد': '🛠 Nouvelle panne', 'النوع': 'Type', 'المبلّغ': 'Signalé par', 'عاجل': 'Urgent', 'تاريخ الإصلاح': 'Réparé le',
  'المبلّغ: {0}': 'Signalé par : {0}', 'أُصلح {0}': 'réparé le {0}', 'بدأ الإصلاح': 'Commencer', 'تم الإصلاح ✅': 'Réparé ✅', 'إعادة فتح': 'Rouvrir', 'حذف هذا البلاغ؟': 'Supprimer ce signalement ?', 'لا توجد بلاغات هنا': 'Aucune panne ici',
  // الدخول
  'البريد الإلكتروني': 'E-mail', 'كلمة المرور': 'Mot de passe', '☁️ الدخول': '☁️ Connexion', 
  'تسجيل الدخول': 'Se connecter', 'جارٍ التحميل…': 'Chargement…', 'جارٍ تحميل البيانات…': 'Chargement des données…', 'تسجيل الخروج': 'Se déconnecter', 'المخزن المشترك': 'Stock commun',
  'ستظهر الآن بيانات الحساب. نُزّلت نسخة من البيانات التي كانت على هذا الجهاز.': 'Les données du compte vont s’afficher. Une copie des données de cet appareil a été téléchargée.',
  'هذا الحساب غير مسموح له. أضف بريده في قواعد Firebase.': 'Ce compte n’est pas autorisé. Ajoutez son e-mail dans les règles Firebase.', 'خطأ في المزامنة: {0}': 'Erreur de synchro : {0}',
  'أول تسجيل دخول على هذا الجهاز يحتاج إلى الإنترنت.': 'La première connexion sur cet appareil nécessite internet.',
  'البريد أو كلمة المرور غير صحيحة': 'E-mail ou mot de passe incorrect', 'البريد الإلكتروني غير صحيح': 'E-mail invalide', 'محاولات كثيرة، انتظر قليلاً': 'Trop de tentatives, patientez', 'لا يوجد اتصال بالإنترنت': 'Pas de connexion internet', 'تعذّر الدخول: {0}': 'Connexion impossible : {0}', 'تعذّر تحميل {0}': 'Chargement impossible : {0}',
};
