const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db');
const { authenticateToken } = require('./auth');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    cb(null, 'hw_' + Date.now() + '_' + Math.random().toString(36).slice(2,8) + ext);
  }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

function monthKeyNow() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

async function getSetting(key) {
  const row = await db.prepare('SELECT value FROM settings WHERE key=?').get(key);
  return row ? row.value : null;
}
async function setSetting(key, value) {
  await db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
}

const GRADE_PRICES = {
  'تانية ثانوي عام': 350,
  'تانية ثانوي بكالوريا': 500,
  'تالتة ثانوي عام': 500
};
async function priceForGrade(grade) {
  return GRADE_PRICES[String(grade || '').trim()] || Number((await getSetting('monthly_price')) || 0);
}

// Students list with summary
router.get('/students', authenticateToken, async (req, res) => {
  const monthKey = String(req.query.month || monthKeyNow());
  const grade = req.query.grade ? String(req.query.grade) : null;
  const students = grade
    ? await db.prepare('SELECT id, name, phone, grade, created_at FROM students WHERE grade = ? ORDER BY created_at DESC').all(grade)
    : await db.prepare('SELECT id, name, phone, grade, created_at FROM students ORDER BY created_at DESC').all();
  const result = [];
  for (const s of students) {
    const pay = await db.prepare('SELECT status, method, amount, note, paid_at FROM student_payments WHERE student_id=? AND month_key=?').get(s.id, monthKey) || { status: 'unpaid', method: null, amount: 0, note: null, paid_at: null };
    const att = await db.prepare("SELECT COUNT(*) as present FROM attendance_records WHERE student_id=? AND month_key=? AND status='present'").get(s.id, monthKey);
    result.push({ ...s, monthlyPrice: await priceForGrade(s.grade), payment: pay, presentCount: att.present || 0 });
  }
  res.json({ ok: true, monthKey, students: result });
});

// Homework
router.get('/homework', authenticateToken, async (req, res) => {
  const monthKey = req.query.month ? String(req.query.month) : null;
  const rows = monthKey
    ? await db.prepare("SELECT h.*, (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id=h.id) as submissions_count FROM homework h WHERE h.month_key=? OR h.month_key IS NULL OR h.month_key='' ORDER BY h.created_at DESC").all(monthKey)
    : await db.prepare("SELECT h.*, (SELECT COUNT(*) FROM homework_submissions hs WHERE hs.homework_id=h.id) as submissions_count FROM homework h ORDER BY h.created_at DESC").all();
  res.json({ ok: true, homework: rows });
});

router.post('/homework', authenticateToken, upload.single('image'), async (req, res) => {
  const { title, description, from_lesson, to_lesson, month_key, due_date, due_at, grade } = req.body || {};
  if (!title) return res.status(400).json({ error: 'عنوان الواجب مطلوب' });
  const image_path = req.file ? '/uploads/' + req.file.filename : (req.body.image_path || null);
  const info = await db.prepare(`INSERT INTO homework (title, description, from_lesson, to_lesson, image_path, month_key, due_date, grade, due_at)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(String(title), description||'', from_lesson||'', to_lesson||'', image_path, month_key||monthKeyNow(), due_date||'', grade||'', due_at||'');
  res.json({ ok: true, id: info.lastInsertRowid });
});

router.delete('/homework/:id', authenticateToken, async (req, res) => {
  await db.prepare('DELETE FROM homework WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// Payments
router.get('/payments', authenticateToken, async (req, res) => {
  const monthKey = String(req.query.month || monthKeyNow());
  const rows = await db.prepare(`
    SELECT s.id as student_id, s.name, s.phone, p.status, p.method, p.amount, p.note, p.paid_at
    FROM students s
    LEFT JOIN student_payments p ON p.student_id = s.id AND p.month_key = ?
    ORDER BY s.name ASC
  `).all(monthKey);
  res.json({ ok: true, monthKey, rows });
});

router.post('/payments/mark', authenticateToken, async (req, res) => {
  const { studentId, monthKey, status, method, amount, note } = req.body || {};
  if (!studentId || !monthKey) return res.status(400).json({ error: 'بيانات ناقصة' });
  const student = await db.prepare('SELECT grade FROM students WHERE id=?').get(Number(studentId));
  const st = status === 'paid' ? 'paid' : 'unpaid';
  const paidAt = st === 'paid' ? new Date().toISOString() : null;
  const finalAmount = Number(amount) || await priceForGrade(student && student.grade);
  await db.prepare(`
    INSERT INTO student_payments (student_id, month_key, amount, method, status, note, paid_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, month_key) DO UPDATE SET
      amount=excluded.amount, method=excluded.method, status=excluded.status, note=excluded.note, paid_at=excluded.paid_at
  `).run(Number(studentId), String(monthKey), finalAmount, method || '', st, note || '', paidAt);
  res.json({ ok: true, amount: finalAmount });
});

// Settings
router.get('/settings', authenticateToken, async (req, res) => {
  const rows = await db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  rows.forEach(r => obj[r.key] = r.value);
  res.json({ ok: true, settings: obj });
});

router.post('/settings', authenticateToken, async (req, res) => {
  const allowed = ['school_name','wallet_number','wallet_type','monthly_price','payment_methods'];
  const body = req.body || {};
  for (const k of allowed) {
    if (body[k] !== undefined) {
      const val = k === 'payment_methods' ? JSON.stringify(body[k]) : body[k];
      await setSetting(k, val);
    }
  }
  res.json({ ok: true });
});

// Overview
router.get('/overview', authenticateToken, async (req, res) => {
  const monthKey = String(req.query.month || monthKeyNow());
  const studentsCount = await db.prepare('SELECT COUNT(*) as c FROM students').get().c;
  const paidCount = await db.prepare("SELECT COUNT(*) as c FROM student_payments WHERE month_key=? AND status='paid'").get(monthKey).c;
  const pendingCount = await db.prepare("SELECT COUNT(*) as c FROM student_payments WHERE month_key=? AND status='pending'").get(monthKey).c;
  const hwCount = await db.prepare("SELECT COUNT(*) as c FROM homework WHERE month_key=? OR month_key IS NULL OR month_key=''").get(monthKey).c;
  const attendanceToday = await db.prepare("SELECT COUNT(*) as c FROM attendance_records WHERE month_key=? AND status='present'").get(monthKey).c;
  res.json({ ok: true, monthKey, stats: { studentsCount, paidCount, pendingCount, unpaidCount: Math.max(0, studentsCount - paidCount - pendingCount), hwCount, attendanceMarks: attendanceToday } });
});

module.exports = router;
