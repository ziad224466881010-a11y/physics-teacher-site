const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken } = require('./auth');

// جلب إعدادات الموقع (للجميع)
router.get('/', async (req, res) => {
  const config = await db.prepare('SELECT * FROM config WHERE id = 1').get();
  res.json(config || {});
});

// تحديث إعدادات الموقع (للمشرفين فقط)
router.put('/', authenticateToken, async (req, res) => {
  const {
    school_name, school_teacher, email, whatsapp,
    instagram, tiktok, paypal_email,
    stripe_public_key, stripe_secret_key,
    zain_cash_number, bank_account
  } = req.body;

  await db.prepare(`
    UPDATE config SET
      school_name = ?, school_teacher = ?, email = ?, whatsapp = ?,
      instagram = ?, tiktok = ?, paypal_email = ?,
      stripe_public_key = ?, stripe_secret_key = ?,
      zain_cash_number = ?, bank_account = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = 1
  `).run(
    school_name, school_teacher, email, whatsapp,
    instagram, tiktok, paypal_email,
    stripe_public_key, stripe_secret_key,
    zain_cash_number, bank_account
  );

  res.json({ message: 'تم تحديث الإعدادات بنجاح' });
});

module.exports = router;
