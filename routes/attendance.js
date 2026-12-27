const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db');

const SECRET = process.env.JWT_SECRET || 'physics-teacher-secret-key-change-me';

function monthKeyNow() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function makeToken(monthKey, sessionNumber, windowIndex) {
  return crypto
    .createHmac('sha256', SECRET)
    .update(`${monthKey}|${sessionNumber}|${windowIndex}`)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
}

function currentWindow() {
  return Math.floor(Date.now() / 5000); // changes every 5 seconds
}

// --- Student auth (simple) ---
router.post('/student/register', async (req, res) => {
  const { name, phone, password, grade } = req.body || {};
  if (!name || !phone || !password) return res.status(400).json({ error: 'الاسم ورقم الهاتف وكلمة المرور مطلوبة' });
  const nameParts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (nameParts.length < 4) return res.status(400).json({ error: 'اكتب الاسم رباعي بالكامل (4 أسماء)' });
  const allowedGrades = ['تانية ثانوي عام', 'تانية ثانوي بكالوريا', 'تالتة ثانوي عام'];
  const g = allowedGrades.includes(String(grade || '').trim()) ? String(grade).trim() : '';
  if (!g) return res.status(400).json({ error: 'اختر الصف الدراسي' });
  try {
    const hash = bcrypt.hashSync(String(password), 10);
    const cleanName = nameParts.join(' ');
    const result = await db.prepare('INSERT INTO students (name, phone, password, grade) VALUES (?, ?, ?, ?)').run(cleanName, String(phone).trim(), hash, g);
    res.json({ ok: true, student: { id: result.lastInsertRowid, name: cleanName, phone: String(phone).trim(), grade: g } });
  } catch (e) {
    res.status(400).json({ error: 'رقم الهاتف مسجل بالفعل' });
  }
});

router.post('/student/login', async (req, res) => {
  const { phone, password } = req.body || {};
  const student = await db.prepare('SELECT * FROM students WHERE phone = ?').get(String(phone || '').trim());
  if (!student) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  const ok = bcrypt.compareSync(String(password || ''), student.password);
  if (!ok) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  res.json({ ok: true, student: { id: student.id, name: student.name, phone: student.phone, grade: student.grade || '' } });
});

// --- Teacher: get current QR payload (changes every 5 seconds) ---
router.get('/qr', async (req, res) => {
  const monthKey = String(req.query.month || monthKeyNow());
  const sessionNumber = Math.max(1, Math.min(8, Number(req.query.session || 1)));
  const win = currentWindow();
  const token = makeToken(monthKey, sessionNumber, win);
  const expiresInMs = 5000 - (Date.now() % 5000);
  const payload = JSON.stringify({ t: token, m: monthKey, s: sessionNumber });
  res.json({ ok: true, token, monthKey, sessionNumber, payload, expiresInMs, serverTime: Date.now() });
});

// --- Student: check-in by scanning QR ---
router.post('/checkin', async (req, res) => {
  const { phone, password, token, monthKey, sessionNumber } = req.body || {};
  if (!phone || !password || !token || !monthKey || !sessionNumber) {
    return res.status(400).json({ error: 'بيانات غير مكتملة' });
  }
  const student = await db.prepare('SELECT * FROM students WHERE phone = ?').get(String(phone).trim());
  if (!student) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  const ok = bcrypt.compareSync(String(password), student.password);
  if (!ok) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });

  const sNum = Math.max(1, Math.min(8, Number(sessionNumber)));
  const win = currentWindow();
  // accept current and previous window for small network delay
  const validTokens = [makeToken(monthKey, sNum, win), makeToken(monthKey, sNum, win - 1)];
  if (!validTokens.includes(String(token).toUpperCase())) {
    return res.status(400).json({ error: 'رمز QR غير صالح أو انتهت صلاحيته. امسح الكود الحالي.' });
  }

  try {
    await db.prepare(`
      INSERT INTO attendance_records (student_id, month_key, session_number, status)
      VALUES (?, ?, ?, 'present')
      ON CONFLICT(student_id, month_key, session_number) DO UPDATE SET status='present', checked_in_at=CURRENT_TIMESTAMP
    `).run(student.id, String(monthKey), sNum);
    res.json({ ok: true, message: `تم تسجيل حضور ${student.name} (الحصة ${sNum}) بنجاح`, student: { id: student.id, name: student.name } });
  } catch (e) {
    res.status(500).json({ error: 'حدث خطأ أثناء تسجيل الحضور' });
  }
});

// --- Teacher/admin: list attendance records ---
router.get('/records', async (req, res) => {
  const monthKey = String(req.query.month || monthKeyNow());
  const rows = await db.prepare(`
    SELECT s.id as student_id, s.name, s.phone, a.session_number, a.status, a.checked_in_at
    FROM students s
    LEFT JOIN attendance_records a ON a.student_id = s.id AND a.month_key = ?
    ORDER BY s.name ASC, a.session_number ASC
  `).all(monthKey);
  res.json({ ok: true, monthKey, rows });
});

// --- Teacher/admin: manual mark ---
router.post('/mark', async (req, res) => {
  const { studentId, monthKey, sessionNumber, status } = req.body || {};
  if (!studentId || !monthKey || !sessionNumber) return res.status(400).json({ error: 'بيانات ناقصة' });
  const st = status === 'absent' ? 'absent' : 'present';
  await db.prepare(`
    INSERT INTO attendance_records (student_id, month_key, session_number, status)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(student_id, month_key, session_number) DO UPDATE SET status=excluded.status, checked_in_at=CURRENT_TIMESTAMP
  `).run(Number(studentId), String(monthKey), Number(sessionNumber), st);
  res.json({ ok: true });
});

// --- Payment request (student) ---
const GRADE_PRICES = {
  'تانية ثانوي عام': 350,
  'تانية ثانوي بكالوريا': 500,
  'تالتة ثانوي عام': 500
};
function priceForGrade(grade){ return GRADE_PRICES[String(grade||'').trim()] || 0; }

router.post('/payment-request', async (req, res) => {
  const { phone, password, monthKey, method, company, last4 } = req.body || {};
  const student = await authStudent(phone, password);
  if (!student) return res.status(401).json({ error: 'سجل الدخول أولاً' });
  const mk = String(monthKey || monthKeyNow());
  const amount = priceForGrade(student.grade);
  const digits = String(last4 || '').trim();
  if (!/^\d{4}$/.test(digits)) return res.status(400).json({ error: 'اكتب آخر 4 أرقام صحيحة من رقم الهاتف الذي تم الدفع منه' });
  const ref = `${String(company||'').trim()} - آخر 4 أرقام: ${digits}`;
  await db.prepare(`
    INSERT INTO student_payments (student_id, month_key, amount, method, status, note, paid_at)
    VALUES (?, ?, ?, ?, 'pending', ?, NULL)
    ON CONFLICT(student_id, month_key) DO UPDATE SET
      amount=excluded.amount, method=excluded.method, status='pending', note=excluded.note, paid_at=NULL
  `).run(student.id, mk, amount, String(method||'اتصالات كاش'), ref);
  res.json({ ok: true, message: `تم إرسال طلب الدفع (${amount} جنيه) وهو بانتظار تأكيد المدرسة.`, amount, ref });
});

router.get('/payment-status', async (req, res) => {
  const phone = String(req.query.phone || '');
  const password = String(req.query.password || '');
  const monthKey = String(req.query.month || monthKeyNow());
  const student = await authStudent(phone, password);
  if (!student) return res.status(401).json({ error: 'سجل الدخول أولاً' });
  const pay = await db.prepare('SELECT status, method, amount, note, paid_at FROM student_payments WHERE student_id=? AND month_key=?').get(student.id, monthKey)
    || { status:'unpaid', method:null, amount:priceForGrade(student.grade), note:null, paid_at:null };
  res.json({ ok:true, monthKey, payment: pay, grade: student.grade, amount: priceForGrade(student.grade) });
});

// --- Homework for student + submit ---
async function authStudent(phone, password) {
  const student = await db.prepare('SELECT * FROM students WHERE phone = ?').get(String(phone || '').trim());
  if (!student) return null;
  const ok = bcrypt.compareSync(String(password || ''), student.password);
  if (!ok) return null;
  return student;
}

router.post('/homework/list', async (req, res) => {
  const { phone, password } = req.body || {};
  const student = await authStudent(phone, password);
  if (!student) return res.status(401).json({ error: 'سجل الدخول أولاً' });
  const monthKey = String(req.body.monthKey || monthKeyNow());
  const grade = student.grade || '';
  const rows = grade
    ? await db.prepare(`SELECT h.*, (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id=h.id) as submissions_count,
        EXISTS(SELECT 1 FROM homework_submissions hs2 WHERE hs2.homework_id=h.id AND hs2.student_id=?) as submitted
        FROM homework h WHERE (h.month_key=? OR h.month_key IS NULL OR h.month_key='') AND (h.grade=? OR h.grade IS NULL OR h.grade='') ORDER BY h.created_at DESC`).all(student.id, monthKey, grade)
    : await db.prepare(`SELECT h.*, (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id=h.id) as submissions_count,
        EXISTS(SELECT 1 FROM homework_submissions hs2 WHERE hs2.homework_id=h.id AND hs2.student_id=?) as submitted
        FROM homework h WHERE (h.month_key=? OR h.month_key IS NULL OR h.month_key='') ORDER BY h.created_at DESC`).all(student.id, monthKey);
  const now = Date.now();
  const mapped = rows.map(h => {
    const dueAtMs = h.due_at ? Date.parse(h.due_at) : null;
    const closed = dueAtMs ? now > dueAtMs : false;
    return { ...h, submitted: !!h.submitted, closed, due_at_ms: dueAtMs };
  });
  res.json({ ok: true, homework: mapped, student: { id: student.id, name: student.name, grade: student.grade } });
});

router.post('/homework/submit', async (req, res) => {
  const { phone, password, homeworkId } = req.body || {};
  const student = await authStudent(phone, password);
  if (!student) return res.status(401).json({ error: 'سجل الدخول أولاً' });
  const hw = await db.prepare('SELECT * FROM homework WHERE id=?').get(Number(homeworkId));
  if (!hw) return res.status(404).json({ error: 'الواجب غير موجود' });
  if (hw.grade && student.grade && hw.grade !== student.grade) return res.status(403).json({ error: 'هذا الواجب ليس لصفك' });
  if (hw.due_at) {
    const dueAtMs = Date.parse(hw.due_at);
    if (dueAtMs && Date.now() > dueAtMs) return res.status(400).json({ error: 'انتهى موعد تسليم هذا الواجب' });
  }
  await db.prepare(`INSERT INTO homework_submissions (homework_id, student_id) VALUES (?, ?)
    ON CONFLICT(homework_id, student_id) DO UPDATE SET submitted_at=CURRENT_TIMESTAMP`).run(hw.id, student.id);
  res.json({ ok: true, message: 'تم تسجيل تسليم الواجب' });
});

module.exports = router;
