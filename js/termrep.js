/* فصلي — تقارير نهاية الفصل الدراسي
 * تقرير الفصل: ملخص وجدول لكل الطلاب (الحضور، المشاركة، الواجبات، السلوك، درجات البنود الخمسة والمجموع والتقدير).
 * تقارير الطلاب: صفحة A4 لكل طالب فيها درجاته وحضوره ومشاركته ومهاراته وملاحظة المعلم.
 * كل الأرقام من سجلات فصلي نفسها ومن «سجل رصد الدرجات» (GB) — بلا أي تخزين جديد. */
'use strict';

const TermRep = {
  rate(t) { return t === null || t === undefined ? '—' : t >= 90 ? 'ممتاز' : t >= 80 ? 'جيد جدًا' : t >= 70 ? 'جيد' : t >= 60 ? 'مقبول' : 'يحتاج دعمًا'; },
  rateCls(t) { return t >= 90 ? 'r5' : t >= 80 ? 'r4' : t >= 70 ? 'r3' : t >= 60 ? 'r2' : 'r1'; },
  pct: (a, b) => b ? Math.round(a / b * 100) : null,

  /* كل ما يلزم التقرير لفصل في فصل دراسي */
  async build(cid, T) {
    const { X, rows } = await GB.sheetRows(cid, T);
    return rows.map(r => {
      const R = X.by[r.s.id] || { att: [], hw: [], notes: [], pts: [] };
      const c = k => R.att.filter(a => a.status === k).length;
      const att = { total: R.att.length, present: c('present'), absent: c('absent'), late: c('late'), excused: c('excused'), escaped: c('escaped') };
      att.rate = this.pct(att.present + att.late, att.total);
      const part = R.pts.filter(x => x.type === 'participation').reduce((a, x) => a + (+x.value || 1), 0);
      const pos = R.pts.filter(x => x.type === 'positive').reduce((a, x) => a + (+x.value || 1), 0);
      const hw = R.hw.filter(h => !GB_TOOLS_KINDS.includes(h.kind));
      const tools = R.hw.length - hw.length;
      const beh = R.notes.filter(n => n.kind === 'سلوكية').length;
      const skills = typeof Skills !== 'undefined' ? SKILLS.map(s => ({ t: s.t, ...Skills.stat(r.s.id, s.k, T.from) })).filter(x => x.n) : [];
      return { ...r, att, part, pos, hwOpen: hw.filter(h => !h.resolved).length, hwDone: hw.filter(h => h.resolved).length, tools, beh, skills };
    });
  },

  /* ملاحظة المعلم المقترحة: نقاط القوة وما يحتاجه */
  note(x) {
    const good = [], need = [];
    if (x.att.rate !== null && x.att.rate >= 95) good.push('الانتظام في الحضور');
    if (x.att.absent >= 3) need.push('الانتظام في الحضور');
    if (x.part >= 10) good.push('المشاركة الفاعلة في الحصة'); else if (x.part <= 2) need.push('زيادة المشاركة في الحصة');
    if (!x.hwOpen) good.push('الالتزام بالواجبات'); else if (x.hwOpen >= 2) need.push('حل الواجبات في وقتها');
    if (!x.beh && x.pos) good.push('السلوك الإيجابي');
    if (x.beh >= 2) need.push('الانضباط والسلوك داخل الفصل');
    x.skills.filter(s => s.avg >= 3.5).forEach(s => good.push(s.t));
    x.skills.filter(s => s.avg && s.avg < 2).forEach(s => need.push(s.t));
    const t = x.total;
    const head = t === null ? '' : t >= 90 ? 'مستوى متميز، نفخر به ونتمنى له دوام التفوق.' : t >= 80 ? 'مستوى جيد جدًا، وبإمكانه الوصول إلى التميز.' : t >= 70 ? 'مستوى جيد، ويحتاج إلى مزيد من المتابعة.' : t >= 60 ? 'مستوى مقبول، ويحتاج إلى متابعة ودعم من الأسرة.' : 'يحتاج إلى خطة دعم ومتابعة مستمرة بين المدرسة والأسرة.';
    return [head, good.length ? `يتميز بـ: ${[...new Set(good)].slice(0, 4).join('، ')}.` : '', need.length ? `نوصي بـ: ${[...new Set(need)].slice(0, 3).join('، ')}.` : ''].filter(Boolean).join(' ');
  },

  head(title, sub, cid, T) {
    const S = App.S;
    return `<div class="ws-head"><div class="ws-k"><b>المملكة العربية السعودية</b><span>وزارة التعليم</span><span>${esc(S.school)}</span></div>
      <img src="img/logo.png" alt=""><div class="ws-k left"><span>المادة: ${esc(S.subject)}</span><span>${esc(App.cls[cid]?.full || '')}</span><span>${esc(T.name)}</span></div></div>
      <h2 class="ws-title">${title}</h2>${sub ? `<p class="ws-les">${sub}</p>` : ''}`;
  },

  classPage(cid, T, L) {
    const n = L.length, F = GB.fmt.bind(GB);
    const tot = L.filter(x => x.total !== null), avg = tot.length ? tot.reduce((a, x) => a + x.total, 0) / tot.length : null;
    const attAll = L.reduce((a, x) => a + x.att.total, 0), attOk = L.reduce((a, x) => a + x.att.present + x.att.late, 0);
    const dist = ['ممتاز', 'جيد جدًا', 'جيد', 'مقبول', 'يحتاج دعمًا'].map(k => [k, tot.filter(x => this.rate(x.total) === k).length]);
    const top = [...tot].sort((a, b) => b.total - a.total).slice(0, 3);
    return `<div class="ws-page tr-page tr-class">${this.head('تقرير نهاية الفصل الدراسي', `${esc(App.className(cid))} · ${arNum(n)} طالبًا · ${esc(arNum(hijri(new Date())))}`, cid, T)}
      <div class="tr-tiles"><div><b>${avg === null ? '—' : F(Math.round(avg * 10) / 10)}</b><small>متوسط المجموع من ١٠٠</small></div>
        <div><b>${attAll ? arNum(this.pct(attOk, attAll)) + '٪' : '—'}</b><small>نسبة الحضور</small></div>
        <div><b>${arNum(L.reduce((a, x) => a + x.part, 0))}</b><small>مشاركة صفية</small></div>
        <div><b>${arNum(L.reduce((a, x) => a + x.hwOpen, 0))}</b><small>تقصير واجبات قائم</small></div></div>
      <div class="tr-dist">${dist.map(([k, c]) => `<span class="${this.rateCls({ 'ممتاز': 95, 'جيد جدًا': 85, 'جيد': 75, 'مقبول': 65, 'يحتاج دعمًا': 0 }[k])}"><b>${arNum(c)}</b> ${k}</span>`).join('')}</div>
      ${top.length ? `<p class="tr-top">${ic('trophy')} الأعلى درجة: ${top.map(x => `${esc(x.s.name.split(' ').slice(0, 3).join(' '))} (${F(x.total)})`).join('، ')}</p>` : ''}
      <table class="pp-tbl tr-tbl"><thead><tr><th>م</th><th class="tr-name">اسم الطالب</th><th>غياب</th><th>تأخر</th><th>مشاركة</th><th>تقصير</th>${GB_ITEMS.map(I => `<th>${I.s}<br><small>${arNum(I.max)}</small></th>`).join('')}<th>المجموع<br><small>١٠٠</small></th><th>التقدير</th></tr></thead>
      <tbody>${L.map((x, i) => `<tr><td>${arNum(i + 1)}</td><td class="tr-name">${esc(x.s.name)}</td><td>${arNum(x.att.absent)}</td><td>${arNum(x.att.late)}</td><td>${arNum(x.part)}</td><td>${arNum(x.hwOpen)}</td>${GB_ITEMS.map(I => `<td>${F(x.it[I.k].val)}</td>`).join('')}<td><b>${F(x.total)}</b></td><td class="${x.total === null ? '' : this.rateCls(x.total)}">${this.rate(x.total)}</td></tr>`).join('')}</tbody></table>
      <div class="ws-foot"><span>معلم المادة: ${esc(App.S.teacherName)}</span><span>مدير المدرسة: ${esc(App.S.principal || '............')}</span></div></div>`;
  },

  studentPage(cid, T, x) {
    const F = GB.fmt.bind(GB), a = x.att;
    return `<div class="ws-page tr-page">${this.head('تقرير الطالب لنهاية الفصل الدراسي', '', cid, T)}
      <div class="pp-info"><div><small>اسم الطالب</small><b>${esc(x.s.name)}</b></div><div><small>المجموع</small><b>${F(x.total)} من ١٠٠</b></div><div><small>التقدير</small><b class="${x.total === null ? '' : this.rateCls(x.total)}">${this.rate(x.total)}</b></div></div>
      <section class="pp-sec"><h3>الدرجات</h3><table class="pp-tbl"><thead><tr><th>البند</th><th>الدرجة العظمى</th><th>درجة الطالب</th></tr></thead><tbody>
        ${GB_ITEMS.map(I => `<tr><td>${I.t}</td><td>${arNum(I.max)}</td><td><b>${F(x.it[I.k].val)}</b></td></tr>`).join('')}
        <tr class="tr-sum"><td><b>المجموع</b></td><td>١٠٠</td><td><b>${F(x.total)}</b></td></tr></tbody></table></section>
      <div class="pp-two">
        <section class="pp-sec"><h3>الحضور</h3><table class="pp-tbl"><tbody>
          <tr><td>نسبة الحضور</td><td><b>${a.rate === null ? '—' : arNum(a.rate) + '٪'}</b></td></tr>
          <tr><td>حاضر</td><td>${arNum(a.present)}</td></tr><tr><td>غائب</td><td>${arNum(a.absent)}</td></tr>
          <tr><td>متأخر</td><td>${arNum(a.late)}</td></tr><tr><td>مستأذن</td><td>${arNum(a.excused)}</td></tr>${a.escaped ? `<tr><td>هروب</td><td>${arNum(a.escaped)}</td></tr>` : ''}</tbody></table></section>
        <section class="pp-sec"><h3>المشاركة والسلوك والواجبات</h3><table class="pp-tbl"><tbody>
          <tr><td>مشاركات صفية</td><td>${arNum(x.part)}</td></tr><tr><td>سلوك إيجابي</td><td>${arNum(x.pos)}</td></tr>
          <tr><td>تقصير واجبات قائم</td><td>${arNum(x.hwOpen)}</td></tr><tr><td>تقصير عولج</td><td>${arNum(x.hwDone)}</td></tr>
          <tr><td>عدم إحضار الكتاب/الدفتر</td><td>${arNum(x.tools)}</td></tr><tr><td>ملاحظات سلوكية</td><td>${arNum(x.beh)}</td></tr></tbody></table></section>
      </div>
      ${x.skills.length ? `<section class="pp-sec"><h3>إتقان المهارات</h3><div class="tr-skills">${x.skills.map(s => `<span class="${Skills.cls(s.avg)}"><b>${esc(s.t)}</b> ${Skills.label(s.avg)}</span>`).join('')}</div></section>` : ''}
      <section class="pp-sec pp-hw"><h3>ملاحظة المعلم</h3><p>${esc(this.note(x))}</p></section>
      <div class="ws-foot"><span>معلم المادة: ${esc(App.S.teacherName)}</span><span>توقيع ولي الأمر: ............</span></div></div>`;
  },

  async xlsx(cid, T, L) {
    const head = ['م', 'اسم الطالب', 'نسبة الحضور', 'غياب', 'تأخر', 'مستأذن', 'هروب', 'مشاركة', 'سلوك إيجابي', 'تقصير قائم', 'ملاحظات سلوكية', ...GB_ITEMS.map(I => `${I.s} (${I.max})`), 'المجموع (100)', 'التقدير'];
    const rows = L.map((x, i) => [i + 1, x.s.name, x.att.rate === null ? '' : x.att.rate + '%', x.att.absent, x.att.late, x.att.excused, x.att.escaped, x.part, x.pos, x.hwOpen, x.beh, ...GB_ITEMS.map(I => x.it[I.k].val ?? ''), x.total ?? '', this.rate(x.total)]);
    return buildXlsx(App.className(cid), head, rows, `تقرير نهاية الفصل — ${App.className(cid)} — ${T.name} — ${App.S.school}`);
  }
};

Screens.termrep = async (v, p) => {
  const cls = GB.classes();
  if (!cls.length) { v.innerHTML = topbar('تقارير نهاية الفصل') + `<div class="page"><div class="empty">${ic('users')}<h3>لا يوجد طلاب بعد</h3><p>أضف طلابك أو استعد نسختك الاحتياطية أولًا</p></div></div>`; return bindBack(v); }
  const cid = p.cid && App.cls[p.cid] ? p.cid : (cls.find(c => c.id === App._lastClass) || cls[0]).id;
  const T = GB.term(p.term), mode = p.mode || 'class';
  const L = await TermRep.build(cid, T);
  const one = p.sid && L.find(x => x.s.id === p.sid);
  const pages = mode === 'class' ? TermRep.classPage(cid, T, L) : (one ? [one] : L).map(x => TermRep.studentPage(cid, T, x)).join('');
  v.innerHTML = topbar('تقارير نهاية الفصل') + `<div class="page">
    <div class="no-print">
      <div class="class-chips">${cls.map(c => `<button class="chip ${c.id === cid ? 'on' : ''}" data-c="${c.id}">${esc(c.name)}</button>`).join('')}</div>
      <div class="row gap"><label class="fld grow"><span>الفصل الدراسي</span><select data-t>${GB.terms().map(t => `<option value="${t.id}" ${t.id === T.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label></div>
      <div class="seg small"><button class="${mode === 'class' ? 'on' : ''}" data-m="class">${ic('users')} تقرير الفصل</button><button class="${mode === 'students' ? 'on' : ''}" data-m="students">${ic('folder')} تقارير الطلاب</button></div>
      ${mode === 'students' ? `<label class="fld"><span>الطالب</span><select data-s><option value="">كل الطلاب (${arNum(L.length)} صفحة)</option>${L.map(x => `<option value="${x.s.id}" ${one && one.s.id === x.s.id ? 'selected' : ''}>${esc(x.s.name)}</option>`).join('')}</select></label>` : ''}
      <div class="row gap"><button class="btn primary grow" data-print>${ic('print')} طباعة / PDF</button><button class="btn soft grow" data-x>${ic('download')} Excel</button><button class="btn soft" data-share aria-label="مشاركة">${ic('send')}</button></div>
      <p class="muted small">${ic('info')} الدرجات من «سجل رصد الدرجات» نفسه، فأي تعديل هناك يظهر هنا.</p>
      <p class="muted small center">معاينة:</p></div>
    <div class="print-area ws-wrap">${pages}</div></div>`;
  bindBack(v);
  const setP = x => { App.stack[App.stack.length - 1].params = { ...p, cid, term: T.id, mode, ...x }; App.render(); };
  $$('[data-c]', v).forEach(b => b.onclick = () => setP({ cid: b.dataset.c, sid: null }));
  v.querySelector('[data-t]').onchange = e => setP({ term: e.target.value });
  $$('[data-m]', v).forEach(b => b.onclick = () => setP({ mode: b.dataset.m, sid: null }));
  v.querySelector('[data-s]')?.addEventListener('change', e => setP({ sid: e.target.value || null }));
  const title = `تقرير نهاية الفصل — ${App.className(cid)}${one ? ' — ' + one.s.name : ''}`;
  v.querySelector('[data-print]').onclick = () => { logUse('export'); Native.print(title); };
  const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', fn = `تقرير-نهاية-الفصل-${App.className(cid)}.xlsx`;
  v.querySelector('[data-x]').onclick = async () => { logUse('export'); Native.saveFile(fn, await TermRep.xlsx(cid, T, L), MIME); };
  v.querySelector('[data-share]').onclick = async () => Native.shareFile(fn, await TermRep.xlsx(cid, T, L), MIME);
};
NAV_ROOT.termrep = 'home';
