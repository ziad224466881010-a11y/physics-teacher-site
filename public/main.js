// منصة الفيزياء - أ. هبة الأحمدي
// تخزين محلي (تجريبي) على نفس الجهاز

const STORAGE_KEY = 'heba_physics_v1';

const GRADE_PRICES = {
  'تانية ثانوي عام': 350,
  'تانية ثانوي بكالوريا': 500,
  'تالتة ثانوي عام': 500
};

const DEFAULT_HOMEWORK = [
  { id: 'hw1', week: 'الأسبوع 1', title: 'واجب الحركة المستقيمة', desc: 'حل مسائل 1-10 من وحدة الحركة + مراجعة قوانين السرعة والعجلة.', due: 'الخميس' },
  { id: 'hw2', week: 'الأسبوع 2', title: 'واجب قوانين نيوتن', desc: 'تلخيص قوانين نيوتن الثلاثة مع 5 أمثلة من الحياة اليومية.', due: 'الأحد' },
  { id: 'hw3', week: 'الأسبوع 3', title: 'واجب الشغل والطاقة', desc: 'حل ورقة العمل الخاصة بالشغل والطاقة وحفظ قانون الطاقة الحركية.', due: 'الثلاثاء' },
  { id: 'hw4', week: 'الأسبوع 4', title: 'مراجعة شهرية', desc: 'مراجعة شاملة على ما تم دراسته خلال الشهر + اختبار قصير.', due: 'نهاية الشهر' },
];

function getMonthOptions() {
  const now = new Date();
  const months = [];
  for (let offset = -1; offset <= 2; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
    months.push({ key, label });
  }
  return months;
}

function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw);
    return { ...seedState(), ...parsed };
  } catch {
    return seedState();
  }
}

function seedState() {
  return {
    users: [
      { id: 'admin', name: 'أ. هبة الأحمدي', phone: '01000000000', password: '123456', role: 'admin', grade: '' }
    ],
    session: { userId: null },
    payments: {},
    attendance: {},
    homeworkDone: {}
  };
}

let state = loadState();
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

function uid() { return 'u_' + Math.random().toString(36).slice(2, 10); }
function $(id) { return document.getElementById(id); }
function getCurrentUser() { return state.users.find(u => u.id === state.session.userId) || null; }
function isAdmin(user) { return user && user.role === 'admin'; }

function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
}

function gradeFromSelectValue(v) {
  if (v === '350') return 'تانية ثانوي عام';
  if (v === '500-bac') return 'تانية ثانوي بكالوريا';
  if (v === '500-3') return 'تالتة ثانوي عام';
  return 'تانية ثانوي عام';
}
function priceFromSelectValue(v) {
  if (v === '350') return 350;
  return 500;
}
function getUserGrade(){ const u=getCurrentUser(); return (u && u.grade) || ''; }
function priceForGradeName(g){ return GRADE_PRICES[g] || 0; }

function ensureAttendance(userId, monthKey) {
  const k = `${userId}__${monthKey}`;
  if (!state.attendance[k]) {
    const [y, m] = monthKey.split('-').map(Number);
    state.attendance[k] = Array.from({ length: 8 }, (_, i) => {
      const day = Math.min(28, 2 + i * 3);
      const date = new Date(y, m - 1, day);
      return { session: i + 1, date: date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }), status: 'pending', note: '' };
    });
    saveState();
  }
  return state.attendance[k];
}

function getPayment(userId, monthKey) {
  return state.payments[`${userId}__${monthKey}`] || { paid: false, method: '', ref: '', date: '', amount: 0, grade: '' };
}
function setPayment(userId, monthKey, data) {
  state.payments[`${userId}__${monthKey}`] = { ...getPayment(userId, monthKey), ...data };
  saveState();
}
function getHomeworkDone(userId, monthKey) { return state.homeworkDone[`${userId}__${monthKey}`] || {}; }
function setHomeworkDone(userId, monthKey, hwId, done) {
  const k = `${userId}__${monthKey}`;
  state.homeworkDone[k] = { ...(state.homeworkDone[k] || {}), [hwId]: done };
  saveState();
}

// DOM
const authModal = $('authModal');
const openAuthBtn = $('openAuthBtn');
const heroLoginBtn = $('heroLoginBtn');
const closeAuthBtn = $('closeAuthBtn');
const modalBackdrop = $('modalBackdrop');
const logoutBtn = $('logoutBtn');
const userBadge = $('userBadge');
const monthSelect = $('monthSelect');
const adminMonth = $('adminMonth');
const adminStudent = $('adminStudent');
const gradeSelect = $('gradeSelect');

function showModal() { authModal.classList.remove('hidden'); }
function hideModal() { authModal.classList.add('hidden'); clearMsgs(); }
function clearMsgs() { ['loginMsg','regMsg','payMsg'].forEach(id => { const el=$(id); if(el){ el.textContent=''; el.className='form-msg'; }}); }
function setMsg(id, text, ok=false) { const el = $(id); el.textContent = text; el.className = 'form-msg ' + (ok ? 'ok' : 'err'); }

function syncPrice() {
  const g = getUserGrade();
  const price = priceForGradeName(g) || (gradeSelect ? priceFromSelectValue(gradeSelect.value) : 350);
  const priceValue = $('priceValue');
  if (priceValue) priceValue.textContent = String(price || '—');
  const gd = $('gradeDisplay');
  if (gd) gd.textContent = g || 'سجّل الدخول ليظهر صفك';
}
if (gradeSelect) gradeSelect.addEventListener('change', syncPrice);

// Auth
openAuthBtn.addEventListener('click', showModal);
heroLoginBtn.addEventListener('click', () => {
  if (getCurrentUser()) { document.getElementById('payment').scrollIntoView({behavior:'smooth'}); }
  else showModal();
});
closeAuthBtn.addEventListener('click', hideModal);
modalBackdrop.addEventListener('click', hideModal);

document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const which = tab.dataset.tab;
    $('loginForm').classList.toggle('hidden', which !== 'login');
    $('registerForm').classList.toggle('hidden', which !== 'register');
    $('authTitle').textContent = which === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب جديد';
    clearMsgs();
  });
});

$('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('regName').value.trim();
  const phone = $('regPhone').value.trim();
  const password = $('regPass').value.trim();
  const grade = ($('regGrade') ? $('regGrade').value : '');
  if (name.split(/\s+/).filter(Boolean).length < 4) return setMsg('regMsg', 'اكتب الاسم رباعي بالكامل (4 أسماء).');
  if (phone.length < 8) return setMsg('regMsg', 'اكتب رقم هاتف صحيح.');
  if (password.length < 4) return setMsg('regMsg', 'كلمة المرور قصيرة جدًا.');
  if(!grade) return setMsg('regMsg','اختر الصف الدراسي.');
  setMsg('regMsg', 'جارٍ إنشاء الحساب...');
  try {
    const r = await fetch('/api/attendance/student/register', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name, phone, password, grade}) });
    const data = await r.json();
    if (r.ok && data.ok) {
      const user = { id: 'srv_' + data.student.id, serverId: data.student.id, name: data.student.name, phone: data.student.phone, password, role: 'student', grade: data.student.grade || grade };
      const existing = state.users.find(u => u.phone === phone);
      if (existing) { Object.assign(existing, user); state.session.userId = existing.id; }
      else { state.users.push(user); state.session.userId = user.id; }
      saveState();
      setMsg('regMsg', 'تم إنشاء الحساب بنجاح.', true);
      setTimeout(() => { hideModal(); render(); }, 500);
      return;
    }
    // fallback to local if server says already exists etc
    if (data && data.error && !String(data.error).includes('مسجل')) { setMsg('regMsg', data.error); return; }
  } catch (err) {
    // offline fallback
  }
  // local fallback
  if (state.users.some(u => u.phone === phone)) return setMsg('regMsg', 'هذا الرقم مسجل بالفعل. سجل الدخول.');
  const user = { id: uid(), name, phone, password, role: 'student', grade };
  state.users.push(user); state.session.userId = user.id; saveState();
  setMsg('regMsg', 'تم إنشاء الحساب (محلياً).', true);
  setTimeout(() => { hideModal(); render(); }, 500);
});

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const phone = $('loginPhone').value.trim();
  const password = $('loginPass').value.trim();
  setMsg('loginMsg','جارٍ تسجيل الدخول...');
  try {
    const r = await fetch('/api/attendance/student/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({phone, password}) });
    const data = await r.json();
    if (r.ok && data.ok) {
      let user = state.users.find(u => u.phone === phone);
      const payload = { id: 'srv_' + data.student.id, serverId: data.student.id, name: data.student.name, phone: data.student.phone, password, role: 'student', grade: data.student.grade || '' };
      if (user) { Object.assign(user, payload); state.session.userId = user.id; }
      else { state.users.push(payload); state.session.userId = payload.id; }
      saveState();
      setMsg('loginMsg', 'تم تسجيل الدخول.', true);
      setTimeout(() => { hideModal(); render(); }, 400);
      return;
    }
  } catch (err) {}
  const user = state.users.find(u => u.phone === phone && u.password === password);
  if (!user) return setMsg('loginMsg', 'رقم الهاتف أو كلمة المرور غير صحيحة.');
  state.session.userId = user.id;
  saveState();
  setMsg('loginMsg', 'تم تسجيل الدخول.', true);
  setTimeout(() => { hideModal(); render(); }, 400);
});

logoutBtn.addEventListener('click', () => { state.session.userId = null; saveState(); render(); });

// Months
function initMonths() {
  const months = getMonthOptions();
  const current = currentMonthKey();
  monthSelect.innerHTML = months.map(m => `<option value="${m.key}" ${m.key===current?'selected':''}>${m.label}</option>`).join('');
  if (adminMonth) adminMonth.innerHTML = monthSelect.innerHTML;
  monthSelect.addEventListener('change', render);
  if (adminMonth) adminMonth.addEventListener('change', renderAdminAttendance);
}
function selectedMonth() { return monthSelect.value || currentMonthKey(); }
function selectedAdminMonth() { return adminMonth.value || currentMonthKey(); }

// Homework
function renderHomework() {
  const user = getCurrentUser();
  const monthKey = selectedMonth();
  const doneMap = user ? getHomeworkDone(user.id, monthKey) : {};
  const container = $('homeworkList');
  container.innerHTML = DEFAULT_HOMEWORK.map(hw => {
    const done = !!doneMap[hw.id];
    const statusClass = done ? 'status-done' : 'status-pending';
    const statusText = done ? 'تم التسليم' : 'مطلوب';
    const btnText = done ? 'تراجع عن التسليم' : 'تم الحل / تسليم';
    return `
      <div class="card hw-card">
        <div class="hw-top">
          <span class="hw-week">${hw.week}</span>
          <span class="status ${statusClass}">${statusText}</span>
        </div>
        <h3>${hw.title}</h3>
        <p>${hw.desc}</p>
        <div class="hw-meta"><span class="due">موعد التسليم: ${hw.due}</span></div>
        <button class="hw-toggle" data-hw="${hw.id}">${user ? btnText : 'سجّل الدخول للتسليم'}</button>
      </div>`;
  }).join('');

  container.querySelectorAll('.hw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const u = getCurrentUser();
      if (!u) { showModal(); return; }
      const hwId = btn.dataset.hw;
      const map = getHomeworkDone(u.id, monthKey);
      setHomeworkDone(u.id, monthKey, hwId, !map[hwId]);
      renderHomework();
    });
  });
}

// Payment
function renderPayment() {
  const user = getCurrentUser();
  const monthKey = selectedMonth();
  $('accMonth').textContent = monthLabel(monthKey);
  if (!user) {
    $('accName').textContent = '—';
    $('accPhone').textContent = '—';
    $('accGrade').textContent = '—';
    $('accPayStatus').textContent = 'سجّل الدخول أولاً';
    $('accPayStatus').className = 'status-bad';
    syncPrice();
    return;
  }
  $('accName').textContent = user.name;
  $('accPhone').textContent = user.phone;
  const grade = user.grade || 'غير محدد';
  $('accGrade').textContent = grade;
  syncPrice();
  const pay = getPayment(user.id, monthKey);
  const amount = pay.amount || GRADE_PRICES[grade] || 0;
  if (pay.paid) {
    $('accPayStatus').textContent = `مدفوع (${pay.method || '—'}) - ${amount} جنيه`;
    $('accPayStatus').className = 'status-good';
  } else if (pay.pending) {
    $('accPayStatus').textContent = `بانتظار تأكيد المدرسة (${pay.method || '—'}) - ${amount} جنيه`;
    $('accPayStatus').className = 'status-bad';
  } else {
    $('accPayStatus').textContent = `غير مدفوع — المطلوب ${amount} جنيه`;
    $('accPayStatus').className = 'status-bad';
  }
}

$('confirmPayBtn').addEventListener('click', () => {
  const user = getCurrentUser();
  if (!user) { setMsg('payMsg', 'سجّل الدخول أولاً لتأكيد الدفع لحسابك.'); showModal(); return; }
  if (isAdmin(user)) { setMsg('payMsg', 'حساب الأدمن للمتابعة فقط. استخدم لوحة الإدارة لتحديث دفع الطلاب.'); return; }
  const monthKey = selectedMonth();
  const method = (document.querySelector('input[name="payMethod"]:checked') || {}).value || 'غير محدد';
  const refDigits = $('payRef').value.trim();
  const company = ($('payCompany') ? $('payCompany').value : '');
  const ref = company + (refDigits ? (' - آخر 4 أرقام: ' + refDigits) : '');
  const grade = user.grade || '';
  if (!grade) { setMsg('payMsg', 'لم يتم تحديد الصف الدراسي. يرجى تسجيل الدخول بحساب به صف.'); return; }
  const amount = GRADE_PRICES[grade] || 0;
  setPayment(user.id, monthKey, { paid: false, pending: true, method, ref, amount, grade, date: new Date().toLocaleDateString('ar-EG') });
  setMsg('payMsg', `تم تسجيل الدفع (${amount} جنيه) لشهر ${monthLabel(monthKey)} على حسابك.`, true);
  renderPayment();
  renderHero();
  renderAdminStudents();
});

// Attendance
function renderAttendance() {
  const user = getCurrentUser();
  const monthKey = selectedMonth();
  const tbody = $('attendanceBody');
  if (!user) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#a8b3d6;padding:24px;">سجّل الدخول لعرض سجل حضورك.</td></tr>`;
    $('attPresent').textContent = '0';
    $('attAbsent').textContent = '0';
    $('attRemaining').textContent = '8';
    return;
  }
  const rows = ensureAttendance(user.id, monthKey);
  let present = 0, absent = 0, pending = 0;
  rows.forEach(r => { if (r.status==='present') present++; else if (r.status==='absent') absent++; else pending++; });
  $('attPresent').textContent = present;
  $('attAbsent').textContent = absent;
  $('attRemaining').textContent = pending;
  tbody.innerHTML = rows.map(r => {
    const badge = r.status === 'present'
      ? '<span class="att-badge att-present">حاضر</span>'
      : r.status === 'absent'
      ? '<span class="att-badge att-absent">غائب</span>'
      : '<span class="att-badge att-pending">لم يُسجَّل</span>';
    return `<tr><td>الحصة ${r.session}</td><td>${r.date}</td><td>${badge}</td><td>${r.note || '—'}</td></tr>`;
  }).join('');
}

// Admin
function renderAdminStudents() {
  if (!adminStudent) return;
  const students = state.users.filter(u => u.role !== 'admin');
  if (students.length === 0) {
    adminStudent.innerHTML = '<option value="">لا يوجد طلاب مسجلون بعد</option>';
  } else {
    const current = adminStudent.value;
    adminStudent.innerHTML = students.map(s => `<option value="${s.id}">${s.name} - ${s.grade || 'بدون صف'} (${s.phone})</option>`).join('');
    if (current && students.some(s => s.id === current)) adminStudent.value = current;
  }
  renderAdminAttendance();
}

function renderAdminAttendance() {
  if (!adminStudent) return;
  const studentId = adminStudent.value;
  const monthKey = selectedAdminMonth();
  const tbody = $('adminAttendanceBody');
  if (!studentId) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center;color:#a8b3d6;padding:24px;">أضف/سجّل طالبًا أولاً.</td></tr>`;
    return;
  }
  const rows = ensureAttendance(studentId, monthKey);
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>الحصة ${r.session}</td>
      <td>${r.date}</td>
      <td>
        <div class="att-actions">
          <button class="btn btn-sm btn-ok" data-att="present" data-session="${r.session}">حاضر</button>
          <button class="btn btn-sm btn-danger" data-att="absent" data-session="${r.session}">غائب</button>
          <span style="align-self:center;color:#a8b3d6;font-size:.82rem">الحالة: ${r.status === 'present' ? 'حاضر' : r.status === 'absent' ? 'غائب' : 'لم تُسجل'}</span>
        </div>
      </td>
    </tr>`).join('');

  tbody.querySelectorAll('[data-att]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sid = adminStudent.value;
      const mk = selectedAdminMonth();
      const session = Number(btn.dataset.session);
      const rows = ensureAttendance(sid, mk);
      const row = rows.find(x => x.session === session);
      if (row) { row.status = btn.dataset.att; saveState(); renderAdminAttendance(); renderAttendance(); renderHero(); }
    });
  });
}

if (adminStudent) adminStudent.addEventListener('change', renderAdminAttendance);
const _amp = $('adminMarkPaid'); if(_amp) _amp.addEventListener('click', () => {
  const sid = adminStudent.value; if (!sid) return;
  const s = state.users.find(u=>u.id===sid);
  const grade = s ? (s.grade || '') : '';
  const amount = GRADE_PRICES[grade] || 0;
  setPayment(sid, selectedAdminMonth(), { paid: true, method: 'تم التأكيد يدويًا', amount, grade, date: new Date().toLocaleDateString('ar-EG') });
  renderPayment(); renderHero(); alert('تم تعيين الاشتراك كمدفوع.');
});
const _amu = $('adminMarkUnpaid'); if(_amu) _amu.addEventListener('click', () => {
  const sid = adminStudent.value; if (!sid) return;
  setPayment(sid, selectedAdminMonth(), { paid: false, method: '', ref: '', amount: 0, date: '' });
  renderPayment(); renderHero(); alert('تم تعيين الاشتراك كغير مدفوع.');
});

// Hero / header
function renderHero() {
  const user = getCurrentUser();
  const monthKey = selectedMonth();
  const subEl = $('heroSubStatus');
  const progBar = $('heroProgressBar');
  const progText = $('heroProgressText');
  const heroPill = document.querySelector('.hero-card .pill.pill-ok');

  if (!user) {
    subEl.textContent = 'غير مفعل';
    subEl.className = 'pill pill-warn';
    progBar.style.width = '0%';
    progText.textContent = '0%';
    if (heroPill) heroPill.textContent = '0 / 8';
    return;
  }
  const pay = getPayment(user.id, monthKey);
  subEl.textContent = pay.paid ? 'مفعل' : 'غير مدفوع';
  subEl.className = 'pill ' + (pay.paid ? 'pill-ok' : 'pill-warn');

  const rows = ensureAttendance(user.id, monthKey);
  const present = rows.filter(r => r.status === 'present').length;
  const pct = Math.round((present / 8) * 100);
  progBar.style.width = pct + '%';
  progText.textContent = pct + '%';
  if (heroPill) heroPill.textContent = `${present} / 8`;
}

function renderHeader() {
  const user = getCurrentUser();
  if (user) {
    userBadge.textContent = user.name + (user.grade ? ` (${user.grade})` : '');
    userBadge.classList.remove('hidden');
    openAuthBtn.classList.add('hidden');
    logoutBtn.classList.remove('hidden');
  } else {
    userBadge.classList.add('hidden');
    openAuthBtn.classList.remove('hidden');
    logoutBtn.classList.add('hidden');
  }
}

function initNav() {
  const links = Array.from(document.querySelectorAll('.nav-link'));
  links.forEach(a => a.addEventListener('click', () => {
    links.forEach(l => l.classList.remove('active'));
    a.classList.add('active');
  }));
}

function render() {
  renderHeader();
  renderHomework();
  renderPayment();
  renderAttendance();
  renderAdminStudents();
  renderHero();
  syncPrice();
}

function init() {
  if (!state.users.some(u => u.role === 'admin')) {
    state.users.unshift({ id: 'admin', name: 'أ. هبة الأحمدي', phone: '01000000000', password: '123456', role: 'admin', grade: '' });
    saveState();
  }
  initMonths();
  initNav();
  syncPrice();
  render();
}

document.addEventListener('DOMContentLoaded', init);
