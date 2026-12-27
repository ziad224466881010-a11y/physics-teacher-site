const path = require('path');
const bcrypt = require('bcryptjs');

const dbUrl = process.env.LIBSQL_URL || process.env.TURSO_DATABASE_URL || 'libsql://physics-school-ziad2233.aws-ap-northeast-1.turso.io';
const dbAuth = process.env.LIBSQL_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN || 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTgzMzU4MzUsImlkIjoiMDFhMmI1MmEtMWEwMS03Yzc5LWE0ZGMtZDZjYjZjMjhhNDU0Iiwia2lkIjoiMEhZRHl4M281bmNGUkpZbW1TTUFDMTRrSlk5Wk9Wd0Z1QmpqdFUybGNFdyIsInJpZCI6IjBhOGVmMzRiLTYyZGYtNGQzZC1hMjg3LWE5NGE5YzgxNTZhOSJ9.WJdK3eRUXMVi5DjXZhgDQ9svgWGs8vM6ec-l7IRYa-rj3zCLVNABiiULX1cjaeUVvOYbP2P9qR0XgQMeFZxXDg';
let mode = 'local';
let raw;

function wrapSqlite(db){
  return {
    exec: async (sql) => db.exec(sql),
    prepare: (sql) => {
      const st = db.prepare(sql);
      return {
        get: async (...args) => st.get(...args),
        all: async (...args) => st.all(...args),
        run: async (...args) => st.run(...args),
      };
    },
  };
}

function wrapLibsql(client){
  return {
    exec: async (sql) => { await client.executeMultiple(sql); },
    prepare: (sql) => ({
      get: async (...args) => {
        const r = await client.execute({ sql, args });
        return r.rows[0];
      },
      all: async (...args) => {
        const r = await client.execute({ sql, args });
        return r.rows;
      },
      run: async (...args) => {
        const r = await client.execute({ sql, args });
        return { changes: Number(r.rowsAffected || 0), lastInsertRowid: r.lastInsertRowid };
      },
    }),
  };
}

let db;
if (dbUrl && dbAuth) {
  const { createClient } = require('@libsql/client');
  raw = createClient({ url: dbUrl, authToken: dbAuth });
  db = wrapLibsql(raw);
  mode = 'libsql';
} else {
  let Database;
  try { Database = require('libsql'); } catch (e) { Database = require('better-sqlite3'); }
  raw = new Database(path.join(__dirname, 'school.db'));
  try { raw.pragma('journal_mode = WAL'); } catch (e) {}
  try { raw.pragma('foreign_keys = ON'); } catch (e) {}
  db = wrapSqlite(raw);
}

async function init(){
  await db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'teacher',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS config (
    id INTEGER PRIMARY KEY DEFAULT 1,
    school_name TEXT DEFAULT '�.������ �?���S����',
    school_teacher TEXT DEFAULT '��. �?�����.��',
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
    category TEXT DEFAULT '�����.',
    level TEXT DEFAULT '�������^�S',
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

  const existingAdmin = await db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (!existingAdmin) {
    const adminUser = process.env.ADMIN_USER || 'admin';
    const adminPass = process.env.ADMIN_PASS || 'admin123';
    const hash = bcrypt.hashSync(adminPass, 10);
    await db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)').run(adminUser, hash, 'admin');
  }

  const existingConfig = await db.prepare('SELECT id FROM config WHERE id = 1').get();
  if (!existingConfig) {
    await db.prepare(`
      INSERT INTO config (school_name, school_teacher, email, whatsapp, instagram, tiktok, paypal_email, stripe_public_key, stripe_secret_key, zain_cash_number, bank_account)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      '�.������ �Ν��� ���"�����.���S',
      '�Ν��� ���"�����.���S',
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

  await db.exec(`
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

  try { await db.prepare("ALTER TABLE students ADD COLUMN grade TEXT").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE homework ADD COLUMN grade TEXT").run(); } catch (e) {}
  try { await db.prepare("ALTER TABLE homework ADD COLUMN due_at TEXT").run(); } catch (e) {}

  await db.exec(`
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
    payment_methods: JSON.stringify(['اتصالات كاش (محفظة)', 'كاش'])
  };
  const insSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k,v] of Object.entries(defaultSettings)) await insSetting.run(k, v);
}

db.ready = init();
db.ready.catch(err => { console.error('DB init error:', err); });
module.exports = db;
