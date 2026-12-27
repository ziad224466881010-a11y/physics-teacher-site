const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const db = require('./db');

app.use('/api/auth', require('./routes/auth'));
app.use('/api/books', require('./routes/books'));
app.use('/api/lessons', require('./routes/lessons'));
app.use('/api/contact', require('./routes/contact'));
app.use('/api/config', require('./routes/config'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/public', require('./routes/public'));

app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use('/', express.static(path.join(__dirname, 'public')));

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const HOST = '0.0.0.0';

app.use(async (req, res, next) => { try { await db.ready; next(); } catch(e){ next(e); } });

if (require.main === module) {
  db.ready.then(() => {
    app.listen(PORT, HOST, () => {
      console.log('Physics Teacher Site running on http://' + HOST + ':' + PORT);
      console.log('Admin panel: http://' + HOST + ':' + PORT + '/admin/');
    });
  }).catch(err => {
    console.error('DB init failed:', err);
    process.exit(1);
  });
}

module.exports = app;