import Database from 'better-sqlite3';
import { createClient } from '@libsql/client';
import path from 'path';

const isVercel = Boolean(process.env.VERCEL);
const dbPath = isVercel
  ? path.join('/tmp', 'ruang_belajar.db')
  : path.resolve(process.cwd(), 'ruang_belajar.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export const tursoClient =
  process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN
    ? createClient({
        url: process.env.TURSO_DATABASE_URL.trim(),
        authToken: process.env.TURSO_AUTH_TOKEN.trim(),
      })
    : null;

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'teacher', 'parent', 'student')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      avatar_url TEXT,
      phone TEXT,
      bio TEXT,
      grade_level TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS parent_children (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
      child_id INTEGER NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS account_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      reviewed_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      icon_name TEXT NOT NULL DEFAULT 'BookOpen',
      thumbnail_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS learning_classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      grade_level TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      teacher_id INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES learning_classes(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(class_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      class_id INTEGER REFERENCES learning_classes(id) ON DELETE SET NULL,
      thumbnail_url TEXT,
      external_url TEXT NOT NULL,
      material_type TEXT NOT NULL DEFAULT 'Website',
      grade_level TEXT,
      status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft', 'published')),
      created_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lesson_access_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      student_id INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      accessed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress', 'completed')),
      score INTEGER,
      completed_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(lesson_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      platform_name TEXT NOT NULL DEFAULT 'Ruang Belajar',
      tagline TEXT NOT NULL DEFAULT 'Belajar Seru, Tumbuh Bersama!',
      logo_url TEXT,
      hero_banner_url TEXT,
      welcome_headline TEXT NOT NULL DEFAULT 'Selamat Datang di Ruang Belajar',
      welcome_subheadline TEXT NOT NULL DEFAULT 'Akses materi pembelajaran terkurasi, pantau perkembangan belajar, dan tumbuh bersama setiap hari.',
      show_hero_banner INTEGER NOT NULL DEFAULT 1,
      show_ai_panel INTEGER NOT NULL DEFAULT 1,
      show_stats_cards INTEGER NOT NULL DEFAULT 1,
      show_recent_activity INTEGER NOT NULL DEFAULT 1,
      template_variant TEXT NOT NULL DEFAULT 'minimalist' CHECK(template_variant IN ('minimalist', 'editorial', 'warm_studio')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS theme_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      primary_color TEXT NOT NULL DEFAULT '#172554',
      secondary_color TEXT NOT NULL DEFAULT '#2563EB',
      accent_color TEXT NOT NULL DEFAULT '#16A34A',
      default_mode TEXT NOT NULL DEFAULT 'light' CHECK(default_mode IN ('light', 'dark')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      class_id INTEGER REFERENCES learning_classes(id) ON DELETE SET NULL,
      student_id INTEGER REFERENCES profiles(id) ON DELETE CASCADE,
      subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
      day_of_week TEXT NOT NULL CHECK(day_of_week IN ('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu')),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      room_or_link TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS learning_achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
      teacher_id INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      competency_level TEXT NOT NULL CHECK(competency_level IN ('Sangat Baik', 'Baik', 'Cukup', 'Perlu Pendampingan')),
      score INTEGER,
      period TEXT NOT NULL DEFAULT 'Semester Ganjil',
      notes TEXT NOT NULL DEFAULT '',
      home_guidance TEXT NOT NULL DEFAULT '',
      assessed_at TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      target_student_id INTEGER REFERENCES profiles(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK(category IN ('Sakit', 'Izin Pribadi', 'Dinas / Tugas Luar', 'Keperluan Keluarga', 'Lainnya')),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      reviewed_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      review_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      end_date TEXT,
      category TEXT NOT NULL CHECK(category IN ('Hari Besar / Nasional', 'Hari Libur', 'Ujian & Evaluasi', 'Kegiatan Sekolah', 'Pengingat Guru')),
      description TEXT NOT NULL DEFAULT '',
      remind_days_before INTEGER NOT NULL DEFAULT 3,
      created_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mentor_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      teacher_id INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mentor_group_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES mentor_groups(id) ON DELETE CASCADE,
      parent_id INTEGER NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
      child_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS learning_handouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
      group_id INTEGER REFERENCES mentor_groups(id) ON DELETE SET NULL,
      student_id INTEGER REFERENCES profiles(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      file_ext TEXT NOT NULL CHECK(file_ext IN ('pdf', 'docx', 'doc', 'jpg', 'jpeg')),
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      uploaded_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS schedule_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      period_label TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      class_id INTEGER REFERENCES learning_classes(id) ON DELETE SET NULL,
      group_id INTEGER REFERENCES mentor_groups(id) ON DELETE SET NULL,
      student_id INTEGER REFERENCES profiles(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      file_ext TEXT NOT NULL CHECK(file_ext IN ('jpg', 'jpeg', 'png', 'webp')),
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      uploaded_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS emergency_calls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caller_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      target_parent_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      student_id INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      severity TEXT NOT NULL DEFAULT 'urgent' CHECK(severity IN ('urgent', 'info')),
      reason TEXT NOT NULL,
      caller_phone TEXT,
      status TEXT NOT NULL DEFAULT 'ringing' CHECK(status IN ('ringing', 'acknowledged', 'ended')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      acknowledged_at TEXT,
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS birthday_greetings_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      year INTEGER NOT NULL,
      is_auto INTEGER NOT NULL DEFAULT 1,
      greeted_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_birthday_auto_unique
      ON birthday_greetings_log(user_id, year)
      WHERE is_auto = 1;
  `);

  // Safe idempotent column migration for existing databases
  const achCols = db.prepare('PRAGMA table_info(learning_achievements)').all() as Array<{ name: string }>;
  if (!achCols.some((c) => c.name === 'home_guidance')) {
    db.exec("ALTER TABLE learning_achievements ADD COLUMN home_guidance TEXT NOT NULL DEFAULT ''");
  }
  const profileCols = db.prepare('PRAGMA table_info(profiles)').all() as Array<{ name: string }>;
  if (!profileCols.some((c) => c.name === 'birth_date')) {
    db.exec('ALTER TABLE profiles ADD COLUMN birth_date TEXT');
  }

  // Seed default platform & theme settings if missing
  const platformCount = db.prepare('SELECT COUNT(*) as count FROM platform_settings').get() as { count: number };
  if (platformCount.count === 0) {
    db.prepare(`
      INSERT INTO platform_settings (
        id, platform_name, tagline, hero_banner_url, welcome_headline, welcome_subheadline,
        show_hero_banner, show_ai_panel, show_stats_cards, show_recent_activity, template_variant
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'Ruang Belajar',
      'Belajar Seru, Tumbuh Bersama!',
      '/src/assets/images/hero_banner_ruang_belajar_1795836001430.jpg',
      'Belajar Seru, Tumbuh Bersama!',
      'Ruang Belajar menghadirkan materi terkurasi berbasis tautan aman untuk siswa, guru, orang tua, dan administrator sekolah.',
      1,
      1,
      1,
      1,
      'minimalist'
    );
  }

  const themeCount = db.prepare('SELECT COUNT(*) as count FROM theme_settings').get() as { count: number };
  if (themeCount.count === 0) {
    db.prepare(`
      INSERT INTO theme_settings (id, primary_color, secondary_color, accent_color, default_mode)
      VALUES (1, '#172554', '#2563EB', '#16A34A', 'light')
    `).run();
  }

  // Seed starter Indonesian curriculum subjects & classes if empty (no fake user passwords)
  const subjectCount = db.prepare('SELECT COUNT(*) as count FROM subjects').get() as { count: number };
  if (subjectCount.count === 0) {
    const insertSubject = db.prepare(`
      INSERT INTO subjects (name, description, icon_name, thumbnail_url, is_active)
      VALUES (?, ?, ?, ?, 1)
    `);
    const starterSubjects = [
      ['Bahasa Indonesia', 'Literasi membaca, menulis kreatif, dan tata bahasa Indonesia.', 'BookOpen', '/src/assets/images/thumb_bahasa_1795836002432.jpg'],
      ['Matematika', 'Logika berhitung, geometri ruang, pecahan, dan pemecahan masalah.', 'Calculator', '/src/assets/images/thumb_matematika_1795836000867.jpg'],
      ['IPA', 'Eksplorasi sains alam, biologi tumbuhan, energi, dan metode ilmiah.', 'FlaskConical', '/src/assets/images/thumb_ipa_sains_1795836001412.jpg'],
      ['IPS', 'Sejarah Nusantara, geografi sosial, dan pemahaman budaya masyarakat.', 'Globe', '/src/assets/images/thumb_bahasa_1795836002432.jpg'],
      ['Bahasa Inggris', 'Keterampilan kosakata, percakapan harian, dan membaca teks Inggris.', 'Languages', '/src/assets/images/thumb_bahasa_1795836002432.jpg'],
      ['Bahasa Arab', 'Kosakata dasar, percakapan, dan kaidah Bahasa Arab untuk pelajar.', 'BookText', '/src/assets/images/thumb_bahasa_1795836002432.jpg'],
      ['Pendidikan Agama', 'Pembentukan karakter, akhlak mulia, dan nilai-nilai spiritual.', 'HeartHandshake', '/src/assets/images/hero_banner_ruang_belajar_1795836001430.jpg'],
      ['Seni Budaya', 'Kreativitas seni rupa, musik daerah, dan apresiasi budaya.', 'Palette', '/src/assets/images/thumb_edukasi_interaktif_1795836001911.jpg'],
    ];
    for (const s of starterSubjects) {
      insertSubject.run(...s);
    }

    const insertClass = db.prepare(`
      INSERT INTO learning_classes (name, grade_level, description, is_active)
      VALUES (?, ?, ?, 1)
    `);
    insertClass.run('Kelas 4 Merdeka', 'Kelas 4 SD', 'Rombongan belajar dasar dengan pendampingan literasi dan numerasi.');
    insertClass.run('Kelas 5 Eksplorasi', 'Kelas 5 SD', 'Kelas tematik sains, matematika, dan bahasa terpadu.');
    insertClass.run('Kelas 6 Persiapan', 'Kelas 6 SD', 'Pendalaman konsep inti dan evaluasi akhir jenjang.');

    const mathSub = db.prepare('SELECT id FROM subjects WHERE name = ?').get('Matematika') as { id: number };
    const ipaSub = db.prepare('SELECT id FROM subjects WHERE name = ?').get('IPA') as { id: number };
    const idSub = db.prepare('SELECT id FROM subjects WHERE name = ?').get('Bahasa Indonesia') as { id: number };
    const seniSub = db.prepare('SELECT id FROM subjects WHERE name = ?').get('Seni Budaya') as { id: number };

    const insertLesson = db.prepare(`
      INSERT INTO lessons (title, description, subject_id, thumbnail_url, external_url, material_type, grade_level, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'published')
    `);

    insertLesson.run(
      'Eksplorasi Bangun Ruang dan Jaring-Jaring',
      'Panduan visual interaktif memahami kubus, balok, prisma, dan sifat geometri bangun ruang.',
      mathSub.id,
      '/src/assets/images/thumb_matematika_1795836000867.jpg',
      'https://phet.colorado.edu/in/',
      'Game Edukasi',
      'Kelas 5 SD'
    );
    insertLesson.run(
      'Struktur Daun dan Fotosintesis Tumbuhan',
      'Materi pengamatan anatomi daun serta proses fotosintesis menggunakan laboratorium virtual.',
      ipaSub.id,
      '/src/assets/images/thumb_ipa_sains_1795836001412.jpg',
      'https://sumber.belajar.kemdikbud.go.id/',
      'Website',
      'Kelas 5 SD'
    );
    insertLesson.run(
      'Menulis Paragraf Deskriptif yang Runtut',
      'Latihan menyusun gagasan utama dan kalimat penjelas melalui bahan bacaan terstruktur.',
      idSub.id,
      '/src/assets/images/thumb_bahasa_1795836002432.jpg',
      'https://buku.kemdikbud.go.id/',
      'Dokumen PDF',
      'Kelas 4 SD'
    );
    insertLesson.run(
      'Kuis Interaktif Pecahan dan Perbandingan',
      'Evaluasi mandiri pemahaman operasi pecahan sederhana dengan umpan balik langsung.',
      mathSub.id,
      '/src/assets/images/thumb_edukasi_interaktif_1795836001911.jpg',
      'https://id.khanacademy.org/math',
      'Kuis',
      'Kelas 5 SD'
    );
    insertLesson.run(
      'Mengenal Pola Irama dan Alat Musik Nusantara',
      'Apresiasi ragam budaya musik tradisional Indonesia melalui modul presentasi visual.',
      seniSub.id,
      '/src/assets/images/thumb_edukasi_interaktif_1795836001911.jpg',
      'https://www.canva.com/',
      'Canva',
      'Kelas 6 SD'
    );
  }

  // Seed starter academic calendar events for the full year if empty
  const calendarCount = db.prepare('SELECT COUNT(*) as count FROM academic_calendar_events').get() as { count: number };
  if (calendarCount.count === 0) {
    const insertEvent = db.prepare(`
      INSERT INTO academic_calendar_events (title, event_date, end_date, category, description, remind_days_before)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const currentYear = new Date().getFullYear();
    const starterEvents: Array<[string, string, string | null, string, string, number]> = [
      ['Tahun Baru Masehi', `${currentYear}-01-01`, null, 'Hari Libur', 'Hari libur nasional awal tahun.', 3],
      ['Hari Pendidikan Nasional', `${currentYear}-05-02`, null, 'Hari Besar / Nasional', 'Peringatan Hari Pendidikan Nasional dan kegiatan literasi sekolah.', 5],
      ['Hari Kebangkitan Nasional', `${currentYear}-05-20`, null, 'Hari Besar / Nasional', 'Peringatan Hari Kebangkitan Nasional.', 3],
      ['Hari Lahir Pancasila', `${currentYear}-06-01`, null, 'Hari Libur', 'Peringatan Hari Lahir Pancasila.', 3],
      ['Penilaian Akhir Semester Genap', `${currentYear}-06-08`, `${currentYear}-06-13`, 'Ujian & Evaluasi', 'Pelaksanaan evaluasi belajar akhir semester genap seluruh kelas.', 7],
      ['Tahun Ajaran Baru & Masa Pengenalan', `${currentYear}-07-13`, `${currentYear}-07-15`, 'Kegiatan Sekolah', 'Pembukaan tahun ajaran baru dan pengenalan kelas.', 7],
      ['Hari Kemerdekaan RI', `${currentYear}-08-17`, null, 'Hari Besar / Nasional', 'Upacara dan peringatan Hari Ulang Tahun Kemerdekaan Republik Indonesia.', 5],
      ['Hari Kesaktian Pancasila', `${currentYear}-10-01`, null, 'Hari Besar / Nasional', 'Peringatan Hari Kesaktian Pancasila.', 2],
      ['Hari Sumpah Pemuda', `${currentYear}-10-28`, null, 'Hari Besar / Nasional', 'Peringatan Hari Sumpah Pemuda dan pentas bahasa.', 3],
      ['Hari Pahlawan Nasional', `${currentYear}-11-10`, null, 'Hari Besar / Nasional', 'Peringatan Hari Pahlawan Nasional.', 3],
      ['Hari Guru Nasional', `${currentYear}-11-25`, null, 'Hari Besar / Nasional', 'Peringatan Hari Guru Nasional dan apresiasi tenaga pendidik.', 5],
      ['Penilaian Akhir Semester Ganjil', `${currentYear}-12-07`, `${currentYear}-12-12`, 'Ujian & Evaluasi', 'Pelaksanaan evaluasi semester ganjil.', 7],
      ['Hari Ibu Nasional', `${currentYear}-12-22`, null, 'Hari Besar / Nasional', 'Peringatan Hari Ibu dan karya siswa.', 3],
    ];
    for (const ev of starterEvents) {
      insertEvent.run(...ev);
    }
  }

  // Seed starter weekly class schedules if empty
  const scheduleCount = db.prepare('SELECT COUNT(*) as count FROM student_schedules').get() as { count: number };
  if (scheduleCount.count === 0) {
    const class4 = db.prepare('SELECT id FROM learning_classes WHERE name = ?').get('Kelas 4 Merdeka') as
      | { id: number }
      | undefined;
    const class5 = db.prepare('SELECT id FROM learning_classes WHERE name = ?').get('Kelas 5 Eksplorasi') as
      | { id: number }
      | undefined;
    const mathSub = db.prepare('SELECT id FROM subjects WHERE name = ?').get('Matematika') as
      | { id: number }
      | undefined;
    const ipaSub = db.prepare('SELECT id FROM subjects WHERE name = ?').get('IPA') as { id: number } | undefined;
    const idSub = db.prepare('SELECT id FROM subjects WHERE name = ?').get('Bahasa Indonesia') as
      | { id: number }
      | undefined;

    if (class5 && mathSub && ipaSub && idSub) {
      const insertSched = db.prepare(`
        INSERT INTO student_schedules (title, class_id, subject_id, day_of_week, start_time, end_time, room_or_link, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertSched.run(
        'Matematika — Geometri & Pecahan',
        class5.id,
        mathSub.id,
        'Senin',
        '07:30',
        '09:00',
        'Ruang 5A',
        'Siapkan buku latihan dan penggaris.'
      );
      insertSched.run(
        'IPA — Eksperimen Fotosintesis',
        class5.id,
        ipaSub.id,
        'Rabu',
        '08:00',
        '09:30',
        'Lab Sains',
        'Membawa catatan pengamatan tumbuhan.'
      );
      if (class4) {
        insertSched.run(
          'Bahasa Indonesia — Literasi Cerita',
          class4.id,
          idSub.id,
          'Selasa',
          '07:30',
          '09:00',
          'Ruang 4A',
          'Membaca teks deskriptif bersama.'
        );
      }
    }
  }
}
