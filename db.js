const path = require('path');
const bcrypt = require('bcryptjs');

let Database;
try { Database = require('libsql'); } catch (e) { Database = require('better-sqlite3'); }

const dbUrl = process.env.LIBSQL_URL || process.env.TURSO_DATABASE_URL;
const dbAuth = process.env.LIBSQL_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN;
const db = (dbUrl && dbAuth)
  ? new Database(dbUrl, { authToken: dbAuth })
  : new Database(path.join(__dirname, 'school.db'));

try { db.pragma('journal_mode = WAL'); } catch (e) {}
try { db.pragma('foreign_keys = ON'); } catch (e) {}

// إنشاء الجداول
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'teacher',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS config (
    id INTEGER PRIMARY KEY DEFAULT 1,
    school_name TEXT DEFAULT 'مدرسة فزياء',
    school_teacher TEXT DEFAULT 'أ. فاطمة',
    email TEXT DEFAULT 'teacher@example.com',
    whatsapp TEXT DEFAULT '+9647xxxxxxxx',
    instagram TEXT DEFAULT '',
    tiktok TEXT DEFAULT '',
    paypal_email TEXT DEFAULT '',
    stripe_public_key TEXT DEFAULT '',
    stripe_secret_key TEXT DEFAULT '',
    zain_cash_number TEXT DEFAULT '',
    bank_account TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    content TEXT,
    video_url TEXT,
    category TEXT DEFAULT 'عام',
    level TEXT DEFAULT 'ثانوي',
    views INTEGER DEFAULT 0,
    is_published INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT,
    description TEXT,
    file_path TEXT,
    cover_image TEXT,
    price REAL DEFAULT 0,
    currency TEXT DEFAULT 'IQD',
    is_published INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER,
    student_name TEXT NOT NULL,
    student_phone TEXT,
    student_email TEXT,
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'IQD',
    payment_method TEXT,
    payment_status TEXT DEFAULT 'pending',
    transaction_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (book_id) REFERENCES books(id)
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    message TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// إضافة مدير افتراضي إذا لم يكن موجوداً
// إنشاء أدمن افتراضي فقط إذا لم يوجد أي أدمن
const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
if (!existingAdmin) {
  const adminUser = process.env.ADMIN_USER || 'admin';
  const adminPass = process.env.ADMIN_PASS || 'admin123';
  const hash = bcrypt.hashSync(adminPass, 10);
  db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)')
    .run(adminUser, hash, 'admin');
}

// إضافة إعدادات افتراضية للمدرسة
const existingConfig = db.prepare('SELECT id FROM config WHERE id = 1').get();
if (!existingConfig) {
  db.prepare(`
    INSERT INTO config (school_name, school_teacher, email, whatsapp, instagram, tiktok, paypal_email, stripe_public_key, stripe_secret_key, zain_cash_number, bank_account)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'مدرسة هبة الاحمدي',
    'هبة الاحمدي',
    'teacher@example.com',
    '01200528292',
    '',
    '',
    '',
    '',
    '',
    '01200528292',
    ''
  );
}

// دروس افتراضية
const existingLessons = db.prepare('SELECT id FROM lessons LIMIT 1').get();
if (!existingLessons) {
  const insertLesson = db.prepare(`
    INSERT INTO lessons (title, description, content, video_url, category, level, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertLesson.run(
    'مقدمة في الفيزياء',
    'تعريف بالفيزياء وأهميتها في حياتنا اليومية',
    'الفيزياء هي العلم الذي يدرس المادة والطاقة والتفاعلات بينهما.',
    '',
    'عام',
    'ثانوي',
    1
  );
  insertLesson.run(
    'قوانين نيوتن للحركة',
    'دراسة القوانين الثلاثة للحركة وتطبيقاتها',
    'القانون الأول: جسم ساكن يظل ساكناً ما لم يؤثر فيه قوة خارجية.',
    '',
    'ميكانيكا',
    'ثانوي',
    1
  );
  insertLesson.run(
    'الكهرباء الساكنة',
    'دراسة الشحنات الكهربائية والقوى بينها',
    'قانون 쿨وم يصف القوة بين شحنتين كهربائيتين.',
    '',
    'كهرباء',
    'ثانوي',
    1
  );
}

// كتب افتراضية
const existingBooks = db.prepare('SELECT id FROM books LIMIT 1').get();
if (!existingBooks) {
  const insertBook = db.prepare(`
    INSERT INTO books (title, author, description, file_path, cover_image, price, currency, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertBook.run(
    'كتاب الفيزياء للصف الثاني ثانوي',
    'أ. فاطمة',
    'كتاب شامل لمادة الفيزياء للصف الثاني ثانوي يحتوي على جميع الدروس والتطبيقات.',
    '',
    '',
    15000,
    'IQD',
    1
  );
  insertBook.run(
    'ملخص قوانين الفيزياء',
    'أ. فاطمة',
    'ملخص مختصر لأهم قوانين الفيزياء مع أمثلة محلولة.',
    '',
    '',
    10000,
    'IQD',
    1
  );
}

// Attendance / students tables (for QR check-in)
db.exec(`
  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS attendance_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    month_key TEXT NOT NULL,
    session_number INTEGER NOT NULL,
    status TEXT DEFAULT 'present',
    checked_in_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(student_id, month_key, session_number),
    FOREIGN KEY (student_id) REFERENCES students(id)
  );

  CREATE TABLE IF NOT EXISTS homework (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    from_lesson TEXT,
    to_lesson TEXT,
    image_path TEXT,
    month_key TEXT,
    due_date TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS student_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    month_key TEXT NOT NULL,
    amount REAL DEFAULT 0,
    method TEXT,
    status TEXT DEFAULT 'unpaid',
    note TEXT,
    paid_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(student_id, month_key),
    FOREIGN KEY (student_id) REFERENCES students(id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`);

// default settings
// safe migrations
try { db.prepare("ALTER TABLE students ADD COLUMN grade TEXT").run(); } catch (e) {}
try { db.prepare("ALTER TABLE homework ADD COLUMN grade TEXT").run(); } catch (e) {}
try { db.prepare("ALTER TABLE homework ADD COLUMN due_at TEXT").run(); } catch (e) {}

db.exec(`
  CREATE TABLE IF NOT EXISTS homework_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    homework_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(homework_id, student_id),
    FOREIGN KEY (homework_id) REFERENCES homework(id),
    FOREIGN KEY (student_id) REFERENCES students(id)
  );
`);

const defaultSettings = {
  school_name: 'أ. هبة الأحمدي - فيزياء',
  wallet_number: '01200528292',
  wallet_type: 'اتصالات كاش (محفظة)',
  monthly_price: '200',
  payment_methods: JSON.stringify(['اتصالات كاش (محفظة)', 'نقدًا'])
};
const insSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
Object.entries(defaultSettings).forEach(([k,v]) => insSetting.run(k, v));

module.exports = db;
