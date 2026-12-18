/* فصلي — نقل الطالب بين الفصول، ولوحة «المنقولون والمحذوفون» (استعادة أو حذف نهائي)
 * لا تغيير في بنية القاعدة: النقل يغيّر classId ويحفظ سجل النقل داخل سجل الطالب نفسه،
 * والحذف من القوائم يبقى حذفًا ناعمًا (active:false) كما في فصلي. */
'use strict';

const REL_STORES = ['attendance', 'homework', 'points', 'notes', 'contacts', 'grades', 'remedial'];

/* ينقل الطالب إلى فصل آخر ويسجل ذلك؛ سجلاته السابقة تبقى مربوطة به */
async function transferStudent(s, toClass) {
  if (!s || !App.cls[toClass] || s.classId === toClass) return s;
  const log = [...(s.transfers || []), { from: s.classId, to: toClass, at: new Date().toISOString() }];
  const o = { ...s, classId: toClass, transfers: log };
  await DB.put('students', o);
  return o;
}

async function restoreStudent(id) {
  const s = await DB.get('students', id); if (!s) return;
  const o = { ...s, active: true }; delete o.removedAt;
  if (!App.cls[o.classId]) o.classId = (o.transfers || []).map(t => t.from).find(c => App.cls[c]) || App.classes[0]?.id || o.classId;
  await DB.put('students', o);
}

async function purgeStudent(id) {
  for (const st of REL_STORES) {
    const rows = await DB.byIndex(st, 'studentId', id);
    for (const r of rows) await DB.del(st, r.id);
  }
  await DB.del('students', id);
}

Screens.transferred = async (v) => {
  const all = (await DB.all('students')).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const moved = all.filter(s => s.active !== false && (s.transfers || []).length);
  const removed = all.filter(s => s.active === false);
  const fromTo = s => { const t = s.transfers[s.transfers.length - 1]; return `من ${esc(App.className(t.from))} إلى ${esc(App.className(t.to))} · ${esc(shortDate(t.at.slice(0, 10)))}`; };
  v.innerHTML = topbar('المنقولون والمحذوفون') + `<div class="page">
    <section class="card"><div class="card-h"><h3>${ic('users')} طلاب نُقلوا بين الفصول</h3><small class="muted">${moved.length}</small></div>
      ${moved.length ? moved.map(s => `<div class="stu-item"><span class="av">${esc(initials(s.name))}</span><span class="stu-tx"><b>${esc(s.name)}</b><small>${fromTo(s)}</small></span>
        <button class="btn xs soft" data-back="${s.id}">إرجاعه</button></div>`).join('') : '<p class="muted small pad">لم يُنقل أي طالب بعد. افتح الطالب ثم عدّل بياناته وغيّر الفصل.</p>'}</section>
    <section class="card"><div class="card-h"><h3>${ic('trash')} محذوفون من القوائم</h3><small class="muted">${removed.length}</small></div>
      ${removed.length ? removed.map(s => `<div class="stu-item"><span class="av">${esc(initials(s.name))}</span><span class="stu-tx"><b>${esc(s.name)}</b><small>${esc(App.className(s.classId))}${s.removedAt ? ' · حُذف ' + esc(shortDate(s.removedAt.slice(0, 10))) : ''}</small></span>
        <button class="btn xs soft" data-rest="${s.id}">استعادة</button><button class="btn xs danger-ghost" data-purge="${s.id}">حذف نهائي</button></div>`).join('') : '<p class="muted small pad">لا يوجد محذوفون.</p>'}</section>
  </div>`;
  bindBack(v);
  $$('[data-back]', v).forEach(b => b.onclick = async () => {
    const s = await DB.get('students', b.dataset.back); const t = s.transfers[s.transfers.length - 1];
    if (!App.cls[t.from]) return toast('الفصل الأصلي غير موجود', 'bad');
    if (!await confirmBox(`إرجاع <b>${esc(s.name)}</b> إلى ${esc(App.className(t.from))}؟`, { ok: 'إرجاع' })) return;
    await transferStudent(s, t.from); await App.loadStudents(); toast('أُرجع الطالب', 'ok'); App.render();
  });
  $$('[data-rest]', v).forEach(b => b.onclick = async () => { await restoreStudent(b.dataset.rest); await App.loadStudents(); toast('استُعيد الطالب', 'ok'); App.render(); });
  $$('[data-purge]', v).forEach(b => b.onclick = async () => {
    const s = await DB.get('students', b.dataset.purge);
    if (!await confirmBox(`حذف <b>${esc(s.name)}</b> نهائيًا مع كل سجلاته (حضور، نقاط، درجات، ملاحظات)؟<br><small>لا يمكن التراجع عن هذا الإجراء.</small>`, { ok: 'حذف نهائي', danger: true })) return;
    await purgeStudent(s.id); await App.loadStudents(); toast('حُذف نهائيًا'); App.render();
  });
};
