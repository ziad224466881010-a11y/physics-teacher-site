const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken } = require('./auth');

// إرسال رسالة تواصل
router.post('/', async (req, res) => {
  const { name, email, phone, message } = req.body;

  if (!name || !message) {
    return res.status(400).json({ error: 'الاسم والرسالة مطلوبان' });
  }

  await db.prepare(`
    INSERT INTO contact_messages (name, email, phone, message)
    VALUES (?, ?, ?, ?)
  `).run(name, email || '', phone || '', message);

  res.json({ message: 'تم إرسال رسالتك بنجاح، سنتواصل معك قريباً' });
});

// جلب جميع الرسائل (للمشرفين فقط)
router.get('/', authenticateToken, async (req, res) => {
  const messages = await db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC').all();
  res.json(messages);
});

// تعيين الرسالة كمقروءة
router.put('/:id/read', authenticateToken, async (req, res) => {
  await db.prepare('UPDATE contact_messages SET is_read = 1 WHERE id = ?').run(req.params.id);
  res.json({ message: 'تم تحديث حالة الرسالة' });
});

// حذف رسالة
router.delete('/:id', authenticateToken, async (req, res) => {
  await db.prepare('DELETE FROM contact_messages WHERE id = ?').run(req.params.id);
  res.json({ message: 'تم حذف الرسالة' });
});

module.exports = router;
