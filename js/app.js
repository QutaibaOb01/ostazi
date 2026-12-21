import { CONFIG } from './config.js?v=4';
import { B, DEMO, errText } from './backend.js?v=4';
import { GRADES, SUBJ, subjectsFor, FIELDS } from './data.js?v=4';

/* ============ helpers ============ */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5, now = () => Date.now();
const gname = n => (GRADES.find(g => g.n === +n) || {}).name || '';
const sname = id => (SUBJ[id] || {}).n || id;
const mins = s => Math.round((s || 0) / 60);
const fmtDate = t => t ? new Date(t).toLocaleDateString('en-GB') : '';
const fmtTime = t => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function toast(t, ms = 3200) { const e = document.createElement('div'); e.className = 'toast'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), ms); }
const view = html => { $('#main').innerHTML = html; scrollTo(0, 0); };
const loading = (t = 'لحظة...') => `<div class="card" style="text-align:center"><span class="spin"></span> <span class="hand">${t}</span></div>`;
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

// markdown-lite for the AI's answers
function md(t) {
  const lines = esc(t || '').replace(/\r/g, '').split('\n'); let out = '', list = null;
  const inl = s => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\$\$?([^$]+)\$\$?/g, '<code>$1</code>');
  const close = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const l of lines) {
    let m;
    if ((m = /^(#{1,4})\s+(.*)/.exec(l))) { close(); const n = Math.min(4, m[1].length + 1); out += `<h${n} class="hand">${inl(m[2])}</h${n}>`; }
    else if ((m = /^\s*[-*•]\s+(.*)/.exec(l))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += `<li>${inl(m[1])}</li>`; }
    else if ((m = /^\s*\d+[.)]\s+(.*)/.exec(l))) { if (list !== 'ol') { close(); out += '<ol>'; list = 'ol'; } out += `<li>${inl(m[1])}</li>`; }
    else if (/^\s*$/.test(l)) close();
    else if (/^\s*[=≈]?\s*[\w\d()+\-−×÷*/^=.,\s√πθ²³]+$/.test(l) && /[=+\-×÷^]/.test(l) && /\d/.test(l) && l.length < 70) { close(); out += `<span class="eq">${l.trim()}</span>`; }
    else { close(); out += `<p>${inl(l)}</p>`; }
  }
  close(); return `<div class="md">${out}</div>`;
}
// photo → small JPEG base64
function shrink(file, max = 1280, q = .82) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); const d = c.toDataURL('image/jpeg', q); res({ dataUrl: d, data: d.split(',')[1], mimeType: 'image/jpeg' }); };
    img.onerror = rej; img.src = url;
  });
}
function parseJSON(t) { try { return JSON.parse(t); } catch (e) { const m = /[{[][\s\S]*[}\]]/.exec(t || ''); if (m) try { return JSON.parse(m[0]); } catch (e2) { } return null; } }

/* ============ state ============ */
let USER = null, ME = null, FAM = null, MON = null, SIGNING = false;
const isAdmin = () => USER && CONFIG.admins.map(x => x.toLowerCase()).includes((USER.email || '').toLowerCase());
const active = f => f && f.sub && f.sub.until > now() && ['trial', 'active'].includes(f.sub.status);
const daysLeft = f => f && f.sub ? Math.max(0, Math.ceil((f.sub.until - now()) / DAY)) : 0;
const schoolYear = (d = new Date()) => d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
const canChangeGrade = f => f && f.gradeChangeYear !== schoolYear();
const studentEmail = u => /@/.test(u) ? u.trim() : `${u.trim().toLowerCase()}@${CONFIG.studentDomain}`;

/* ============ the tutor's voice ============ */
function sys(extra = '') {
  const g = FAM ? gname(FAM.grade) : '';
  return `إنت "أستاذي": أستاذ خصوصي أردني صبور وشاطر، بتدرّس حسب مناهج المركز الوطني لتطوير المناهج في الأردن (الطبعات الحالية).
الطالب ب${g || 'المدرسة'}${FAM?.field ? ' — ' + (FIELDS.find(f => f.id === FAM.field) || {}).n : ''}.
- احكي بلهجة أردنية بسيطة وواضحة تناسب عمر الطالب، والمصطلحات العلمية بالفصحى زي ما بالكتاب.
- اشرح خطوة خطوة، ورقّم الخطوات، وحط المعادلات كل وحدة بسطر لحالها.
- لا تعطي الجواب النهائي وبس: فهّم الطريقة، وبالآخر اكتب "**الجواب:**".
- إذا السؤال مش واضح أو الصورة مش مقروءة، قول شو اللي مش واضح واطلب توضيح.
- إذا حدا سأل إشي مش دراسي أو مش مناسب لطالب، رجّعه بلطف للدراسة.
${extra}`;
}

/* ============ monitoring: leaving the page / switching apps ============ */
class Monitor {
  constructor(kind, meta = {}, strict = false) { this.kind = kind; this.meta = meta; this.strict = strict; }
  start() {
    if (!ME || ME.role !== 'student') return this;
    this.doc = { kind: this.kind, ...this.meta, start: now(), activeSec: 0, awaySec: 0, leaves: 0, log: [] };
    this.last = now(); this.hiddenAt = null; this.id = null;
    this.h1 = () => document.hidden ? this.away() : this.back();
    this.h2 = () => this.away(); this.h3 = () => this.back();
    document.addEventListener('visibilitychange', this.h1); addEventListener('blur', this.h2); addEventListener('focus', this.h3); addEventListener('pagehide', this.h2);
    this.iv = setInterval(() => { this.count(); this.flush(); }, 15000);
    return this;
  }
  count() { if (!this.hiddenAt) this.doc.activeSec += Math.round((now() - this.last) / 1000); this.last = now(); }
  away() { if (!this.doc || this.hiddenAt) return; this.count(); this.hiddenAt = now(); }
  back() {
    if (!this.doc || !this.hiddenAt) return;
    const s = Math.round((now() - this.hiddenAt) / 1000); this.hiddenAt = null; this.last = now();
    if (s < 3) return;
    this.doc.leaves++; this.doc.awaySec += s; this.doc.log.push({ at: now() - s * 1000, s }); if (this.doc.log.length > 40) this.doc.log.shift();
    this.flush(true);
    if (this.strict) {
      const o = document.createElement('div'); o.className = 'overlay';
      o.innerHTML = `<div class="card stack" style="text-align:center"><h2 class="ch glow p">طلعت من الامتحان!</h2><p>غبت <b>${s}</b> ثانية. هاي المرة رقم <b>${this.doc.leaves}</b>، وبتوصل لأهلك بالتقرير.</p><button class="btn pri">رجعت، كمّل</button></div>`;
      o.querySelector('button').onclick = () => o.remove(); document.body.appendChild(o);
    } else toast(`رجعت 👋 غبت ${s} ثانية، وانحسبت بتقرير أهلك`);
  }
  async flush(force) {
    if (!this.doc || !FAM) return;
    if (!force && this.doc.activeSec < 20 && !this.doc.leaves) return;
    const d = { ...this.doc, end: now() };
    try { if (!this.id) this.id = await B.add(`families/${FAM.id}/sessions`, d); else await B.set(`families/${FAM.id}/sessions/${this.id}`, d, false); } catch (e) { }
  }
  stop() {
    if (!this.doc) return;
    this.count(); this.flush();
    document.removeEventListener('visibilitychange', this.h1); removeEventListener('blur', this.h2); removeEventListener('focus', this.h3); removeEventListener('pagehide', this.h2);
    clearInterval(this.iv); this.doc = null;
  }
}
const watch = (kind, meta, strict) => { MON?.stop(); MON = new Monitor(kind, meta, strict).start(); };

/* ============ shell ============ */
function shell() {
  const r = ME?.role || (isAdmin() ? 'admin' : null), cur = location.hash;
  const links = !USER ? [['#/login', 'دخول'], ['#/signup', 'اشترك']] :
    r === 'student' ? [['#/s', 'الرئيسية'], ['#/s/ask', 'اسأل أستاذي'], ...(FAM?.grade >= 11 ? [['#/s/exam', 'امتحانات التوجيهي']] : [])] :
      r === 'parent' ? [['#/p', 'متابعة ابني'], ['#/p/pay', 'الاشتراك']] : [];
  if (isAdmin()) links.push(['#/a', 'الإدارة']);
  $('#nav').innerHTML = links.map(([h, t]) => `<a href="${h}" class="${cur === h ? 'on' : ''}">${t}</a>`).join('') + (USER ? `<button id="out">خروج</button>` : '');
  const o = $('#out'); if (o) o.onclick = () => { MON?.stop(); B.logout(); location.hash = '#/login'; };
}

/* ============ router ============ */
async function route() {
  MON?.stop(); MON = null;
  const [path, qs] = (location.hash.slice(1) || '/').split('?'); const q = new URLSearchParams(qs || ''); const p = path.split('/').filter(Boolean);
  shell();
  if (!USER) { if (p[0] === 'signup') return signupView(); return loginView(); }
  const r = ME?.role;
  if (p[0] === 'a' && isAdmin()) return adminView(p[1] || 'pay');
  if (r === 'student') {
    if (p[0] !== 's') return go('#/s');
    if (!p[1]) return studentHome();
    if (p[1] === 'sub') return subjectView(p[2]);
    if (p[1] === 'l') return lessonView(p[2], q.get('u'), q.get('l'));
    if (p[1] === 'quiz') return quizView({ sid: p[2], unit: q.get('u'), lesson: q.get('l') });
    if (p[1] === 'ask') return askView(q.get('sid'), q.get('ctx'));
    if (p[1] === 'exam') return examHome(p[2]);
    if (p[1] === 'paper') return paperView(p[2]);
    if (p[1] === 'mock') return quizView({ sid: p[2], mock: true });
    return studentHome();
  }
  if (r === 'parent') { if (p[1] === 'pay') return payView(); return parentHome(); }
  if (isAdmin()) return go('#/a');
  view(`<div class="card auth">${loading('بنجهّز حسابك...')}</div>`);
}
const go = h => { if (location.hash === h) route(); else location.hash = h; };
addEventListener('hashchange', route);

/* ============ auth ============ */
function loginView() {
  view(`<div class="auth stack"><h2 class="ch glow" style="font-size:38px">أهلين بأستاذي</h2>
  ${DEMO ? `<div class="lock">وضع المعاينة: البيانات بتنحفظ على هالجهاز بس، والشرح تجريبي لحد ما نربط المنصة.</div>` : ''}
  <form class="card stack" id="f"><div class="fld"><label>اسم المستخدم (للطالب) أو الإيميل (للأهل)</label><input id="u" autocomplete="username" required></div>
  <div class="fld"><label>كلمة السر</label><input id="pw" type="password" autocomplete="current-password" required></div>
  <button class="btn pri">دخول</button><p class="sm muted" style="margin:0">ما عندك حساب؟ <a href="#/signup">اشترك وجرّب ${CONFIG.trialDays} أيام مجاناً</a> · <a href="#" id="fg">نسيت كلمة السر</a></p></form></div>`);
  $('#f').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; try { await B.login(studentEmail($('#u').value), $('#pw').value); } catch (x) { toast(errText(x)); b.disabled = false; } };
  $('#fg').onclick = async e => { e.preventDefault(); const u = $('#u').value.trim(); if (!/@/.test(u)) return toast('حساب الطالب: الأهل بيعرفوا كلمة سره. حساب الأهل: اكتب الإيميل وكبس هون'); try { await B.resetPass(u); toast('بعتنالك رابط على الإيميل'); } catch (x) { toast(errText(x)); } };
}
function gradeOpts(sel) { return GRADES.map(g => `<option value="${g.n}" ${+sel === g.n ? 'selected' : ''}>${g.name}</option>`).join(''); }
function signupView() {
  view(`<div class="auth stack"><h2 class="ch glow" style="font-size:36px">اشتراك عائلة</h2><p class="muted" style="margin:0">حساب للأهل بتتابعوا فيه، وحساب للطالب بيدرس فيه. أول ${CONFIG.trialDays} أيام مجاناً، وبعدها ${CONFIG.price} دنانير بالشهر.</p>
  <form class="card stack" id="f"><h3 class="y">حساب الأهل</h3>
   <div class="two"><div class="fld"><label>اسمك</label><input id="pn" required></div><div class="fld"><label>إيميلك</label><input id="pe" type="email" autocomplete="email" required></div></div>
   <div class="fld"><label>كلمة سر الأهل</label><input id="pp" type="password" minlength="6" autocomplete="new-password" required></div>
   <h3 class="y" style="margin-top:6px">حساب الطالب</h3>
   <div class="two"><div class="fld"><label>اسم الطالب</label><input id="sn" required></div><div class="fld"><label>الصف</label><select id="sg">${gradeOpts(12)}</select></div></div>
   <div id="tw"></div>
   <div class="two"><div class="fld"><label>اسم مستخدم للطالب (إنجليزي)</label><input id="su" pattern="[A-Za-z0-9_.]{3,20}" placeholder="مثلاً: yazan2009" dir="ltr" required></div><div class="fld"><label>كلمة سر الطالب</label><input id="sp" type="password" minlength="6" autocomplete="new-password" required></div></div>
   <button class="btn pri">اعمل الحسابين وابدأ التجربة</button></form></div>`);
  const tw = () => { const g = +$('#sg').value; $('#tw').innerHTML = g >= 11 ? `<div class="fld"><label>الحقل</label><select id="sf">${FIELDS.map(f => `<option value="${f.id}">${f.n}</option>`).join('')}</select></div><div class="fld"><label>مواده (بتقدر تغيّرها بعدين)</label><div class="row" id="ss"></div></div>` : ''; if (g >= 11) { const fill = () => { const f = FIELDS.find(x => x.id === $('#sf').value); $('#ss').innerHTML = subjectsFor(12).map(s => `<label class="chip" style="cursor:pointer;color:var(--chalk)"><input type="checkbox" value="${s}" ${f.s.includes(s) ? 'checked' : ''} style="width:auto"> ${sname(s)}</label>`).join(''); }; $('#sf').onchange = fill; fill(); } };
  $('#sg').onchange = tw; tw();
  $('#f').onsubmit = async e => {
    e.preventDefault(); const b = e.submitter; b.disabled = true; b.innerHTML = '<span class="spin"></span> لحظة...';
    const g = +$('#sg').value, subjects = g >= 11 ? $$('#ss input:checked').map(x => x.value) : subjectsFor(g), user = $('#su').value.trim().toLowerCase();
    const v = { pe: $('#pe').value.trim(), pp: $('#pp').value, pn: $('#pn').value.trim(), sn: $('#sn').value.trim(), sp: $('#sp').value, sf: g >= 11 ? $('#sf').value : '' };
    SIGNING = true;
    try {
      const u = await B.signUp(v.pe, v.pp);
      const fam = { parentUid: u.uid, parentName: v.pn, parentEmail: u.email, studentName: v.sn, studentUser: user, grade: g, field: v.sf, subjects, sub: { status: 'trial', until: now() + CONFIG.trialDays * DAY }, createdAt: now() };
      await B.set('users/' + u.uid, { role: 'parent', fid: u.uid, name: fam.parentName, email: u.email }, false);
      await B.set('families/' + u.uid, fam, false);
      try { await B.createStudentLogin(studentEmail(user), v.sp, sUid => B.set('families/' + u.uid, { studentUid: sUid }), { role: 'student', fid: u.uid, name: fam.studentName }); }
      catch (x) { toast('حساب الأهل جاهز، بس حساب الطالب ما انعمل: ' + errText(x), 7000); }
      SIGNING = false; await boot(u); go('#/p'); toast('تمام! الطالب بيدخل باسم المستخدم: ' + user, 6000);
    } catch (x) { SIGNING = false; toast(errText(x), 5000); b.disabled = false; b.textContent = 'اعمل الحسابين وابدأ التجربة'; }
  };
}

/* ============ student ============ */
async function todaySecs() { try { const s = await B.list(`families/${FAM.id}/sessions`, { where: ['start', '>=', startOfDay()] }); return s.reduce((a, x) => a + (x.activeSec || 0), 0); } catch (e) { return 0; } }
const lockBox = () => active(FAM) ? '' : `<div class="lock">الاشتراك خالص. خلّي أهلك يجدّدوه من حسابهم (${CONFIG.price} دنانير بالشهر) عشان يرجع الشرح والامتحانات.</div>`;
async function studentHome() {
  const subs = FAM.subjects?.length ? FAM.subjects : subjectsFor(FAM.grade);
  view(`<div class="ttl"><h2 class="ch glow">أهلين ${esc(FAM.studentName)} 👋</h2><span class="chip warn">${gname(FAM.grade)}</span><span class="chip ok" id="td">…</span></div>
  ${lockBox()}
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));margin:14px 0 22px">
   <a class="card subj" href="#/s/ask" style="min-height:150px"><span class="ic y">؟</span><b class="ch">اسأل أستاذي</b><span class="muted">اكتب سؤالك أو صوّره من الكتاب، وبيشرحلك خطوة خطوة.</span></a>
   ${FAM.grade >= 11 ? `<a class="card subj" href="#/s/exam" style="min-height:150px"><span class="ic p">✎</span><b class="ch">امتحانات التوجيهي</b><span class="muted">أسئلة سنوات سابقة وامتحانات تجريبية على نمط الوزارة، بوقت.</span></a>` : ''}
  </div>
  <h3 class="ch" style="font-size:26px;margin-bottom:12px">موادي</h3>
  <div class="grid">${subs.map(s => `<a class="card subj" href="#/s/sub/${s}"><span class="ic" style="color:${SUBJ[s]?.c}">${SUBJ[s]?.i || '•'}</span><b class="ch">${sname(s)}</b><span class="muted sm">الوحدات والدروس، شرح وامتحان لكل درس</span></a>`).join('')}</div>
  <h3 class="ch" style="font-size:26px;margin:26px 0 12px">آخر امتحاناتي</h3><div id="res" class="card">${loading()}</div>`);
  todaySecs().then(s => { const e = $('#td'); if (e) e.textContent = `درست اليوم ${mins(s)} دقيقة`; });
  const rs = await B.list(`families/${FAM.id}/results`, { order: ['at', 'desc'], limit: 6 }).catch(() => []);
  $('#res').innerHTML = rs.length ? `<table class="t"><tr><th>المادة</th><th>الدرس</th><th>العلامة</th><th>متى</th></tr>${rs.map(r => `<tr><td>${sname(r.sid)}</td><td>${esc(r.lesson || r.title || '')}</td><td><b class="${r.score / r.total >= .7 ? 'g' : 'p'}">${r.score}/${r.total}</b></td><td class="muted sm">${fmtTime(r.at)}</td></tr>`).join('')}</table>` : '<p class="muted" style="margin:0">لسا ما قدّمت امتحانات. ادخل على أي درس وجرّب امتحانه.</p>';
}

const curKey = (g, sid) => `g${g}_${sid}`;
async function getCurriculum(sid) {
  const k = curKey(FAM.grade, sid); let c = await B.get('curriculum/' + k).catch(() => null);
  if (c?.units?.length) return c;
  if (!active(FAM)) return null;
  const t = await B.ai({ system: sys(), json: true, temperature: .2, parts: [`اكتب الوحدات والدروس لكتاب مادة "${sname(sid)}" لـ${gname(FAM.grade)} حسب منهاج المركز الوطني لتطوير المناهج في الأردن (الطبعة الحالية، الفصلين الأول والثاني). رجّع JSON بالشكل: {"units":[{"title":"اسم الوحدة","term":1,"lessons":["اسم الدرس", "..."]}]}. استخدم أسماء الوحدات والدروس زي ما هي بالكتاب قدر الإمكان.`] });
  c = parseJSON(t); if (!c?.units?.length) throw new Error('ما قدرنا نجيب الدروس، جرّب مرة ثانية');
  c = { grade: FAM.grade, sid, units: c.units, by: 'ai', at: now() };
  B.set('curriculum/' + k, c, false).catch(() => { }); return c;
}
async function subjectView(sid) {
  view(`<div class="ttl"><a class="btn sm" href="#/s">→ موادي</a><h2 class="ch glow">${sname(sid)}</h2><span class="chip warn">${gname(FAM.grade)}</span></div>${lockBox()}<div id="u">${loading('بنجيب الوحدات والدروس...')}</div>`);
  watch('study', { sid });
  try {
    const c = await getCurriculum(sid);
    if (!c) { $('#u').innerHTML = ''; return; }
    $('#u').innerHTML = `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${c.units.map(u => `<div class="card unit"><h3 class="ch">${esc(u.title)}${u.term ? ` <span class="chip" style="font-size:12px;color:var(--chalk2)">فصل ${u.term}</span>` : ''}</h3><div class="lessons">${(u.lessons || []).map(l => `<a href="#/s/l/${sid}?u=${encodeURIComponent(u.title)}&l=${encodeURIComponent(l)}">${esc(l)}<i>شرح · امتحان</i></a>`).join('')}</div></div>`).join('')}</div>
    <form class="card row" id="own" style="margin-top:16px"><div style="flex:1;min-width:220px"><label>درسك مش بالقائمة؟ اكتب اسمه</label><input id="ol" required></div><button class="btn">افتح الدرس</button></form>`;
    $('#own').onsubmit = e => { e.preventDefault(); go(`#/s/l/${sid}?u=&l=${encodeURIComponent($('#ol').value.trim())}`); };
  } catch (x) { $('#u').innerHTML = `<div class="lock">${esc(errText(x))}</div>`; }
}
async function lessonView(sid, unit, lesson) {
  const key = hash(`${FAM.grade}|${sid}|${unit}|${lesson}`), qs = `?u=${encodeURIComponent(unit || '')}&l=${encodeURIComponent(lesson)}`;
  view(`<div class="ttl"><a class="btn sm" href="#/s/sub/${sid}">→ ${sname(sid)}</a><h2 class="ch glow">${esc(lesson)}</h2></div>
  ${unit ? `<p class="muted" style="margin:-10px 0 14px">${esc(unit)}</p>` : ''}${lockBox()}
  <div class="row" style="margin-bottom:16px"><a class="btn pri" href="#/s/quiz/${sid}${qs}">امتحان الدرس (10 أسئلة)</a><a class="btn" href="#/s/ask?sid=${sid}&ctx=${encodeURIComponent('درس: ' + lesson)}">عندي سؤال بالدرس</a></div>
  <div class="card" id="ex">${loading('أستاذي بيحضّر الشرح...')}</div>`);
  watch('lesson', { sid, lesson });
  try {
    let c = await B.get('lessons/' + key).catch(() => null);
    if (!c && active(FAM)) {
      const t = await B.ai({ system: sys(), parts: [`اشرح درس "${lesson}"${unit ? ` من وحدة "${unit}"` : ''} في مادة ${sname(sid)} لـ${gname(FAM.grade)} حسب المنهاج الأردني.
رتّب الشرح هيك: ## الفكرة ببساطة، ## الشرح خطوة خطوة (مع أمثلة محلولة)، ## أهم القواعد والتعريفات، ## أخطاء شائعة، ## سؤالين تدريب مع الحل.`] });
      c = { grade: FAM.grade, sid, unit, lesson, text: t, at: now() }; B.set('lessons/' + key, c, false).catch(() => { });
    }
    $('#ex').innerHTML = c ? md(c.text) : '<p class="muted" style="margin:0">الشرح بيرجع لما يتجدّد الاشتراك.</p>';
  } catch (x) { $('#ex').innerHTML = `<div class="lock">${esc(errText(x))}</div>`; }
}

/* quiz: a lesson quiz, a ministry-style mock, or a saved past paper */
async function quizView({ sid, unit, lesson, mock, paper }) {
  const strict = !!(mock || paper), title = paper ? paper.title : mock ? `امتحان تجريبي · ${sname(sid)}` : lesson;
  view(`<div class="ttl"><a class="btn sm" href="${mock || paper ? '#/s/exam' : `#/s/l/${sid}?u=${encodeURIComponent(unit || '')}&l=${encodeURIComponent(lesson || '')}`}">→ رجوع</a><h2 class="ch glow">${esc(title)}</h2><span class="timer y" id="tm"></span></div>
  ${strict ? `<div class="lock" style="color:var(--yellow);border-color:var(--yellow)">امتحان بوقت. ضل على هالصفحة: إذا طلعت منها أو فتحت تطبيق ثاني بينحسب عليك وبيوصل لأهلك.</div>` : ''}
  <div id="qz" style="margin-top:14px">${loading(paper ? 'بنفتح الامتحان...' : 'أستاذي بيكتب الأسئلة...')}</div>`);
  if (!active(FAM)) { $('#qz').innerHTML = lockBox(); return; }
  let qs;
  try {
    if (paper) qs = paper.questions;
    else {
      const n = mock ? 20 : 10;
      const t = await B.ai({ system: sys(), json: true, temperature: .7, parts: [mock
        ? `اكتب امتحان تجريبي على نمط أسئلة الامتحان العام (التوجيهي) الأردني في مادة ${sname(sid)} لـ${gname(FAM.grade)}، ${n} سؤال اختيار من متعدد بمستويات صعوبة متدرجة، تغطي أهم وحدات المنهاج.`
        : `اكتب ${n} أسئلة اختيار من متعدد على درس "${lesson}"${unit ? ` (وحدة ${unit})` : ''} في مادة ${sname(sid)} لـ${gname(FAM.grade)} حسب المنهاج الأردني، من السهل للصعب.`,
        `رجّع JSON: {"questions":[{"q":"نص السؤال","options":["أ","ب","ج","د"],"answer":0,"why":"شرح قصير ليش هاد الجواب","topic":"المهارة أو الفكرة"}]}. answer هو رقم الخيار الصح من 0. لا تحط أرقام أو حروف قبل الخيارات.`] });
      qs = parseJSON(t)?.questions;
    }
    if (!qs?.length) throw new Error('ما قدرنا نجهّز الأسئلة، جرّب مرة ثانية');
  } catch (x) { $('#qz').innerHTML = `<div class="lock">${esc(errText(x))}</div>`; return; }
  watch(mock ? 'mock' : paper ? 'paper' : 'quiz', { sid, lesson: title }, strict);
  const ans = Array(qs.length).fill(-1); let i = 0, t0 = now(), limit = strict ? qs.length * 2 * 60 : 0, iv = null;
  if (limit) iv = setInterval(() => { const left = limit - Math.round((now() - t0) / 1000); const e = $('#tm'); if (!e) return clearInterval(iv); e.textContent = `${Math.floor(Math.max(0, left) / 60)}:${String(Math.max(0, left) % 60).padStart(2, '0')}`; if (left <= 0) { clearInterval(iv); finish(); } }, 1000);
  const show = () => {
    const x = qs[i];
    $('#qz').innerHTML = `<div class="card stack"><div class="row"><span class="hand y">سؤال ${i + 1} من ${qs.length}</span><div class="bar" style="flex:1"><i style="width:${(i + 1) / qs.length * 100}%"></i></div></div>
    <div class="md" style="font-size:19px">${md(x.q)}</div><div>${x.options.map((o, k) => `<button class="opt ${ans[i] === k ? 'sel' : ''}" data-k="${k}">${esc(o)}</button>`).join('')}</div>
    <div class="row"><button class="btn" id="pv" ${i ? '' : 'disabled'}>السابق</button><span style="flex:1"></span>${i < qs.length - 1 ? '<button class="btn pri" id="nx">التالي</button>' : '<button class="btn pri" id="fin">سلّم الامتحان</button>'}</div></div>`;
    $$('.opt').forEach(b => b.onclick = () => { ans[i] = +b.dataset.k; show(); });
    $('#pv').onclick = () => { i--; show(); };
    const nx = $('#nx'); if (nx) nx.onclick = () => { i++; show(); };
    const fn = $('#fin'); if (fn) fn.onclick = () => { if (ans.includes(-1) && !confirm('في أسئلة ما جاوبتها. بدك تسلّم؟')) return; finish(); };
  };
  const finish = async () => {
    clearInterval(iv); const leaves = MON?.doc?.leaves || 0, away = MON?.doc?.awaySec || 0; MON?.stop(); MON = null;
    const score = qs.reduce((a, x, k) => a + (ans[k] === x.answer ? 1 : 0), 0), weak = [...new Set(qs.filter((x, k) => ans[k] !== x.answer).map(x => x.topic).filter(Boolean))];
    B.add(`families/${FAM.id}/results`, { sid, lesson: lesson || title, kind: mock ? 'mock' : paper ? 'paper' : 'quiz', score, total: qs.length, weak, leaves, awaySec: away, secs: Math.round((now() - t0) / 1000), at: now() }).catch(() => { });
    $('#tm').textContent = '';
    $('#qz').innerHTML = `<div class="card stack" style="text-align:center"><h2 class="ch glow ${score / qs.length >= .7 ? 'g' : 'p'}" style="font-size:44px">${score} / ${qs.length}</h2>
    <p style="margin:0">${score / qs.length >= .9 ? 'ممتاز! 🌟' : score / qs.length >= .7 ? 'شغل حلو، راجع الغلطات تحت.' : 'ولا يهمك، راجع الشرح وجرّب مرة ثانية.'}</p>
    ${leaves ? `<p class="p" style="margin:0">طلعت من الصفحة ${leaves} مرة (${mins(away) || '<1'} دقيقة).</p>` : ''}
    ${weak.length ? `<p class="muted" style="margin:0">ركّز على: ${weak.map(esc).join('، ')}</p>` : ''}</div>
    <h3 class="ch" style="margin:22px 0 10px;font-size:24px">المراجعة</h3>
    ${qs.map((x, k) => `<div class="card stack" style="margin-bottom:12px"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><b class="hand y" style="font-size:20px">${k + 1}.</b><div style="flex:1">${md(x.q)}</div></div>${x.options.map((o, j) => `<div class="opt ${j === x.answer ? 'right' : ans[k] === j ? 'wrong' : ''}" style="cursor:default">${esc(o)}</div>`).join('')}${x.why ? `<p class="muted sm" style="margin:0">💡 ${esc(x.why)}</p>` : ''}</div>`).join('')}`;
  };
  show();
}

/* ask the tutor: text + photo */
function askView(sid, ctx) {
  const subs = FAM.subjects?.length ? FAM.subjects : subjectsFor(FAM.grade); let img = null; const hist = [];
  view(`<div class="ttl"><h2 class="ch glow">اسأل أستاذي</h2><select id="sj" style="width:auto">${subs.map(s => `<option value="${s}" ${s === sid ? 'selected' : ''}>${sname(s)}</option>`).join('')}</select></div>${lockBox()}
  <div class="chat" id="ch"><div class="msg ai"><b class="hand y">أستاذي:</b> اكتب سؤالك أو صوّره من الكتاب أو الورقة 📸، وبشرحلك خطوة خطوة.${ctx ? `<br><span class="muted sm">${esc(ctx)}</span>` : ''}</div></div>
  <div class="composer"><div class="pv" id="pv"></div><div class="box"><label class="btn" style="margin:0;padding:10px 14px" aria-label="صوّر السؤال">📷<input id="ph" type="file" accept="image/*" capture="environment" hidden></label><textarea id="tx" placeholder="اكتب سؤالك هون..."></textarea><button class="btn pri" id="sd">أرسل</button></div></div>`);
  watch('ask', { sid: sid || subs[0] });
  $('#ph').onchange = async e => { const f = e.target.files[0]; if (!f) return; img = await shrink(f); $('#pv').innerHTML = `<img src="${img.dataUrl}" alt="صورة السؤال"><button class="btn sm" id="rm">✕</button>`; $('#rm').onclick = () => { img = null; $('#pv').innerHTML = ''; }; };
  const send = async () => {
    if (!active(FAM)) return toast('الاشتراك خالص');
    const t = $('#tx').value.trim(); if (!t && !img) return;
    const s = $('#sj').value, ch = $('#ch');
    ch.insertAdjacentHTML('beforeend', `<div class="msg me">${img ? `<img src="${img.dataUrl}" alt="">` : ''}${esc(t)}</div><div class="msg ai" id="w"><span class="spin"></span></div>`);
    const parts = [`المادة: ${sname(s)}.${ctx ? ' ' + ctx + '.' : ''}${hist.length ? '\nالمحادثة قبل:\n' + hist.slice(-6).join('\n') : ''}\nسؤال الطالب: ${t || 'اشرحلي السؤال اللي بالصورة وحلّه.'}`];
    if (img) parts.push({ mimeType: img.mimeType, data: img.data });
    const hadImg = !!img; $('#tx').value = ''; img = null; $('#pv').innerHTML = ''; $('#sd').disabled = true;
    try {
      const a = await B.ai({ system: sys(), parts });
      $('#w').outerHTML = `<div class="msg ai"><b class="hand y">أستاذي:</b>${md(a)}</div>`;
      hist.push('الطالب: ' + (t || '[صورة]'), 'أستاذي: ' + a.slice(0, 600));
      B.add(`families/${FAM.id}/questions`, { sid: s, text: t || '[صورة سؤال]', img: hadImg, at: now() }).catch(() => { });
    } catch (x) { $('#w').outerHTML = `<div class="msg ai p">${esc(errText(x))}</div>`; }
    $('#sd').disabled = false; scrollTo(0, document.body.scrollHeight);
  };
  $('#sd').onclick = send; $('#tx').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && innerWidth > 700) { e.preventDefault(); send(); } };
}

/* Tawjihi: past papers + ministry-style mocks */
async function examHome() {
  const subs = FAM.subjects?.length ? FAM.subjects : subjectsFor(FAM.grade);
  view(`<div class="ttl"><h2 class="ch glow">امتحانات التوجيهي</h2><span class="chip warn">${gname(FAM.grade)}</span></div>${lockBox()}
  <p class="muted">امتحان تجريبي (20 سؤال، 40 دقيقة) على نمط الوزارة، أو أوراق سنوات سابقة من بنك أستاذي.</p>
  <div class="grid" id="eg">${subs.map(s => `<div class="card stack"><b class="ch hand" style="font-size:22px">${sname(s)}</b><a class="btn pri sm" href="#/s/mock/${s}">امتحان تجريبي</a><div class="papers sm muted" data-s="${s}">…</div></div>`).join('')}</div>`);
  const ps = await B.list('bank', { where: ['grade', '==', +FAM.grade] }).catch(() => []);
  $$('.papers').forEach(d => { const l = ps.filter(p => p.sid === d.dataset.s); d.innerHTML = l.length ? l.map(p => `<a href="#/s/paper/${p.id}" style="display:block">${esc(p.title)} (${p.questions?.length || 0} سؤال)</a>`).join('') : 'ما في أوراق سنوات سابقة لهالمادة لسا'; });
}
async function paperView(id) { const p = await B.get('bank/' + id).catch(() => null); if (!p) return go('#/s/exam'); quizView({ sid: p.sid, paper: p }); }

/* ============ parent ============ */
async function parentHome() {
  view(`<div class="ttl"><h2 class="ch glow">متابعة ${esc(FAM.studentName)}</h2><span class="chip warn">${gname(FAM.grade)}</span>${subChip()}<a class="btn sm pri" href="#/p/pay">${active(FAM) && FAM.sub.status === 'active' ? 'جدّد' : 'اشترك'}</a></div>
  <p class="sm" style="margin:-8px 0 12px">${canChangeGrade(FAM) ? `<a href="#" id="cg">غيّر الصف</a> <span class="muted">(مرة وحدة بس بالسنة الدراسية)</span>` : `<span class="muted">الصف مقفول لهالسنة الدراسية. بتقدر تغيّره مرة بالسنة الجاية.</span>`}</p>
  ${!FAM.studentUid ? `<div class="lock">حساب الطالب ما انعمل. <a href="#" id="mk">اعمله هلأ</a></div>` : `<p class="muted sm" style="margin-top:-8px">الطالب بيدخل باسم المستخدم <b dir="ltr" class="y">${esc(FAM.studentUser)}</b> وكلمة السر اللي حطيتها.</p>`}
  <div class="grid" id="st" style="margin:16px 0">${loading()}</div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr))">
   <div class="card"><h3 class="ch p" style="margin-bottom:8px">تنبيهات التركيز</h3><div id="al">${loading()}</div></div>
   <div class="card"><h3 class="ch y" style="margin-bottom:8px">نقاط الضعف</h3><div id="wk">${loading()}</div></div></div>
  <div class="card" style="margin-top:16px"><h3 class="ch" style="margin-bottom:8px">آخر الامتحانات</h3><div id="rs" class="scroll">${loading()}</div></div>
  <div class="card" style="margin-top:16px"><h3 class="ch b" style="margin-bottom:8px">شو سأل أستاذي</h3><div id="qq">${loading()}</div></div>`);
  const mk = $('#mk'); if (mk) mk.onclick = e => { e.preventDefault(); makeStudent(); };
  const cg = $('#cg'); if (cg) cg.onclick = e => { e.preventDefault(); changeGrade(); };
  const [ss, rs, qq] = await Promise.all([
    B.list(`families/${FAM.id}/sessions`, { where: ['start', '>=', now() - 7 * DAY] }).catch(() => []),
    B.list(`families/${FAM.id}/results`, { order: ['at', 'desc'], limit: 30 }).catch(() => []),
    B.list(`families/${FAM.id}/questions`, { order: ['at', 'desc'], limit: 15 }).catch(() => [])]);
  const t0 = startOfDay(), today = ss.filter(s => s.start >= t0), sum = (a, k) => a.reduce((x, s) => x + (s[k] || 0), 0);
  const wr = rs.filter(r => r.at >= now() - 7 * DAY), avg = wr.length ? Math.round(wr.reduce((a, r) => a + r.score / r.total, 0) / wr.length * 100) : null;
  $('#st').innerHTML = [[mins(sum(today, 'activeSec')), 'دقيقة دراسة اليوم', 'y'], [mins(sum(ss, 'activeSec')), 'دقيقة هالأسبوع', 'g'], [sum(today, 'leaves'), `مرة طلع من الصفحة اليوم (${mins(sum(today, 'awaySec'))} د)`, 'p'], [avg === null ? '—' : avg + '٪', 'معدل امتحانات الأسبوع', 'b']]
    .map(([v, l, c]) => `<div class="card stat"><b class="ch ${c}">${v}</b><span>${l}</span></div>`).join('');
  const lv = ss.filter(s => s.leaves).sort((a, b) => b.start - a.start).slice(0, 12);
  const kindN = { quiz: 'امتحان درس', mock: 'امتحان تجريبي', paper: 'امتحان سنوات سابقة', lesson: 'شرح درس', study: 'تصفّح مادة', ask: 'اسأل أستاذي' };
  $('#al').innerHTML = lv.length ? lv.map(s => `<div class="alert"><span class="chip ${['quiz', 'mock', 'paper'].includes(s.kind) ? 'bad' : 'warn'}">${s.leaves}×</span><div><b>${kindN[s.kind] || s.kind}${s.sid ? ' · ' + sname(s.sid) : ''}</b>${s.lesson ? ` <span class="muted sm">${esc(s.lesson)}</span>` : ''}<br><span class="muted sm">${fmtTime(s.start)} · طلع ${s.leaves} مرة وغاب ${Math.max(1, mins(s.awaySec))} دقيقة من أصل ${Math.max(1, mins(s.activeSec + s.awaySec))}</span></div></div>`).join('') : '<p class="muted" style="margin:0">ما طلع من صفحة الدراسة هالأسبوع 👍</p>';
  const wk = {}; rs.forEach(r => (r.weak || []).forEach(w => wk[sname(r.sid) + ' · ' + w] = (wk[sname(r.sid) + ' · ' + w] || 0) + 1));
  const wl = Object.entries(wk).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $('#wk').innerHTML = wl.length ? wl.map(([k, n]) => `<div class="alert"><span class="chip warn">${n}</span><span>${esc(k)}</span></div>`).join('') : '<p class="muted" style="margin:0">لسا ما في امتحانات كافية.</p>';
  $('#rs').innerHTML = rs.length ? `<table class="t"><tr><th>المادة</th><th>الامتحان</th><th>العلامة</th><th>طلع من الصفحة</th><th>متى</th></tr>${rs.slice(0, 12).map(r => `<tr><td>${sname(r.sid)}</td><td>${esc(r.lesson || '')}</td><td><b class="${r.score / r.total >= .7 ? 'g' : 'p'}">${r.score}/${r.total}</b></td><td>${r.leaves ? `<span class="p">${r.leaves} مرة</span>` : '—'}</td><td class="muted sm">${fmtTime(r.at)}</td></tr>`).join('')}</table>` : '<p class="muted" style="margin:0">لسا ما قدّم امتحانات.</p>';
  $('#qq').innerHTML = qq.length ? qq.map(x => `<div class="alert"><span class="chip">${sname(x.sid)}</span><span>${esc(x.text)}${x.img ? ' 📷' : ''} <span class="muted sm">${fmtTime(x.at)}</span></span></div>`).join('') : '<p class="muted" style="margin:0">لسا ما سأل.</p>';
}

/* the grade can change once per school year, so one subscription can't be passed between brothers and sisters */
function changeGrade() {
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = `<form class="card stack"><h3 class="ch">تغيير صف ${esc(FAM.studentName)}</h3><div class="lock" style="color:var(--yellow);border-color:var(--yellow)">بتقدر تغيّر الصف مرة وحدة بس بهالسنة الدراسية. تأكد منه قبل ما تحفظ.</div>
  <div class="fld"><label>الصف</label><select id="ng">${gradeOpts(FAM.grade)}</select></div><div id="nt"></div>
  <div class="row"><button class="btn pri">احفظ الصف</button><button type="button" class="btn" id="nc">إلغاء</button></div></form>`;
  document.body.appendChild(o); $('#nc', o).onclick = () => o.remove();
  const tw = () => { const g = +$('#ng', o).value; $('#nt', o).innerHTML = g >= 11 ? `<div class="fld"><label>الحقل</label><select id="nf">${FIELDS.map(f => `<option value="${f.id}" ${f.id === FAM.field ? 'selected' : ''}>${f.n}</option>`).join('')}</select></div>` : ''; };
  $('#ng', o).onchange = tw; tw();
  $('form', o).onsubmit = async e => {
    e.preventDefault(); const g = +$('#ng', o).value; if (g === +FAM.grade && !$('#nf', o)) return o.remove();
    if (!confirm(`متأكد؟ رح يصير ${gname(g)} وما بتقدر تغيّره ثاني هالسنة.`)) return;
    const field = g >= 11 ? $('#nf', o).value : '', subjects = g >= 11 ? FIELDS.find(f => f.id === field).s : subjectsFor(g);
    try { await B.set('families/' + FAM.id, { grade: g, field, subjects, gradeChangeYear: schoolYear(), gradeChangedAt: now() }); o.remove(); await refresh(); toast('انحفظ الصف'); route(); } catch (x) { toast(errText(x)); }
  };
}
const subChip = () => !FAM.sub ? '' : active(FAM) ? `<span class="chip ${FAM.sub.status === 'trial' ? 'warn' : 'ok'}">${FAM.sub.status === 'trial' ? 'تجربة مجانية' : 'مشترك'} · ضايل ${daysLeft(FAM)} يوم</span>` : `<span class="chip bad">الاشتراك خالص</span>`;
function makeStudent() {
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = `<form class="card stack"><h3 class="ch">حساب الطالب</h3><div class="fld"><label>اسم مستخدم (إنجليزي)</label><input id="mu" dir="ltr" pattern="[A-Za-z0-9_.]{3,20}" required></div><div class="fld"><label>كلمة السر</label><input id="mp" type="password" minlength="6" required></div><div class="row"><button class="btn pri">اعمله</button><button type="button" class="btn" id="mc">إلغاء</button></div></form>`;
  document.body.appendChild(o); $('#mc', o).onclick = () => o.remove();
  $('form', o).onsubmit = async e => { e.preventDefault(); const u = $('#mu', o).value.trim().toLowerCase(); try { await B.createStudentLogin(studentEmail(u), $('#mp', o).value, sUid => B.set('families/' + FAM.id, { studentUid: sUid, studentUser: u }), { role: 'student', fid: FAM.id, name: FAM.studentName }); o.remove(); await refresh(); toast('تمام! الطالب بيدخل باسم ' + u); route(); } catch (x) { toast(errText(x)); } };
}
async function payView() {
  view(`<div class="ttl"><a class="btn sm" href="#/p">→ رجوع</a><h2 class="ch glow">الاشتراك</h2>${subChip()}</div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
  <div class="card stack"><h3 class="ch y" style="font-size:30px">${CONFIG.price} دنانير <span class="sm muted">بالشهر</span></h3>
   <p class="muted" style="margin:0">حساب للطالب وحساب للأهل، كل المواد، شرح وأسئلة بلا حدود، امتحان لكل درس، امتحانات التوجيهي، وتقرير متابعة.</p>
   <ol class="steps"><li><span>حوّل المبلغ على كليك للاسم المستعار <b class="y" dir="ltr">${esc(CONFIG.cliq.alias)}</b> (${esc(CONFIG.cliq.name)}).</span></li><li><span>اكتب رقم الحركة تحت، وارفع صورة التحويل إذا بدك.</span></li><li><span>بنفعّل الاشتراك خلال ساعات، وبيبين هون.</span></li></ol></div>
  <form class="card stack" id="f"><div class="two"><div class="fld"><label>المدة</label><select id="m"><option value="1">شهر · ${CONFIG.price} د.أ</option><option value="3">3 شهور · ${CONFIG.price * 3} د.أ</option><option value="10">سنة دراسية (10 شهور) · ${CONFIG.price * 10} د.أ</option></select></div>
   <div class="fld"><label>رقم الحركة أو المرجع</label><input id="r" required dir="ltr"></div></div>
   <div class="fld"><label>صورة التحويل (اختياري)</label><input id="i" type="file" accept="image/*"></div>
   <button class="btn pri">بعت للتفعيل</button>${CONFIG.whatsapp ? `<a class="sm" href="https://wa.me/${CONFIG.whatsapp}" target="_blank" rel="noopener">عندك سؤال؟ احكي معنا واتساب</a>` : ''}</form></div>
  <div class="card" style="margin-top:16px"><h3 class="ch" style="margin-bottom:8px">طلباتي</h3><div id="pl">${loading()}</div></div>`);
  $('#f').onsubmit = async e => {
    e.preventDefault(); const b = e.submitter; b.disabled = true; const f = $('#i').files[0], m = +$('#m').value;
    try { const img = f ? (await shrink(f, 700, .6)).dataUrl : ''; await B.add('payments', { fid: FAM.id, parentUid: USER.uid, family: FAM.studentName + ' / ' + FAM.parentName, months: m, amount: m * CONFIG.price, ref: $('#r').value.trim(), img, status: 'pending', at: now() }); toast('وصلنا الطلب، بنفعّل قريباً'); payView(); }
    catch (x) { toast(errText(x)); b.disabled = false; }
  };
  const ps = await B.list('payments', { where: ['parentUid', '==', USER.uid] }).catch(() => []);
  ps.sort((a, b) => b.at - a.at);
  $('#pl').innerHTML = ps.length ? `<table class="t"><tr><th>التاريخ</th><th>المدة</th><th>المبلغ</th><th>الحالة</th></tr>${ps.map(p => `<tr><td>${fmtDate(p.at)}</td><td>${p.months} شهر</td><td>${p.amount} د.أ</td><td>${{ pending: '<span class="chip warn">قيد المراجعة</span>', approved: '<span class="chip ok">مفعّل</span>', rejected: '<span class="chip bad">مرفوض</span>' }[p.status]}</td></tr>`).join('')}</table>` : '<p class="muted" style="margin:0">ما في طلبات.</p>';
}

/* ============ admin ============ */
async function adminView(tab) {
  const tabs = [['pay', 'الاشتراكات'], ['fam', 'العائلات'], ['bank', 'بنك الأسئلة'], ['cur', 'المنهاج']];
  view(`<div class="ttl"><h2 class="ch glow">لوحة الإدارة</h2></div><div class="row" style="margin-bottom:16px">${tabs.map(([k, t]) => `<a class="btn sm ${k === tab ? 'pri' : ''}" href="#/a/${k}">${t}</a>`).join('')}</div><div id="ad">${loading()}</div>`);
  const ad = $('#ad');
  if (tab === 'pay') {
    const ps = (await B.list('payments', { where: ['status', '==', 'pending'] }).catch(e => (toast(errText(e)), []))).sort((a, b) => a.at - b.at);
    ad.innerHTML = ps.length ? ps.map(p => `<div class="card row" style="margin-bottom:12px;align-items:flex-start">${p.img ? `<a href="${p.img}" target="_blank"><img src="${p.img}" alt="صورة التحويل" style="width:120px;border-radius:10px"></a>` : ''}<div style="flex:1;min-width:200px"><b class="hand" style="font-size:20px">${esc(p.family)}</b><br>${p.amount} د.أ · ${p.months} شهر · مرجع <b dir="ltr" class="y">${esc(p.ref)}</b><br><span class="muted sm">${fmtTime(p.at)}</span></div><button class="btn pri sm" data-ok="${p.id}">فعّل</button><button class="btn sm" data-no="${p.id}">ارفض</button></div>`).join('') : '<div class="card muted">ما في طلبات جديدة.</div>';
    ad.onclick = async e => {
      const ok = e.target.dataset.ok, no = e.target.dataset.no; if (!ok && !no) return; const p = ps.find(x => x.id === (ok || no)); e.target.disabled = true;
      try {
        if (ok) { const f = await B.get('families/' + p.fid); const base = Math.max(now(), f?.sub?.until || 0); await B.set('families/' + p.fid, { sub: { status: 'active', until: base + p.months * 30 * DAY } }); }
        await B.set('payments/' + p.id, { status: ok ? 'approved' : 'rejected', doneAt: now() }); toast(ok ? 'انفعّل' : 'انرفض'); adminView('pay');
      } catch (x) { toast(errText(x)); e.target.disabled = false; }
    };
  }
  if (tab === 'fam') {
    const fs = await B.list('families').catch(e => (toast(errText(e)), []));
    const act = fs.filter(active).length;
    ad.innerHTML = `<div class="grid" style="margin-bottom:16px"><div class="card stat"><b class="ch y">${fs.length}</b><span>عائلة مسجّلة</span></div><div class="card stat"><b class="ch g">${act}</b><span>اشتراك شغّال</span></div><div class="card stat"><b class="ch b">${fs.filter(f => f.sub?.status === 'active' && active(f)).length * CONFIG.price} د.أ</b><span>دخل شهري تقريبي</span></div></div>
    <div class="card scroll"><table class="t"><tr><th>الطالب</th><th>الصف</th><th>الأهل</th><th>الاشتراك</th><th>تسجيل</th></tr>${fs.sort((a, b) => b.createdAt - a.createdAt).map(f => `<tr><td>${esc(f.studentName)} <span class="muted sm" dir="ltr">${esc(f.studentUser || '')}</span></td><td>${gname(f.grade)}</td><td>${esc(f.parentName)}<br><span class="muted sm">${esc(f.parentEmail || '')}</span></td><td>${active(f) ? `<span class="chip ${f.sub.status === 'trial' ? 'warn' : 'ok'}">${f.sub.status === 'trial' ? 'تجربة' : 'مشترك'} · ${daysLeft(f)} يوم</span>` : '<span class="chip bad">خالص</span>'}</td><td class="muted sm">${fmtDate(f.createdAt)}</td></tr>`).join('')}</table></div>`;
  }
  if (tab === 'bank') {
    const ps = await B.list('bank').catch(() => []);
    ad.innerHTML = `<form class="card stack" id="bf"><h3 class="ch y">أضف ورقة سنوات سابقة</h3><p class="muted sm" style="margin:0">الصق نص الأسئلة، أو صوّر الورقة (لحد 6 صور). أستاذي بيرتّبها أسئلة وبيحل كل سؤال ويشرحه.</p>
     <div class="two"><div class="fld"><label>الصف</label><select id="bg">${gradeOpts(12)}</select></div><div class="fld"><label>المادة</label><select id="bs">${subjectsFor(12).map(s => `<option value="${s}">${sname(s)}</option>`).join('')}</select></div></div>
     <div class="fld"><label>العنوان</label><input id="bt" placeholder="مثلاً: الدورة الصيفية 2025" required></div>
     <div class="fld"><label>نص الأسئلة</label><textarea id="bx"></textarea></div><div class="fld"><label>أو صور الورقة</label><input id="bi" type="file" accept="image/*" multiple></div>
     <button class="btn pri">رتّبها وأضفها</button></form>
     <div class="card" style="margin-top:16px"><h3 class="ch" style="margin-bottom:8px">الأوراق (${ps.length})</h3>${ps.map(p => `<div class="alert"><span class="chip">${gname(p.grade).split(' ')[1] || p.grade}</span><span>${sname(p.sid)} · ${esc(p.title)} · ${p.questions?.length || 0} سؤال</span></div>`).join('') || '<p class="muted" style="margin:0">لسا فاضي.</p>'}</div>`;
    $('#bf').onsubmit = async e => {
      e.preventDefault(); const b = e.submitter; b.disabled = true; b.innerHTML = '<span class="spin"></span> بنرتّب...';
      try {
        const imgs = await Promise.all([...$('#bi').files].slice(0, 6).map(f => shrink(f, 1600, .85)));
        const parts = [`هاي ورقة امتحان (${sname($('#bs').value)}، ${gname($('#bg').value)}). استخرج كل أسئلة الاختيار من متعدد زي ما هي، وحدد الجواب الصح لكل سؤال واشرحه باختصار. أسئلة مش اختيار من متعدد حوّلها لاختيار من متعدد بأمانة. رجّع JSON: {"questions":[{"q":"","options":["","","",""],"answer":0,"why":"","topic":""}]}`, $('#bx').value.trim(), ...imgs.map(i => ({ mimeType: i.mimeType, data: i.data }))].filter(Boolean);
        const qs = parseJSON(await B.ai({ system: 'إنت مدقق امتحانات أردني دقيق.', json: true, temperature: .1, parts }))?.questions;
        if (!qs?.length) throw new Error('ما لقينا أسئلة بالنص أو الصور');
        await B.add('bank', { grade: +$('#bg').value, sid: $('#bs').value, title: $('#bt').value.trim(), questions: qs, at: now() }); toast(`انضاف ${qs.length} سؤال`); adminView('bank');
      } catch (x) { toast(errText(x)); b.disabled = false; b.textContent = 'رتّبها وأضفها'; }
    };
  }
  if (tab === 'cur') {
    ad.innerHTML = `<div class="card stack"><p class="muted sm" style="margin:0">الوحدات والدروس بتنعمل أول مرة طالب بيفتح المادة. صحّحها هون إذا في إشي مش مطابق للكتاب.</p>
    <div class="two"><div class="fld"><label>الصف</label><select id="cg">${gradeOpts(12)}</select></div><div class="fld"><label>المادة</label><select id="cs"></select></div></div>
    <textarea id="cj" style="min-height:320px;direction:ltr;font-family:ui-monospace,monospace;font-size:14px"></textarea><div class="row"><button class="btn" id="cl">افتح</button><button class="btn pri" id="cv">احفظ</button></div></div>`;
    const fill = () => { $('#cs').innerHTML = subjectsFor(+$('#cg').value).map(s => `<option value="${s}">${sname(s)}</option>`).join(''); }; $('#cg').onchange = fill; fill();
    $('#cl').onclick = async () => { const c = await B.get('curriculum/' + curKey($('#cg').value, $('#cs').value)).catch(() => null); $('#cj').value = JSON.stringify({ units: c?.units || [{ title: 'الوحدة الأولى', term: 1, lessons: ['الدرس الأول'] }] }, null, 2); };
    $('#cv').onclick = async () => { const j = parseJSON($('#cj').value); if (!j?.units) return toast('الصيغة مش صحيحة'); try { await B.set('curriculum/' + curKey($('#cg').value, $('#cs').value), { grade: +$('#cg').value, sid: $('#cs').value, units: j.units, by: 'admin', at: now() }, false); toast('انحفظ'); } catch (x) { toast(errText(x)); } };
  }
}

/* ============ boot ============ */
async function refresh() { if (ME?.fid) FAM = await B.get('families/' + ME.fid).catch(() => null); }
async function boot(u) {
  USER = u; ME = null; FAM = null;
  if (u) { ME = await B.get('users/' + u.uid).catch(() => null); await refresh(); }
}
B.onUser(async u => { if (SIGNING) return; await boot(u); if (u && ['#/login', '#/signup', '', '#/'].includes(location.hash)) go(ME?.role === 'student' ? '#/s' : ME?.role === 'parent' ? '#/p' : isAdmin() ? '#/a' : '#/login'); else route(); });
