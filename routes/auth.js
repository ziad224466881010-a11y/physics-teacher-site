const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const db = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'physics-teacher-secret-key-change-me';

// وسطware للتحقق من التوكن
function authenticateToken(req, res, next) {
  const token = req.cookies.token || (req.headers.authorization && req.headers.authorization.split(' ')[1]);
  if (!token) return res.status(401).json({ error: 'غير مصرح بالدخول' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'توكن غير صالح' });
    req.user = user;
    next();
  });
}

// تسجيل الدخول
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await db.prepare('SELECT * FROM users WHERE username = ?').get(username);

  if (!user) return res.status(401).json({ error: 'اسم المستخدم غير صحيح' });

  const valid = require('bcryptjs').compareSync(password, user.password);
  if (!valid) return res.status(401).json({ error: 'كلمة المرور غير صحيحة' });

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  res.cookie('token', token, { httpOnly: true, maxAge: 24 * 60 * 60 * 1000 });
  res.json({ message: 'تم تسجيل الدخول بنجاح', user: { id: user.id, username: user.username, role: user.role } });
});

// تسجيل خروج
router.post('/logout', async (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'تم تسجيل الخروج' });
});

// التحقق من حالة المصادقة
router.get('/me', authenticateToken, async (req, res) => {
  res.json({ user: req.user });
});

// تسجيل مستخدم جديد (للمدرسين فقط)
router.post('/register', authenticateToken, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'غير مصرح بإنشاء حسابات' });
  }

  const { username, password, role } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'الرجاء إدخال اسم المستخدم وكلمة المرور' });
  }

  try {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync(password, 10);
    await db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)')
      .run(username, hash, role || 'teacher');
    res.json({ message: 'تم إنشاء الحساب بنجاح' });
  } catch (err) {
    res.status(400).json({ error: 'اسم المستخدم مستخدم بالفعل' });
  }
});

module.exports = router;
module.exports.authenticateToken = authenticateToken;
