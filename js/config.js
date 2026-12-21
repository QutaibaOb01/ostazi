// إعدادات أستاذي — اللي بتتغيّر بس هون
export const CONFIG = {
  // من Firebase › Project settings › Your apps › Web app. فاضي = وضع تجريبي على نفس الجهاز.
  firebase: { apiKey: 'AIzaSyDp4StO8Rit3cLA9D3dQ-M0A7wL9fFUTwA', authDomain: 'ostazi-e77ee.firebaseapp.com', projectId: 'ostazi-e77ee', storageBucket: 'ostazi-e77ee.firebasestorage.app', messagingSenderId: '556082899492', appId: '1:556082899492:web:49af9d6354ae7d83e7c6b1' },
  // نموذج الذكاء الاصطناعي (Firebase AI Logic · Gemini Developer API)
  model: 'gemini-2.5-flash',
  // سيرفر Claude على Cloudflare (المفتاح محفوظ هناك، مش بالموقع)
  aiProxy: 'https://hello-world-blue-boat-fc03.pthe417.workers.dev/',
  // الاشتراك
  price: 5,                 // دينار بالشهر
  trialDays: 3,
  cliq: { alias: 'OSTAZI', name: 'أستاذي' },   // اسم كليك اللي بيحوّلوا عليه
  whatsapp: '',             // رقم واتساب الدعم بصيغة 9627XXXXXXXX
  // إيميلات الإدارة (لوحة تفعيل الاشتراكات وبنك الأسئلة)
  admins: ['pthe417@gmail.com'],
  studentDomain: 'student.ostazi.app'
};
