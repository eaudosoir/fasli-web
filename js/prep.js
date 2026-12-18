/* فصلي — تحضير الدروس
 * لكل لقاء من لقاءات الأسبوع تحضير جاهز من محتوى الدرس الحقيقي (w/data/weekN.json):
 * عنوان الدرس والصفحات والأهداف والواجب وأسئلة ورقة العمل، مع مراحل الحصة الأربع بدقائقها.
 * المعلم يعدّل ما يريد ويحفظ، ثم يطبع تحضير اللقاء أو تحضير الأسبوع كاملًا (A4).
 * التخزين في الإعدادات: lessonPreps["الأسبوع|الصف|رقم اللقاء"] — بلا تغيير في بنية القاعدة. */
'use strict';

const Prep = {
  idx: null, weeks: {},
  async index() {
    if (this.idx) return this.idx;
    try { this.idx = await (await fetch('w/data/index.json', { cache: 'no-cache' })).json(); } catch (e) { this.idx = { weeks: [] }; }
    return this.idx;
  },
  async week(n) {
    if (n in this.weeks) return this.weeks[n];
    const it = ((await this.index()).weeks || []).find(w => w.week === n);
    let W = null;
    if (it) { try { W = await (await fetch('w/data/' + it.file, { cache: 'no-cache' })).json(); } catch (e) { } }
    return (this.weeks[n] = W);
  },
  key: (w, g, i) => `${w}|${g}|${i}`,
  saved(w, g, i) { return (App.S.lessonPreps || {})[this.key(w, g, i)] || null; },
  async save(w, g, i, data) {
    const all = { ...(App.S.lessonPreps || {}) };
    if (data) all[this.key(w, g, i)] = { ...data, at: new Date().toISOString() }; else delete all[this.key(w, g, i)];
    await App.set('lessonPreps', all);
  },
  mins() { const s = App.S.phasePlan; return Array.isArray(s) && s.length === 4 ? s.map(Number) : [...PHASE_DEFAULT]; },

  /* لقاءات الصف في الأسبوع: من ملف الأسبوع إن وُجد، وإلا درس واحد من توزيع المنهج */
  async meetings(w, g) {
    const W = await this.week(w), G = W?.grades?.[g];
    if (G?.meetings?.length) return G.meetings.map((c, i) => ({ i, c, W }));
    const t = Curr.plan(g)[w - 1];
    return t ? [{ i: 0, c: { lesson: t, pages: '', learn: [], hw: [] }, W: null }] : [];
  },

  /* التحضير المقترح من محتوى الدرس */
  suggest(c) {
    const pages = c.pages ? ` (${c.pages})` : '';
    const learn = (c.learn || []).map(x => String(x).replace(/\.$/, ''));
    const qs = (c.sheet?.qs || []).map(q => q.q.replace(/:$/, '؟').replace(/\s*؟؟$/, '؟'));
    return {
      title: c.lesson || '',
      pages: c.pages || '',
      objectives: learn.join('\n'),
      p1: `طرح سؤال تمهيدي عن «${c.lesson}» يربط الدرس بخبرات الطلاب وحياتهم اليومية، ثم عرض أهداف الدرس.`,
      p2: `شرح الدرس من كتاب الطالب${pages} بالحوار والمناقشة${learn.length ? '، مع التركيز على: ' + learn.join('، ') + '.' : '.'}`,
      p3: `تقسيم الطلاب إلى مجموعات تعاونية لحل نشاط صفي من الكتاب ومناقشة إجاباتهم، مع متابعة المعلم وتعزيز المشاركة.`,
      p4: `تلخيص أهم أفكار الدرس مع الطلاب، وتقويم ختامي بأسئلة قصيرة، وتوضيح الواجب المنزلي.`,
      resources: `كتاب الطالب${pages}، السبورة، العرض التقديمي، الخريطة أو الصور التوضيحية عند الحاجة.`,
      assessment: qs.length ? qs.slice(0, 5).join('\n') : 'أسئلة شفهية قصيرة في نهاية الدرس.',
      hw: (c.hw || []).join('\n')
    };
  },
  data(w, g, m) { return { ...this.suggest(m.c), ...(this.saved(w, g, m.i) || {}) }; },

  /* مواعيد اللقاء لكل فصل من فصول الصف (من الجدول) */
  slots(g, m) {
    if (!m.W) return [];
    return App.classes.filter(c => c.grade === g).map(c => {
      const x = LessonMsg.meetings(c.id, m.W).find(y => y.i === m.i);
      return x ? { cid: c.id, date: x.date, period: x.period } : null;
    }).filter(Boolean);
  },

  /* صفحة A4 لتحضير لقاء */
  page(w, g, m) {
    const d = this.data(w, g, m), S = App.S, mins = this.mins(), slots = this.slots(g, m);
    const lines = t => String(t || '').split('\n').map(s => s.replace(/^[•\-]\s*/, '').trim()).filter(Boolean);
    const ul = t => { const a = lines(t); return a.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="pp-empty">—</p>'; };
    const para = t => lines(t).map(x => `<p>${esc(x)}</p>`).join('') || '<p class="pp-empty">—</p>';
    const total = mins.reduce((a, b) => a + b, 0);
    return `<div class="ws-page pp-page">
      <div class="ws-head"><div class="ws-k"><b>المملكة العربية السعودية</b><span>وزارة التعليم</span><span>${esc(S.school)}</span></div>
        <img src="img/logo.png" alt=""><div class="ws-k left"><span>المادة: ${esc(S.subject)}</span><span>الصف: ${esc(GRADES[g])}</span><span>الأسبوع ${arNum(w)}</span></div></div>
      <h2 class="ws-title">تحضير درس</h2>
      <div class="pp-info">
        <div><small>عنوان الدرس</small><b>${esc(d.title)}</b></div>
        <div><small>صفحات الكتاب</small><b>${esc(d.pages || '—')}</b></div>
        <div><small>زمن الحصة</small><b>${arNum(total)} دقيقة</b></div>
      </div>
      ${slots.length ? `<table class="pp-tbl"><thead><tr><th>الفصل</th><th>اليوم</th><th>التاريخ</th><th>الحصة</th></tr></thead><tbody>${slots.map(s => { const dt = parseYmd(s.date); return `<tr><td>${esc(App.className(s.cid))}</td><td>${dayName(dt)}</td><td>${arNum(dt.getDate())}/${arNum(dt.getMonth() + 1)} م — ${esc(arNum(hijri(dt)))}</td><td>${ordinal(s.period)}</td></tr>`; }).join('')}</tbody></table>` : ''}
      <section class="pp-sec"><h3>الأهداف</h3><p class="pp-lead">يُتوقع من الطالب في نهاية الدرس أن يعرف:</p>${ul(d.objectives)}</section>
      <section class="pp-sec"><h3>إجراءات التدريس</h3>
        <table class="pp-tbl pp-steps"><thead><tr><th>المرحلة</th><th>الزمن</th><th>الإجراء</th></tr></thead><tbody>
        ${PHASE_NAMES.map((n, k) => `<tr><td><b>${n}</b></td><td>${arNum(mins[k])} د</td><td>${para(d['p' + (k + 1)])}</td></tr>`).join('')}</tbody></table></section>
      <div class="pp-two">
        <section class="pp-sec"><h3>الوسائل ومصادر التعلم</h3>${para(d.resources)}</section>
        <section class="pp-sec"><h3>التقويم</h3>${ul(d.assessment)}</section>
      </div>
      <section class="pp-sec pp-hw"><h3>الواجب المنزلي</h3>${ul(d.hw)}</section>
      ${lines(d.notes).length ? `<section class="pp-sec"><h3>ملاحظات</h3>${para(d.notes)}</section>` : ''}
      <div class="ws-foot"><span>معلم المادة: ${esc(S.teacherName)}</span><span>توقيع المشرف/ المدير: ............</span></div></div>`;
  },

  /* محرر التحضير */
  async edit(w, g, m) {
    const d = this.data(w, g, m), mins = this.mins();
    const fld = (k, label, rows = 3, hint = '') => `<label class="fld"><span>${label}${hint ? ` <small class="muted">${hint}</small>` : ''}</span><textarea data-f="${k}" rows="${rows}">${esc(d[k] || '')}</textarea></label>`;
    const r = await sheet(`<div class="pp-form">
        <label class="fld"><span>عنوان الدرس</span><input data-f="title" value="${esc(d.title)}"></label>
        <label class="fld"><span>صفحات الكتاب</span><input data-f="pages" value="${esc(d.pages)}"></label>
        ${fld('objectives', 'الأهداف', 4, 'كل هدف في سطر')}
        ${PHASE_NAMES.map((n, k) => fld('p' + (k + 1), `${n} (${arNum(mins[k])} د)`, 3)).join('')}
        ${fld('resources', 'الوسائل ومصادر التعلم', 2)}
        ${fld('assessment', 'التقويم', 4, 'كل سؤال في سطر')}
        ${fld('hw', 'الواجب المنزلي', 2)}
        ${fld('notes', 'ملاحظات', 2)}
      </div>
      <div class="row gap"><button class="btn primary grow" data-ok>${ic('check')} حفظ التحضير</button><button class="btn ghost" data-reset>${ic('history')} المقترح</button></div>`, {
      title: `تحضير: ${esc(d.title)}`, wide: true, onMount: (el, close) => {
        const read = () => { const o = {}; $$('[data-f]', el).forEach(x => o[x.dataset.f] = x.value.trim()); return o; };
        el.querySelector('[data-ok]').onclick = () => close({ save: read() });
        el.querySelector('[data-reset]').onclick = () => close({ reset: true });
      }
    });
    if (!r) return false;
    if (r.reset) { if (!(await confirmBox('إرجاع التحضير المقترح وحذف تعديلاتك على هذا الدرس؟', { ok: 'إرجاع' }))) return false; await this.save(w, g, m.i, null); toast('أُرجع التحضير المقترح', 'ok'); return true; }
    await this.save(w, g, m.i, r.save); toast('حُفظ التحضير', 'ok'); logUse('prep'); return true;
  },
  defaultWeek() {
    const d = new Date(), wd = d.getDay();
    const w = Curr.weekOf(ymd(wd >= 5 ? addDays(d, 7 - wd) : d)).n; // الجمعة والسبت: الأسبوع القادم
    return w || Curr.weekOf().n || 1;
  }
};

Screens.prep = async (v, p) => {
  const grades = [...new Set(App.classes.filter(c => App.classStudents(c.id).length).map(c => c.grade))].sort();
  const g = p.grade || (grades.includes(App.cls[App._lastClass]?.grade) ? App.cls[App._lastClass].grade : grades[0] || 4);
  const w = p.week || Prep.defaultWeek();
  const ms = await Prep.meetings(w, g);
  const plan = Curr.plan(g);
  const only = p.only ?? null;
  const ORDN = ['الأول', 'الثاني', 'الثالث', 'الرابع'];
  const card = m => {
    const d = Prep.data(w, g, m), saved = Prep.saved(w, g, m.i), slots = Prep.slots(g, m);
    return `<section class="card pp-card"><div class="card-h"><h3>${ic('book')} اللقاء ${ORDN[m.i] || arNum(m.i + 1)}</h3>${saved ? `<span class="pill ok">${ic('check')} عدّلته</span>` : '<span class="pill">مقترح جاهز</span>'}</div>
      <b class="pp-t">${esc(d.title)}</b>${d.pages ? `<small class="muted"> · ${esc(d.pages)}</small>` : ''}
      ${slots.length ? `<p class="muted small">${slots.map(s => `${esc(App.className(s.cid))}: ${shortDate(s.date)} · الحصة ${ordinal(s.period)}`).join(' — ')}</p>` : ''}
      <div class="row gap"><button class="btn soft grow" data-ed="${m.i}">${ic('edit')} تعديل التحضير</button><button class="btn soft grow" data-pr="${m.i}">${ic('print')} طباعة</button></div></section>`;
  };
  v.innerHTML = topbar('تحضير الدروس') + `<div class="page">
    <div class="no-print">
      <div class="seg">${(grades.length ? grades : [4, 5, 6]).map(x => `<button class="${x === g ? 'on' : ''}" data-g="${x}">${GRADES[x]}</button>`).join('')}</div>
      <label class="fld"><span>الأسبوع</span><select data-w>${CURR_WEEKS.map(([n, from]) => `<option value="${n}" ${n === w ? 'selected' : ''}>الأسبوع ${arNum(n)} — ${shortDate(from)}${plan[n - 1] ? ' — ' + esc(plan[n - 1]) : ''}</option>`).join('')}</select></label>
      ${ms.length ? ms.map(card).join('') + `<button class="btn primary block" data-all>${ic('print')} طباعة تحضير الأسبوع كاملًا (${arNum(ms.length)} ${ms.length > 2 ? 'لقاءات' : ms.length === 2 ? 'لقاءان' : 'لقاء'})</button>`
        : `<div class="empty">${ic('book')}<h3>لا يوجد درس في هذا الأسبوع</h3><p>${esc(Curr.weekOf(ymd()).brk || 'اختر أسبوعًا آخر')}</p></div>`}
      ${ms.length && !ms[0].W ? `<p class="hint">${ic('info')} لم تُجهَّز تفاصيل هذا الأسبوع بعد (الأهداف والواجب)، فالتحضير مبني على عنوان الدرس من توزيع المنهج — عدّله كما تريد.</p>` : ''}
      <p class="muted small center">معاينة الطباعة:</p>
    </div>
    ${only != null && ms[only] ? `<div class="no-print row gap"><span class="pill">${ic('print')} المعروض للطباعة: اللقاء ${ORDN[only] || arNum(only + 1)}</span><button class="btn xs soft" data-allview>عرض كل اللقاءات</button></div>` : ''}
    <div class="print-area ws-wrap">${(only != null && ms[only] ? [ms[only]] : ms).map(m => Prep.page(w, g, m)).join('')}</div></div>`;
  bindBack(v);
  const setP = x => { App.stack[App.stack.length - 1].params = { ...p, grade: g, week: w, only, ...x }; App.render(); };
  $$('[data-g]', v).forEach(b => b.onclick = () => setP({ grade: +b.dataset.g, only: null }));
  v.querySelector('[data-w]').onchange = e => setP({ week: +e.target.value, only: null });
  $$('[data-ed]', v).forEach(b => b.onclick = async () => { if (await Prep.edit(w, g, ms[+b.dataset.ed])) App.render(); });
  const title = `تحضير ${GRADES[g]} — الأسبوع ${w}`;
  $$('[data-pr]', v).forEach(b => b.onclick = () => { logUse('prep'); setP({ only: +b.dataset.pr }); setTimeout(() => Native.print(title), 450); });
  v.querySelector('[data-allview]')?.addEventListener('click', () => setP({ only: null }));
  v.querySelector('[data-all]')?.addEventListener('click', () => { logUse('prep'); if (only != null) { setP({ only: null }); setTimeout(() => Native.print(title), 450); } else Native.print(title); });
};
NAV_ROOT.prep = 'home';
