/* فصلي — معلومات شاشة القفل: الساعة (١٢ ساعة)، مرحلة الحصة الحالية، العد التنازلي، ومعلومة وطنية متغيرة
 * لا تعرض أي اسم طالب أو بيانات خاصة، فهي آمنة أمام الطلاب. */
'use strict';

const NATIONAL_FACTS = [
  'يوم التأسيس: ٢٢ فبراير ١٧٢٧م، حين أسّس الإمام محمد بن سعود الدولة السعودية الأولى.',
  'اليوم الوطني: ٢٣ سبتمبر، ذكرى توحيد المملكة العربية السعودية عام ١٩٣٢م على يد الملك عبدالعزيز.',
  'استعاد الملك عبدالعزيز مدينة الرياض عام ١٩٠٢م، وكانت بداية توحيد البلاد.',
  'الدرعية عاصمة الدولة السعودية الأولى، وحي الطريف فيها مسجّل في قائمة التراث العالمي لليونسكو.',
  'الحِجر (مدائن صالح) في العُلا أول موقع سعودي يُسجَّل في قائمة التراث العالمي لليونسكو.',
  'منطقة عسير في جنوب غرب المملكة، وفيها جبل سُودة أعلى قمة في المملكة.',
  'تقع المملكة في قارة آسيا، ويحدّها البحر الأحمر غربًا والخليج العربي شرقًا.',
  'يوجد في المملكة الحرمان الشريفان: المسجد الحرام في مكة المكرمة، والمسجد النبوي في المدينة المنورة.',
  'الربع الخالي في جنوب المملكة من أكبر الصحاري الرملية المتصلة في العالم.',
  'أُطلقت رؤية المملكة ٢٠٣٠ عام ٢٠١٦م.',
  'علم المملكة أخضر وعليه الشهادة وسيف، ولا يُنكَّس أبدًا.',
  'عاصمة المملكة العربية السعودية هي الرياض.'
];

/* مرحلة الحصة الحالية حسب الوقت المنقضي وخطة المراحل المحفوظة (٥/١٥/١٥/١٠ افتراضيًا) */
function lockPhase(live) {
  if (!live || !live.entry || live.entry.classId === 'wait') return null;
  const saved = App.S.phasePlan;
  const mins = (Array.isArray(saved) && saved.length === 4) ? saved.map(Number) : [5, 15, 15, 10];
  const el = nowMin() - live.start;
  let acc = 0;
  for (let i = 0; i < 4; i++) { acc += mins[i]; if (el < acc) return PHASE_NAMES[i]; }
  return PHASE_NAMES[3];
}

function lockInfoHtml() {
  return `<div class="lock-info"><div class="li-clock" data-li-clock></div><div class="li-date" data-li-date></div>
    <div class="li-lesson" data-li-lesson hidden><span data-li-phase></span><b data-li-left></b></div>
    <p class="li-fact" data-li-fact></p></div>`;
}

/* يحدّث العناصر كل ثانية؛ يُرجع دالة إيقاف */
function lockInfoStart(root) {
  const q = s => root.querySelector(s);
  const upd = () => {
    const d = new Date();
    const t = fmt12(`${d.getHours()}:${d.getMinutes()}`);
    const sec = d.getSeconds();
    q('[data-li-clock]').textContent = arNum(t);
    try { q("[data-li-date]").textContent = arNum(`${dayName(d)} · ${hijri(d)}`); } catch (e) { q('[data-li-date]').textContent = ''; }
    const live = Sched.live(), ph = lockPhase(live), box = q('[data-li-lesson]');
    if (ph) {
      const left = Math.max(0, Math.round((live.end - nowMin()) * 60));
      box.hidden = false;
      q('[data-li-phase]').textContent = `${App.className(live.entry.classId)} — ${ph}`;
      q('[data-li-left]').textContent = arNum(`${Math.floor(left / 60)}:${pad(left % 60)}`);
    } else box.hidden = true;
    /* معلومة جديدة كل ٣٠ ثانية */
    q('[data-li-fact]').textContent = NATIONAL_FACTS[Math.floor(Date.now() / 30000) % NATIONAL_FACTS.length];
  };
  upd(); const id = setInterval(upd, 1000);
  return () => clearInterval(id);
}
