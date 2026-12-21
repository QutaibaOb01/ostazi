// طبقة واحدة للتسجيل وقاعدة البيانات والذكاء الاصطناعي.
// إذا إعدادات Firebase فاضية، بتشتغل المنصة بوضع تجريبي على نفس الجهاز (للمعاينة بس).
import { CONFIG } from './config.js?v=4';

const V = '12.0.0', G = `https://www.gstatic.com/firebasejs/${V}/`;
export const DEMO = !CONFIG.firebase.apiKey;

const ERR = {
  'ai/expired': 'الاشتراك خلص، خلّي أهلك يجدّدوه من صفحة الاشتراك.', 'ai/daily-limit': 'خلصت أسئلة اليوم 👏 بكرة بنكمّل.', 'ai/auth': 'سجّل دخول من جديد وجرّب.', 'ai/no-family': 'الحساب مش مربوط بعائلة.', 'ai/503': 'أستاذي مضغوط شوي، جرّب كمان شوي.',
  'auth/invalid-email': 'الإيميل مش مكتوب صح',
  'auth/email-already-in-use': 'هالإيميل مسجّل قبل. جرّب تسجّل دخول',
  'auth/weak-password': 'كلمة السر قصيرة: 6 أحرف أو أكثر',
  'auth/invalid-credential': 'اسم المستخدم أو كلمة السر غلط',
  'auth/wrong-password': 'كلمة السر غلط',
  'auth/user-not-found': 'ما في حساب بهالاسم',
  'auth/too-many-requests': 'محاولات كثير. استنى شوي وجرّب',
  'auth/network-request-failed': 'في مشكلة بالإنترنت',
  'permission-denied': 'ما إلك صلاحية على هالإشي'
};
const aiErr = m => /^ai\/|firebasevertexai|generativelanguage|AI\/|App ?Check|quota|429|503/i.test(m || '');
export const errText = e => {
  if (ERR[e?.code] || ERR[e?.message]) return ERR[e?.code] || ERR[e?.message];
  const m = String(e?.message || '');
  if (aiErr(m)) {
    console.warn('AI error:', m);
    if (/429|quota|RESOURCE_EXHAUSTED/i.test(m)) return 'أستاذي مشغول هسا من كثر الأسئلة 😅 جرّب كمان دقيقة.';
    if (/503|overloaded|UNAVAILABLE/i.test(m)) return 'أستاذي مضغوط شوي، جرّب كمان شوي.';
    return 'أستاذي مش متاح هسا، إحنا بنصلّحه. جرّب بعد شوي.';
  }
  return m || 'صار خطأ، جرّب مرة ثانية';
};

/* ======================= Firebase ======================= */
async function firebaseBackend() {
  const [{ initializeApp }, A, F, AI] = await Promise.all([
    import(G + 'firebase-app.js'), import(G + 'firebase-auth.js'), import(G + 'firebase-firestore.js'), import(G + 'firebase-ai.js')
  ]);
  const app = initializeApp(CONFIG.firebase);
  const auth = A.getAuth(app), db = F.getFirestore(app);
  const ref = p => F.doc(db, ...p.split('/'));
  const col = p => F.collection(db, ...p.split('/'));
  const ai = AI.getAI(app, { backend: new AI.GoogleAIBackend() });
  const clean = o => JSON.parse(JSON.stringify(o));
  return {
    onUser: cb => A.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email } : null)),
    signUp: (e, p) => A.createUserWithEmailAndPassword(auth, e, p).then(c => ({ uid: c.user.uid, email: c.user.email })),
    login: (e, p) => A.signInWithEmailAndPassword(auth, e, p),
    logout: () => A.signOut(auth),
    resetPass: e => A.sendPasswordResetEmail(auth, e),
    // حساب الطالب بينعمل على نسخة ثانية من التطبيق عشان الأهل ما يطلعوا من حسابهم
    async createStudentLogin(email, pass, linkFamily, userDoc) {
      const sec = initializeApp(CONFIG.firebase, 'student-' + Date.now());
      const sAuth = A.getAuth(sec), sDb = F.getFirestore(sec);
      const c = await A.createUserWithEmailAndPassword(sAuth, email, pass);
      await linkFamily(c.user.uid);
      await F.setDoc(F.doc(sDb, 'users', c.user.uid), clean(userDoc));
      await A.signOut(sAuth);
      return c.user.uid;
    },
    get: async p => { const s = await F.getDoc(ref(p)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    set: (p, d, merge = true) => F.setDoc(ref(p), clean(d), { merge }),
    add: async (p, d) => (await F.addDoc(col(p), clean(d))).id,
    async list(p, o = {}) {
      const cs = [];
      if (o.where) cs.push(F.where(...o.where));
      if (o.order) cs.push(F.orderBy(...o.order));
      if (o.limit) cs.push(F.limit(o.limit));
      const s = await F.getDocs(F.query(col(p), ...cs));
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    async ai({ system, parts, json, temperature }) {
      if (CONFIG.aiProxy) {
        const tok = auth.currentUser ? await auth.currentUser.getIdToken() : '';
        const r = await fetch(CONFIG.aiProxy, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ system, json, temperature, parts }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { const e = new Error('ai/' + (j.error || r.status) + ' ' + (j.detail || '')); e.code = 'ai/' + (j.error || r.status); throw e; }
        return j.text || '';
      }
      const model = AI.getGenerativeModel(ai, {
        model: CONFIG.model, systemInstruction: system,
        generationConfig: { temperature: temperature ?? 0.4, ...(json ? { responseMimeType: 'application/json' } : {}) }
      });
      const r = await model.generateContent(parts.map(x => typeof x === 'string' ? { text: x } : { inlineData: x }));
      return r.response.text();
    }
  };
}

/* ======================= وضع تجريبي (localStorage) ======================= */
function demoBackend() {
  const K = 'ostazi_demo_v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
  let S = Object.assign({ users: {}, docs: {}, cur: null }, load());
  const save = () => localStorage.setItem(K, JSON.stringify(S));
  const subs = [];
  const fire = () => { const u = S.cur && S.users[S.cur]; subs.forEach(cb => cb(u ? { uid: S.cur, email: u.email } : null)); };
  const id = () => Math.random().toString(36).slice(2, 12);
  const fail = code => { const e = new Error(code); e.code = code; throw e; };
  return {
    onUser: cb => { subs.push(cb); setTimeout(() => cb(S.cur && S.users[S.cur] ? { uid: S.cur, email: S.users[S.cur].email } : null), 0); },
    async signUp(e, p) {
      if (!/^\S+@\S+\.\S+$/.test(e)) fail('auth/invalid-email');
      if (p.length < 6) fail('auth/weak-password');
      if (Object.values(S.users).some(u => u.email === e)) fail('auth/email-already-in-use');
      const uid = id(); S.users[uid] = { email: e, pass: p }; S.cur = uid; save(); fire(); return { uid, email: e };
    },
    async login(e, p) {
      const k = Object.keys(S.users).find(k => S.users[k].email === e && S.users[k].pass === p);
      if (!k) fail('auth/invalid-credential'); S.cur = k; save(); fire();
    },
    async logout() { S.cur = null; save(); fire(); },
    async resetPass() {},
    async createStudentLogin(e, p, linkFamily, userDoc) {
      if (Object.values(S.users).some(u => u.email === e)) fail('auth/email-already-in-use');
      if (p.length < 6) fail('auth/weak-password');
      const uid = id(); S.users[uid] = { email: e, pass: p }; save();
      await linkFamily(uid); S.docs['users/' + uid] = userDoc; save(); return uid;
    },
    get: async p => S.docs[p] ? { id: p.split('/').pop(), ...S.docs[p] } : null,
    set: async (p, d, merge = true) => { S.docs[p] = merge ? { ...(S.docs[p] || {}), ...JSON.parse(JSON.stringify(d)) } : JSON.parse(JSON.stringify(d)); save(); },
    add: async (p, d) => { const k = id(); S.docs[p + '/' + k] = JSON.parse(JSON.stringify(d)); save(); return k; },
    async list(p, o = {}) {
      const depth = p.split('/').length + 1;
      let r = Object.entries(S.docs).filter(([k]) => k.startsWith(p + '/') && k.split('/').length === depth).map(([k, v]) => ({ id: k.split('/').pop(), ...v }));
      if (o.where) { const [f, op, v] = o.where; r = r.filter(x => op === '==' ? x[f] === v : op === '>=' ? x[f] >= v : true); }
      if (o.order) { const [f, dir] = o.order; r.sort((a, b) => (a[f] > b[f] ? 1 : -1) * (dir === 'desc' ? -1 : 1)); }
      return o.limit ? r.slice(0, o.limit) : r;
    },
    async ai({ parts, json }) {
      await new Promise(r => setTimeout(r, 500));
      const t = parts.filter(x => typeof x === 'string').join(' ');
      if (json && /الوحدات/.test(t)) return JSON.stringify({ units: [{ title: 'الوحدة الأولى (تجريبي)', lessons: ['الدرس الأول', 'الدرس الثاني', 'الدرس الثالث'] }, { title: 'الوحدة الثانية (تجريبي)', lessons: ['الدرس الأول', 'الدرس الثاني'] }] });
      if (json) return JSON.stringify({ questions: Array.from({ length: 5 }, (_, i) => ({ q: `سؤال تجريبي رقم ${i + 1}: كم ناتج ${i + 2} × 3؟`, options: [String((i + 2) * 3), String((i + 2) * 3 + 1), String((i + 2) * 3 - 1), String((i + 2) * 2)], answer: 0, why: `لأنه ${i + 2} × 3 = ${(i + 2) * 3}.`, topic: 'الضرب' })) });
      return '## شرح تجريبي\nهاد **وضع المعاينة**: لما نربط Firebase والذكاء الاصطناعي، أستاذي رح يشرح هون أي سؤال أو درس خطوة خطوة.\n\n1. أول خطوة: نفهم المطلوب.\n2. ثاني خطوة: نطبّق القاعدة.\n3. ثالث خطوة: نتأكد من الجواب.';
    }
  };
}

export const B = DEMO ? demoBackend() : await firebaseBackend();
