const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken } = require('./auth');

// إنشاء طلب جديد (دفع)
router.post('/', async (req, res) => {
  const { book_id, student_name, student_phone, student_email, amount, currency, payment_method, transaction_id } = req.body;

  if (!book_id || !student_name || !amount) {
    return res.status(400).json({ error: 'البيانات المطلوبة ناقصة' });
  }

  const result = await db.prepare(`
    INSERT INTO orders (book_id, student_name, student_phone, student_email, amount, currency, payment_method, transaction_id, payment_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed')
  `).run(book_id, student_name, student_phone || '', student_email || '', amount, currency || 'IQD', payment_method || 'نقداً', transaction_id || '');

  res.json({ id: result.lastInsertRowid, message: 'تم تسجيل الطلب بنجاح' });
});

// جلب جميع الطلبات (للمشرفين فقط)
router.get('/', authenticateToken, async (req, res) => {
  const orders = await db.prepare(`
    SELECT o.*, b.title AS book_title
    FROM orders o
    LEFT JOIN books b ON o.book_id = b.id
    ORDER BY o.created_at DESC
  `).all();
  res.json(orders);
});

// تحديث حالة الدفع
router.put('/:id/status', authenticateToken, async (req, res) => {
  const { payment_status } = req.body;
  await db.prepare('UPDATE orders SET payment_status = ? WHERE id = ?').run(payment_status, req.params.id);
  res.json({ message: 'تم تحديث حالة الدفع' });
});

// حذف طلب
router.delete('/:id', authenticateToken, async (req, res) => {
  await db.prepare('DELETE FROM orders WHERE id = ?').run(req.params.id);
  res.json({ message: 'تم حذف الطلب' });
});

module.exports = router;
