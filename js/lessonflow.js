/* فصلي — مراحل الحصة، التقويم البعدي للحصة، إتقان المهارات
 * أفكار منقولة من نسخة «لوحة المعلم» التجريبية ومبنية على بيانات فصلي الحقيقية:
 * - مراحل الحصة: التهيئة ٥ د · العرض والشرح ١٥ د · النشاط الجماعي ١٥ د · الغلق والتقويم ١٠ د (قابلة للتعديل)
 * - التقويم البعدي: أسئلة قصيرة من بنك الدرس + تقدير مهارة كل طالب من ١ إلى ٤ (يُحفظ فور الضغط)
 * - إتقان المهارات: متوسط كل طالب في كل مهارة، ويدخل في تنبيه «يحتاجون متابعة» عند الضعف المتكرر. */
'use strict';

const SKILLS = [
  { k: 'map', t: 'قراءة الخرائط' },
  { k: 'hist', t: 'الفهم التاريخي' },
  { k: 'civic', t: 'قيم المواطنة' },
  { k: 'part', t: 'المشاركة الصفية' }
];
const SK_LEVELS = [[1, 'يحتاج دعمًا'], [2, 'مقبول'], [3, 'جيد'], [4, 'متقن']];
const PHASE_NAMES = ['التهيئة', 'العرض والشرح', 'النشاط الجماعي', 'الغلق والتقويم'];
const PHASE_DEFAULT = [5, 15, 15, 10];

/* ===== سجل المهارات ===== */
const Skills = {
  log() { return App.S.skillLog || []; },
  name: k => SKILLS.find(s => s.k === k)?.t || k,
  async set(sid, k, v, classId, week) {
    const d = ymd();
    const rest = this.log().filter(x => !(x.d === d && x.s === sid && x.k === k));
    if (v) rest.push({ d, s: sid, c: classId, k, v, w: week || 0 });
    await App.set('skillLog', rest.slice(-8000));
  },
  today(sid, k) { const d = ymd(); return this.log().find(x => x.d === d && x.s === sid && x.k === k)?.v || 0; },
  /* المتوسط والعدد لطالب في مهارة (أو كل المهارات إن لم تُحدد) */
  stat(sid, k, from) {
    const a = this.log().filter(x => x.s === sid && (!k || x.k === k) && (!from || x.d >= from));
    return { n: a.length, avg: a.length ? a.reduce((s, x) => s + x.v, 0) / a.length : 0 };
  },
  cls: avg => !avg ? 'sk-0' : avg >= 3.5 ? 'sk-4' : avg >= 2.5 ? 'sk-3' : avg >= 1.5 ? 'sk-2' : 'sk-1',
  label: avg => !avg ? '—' : avg >= 3.5 ? 'متقن' : avg >= 2.5 ? 'جيد' : avg >= 1.5 ? 'مقبول' : 'يحتاج دعمًا',
  /* ضعف متكرر خلال ٣٠ يومًا (٣ تقديرات فأكثر ومتوسط أقل من ٢) — يستدعيه Care.attention */
  weak(add) {
    const d30 = ymd(addDays(new Date(), -30)), by = {};
    this.log().filter(x => x.d >= d30).forEach(x => (by[`${x.s}|${x.k}`] ||= []).push(x.v));
    Object.entries(by).forEach(([key, a]) => {
      const avg = a.reduce((s, v) => s + v, 0) / a.length;
      if (a.length >= 3 && avg < 2) { const [s, k] = key.split('|'); add(s, `ضعف متكرر في «${this.name(k)}» (متوسط ${avg.toFixed(1)} من 4)`, 'skill'); }
    });
  }
};

/* ===== مراحل الحصة ===== */
function phasesTool(ctx = {}) {
  logUse('phases');
  const saved = App.S.phasePlan;
  const mins = Array.isArray(saved) && saved.length === 4 ? saved.map(Number) : [...PHASE_DEFAULT];
  let idx = 0, total = mins[0] * 60, left = total, run = false, last = 0, raf, finished = false;
  const el = overlay(`<div class="tm-wrap ph-wrap"><div class="seg tm-seg"><button data-back-timer>مؤقت النشاط</button><button class="on">مراحل الحصة</button></div>
    <h2 class="ph-title"></h2>
    <div class="tm-ring"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" class="tr-bg"/><circle cx="110" cy="110" r="96" class="tr-fg"/></svg><b class="tm-t">05:00</b></div>
    <div class="ph-steps"></div>
    <div class="row gap center-row"><button class="btn primary lg" data-go>${ic('timer')} ابدأ</button><button class="btn soft lg" data-next>المرحلة التالية</button><button class="btn ghost lg" data-rs>إعادة</button></div>
    <button class="btn gold lg ph-exit" data-exit hidden>${ic('check')} التقويم البعدي للحصة</button></div>`, 'dark');
  const fg = el.querySelector('.tr-fg'), C = 2 * Math.PI * 96;
  fg.style.strokeDasharray = C;
  const goBtn = el.querySelector('[data-go]');
  const beep = () => { try { const a = new (window.AudioContext || window.webkitAudioContext)(); [0, .35, .7].forEach(t => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(.4, a.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + t + .3); o.start(a.currentTime + t); o.stop(a.currentTime + t + .3); }); } catch (e) { } if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]); };
  const steps = () => {
    el.querySelector('.ph-steps').innerHTML = PHASE_NAMES.map((n, i) => `<div class="ph-step ${i === idx && !finished ? 'now' : ''} ${i < idx || finished ? 'done' : ''}"><span class="ph-n">${i < idx || finished ? ic('check') : i + 1}</span><b>${n}</b>
      <span class="ph-adj"><button data-adj="${i}|-1" aria-label="أنقص دقيقة">−</button><em>${mins[i]} د</em><button data-adj="${i}|1" aria-label="زد دقيقة">+</button></span></div>`).join('');
    $$('[data-adj]', el).forEach(b => b.onclick = async () => {
      const [i, d] = b.dataset.adj.split('|').map(Number);
      mins[i] = Math.max(1, Math.min(40, mins[i] + d));
      await App.set('phasePlan', [...mins]);
      if (i === idx && !run && !finished) { total = left = mins[i] * 60; }
      steps(); paint();
    });
  };
  const paint = () => {
    const s = Math.ceil(left);
    el.querySelector('.tm-t').textContent = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
    fg.style.strokeDashoffset = C * (1 - (total ? left / total : 0));
    el.classList.toggle('ending', run && left <= 10);
    el.querySelector('.ph-title').textContent = finished ? 'انتهت مراحل الحصة' : `المرحلة ${idx + 1} من 4 — ${PHASE_NAMES[idx]}`;
    el.querySelector('[data-next]').hidden = finished || idx >= 3;
    el.querySelector('[data-exit]').hidden = !finished && !(idx === 3 && left <= 0);
  };
  const load = i => { idx = i; total = left = mins[i] * 60; run = false; cancelAnimationFrame(raf); goBtn.innerHTML = `${ic('timer')} ابدأ`; el.classList.remove('done', 'ending'); steps(); paint(); };
  const endPhase = () => {
    run = false; left = 0; beep();
    if (idx >= 3) { finished = true; el.classList.add('done'); goBtn.innerHTML = `${ic('timer')} ابدأ من جديد`; steps(); paint(); return; }
    const nxt = idx + 1; load(nxt);
    goBtn.innerHTML = `${ic('timer')} ابدأ ${PHASE_NAMES[nxt]}`; goBtn.classList.add('pulse');
  };
  const tick = t => { if (!run) return; left -= (t - last) / 1000; last = t; if (left <= 0) return endPhase(); paint(); raf = requestAnimationFrame(tick); };
  goBtn.onclick = () => {
    goBtn.classList.remove('pulse');
    if (finished) { finished = false; return load(0); }
    run = !run; el.classList.remove('done');
    goBtn.innerHTML = run ? 'إيقاف مؤقت' : `${ic('timer')} متابعة`;
    if (run) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };
  el.querySelector('[data-next]').onclick = () => { if (idx < 3) { goBtn.classList.remove('pulse'); load(idx + 1); } };
  el.querySelector('[data-rs]').onclick = () => { finished = false; goBtn.classList.remove('pulse'); load(0); };
  el.querySelector('[data-back-timer]').onclick = () => { cancelAnimationFrame(raf); run = false; el._close(); timerTool(ctx); };
  el.querySelector('[data-exit]').onclick = () => { cancelAnimationFrame(raf); run = false; el._close(); App.go('exitq', ctx.classId ? { classId: ctx.classId, date: ctx.date, period: ctx.period } : {}); };
  const close0 = el._close; el._close = () => { cancelAnimationFrame(raf); run = false; close0(); };
  el.querySelector('[data-ovx]').onclick = el._close;
  steps(); paint();
}

/* ===== التقويم البعدي للحصة ===== */
Screens.exitq = async (v, p) => {
  const cls = App.classes.filter(c => App.classStudents(c.id).length);
  if (!cls.length) { v.innerHTML = topbar('التقويم البعدي للحصة') + `<div class="page"><div class="empty">${ic('users')}<h3>لا توجد فصول بطلاب</h3><p>استورد قوائم الطلاب أولًا.</p></div></div>`; return bindBack(v); }
  const classId = (p.classId && App.cls[p.classId]) ? p.classId : (App.cls[App._lastClass] ? App._lastClass : cls[0].id);
  App._lastClass = classId;
  const date = p.date || ymd();
  const c = App.cls[classId];
  const skill = p.skill || App.S.lastSkill || 'part';
  const studs = p.period != null ? await presentStudents(classId, date, p.period) : App.classStudents(classId);
  const QS = QB.forClass(classId, p.week);
  const les = Curr.lesson(classId, date);
  const week = QS.week || les?.week || 0;
  const rated = studs.filter(s => Skills.today(s.id, skill)).length;
  v.innerHTML = topbar('التقويم البعدي للحصة', { actions: `<button class="icon-btn" data-go="skills" aria-label="إتقان المهارات">${ic('pulse')}</button>` }) + `<div class="page exitq">
    <label class="fld"><span>الفصل</span><select data-cls>${cls.map(x => `<option value="${x.id}" ${x.id === classId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
    <p class="hint">${ic('book')} ${esc(les?.title || QS.week ? (les?.title || `الأسبوع ${week}`) : 'اختر الفصل')} — اطرح ١ إلى ٥ أسئلة قصيرة في آخر الحصة ثم قدّر مهارة كل طالب.</p>
    <span class="lbl">المهارة المرصودة</span>
    <div class="chips sk-chips">${SKILLS.map(s => `<button type="button" class="chip ${s.k === skill ? 'on' : ''}" data-sk="${s.k}">${s.t}</button>`).join('')}</div>
    <section class="card"><div class="card-h"><h3>${ic('help')} أسئلة التقويم</h3><small class="muted">${QS.general ? 'أسئلة عامة' : `${QS.items.length} سؤالًا للدرس`}</small></div>
      <div class="qb-list">${QS.items.slice(0, 5).map(([q, a], i) => `<div class="qb-item"><span class="q-n">${i + 1}</span><div class="grow"><b>${esc(q)}</b><small>${ic('check')} ${esc(a)}</small></div></div>`).join('')}</div>
      <button class="btn gold block" data-show>${ic('screen')} اعرض الأسئلة على الشاشة</button></section>
    <div class="sk-legend">${SK_LEVELS.map(([n, t]) => `<span class="${Skills.cls(n)}"><b>${n}</b> ${t}</span>`).join('')}</div>
    <p class="muted small" data-count>${rated} من ${studs.length} طالب قُدّرت مهارتهم — يُحفظ التقدير فور الضغط</p>
    <div class="sk-list">${studs.map((s, i) => {
      const st = Skills.stat(s.id, skill), cur = Skills.today(s.id, skill);
      return `<div class="sk-row" data-row="${s.id}"><span class="num">${i + 1}</span><div class="grow"><b>${esc(shortName(s.name))}</b><small class="${Skills.cls(st.avg)}">${st.n ? `متوسطه ${st.avg.toFixed(1)} · ${Skills.label(st.avg)}` : 'لم يُقدَّر بعد'}</small></div>
        <div class="sk-btns">${[1, 2, 3, 4].map(n => `<button class="${Skills.cls(n)} ${cur === n ? 'on' : ''}" data-r="${s.id}|${n}" aria-label="${SK_LEVELS[n - 1][1]}">${n}</button>`).join('')}</div></div>`;
    }).join('')}</div></div>`;
  bindBack(v); bindGo(v);
  const setP = x => { App.stack[App.stack.length - 1].params = { ...p, ...x }; App.render(); };
  v.querySelector('[data-cls]').onchange = e => setP({ classId: e.target.value, week: undefined, period: undefined });
  $$('[data-sk]', v).forEach(b => b.onclick = async () => { await App.set('lastSkill', b.dataset.sk); setP({ skill: b.dataset.sk }); });
  v.querySelector('[data-show]').onclick = () => questionOverlay(classId, 0, week);
  $$('[data-r]', v).forEach(b => b.onclick = async () => {
    const [sid, n] = b.dataset.r.split('|'); const val = +n;
    const was = Skills.today(sid, skill);
    await Skills.set(sid, skill, was === val ? 0 : val, classId, week);
    const row = v.querySelector(`[data-row="${sid}"]`), now = Skills.today(sid, skill), st = Skills.stat(sid, skill);
    $$('.sk-btns button', row).forEach(x => x.classList.toggle('on', +x.dataset.r.split('|')[1] === now));
    const sm = row.querySelector('small'); sm.className = Skills.cls(st.avg); sm.textContent = st.n ? `متوسطه ${st.avg.toFixed(1)} · ${Skills.label(st.avg)}` : 'لم يُقدَّر بعد';
    v.querySelector('[data-count]').textContent = `${studs.filter(s => Skills.today(s.id, skill)).length} من ${studs.length} طالب قُدّرت مهارتهم — يُحفظ التقدير فور الضغط`;
    logUse('exitq');
  });
};

/* ===== إتقان المهارات ===== */
Screens.skills = async (v, p) => {
  const cls = App.classes.filter(c => App.classStudents(c.id).length);
  if (!cls.length) { v.innerHTML = topbar('إتقان المهارات') + `<div class="page"><div class="empty">${ic('users')}<h3>لا توجد فصول بطلاب</h3></div></div>`; return bindBack(v); }
  const classId = (p.classId && App.cls[p.classId]) ? p.classId : (App.cls[App._lastClass] ? App._lastClass : cls[0].id);
  const studs = App.classStudents(classId);
  const rows = studs.map(s => ({ s, per: SKILLS.map(k => Skills.stat(s.id, k.k)), all: Skills.stat(s.id) }));
  const classAvg = SKILLS.map((k, i) => { const a = rows.filter(r => r.per[i].n); return a.length ? a.reduce((x, r) => x + r.per[i].avg, 0) / a.length : 0; });
  rows.sort((a, b) => (a.all.n ? a.all.avg : 9) - (b.all.n ? b.all.avg : 9) || a.s.name.localeCompare(b.s.name, 'ar'));
  const any = rows.some(r => r.all.n);
  v.innerHTML = topbar('إتقان المهارات', { actions: `<button class="icon-btn" data-go="exitq" aria-label="تقويم بعدي">${ic('check')}</button>` }) + `<div class="page">
    <label class="fld"><span>الفصل</span><select data-cls>${cls.map(x => `<option value="${x.id}" ${x.id === classId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
    <div class="sk-avgs">${SKILLS.map((k, i) => `<div class="${Skills.cls(classAvg[i])}"><small>${k.t}</small><b>${classAvg[i] ? classAvg[i].toFixed(1) : '—'}</b><em>${Skills.label(classAvg[i])}</em></div>`).join('')}</div>
    ${(() => { const lm = Skills.lessonMastery(classId); return lm.length ? `<section class="card"><div class="card-h"><h3>${ic('book')} إتقان الدروس</h3><small class="muted">الإتقان من ${arNum(LESSON_OK)}٪ · إعادة الدرس أقل من ${arNum(LESSON_LOW)}٪</small></div>${lm.map(x => `<div class="sk-lesson ${x.pct >= LESSON_OK ? 'ok' : x.pct < LESSON_LOW ? 'low' : ''}"><span class="grow">${esc(Skills.lessonTitle(classId, x.w))}</span><b>${arNum(x.pct)}٪</b><em>${x.pct >= LESSON_OK ? 'متقن' : x.pct < LESSON_LOW ? 'يحتاج إعادة' : 'متوسط'}</em></div>`).join('')}</section>` : ''; })()}
    ${any ? `<p class="hint">${ic('pulse')} الأضعف أولًا. اضغط اسم الطالب لفتح ملفه.</p>
    <div class="sk-table"><div class="sk-th"><span class="grow">الطالب</span>${SKILLS.map(k => `<span>${k.t}</span>`).join('')}</div>
    ${rows.map(r => `<div class="sk-tr" data-open="${r.s.id}"><b class="grow">${esc(shortName(r.s.name))}</b>${r.per.map(x => `<span class="${Skills.cls(x.avg)}">${x.n ? x.avg.toFixed(1) : '—'}</span>`).join('')}${r.all.n ? `<button class="btn xs soft" data-plan="${r.s.id}">${(() => { const a = skillPlanFor(r.s.id); return a ? a.label : 'خطة'; })()}</button>` : ''}</div>`).join('')}</div>`
      : `<div class="empty">${ic('pulse')}<h3>لا تقديرات بعد</h3><p>من «التقويم البعدي للحصة» قدّر مهارة طلابك في آخر الحصة، وستظهر هنا متوسطاتهم.</p><button class="btn gold" data-go="exitq">${ic('check')} ابدأ تقويمًا بعديًا</button></div>`}</div>`;
  bindBack(v); bindGo(v);
  v.querySelector('[data-cls]').onchange = e => { App._lastClass = e.target.value; App.stack[App.stack.length - 1].params = { classId: e.target.value }; App.render(); };
  $$('[data-open]', v).forEach(b => b.onclick = () => App.go('student', { id: b.dataset.open }));
  $$('[data-plan]', v).forEach(b => b.onclick = e => { e.stopPropagation(); skillPlanSheet(b.dataset.plan); });
};

/* ===== خطة المتابعة الفردية حسب المهارة: دعم / تعزيز / إثراء ===== */
const SK_PLANS = {
  support: { t: 'دعم', actions: ['إعادة شرح المهارة', 'توجيه فردي وتشجيع', 'تعلم بالأقران (زميل متميز)', 'أوراق عمل علاجية', 'نقله إلى مقعد أمامي'], days: 14 },
  reinforce: { t: 'تعزيز', actions: ['تدريب إضافي على المهارة', 'تعزيز وتحفيز عند التحسن', 'متابعة الواجبات يوميًا'], days: 14 },
  enrich: { t: 'إثراء', actions: ['نشاط إثرائي متقدم', 'تكليفه بدور قيادي في المجموعة', 'تعزيز وتحفيز عند التحسن'], days: 21 }
};
/* المستوى حسب متوسط المهارة: أقل من ٢ دعم، أقل من ٣ تعزيز، وغير ذلك إثراء */
const skillTrack = avg => !avg ? null : avg < 2 ? 'support' : avg < 3 ? 'reinforce' : 'enrich';
function skillPlanFor(sid) {
  const per = SKILLS.map(k => ({ k, st: Skills.stat(sid, k.k) })).filter(x => x.st.n);
  if (!per.length) return null;
  const w = [...per].sort((a, b) => a.st.avg - b.st.avg)[0];
  const tr = skillTrack(w.st.avg), pl = SK_PLANS[tr];
  return { track: tr, label: pl.t, skill: w.k.t, avg: w.st.avg, actions: pl.actions, days: pl.days,
    reasons: [`${pl.t} في «${w.k.t}» (متوسط ${w.st.avg.toFixed(1)} من 4)`],
    goal: tr === 'enrich' ? `أن يتوسع في «${w.k.t}» ويقود نشاطًا للمجموعة` : `أن يرتفع متوسطه في «${w.k.t}» إلى ${tr === 'support' ? '٢٫٥' : '٣٫٥'} فأكثر` };
}
async function skillPlanSheet(sid) {
  const pl = skillPlanFor(sid);
  if (!pl) return toast('قدّر مهارة الطالب أولًا من «التقويم البعدي»', 'bad');
  return remedySheet(sid, pl);
}

/* ===== إتقان الدروس: متوسط التقديرات ÷ ٤ لكل درس (أسبوع) ===== */
const LESSON_OK = 65, LESSON_LOW = 45;
Skills.lessonTitle = function (classId, w) { const c = App.cls[classId]; const t = c ? Curr.plan(c.grade)[w - 1] : ''; return t ? `الأسبوع ${arNum(w)} — ${t}` : `الأسبوع ${arNum(w)}`; };
/* لفصل: [{w, pct, n}] لكل درس له ٥ تقديرات فأكثر */
Skills.lessonMastery = function (classId) {
  const ids = new Set(App.classStudents(classId).map(s => s.id)), by = {};
  this.log().filter(x => ids.has(x.s) && x.w).forEach(x => (by[x.w] ||= []).push(x.v));
  return Object.entries(by).filter(([, a]) => a.length >= 5).map(([w, a]) => ({ w: +w, n: a.length, pct: Math.round(a.reduce((s, v) => s + v, 0) / a.length / 4 * 100) })).sort((a, b) => a.w - b.w);
};
/* تنبيه لطالب: درس تقديره أقل من ٤٥٪ (تقديران فأكثر) */
Skills.weakLessons = function (add) {
  const by = {};
  this.log().filter(x => x.w).forEach(x => (by[`${x.s}|${x.w}|${x.c}`] ||= []).push(x.v));
  Object.entries(by).forEach(([key, a]) => {
    if (a.length < 2) return;
    const pct = Math.round(a.reduce((s, v) => s + v, 0) / a.length / 4 * 100);
    if (pct < LESSON_LOW) { const [s, w, c] = key.split('|'); add(s, `إتقانه لـ«${this.lessonTitle(c, +w)}» ${arNum(pct)}٪ فقط`, 'skill'); }
  });
};
