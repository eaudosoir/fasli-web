/* فصلي — صور الدرس: ترفع صور/خرائط لكل درس مرة واحدة فتظهر تلقائيًا في حصة هذا الدرس وتُعرض كبيرة على السبورة.
 * الربط بالدرس: «الصف|رقم الأسبوع» من توزيع المنهج، فتصلح لكل فصول الصف نفسه. تُحفظ في مخزن مستقل خارج النسخة الاحتياطية. */
'use strict';

const LessonImgs = {
  key: (classId, week) => `${App.cls[classId]?.grade}|${week}`,
  async list(classId, week) { return week ? (await DB.byIndex('lessonimgs', 'key', this.key(classId, week))).sort((a, b) => a.at.localeCompare(b.at)) : []; },
  async add(classId, week) {
    const file = await pickFile('image/*'); if (!file) return null;
    let ph; try { ph = await Photos.compress(file, 1800, .8); } catch (e) { toast('تعذر قراءة الصورة', 'bad'); return null; }
    const rec = { id: uid(), key: this.key(classId, week), title: '', data: ph.data, thumb: ph.thumb, w: ph.w, h: ph.h, at: new Date().toISOString() };
    await DB.put('lessonimgs', rec); toast('أُضيفت صورة للدرس', 'ok'); return rec;
  },
  /* عرض كبير على السبورة مع تكبير وتنقل بين صور الدرس */
  view(items, i, title, onChange) {
    let z = 1;
    const el = overlay(`<div class="li-view"><div class="li-bar"><b>${esc(title)}</b><span class="li-ctl"><button data-p aria-label="السابقة">${ic('chev')}</button><button data-n aria-label="التالية">${ic('chev')}</button><button data-zi aria-label="تكبير">＋</button><button data-zo aria-label="تصغير">－</button><button data-del aria-label="حذف" class="danger">${ic('trash')}</button></span></div><div class="li-stage"><img alt=""></div></div>`, 'dark');
    const img = el.querySelector('img'), draw = () => { img.src = items[i].data; img.style.width = z * 100 + '%'; img.style.maxHeight = z === 1 ? '100%' : 'none'; };
    el.querySelector('[data-p]').onclick = () => { i = (i - 1 + items.length) % items.length; z = 1; draw(); };
    el.querySelector('[data-n]').onclick = () => { i = (i + 1) % items.length; z = 1; draw(); };
    el.querySelector('[data-zi]').onclick = () => { z = Math.min(4, z + .5); draw(); };
    el.querySelector('[data-zo]').onclick = () => { z = Math.max(1, z - .5); draw(); };
    el.querySelector('[data-del]').onclick = async () => {
      if (!await confirmBox('حذف هذه الصورة من الدرس؟', { ok: 'حذف', danger: true })) return;
      await DB.del('lessonimgs', items[i].id); el._close(); onChange?.();
    };
    if (items.length < 2) { el.querySelector('[data-p]').hidden = el.querySelector('[data-n]').hidden = true; }
    draw();
  },
  /* شريط الصور تحت بطاقة الدرس في الحصة */
  async mount(box, classId, les) {
    if (!box || !les?.week) return;
    const draw = async () => {
      const items = await this.list(classId, les.week);
      box.innerHTML = `<div class="li-strip">${items.map((x, i) => `<button class="li-th" data-li="${i}"><img src="${x.thumb}" alt=""></button>`).join('')}<button class="li-add" data-liadd>${ic('plus')}<span>${items.length ? 'صورة' : 'صور الدرس'}</span></button></div>`;
      $$('[data-li]', box).forEach(b => b.onclick = () => this.view(items, +b.dataset.li, les.title || `الأسبوع ${les.week}`, draw));
      box.querySelector('[data-liadd]').onclick = async () => { if (await this.add(classId, les.week)) draw(); };
    };
    await draw();
  }
};
