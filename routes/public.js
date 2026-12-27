const express = require('express');
const router = express.Router();
const db = require('../db');

function monthKeyNow() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

router.get('/settings', async (req, res) => {
  const rows = await db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  rows.forEach(r => {
    if (r.key === 'payment_methods') {
      try { obj[r.key] = JSON.parse(r.value); } catch { obj[r.key] = []; }
    } else obj[r.key] = r.value;
  });
  res.json({ ok: true, settings: obj });
});

router.get('/homework', async (req, res) => {
  const monthKey = String(req.query.month || monthKeyNow());
  const grade = req.query.grade ? String(req.query.grade) : null;
  const rows = grade
    ? await db.prepare(`SELECT * FROM homework WHERE (month_key=? OR month_key IS NULL OR month_key='') AND (grade=? OR grade IS NULL OR grade='') ORDER BY created_at DESC`).all(monthKey, grade)
    : await db.prepare("SELECT * FROM homework WHERE month_key=? OR month_key IS NULL OR month_key='' ORDER BY created_at DESC").all(monthKey);
  res.json({ ok: true, monthKey, homework: rows });
});

module.exports = router;
