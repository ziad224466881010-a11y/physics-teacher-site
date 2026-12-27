const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken } = require('./auth');

// جلب جميع الدروس المنشورة (للزوار)
router.get('/', async (req, res) => {
  const lessons = await db.prepare('SELECT * FROM lessons WHERE is_published = 1 ORDER BY created_at DESC').all();
  res.json(lessons);
});

// جلب درس واحد
router.get('/:id', async (req, res) => {
  const lesson = await db.prepare('SELECT * FROM lessons WHERE id = ?').get(req.params.id);
  if (!lesson) return res.status(404).json({ error: 'الدرس غير موجود' });

  // زيادة عدد المشاهدات
  await db.prepare('UPDATE lessons SET views = views + 1 WHERE id = ?').run(req.params.id);

  res.json(lesson);
});

// إضافة درس جديد (للمشرفين فقط)
router.post('/', authenticateToken, async (req, res) => {
  const { title, description, content, video_url, category, level, is_published } = req.body;
  if (!title) return res.status(400).json({ error: 'العنوان مطلوب' });

  const result = await db.prepare(`
    INSERT INTO lessons (title, description, content, video_url, category, level, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(title, description || '', content || '', video_url || '', category || 'عام', level || 'ثانوي', is_published ? 1 : 0);

  res.json({ id: result.lastInsertRowid, message: 'تم إضافة الدرس بنجاح' });
});

// تحديث درس
router.put('/:id', authenticateToken, async (req, res) => {
  const { title, description, content, video_url, category, level, is_published } = req.body;
  await db.prepare(`
    UPDATE lessons SET title = ?, description = ?, content = ?, video_url = ?, category = ?, level = ?, is_published = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(title, description || '', content || '', video_url || '', category || 'عام', level || 'ثانوي', is_published ? 1 : 0, req.params.id);

  res.json({ message: 'تم تحديث الدرس بنجاح' });
});

// حذف درس
router.delete('/:id', authenticateToken, async (req, res) => {
  await db.prepare('DELETE FROM lessons WHERE id = ?').run(req.params.id);
  res.json({ message: 'تم حذف الدرس بنجاح' });
});

// جلب جميع الدروس بما في ذلك غير المنشورة (للمشرفين)
router.get('/admin/all', authenticateToken, async (req, res) => {
  const lessons = await db.prepare('SELECT * FROM lessons ORDER BY created_at DESC').all();
  res.json(lessons);
});

module.exports = router;
