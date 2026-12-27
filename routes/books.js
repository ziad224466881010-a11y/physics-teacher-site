const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const db = require('../db');
const { authenticateToken } = require('./auth');

// إعداد رفع الملفات
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage });

// جلب جميع الكتب المنشورة
router.get('/', async (req, res) => {
  const books = await db.prepare('SELECT * FROM books WHERE is_published = 1 ORDER BY created_at DESC').all();
  res.json(books);
});

// جلب كتاب واحد
router.get('/:id', async (req, res) => {
  const book = await db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!book) return res.status(404).json({ error: 'الكتاب غير موجود' });
  res.json(book);
});

// إضافة كتاب جديد (للمشرفين فقط)
router.post('/', authenticateToken, upload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'cover', maxCount: 1 }
]), async (req, res) => {
  const { title, author, description, price, currency, is_published } = req.body;

  if (!title) return res.status(400).json({ error: 'العنوان مطلوب' });

  const file = req.files && req.files.file ? req.files.file[0] : null;
  const cover = req.files && req.files.cover ? req.files.cover[0] : null;

  const result = await db.prepare(`
    INSERT INTO books (title, author, description, file_path, cover_image, price, currency, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    title,
    author || '',
    description || '',
    file ? 'uploads/' + file.filename : '',
    cover ? 'uploads/' + cover.filename : '',
    parseFloat(price) || 0,
    currency || 'IQD',
    is_published ? 1 : 0
  );

  res.json({ id: result.lastInsertRowid, message: 'تم إضافة الكتاب بنجاح' });
});

// تحديث كتاب
router.put('/:id', authenticateToken, upload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'cover', maxCount: 1 }
]), async (req, res) => {
  const { title, author, description, price, currency, is_published } = req.body;

  const book = await db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!book) return res.status(404).json({ error: 'الكتاب غير موجود' });

  let filePath = book.file_path;
  let coverImage = book.cover_image;

  const file = req.files && req.files.file ? req.files.file[0] : null;
  const cover = req.files && req.files.cover ? req.files.cover[0] : null;
  if (file) filePath = 'uploads/' + file.filename;
  if (cover) coverImage = 'uploads/' + cover.filename;

  await db.prepare(`
    UPDATE books SET title = ?, author = ?, description = ?, file_path = ?, cover_image = ?, price = ?, currency = ?, is_published = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(title, author || '', description || '', filePath, coverImage, parseFloat(price) || 0, currency || 'IQD', is_published ? 1 : 0, req.params.id);

  res.json({ message: 'تم تحديث الكتاب بنجاح' });
});

// حذف كتاب
router.delete('/:id', authenticateToken, async (req, res) => {
  await db.prepare('DELETE FROM books WHERE id = ?').run(req.params.id);
  res.json({ message: 'تم حذف الكتاب بنجاح' });
});

// جلب جميع الكتب including unpublished (للمشرفين)
router.get('/admin/all', authenticateToken, async (req, res) => {
  const books = await db.prepare('SELECT * FROM books ORDER BY created_at DESC').all();
  res.json(books);
});

module.exports = router;
