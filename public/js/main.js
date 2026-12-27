const API_BASE = '/api';

let schoolConfig = {};

// تحميل إعدادات الموقع
async function loadConfig() {
  try {
    const res = await fetch(`${API_BASE}/config`);
    schoolConfig = await res.json();
    updateUIWithConfig();
  } catch (err) {
    console.error('فشل في تحميل الإعدادات:', err);
  }
}

// تحديث واجهة المستخدم بالإعدادات
function updateUIWithConfig() {
  const schoolName = schoolConfig.school_name || 'مدرسة فزياء';
  document.title = schoolName;

  // تحديث شعار الموقع
  const logoEl = document.querySelector('.logo');
  if (logoEl) {
    logoEl.innerHTML = `<span>${schoolConfig.school_teacher || 'أ. فاطمة'} - </span>${schoolName}`;
  }

  // تحديث تذييل الموقع
  const footerEmail = document.getElementById('footerEmail');
  const footerWhatsApp = document.getElementById('footerWhatsApp');
  const footerInstagram = document.getElementById('footerInstagram');
  const footerTiktok = document.getElementById('footerTiktok');

  if (footerEmail && schoolConfig.email) footerEmail.textContent = schoolConfig.email;
  if (footerWhatsApp && schoolConfig.whatsapp) footerWhatsApp.textContent = schoolConfig.whatsapp;
  if (footerInstagram && schoolConfig.instagram) footerInstagram.textContent = 'إنستجرام: ' + schoolConfig.instagram;
  if (footerTiktok && schoolConfig.tiktok) footerTiktok.textContent = 'تيك توك: ' + schoolConfig.tiktok;
}

// تحميل الدروس
async function loadLessons() {
  try {
    const res = await fetch(`${API_BASE}/lessons`);
    const lessons = await res.json();
    const grid = document.getElementById('lessonsGrid');

    grid.innerHTML = lessons.map(lesson => `
      <div class="lesson-card">
        <div style="width:100%;height:200px;background:#e2e8f0;display:flex;align-items:center;justify-content:center;color:#64748b;">
          📚
        </div>
        <div class="card-body">
          <h3>${lesson.title}</h3>
          <p>${lesson.description || ''}</p>
          <div class="lesson-meta">
            <span>${lesson.category}</span>
            <span>${lesson.level}</span>
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) {
    console.error('فشل في تحميل الدروس:', err);
  }
}

// تحميل الكتب
async function loadBooks() {
  try {
    const res = await fetch(`${API_BASE}/books`);
    const books = await res.json();
    const grid = document.getElementById('booksGrid');

    grid.innerHTML = books.map(book => `
      <div class="book-card">
        <div class="book-cover">
          ${book.cover_image ? `<img src="/${book.cover_image}" style="width:100%;height:100%;object-fit:cover">` : '📖'}
        </div>
        <div class="card-body">
          <h3>${book.title}</h3>
          <p style="color:#64748b;font-size:0.9rem;margin-bottom:15px;">${book.description || ''}</p>
          <span class="price">${book.price} ${book.currency}</span>
          <div class="book-actions">
            <button class="btn btn-primary" onclick="openPayment(${book.id}, '${book.title}', ${book.price})">اشترِ الآن</button>
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) {
    console.error('فشل في تحميل الكتب:', err);
  }
}

// فتح نافذة الدفع
function openPayment(bookId, bookTitle, price) {
  const studentName = prompt('الرجاء إدخال اسمك الكامل:');
  if (!studentName) return;

  const studentPhone = prompt('رقم هاتفك (اختياري):');
  const paymentMethod = prompt('طريقة الدفع (زين كاش / باي بال / تحويل بنكي / نقداً):', 'نقداً');

  if (!paymentMethod) return;

  fetch(`${API_BASE}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      book_id: bookId,
      student_name: studentName,
      student_phone: studentPhone || '',
      amount: price,
      currency: 'IQD',
      payment_method: paymentMethod,
      transaction_id: 'TXN-' + Date.now()
    })
  })
  .then(res => res.json())
  .then(data => {
    alert('تم تسجيل طلبك بنجاح! شكراً لك ' + studentName);
  })
  .catch(err => {
    alert('حدث خطأ أثناء تسجيل الطلب');
    console.error(err);
  });
}

// نموذج التواصل
document.getElementById('contactForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  const data = Object.fromEntries(formData);

  try {
    const res = await fetch(`${API_BASE}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();

    const alertEl = document.getElementById('contactAlert');
    alertEl.classList.remove('hidden', 'alert-error');
    alertEl.classList.add('alert-success');
    alertEl.textContent = result.message;
    e.target.reset();
  } catch (err) {
    const alertEl = document.getElementById('contactAlert');
    alertEl.classList.remove('hidden', 'alert-success');
    alertEl.classList.add('alert-error');
    alertEl.textContent = 'حدث خطأ أثناء الإرسال، المحاولة مرة أخرى';
  }
});

// تسجيل الدخول
function openLogin() {
  document.getElementById('loginModal').classList.remove('hidden');
}

function closeLogin() {
  document.getElementById('loginModal').classList.add('hidden');
}

async function login() {
  const username = document.getElementById('loginUsername').value;
  const password = document.getElementById('loginPassword').value;

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();

    if (res.ok) {
      alert('تم تسجيل الدخول بنجاح!');
      closeLogin();
      // إظهار زر إدارة المحتوى إذا كان admina
      if (data.user.role === 'admin') {
        window.location.href = '/admin/';
      }
    } else {
      alert(data.error);
    }
  } catch (err) {
    alert('فشل الاتصال بالخادم');
  }
}

// أزرار تسجيل الدخول
document.getElementById('loginBtn').addEventListener('click', openLogin);
document.getElementById('adminBtn').addEventListener('click', () => {
  window.location.href = '/admin/';
});

// التهيئة عند تحميل الصفحة
document.addEventListener('DOMContentLoaded', () => {
  loadConfig();
  loadLessons();
  loadBooks();
});
