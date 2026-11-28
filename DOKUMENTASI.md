# Dokumentasi Platform Ruang Belajar

**Tagline:** Belajar Seru, Tumbuh Bersama!

## 1. Arsitektur & Struktur Kode

Platform **Ruang Belajar** dibangun dengan arsitektur full-stack modular yang siap dikembangkan untuk web maupun aplikasi mobile (Expo React Native menggunakan endpoint REST `/api/*` yang sama):

- `server.ts`: Server Express + Vite (Port 3000) yang menyediakan REST API terautentikasi serta menyajikan aplikasi frontend.
- `src/server/db.ts`: Inisialisasi basis data relasional SQLite (`better-sqlite3`) dengan 12 tabel terstruktur (`profiles`, `parent_children`, `account_approvals`, `subjects`, `learning_classes`, `class_enrollments`, `lessons`, `lesson_access_logs`, `student_progress`, `platform_settings`, `theme_settings`, `notifications`).
- `src/server/auth.ts`: Hashing kata sandi menggunakan `crypto.scryptSync` + salt acak, token sesi HMAC-SHA256 (`Authorization: Bearer`), serta middleware RBAC (`requireAuth`, `requireApproved`, `requireRole`).
- `src/server/ai.ts`: Integrasi server-side `@google/genai` (`gemini-4-hydrogen`) untuk AI Assistant dengan deteksi konfigurasi otomatis.
- `src/components/views/`: Komponen dasbor terpisah berdasarkan peran (`AdminViews.tsx`, `TeacherViews.tsx`, `ParentViews.tsx`, `StudentViews.tsx`).

## 2. Konfigurasi Environment Variables

Salin `.env.example` menjadi `.env` atau atur pada panel **Settings > Secrets**:

- `GEMINI_API_KEY`: Kunci API Gemini untuk mengaktifkan panel AI Assistant. Jika kosong, panel AI secara jujur menampilkan status belum aktif.
- `SESSION_SECRET`: Kunci penandatanganan token sesi (opsional; otomatis menggunakan secret acak aman saat runtime jika tidak diisi).
- `ADMIN_BOOTSTRAP_PASSCODE`: Kode aktivasi opsional untuk mengklaim akun Administrator Utama pada penggunaan pertama.
- `APP_URL`: URL publik aplikasi.

## 3. Hak Akses Pengguna (RBAC)

1. **Administrator Inti (`admin` pertama)**: Satu-satunya peran yang berhak membuat dan menghapus akun pengguna (Administrator, Guru, Orang Tua, Siswa), menautkan 1 Orang Tua dengan 1 Siswa, serta mengakses **Website Customizer**.
2. **Administrator (`admin`)**: Mengelola Mata Pelajaran, Kelas, Materi, memantau aktivitas pembelajaran dan laporan platform.
3. **Guru (`teacher`)**: Akun dibuat oleh Administrator Inti (langsung aktif). Mengelola kelas, menambah/mengedit/menghapus materi miliknya berbasis tautan HTTPS, melihat daftar siswa dan hasil belajar.
4. **Orang Tua (`parent`)**: Akun dibuat oleh Administrator Inti dan ditautkan 1-ke-1 dengan satu siswa. Melihat profil anak terhubung, memilih & membuka materi (read-only), memantau riwayat dan progres anak.
5. **Siswa (`student`)**: Akun dibuat oleh Administrator Inti. Mengakses mata pelajaran & materi dipublikasikan, mencatat riwayat akses, menandai materi selesai, dan mengumpulkan pencapaian belajar.

## 4. Kesiapan Aplikasi Mobile (Android & iOS / Expo)

Seluruh logika autentikasi, RBAC, materi berbasis tautan, pencatatan aktivitas, dan AI Assistant tersedia melalui REST API JSON dengan header `Authorization: Bearer <token>`, sehingga aplikasi Expo React Native dapat langsung terhubung ke host API yang sama tanpa mengubah struktur database.
