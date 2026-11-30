import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import mammoth from 'mammoth';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import { db, initDatabase } from './src/server/db.ts';
import {
  getProfileById,
  hashPassword,
  requireApproved,
  requireAuth,
  requireRole,
  signToken,
  verifyPassword,
  verifyToken,
  type AuthenticatedRequest,
} from './src/server/auth.ts';
import { generateAiAssistantReply, isAiConfigured } from './src/server/ai.ts';
import type {
  AccountStatus,
  CalendarEventCategory,
  CompetencyLevel,
  HandoutFileExt,
  LeaveCategory,
  MaterialType,
  ScheduleDay,
  ScheduleImageExt,
  UserProfile,
  UserRole,
} from './src/types/index.ts';

if (process.env.VERCEL) {
  process.chdir('/tmp');
}

initDatabase();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '1mb' }));

// Validation Helpers
function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const SAFE_RASTER_FILENAME_REGEX = /^[a-f0-9-]+\.(jpg|jpeg|png|webp)$/;
const PUBLIC_BRANDING_PATH_REGEX = /^\/api\/public\/branding\/[a-f0-9-]+\.(jpg|jpeg|png|webp)$/;

function isValidImageSource(raw: string | null | undefined): boolean {
  if (!raw || raw.trim() === '') return true;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/src/assets/')) return true;
  if (PUBLIC_BRANDING_PATH_REGEX.test(trimmed)) return true;
  return isValidHttpsUrl(trimmed);
}

const BRANDING_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'branding');
const AVATAR_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'avatars');
fs.mkdirSync(BRANDING_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(AVATAR_UPLOAD_DIR, { recursive: true });

type RasterImageExt = 'jpg' | 'jpeg' | 'png' | 'webp';
const ALLOWED_RASTER_EXTS: RasterImageExt[] = ['jpg', 'jpeg', 'png', 'webp'];
const RASTER_MIME_MAP: Record<RasterImageExt, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const mediaImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function hasValidRasterImageMagicBytes(buffer: Buffer, ext: RasterImageExt): boolean {
  if (!buffer || buffer.length < 12) return false;
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'png':
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'webp':
      return (
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    default:
      return false;
  }
}

function resolveConfinedMediaPath(baseDir: string, storedName: string): string | null {
  const safeBase = path.basename(storedName);
  if (!safeBase || safeBase !== storedName || !SAFE_RASTER_FILENAME_REGEX.test(safeBase)) {
    return null;
  }
  const resolved = path.resolve(baseDir, safeBase);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

function deleteLocalAvatarIfPresent(userId: number, avatarUrl: string | null | undefined) {
  if (!avatarUrl) return;
  const prefix = `/api/users/${userId}/avatar/`;
  if (!avatarUrl.startsWith(prefix)) return;
  const filename = avatarUrl.slice(prefix.length).split('?')[0];
  const filePath = resolveConfinedMediaPath(AVATAR_UPLOAD_DIR, filename);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore cleanup errors
    }
  }
}

function isValidHexColor(raw: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(raw.trim());
}

function sanitizeEmail(email: unknown): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function isCoreAdmin(userId: number): boolean {
  const core = db
    .prepare("SELECT id FROM profiles WHERE role = 'admin' ORDER BY id ASC LIMIT 1")
    .get() as { id: number } | undefined;
  return Boolean(core && core.id === userId);
}

function getMentorInfoForParent(parentId: number) {
  const row = db
    .prepare(`
      SELECT mg.id as group_id, mg.name as group_name, mg.teacher_id,
             t.full_name as teacher_name, t.email as teacher_email, t.phone as teacher_phone,
             t.avatar_url as teacher_avatar_url
      FROM mentor_group_members mgm
      JOIN mentor_groups mg ON mg.id = mgm.group_id
      LEFT JOIN profiles t ON t.id = mg.teacher_id
      WHERE mgm.parent_id = ?
      LIMIT 1
    `)
    .get(parentId) as
    | {
        group_id: number;
        group_name: string;
        teacher_id: number | null;
        teacher_name: string | null;
        teacher_email: string | null;
        teacher_phone: string | null;
        teacher_avatar_url: string | null;
      }
    | undefined;
  return row ?? null;
}

function validateBirthDate(raw: unknown): { valid: boolean; value: string | null } {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  if (typeof raw !== 'string') return { valid: false, value: null };
  const trimmed = raw.trim();
  if (trimmed === '') return { valid: true, value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return { valid: false, value: null };
  const [yStr, mStr, dStr] = trimmed.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() + 1 !== m ||
    parsed.getDate() !== d ||
    y < 1920
  ) {
    return { valid: false, value: null };
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (parsed.getTime() > today.getTime()) {
    return { valid: false, value: null };
  }
  return { valid: true, value: trimmed };
}

function enrichUserProfile(user: UserProfile): UserProfile {
  const coreFlag = user.role === 'admin' ? isCoreAdmin(user.id) : false;
  if (user.role === 'parent') {
    const child = db
      .prepare(`
        SELECT p.id, p.email, p.full_name, p.role, p.status, p.avatar_url, p.phone, p.bio, p.grade_level, p.birth_date, p.created_at, p.updated_at
        FROM parent_children pc
        JOIN profiles p ON p.id = pc.child_id
        WHERE pc.parent_id = ?
      `)
      .get(user.id) as UserProfile | undefined;
    return {
      ...user,
      is_core_admin: coreFlag,
      linked_child: child ?? null,
      mentor_info: getMentorInfoForParent(user.id),
    };
  }
  if (user.role === 'student') {
    const parent = db
      .prepare(`
        SELECT p.id, p.email, p.full_name, p.role, p.status, p.avatar_url, p.phone, p.bio, p.grade_level, p.birth_date, p.created_at, p.updated_at
        FROM parent_children pc
        JOIN profiles p ON p.id = pc.parent_id
        WHERE pc.child_id = ?
      `)
      .get(user.id) as UserProfile | undefined;
    return {
      ...user,
      is_core_admin: coreFlag,
      linked_parent: parent ?? null,
      mentor_info: parent ? getMentorInfoForParent(parent.id) : null,
    };
  }
  return { ...user, is_core_admin: coreFlag };
}

const wsClients = new Map<number, Set<WebSocket>>();

function pushRealtimeEvent(userId: number, event: string, data: unknown) {
  const sockets = wsClients.get(userId);
  if (!sockets || sockets.size === 0) return;
  const payload = JSON.stringify({ event, data });
  for (const sock of sockets) {
    if (sock.readyState === WebSocket.OPEN) {
      try {
        sock.send(payload);
      } catch {
        // ignore transient socket write failure
      }
    }
  }
}

function createNotification(userId: number, title: string, message: string) {
  const info = db
    .prepare(`INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)`)
    .run(userId, title, message);
  const created = db.prepare('SELECT * FROM notifications WHERE id = ?').get(Number(info.lastInsertRowid));
  if (created) {
    pushRealtimeEvent(userId, 'notification:new', created);
  }
}

// ==================== PUBLIC CUSTOMIZER & BOOTSTRAP STATUS ====================

app.get('/api/platform/public', (_req, res) => {
  const platform = db.prepare('SELECT * FROM platform_settings WHERE id = 1').get();
  const theme = db.prepare('SELECT * FROM theme_settings WHERE id = 1').get();
  const adminCount = (db.prepare("SELECT COUNT(*) as c FROM profiles WHERE role = 'admin'").get() as { c: number }).c;
  res.json({
    platform,
    theme,
    needsAdminSetup: adminCount === 0,
    requiresBootstrapPasscode: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim()),
  });
});

// ==================== AUTHENTICATION ROUTES ====================

app.post('/api/auth/bootstrap-admin', (req, res) => {
  const adminCount = (db.prepare("SELECT COUNT(*) as c FROM profiles WHERE role = 'admin'").get() as { c: number }).c;
  if (adminCount > 0) {
    return res.status(403).json({ error: 'Administrator utama sudah diaktifkan sebelumnya.' });
  }

  const configuredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
  const { email, password, full_name, passcode } = req.body ?? {};

  if (configuredPasscode) {
    if (typeof passcode !== 'string' || passcode.trim() !== configuredPasscode) {
      return res.status(403).json({ error: 'Kode aktivasi administrator tidak valid.' });
    }
  }

  const cleanEmail = sanitizeEmail(email);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Format email tidak valid.' });
  }
  if (typeof full_name !== 'string' || full_name.trim().length < 3) {
    return res.status(400).json({ error: 'Nama lengkap minimal 3 karakter.' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
  }

  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'Email sudah terdaftar.' });
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare(`
      INSERT INTO profiles (email, password_hash, full_name, role, status)
      VALUES (?, ?, ?, 'admin', 'approved')
    `)
    .run(cleanEmail, passwordHash, full_name.trim());

  const newAdminId = Number(result.lastInsertRowid);
  // Associate starter lessons with the newly claimed admin if unassigned
  db.prepare('UPDATE lessons SET created_by = ? WHERE created_by IS NULL').run(newAdminId);

  createNotification(
    newAdminId,
    'Selamat Datang di Ruang Belajar',
    'Akun Administrator Utama berhasil diaktifkan. Anda dapat mulai mengelola guru, siswa, mata pelajaran, dan tampilan platform.'
  );

  const user = getProfileById(newAdminId)!;
  const token = signToken(user.id, user.role);
  res.status(201).json({ token, user: enrichUserProfile(user) });
});

app.post('/api/auth/register', (_req, res) => {
  return res.status(403).json({
    error: 'Pendaftaran mandiri dinonaktifkan. Seluruh akun hanya dapat dibuat oleh Administrator Inti.',
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  const cleanEmail = sanitizeEmail(email);

  if (!cleanEmail || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
  }

  const row = db
    .prepare('SELECT * FROM profiles WHERE email = ?')
    .get(cleanEmail) as (UserProfile & { password_hash: string }) | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
  }

  const { password_hash: _ignored, ...profile } = row;
  const token = signToken(profile.id, profile.role);
  res.json({ token, user: enrichUserProfile(profile) });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: enrichUserProfile(req.user!) });
});

app.patch('/api/auth/profile', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const { full_name, phone, bio, grade_level, birth_date } = req.body ?? {};
  if (typeof full_name !== 'string' || full_name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
  }
  const birthCheck =
    birth_date !== undefined ? validateBirthDate(birth_date) : { valid: true, value: req.user!.birth_date ?? null };
  if (!birthCheck.valid) {
    return res.status(400).json({ error: 'Format tanggal lahir tidak valid (gunakan YYYY-MM-DD).' });
  }
  db.prepare(`
    UPDATE profiles
    SET full_name = ?, phone = ?, bio = ?, grade_level = ?, birth_date = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    full_name.trim(),
    typeof phone === 'string' ? phone.trim() || null : req.user!.phone,
    typeof bio === 'string' ? bio.trim() || null : req.user!.bio,
    typeof grade_level === 'string' ? grade_level.trim() || null : req.user!.grade_level,
    birthCheck.value,
    req.user!.id
  );
  const updated = getProfileById(req.user!.id)!;
  res.json({ user: enrichUserProfile(updated) });
});

// ==================== NOTIFICATIONS ====================

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(req.user!.id);
  res.json({ notifications: rows });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  res.json({ ok: true });
});

// ==================== ADMIN: USERS, APPROVALS, CUSTOMIZER ====================

app.get('/api/admin/stats', requireAuth, requireApproved, requireRole('admin'), (_req, res) => {
  const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM profiles').get() as { c: number }).c;
  const totalAdmins = (db.prepare("SELECT COUNT(*) as c FROM profiles WHERE role = 'admin'").get() as { c: number }).c;
  const totalTeachers = (db.prepare("SELECT COUNT(*) as c FROM profiles WHERE role = 'teacher'").get() as { c: number }).c;
  const totalParents = (db.prepare("SELECT COUNT(*) as c FROM profiles WHERE role = 'parent'").get() as { c: number }).c;
  const totalStudents = (db.prepare("SELECT COUNT(*) as c FROM profiles WHERE role = 'student'").get() as { c: number }).c;
  const pendingApprovals = (db.prepare("SELECT COUNT(*) as c FROM profiles WHERE status = 'pending'").get() as { c: number }).c;
  const totalSubjects = (db.prepare('SELECT COUNT(*) as c FROM subjects').get() as { c: number }).c;
  const totalClasses = (db.prepare('SELECT COUNT(*) as c FROM learning_classes').get() as { c: number }).c;
  const totalLessons = (db.prepare('SELECT COUNT(*) as c FROM lessons').get() as { c: number }).c;
  const totalAccesses = (db.prepare('SELECT COUNT(*) as c FROM lesson_access_logs').get() as { c: number }).c;
  const completedLessons = (db.prepare("SELECT COUNT(*) as c FROM student_progress WHERE status = 'completed'").get() as { c: number }).c;

  const subjectChart = db
    .prepare(`
      SELECT s.name as label, COUNT(l.id) as value
      FROM subjects s
      LEFT JOIN lessons l ON l.subject_id = s.id
      GROUP BY s.id
      ORDER BY value DESC, s.name ASC
      LIMIT 6
    `)
    .all();

  const recentLogs = db
    .prepare(`
      SELECT lal.id, lal.lesson_id, l.title as lesson_title, sub.name as subject_name, l.material_type,
             l.external_url, lal.user_id, p.full_name as user_name, p.role as user_role,
             lal.student_id, sp_prof.full_name as student_name, lal.accessed_at
      FROM lesson_access_logs lal
      JOIN lessons l ON l.id = lal.lesson_id
      JOIN subjects sub ON sub.id = l.subject_id
      JOIN profiles p ON p.id = lal.user_id
      LEFT JOIN profiles sp_prof ON sp_prof.id = lal.student_id
      ORDER BY lal.accessed_at DESC
      LIMIT 15
    `)
    .all();

  res.json({
    stats: {
      totalUsers,
      totalAdmins,
      totalTeachers,
      totalParents,
      totalStudents,
      pendingApprovals,
      totalSubjects,
      totalClasses,
      totalLessons,
      totalAccesses,
      completedLessons,
    },
    subjectChart,
    recentLogs,
  });
});

app.get('/api/admin/users', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const roleFilter = typeof req.query.role === 'string' ? req.query.role : null;
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : null;

  let query = `
    SELECT id, email, full_name, role, status, avatar_url, phone, bio, grade_level, birth_date, created_at, updated_at
    FROM profiles
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (roleFilter && ['admin', 'teacher', 'parent', 'student'].includes(roleFilter)) {
    query += ' AND role = ?';
    params.push(roleFilter);
  }
  if (statusFilter && ['pending', 'approved', 'rejected'].includes(statusFilter)) {
    query += ' AND status = ?';
    params.push(statusFilter);
  }

  query += ' ORDER BY created_at DESC';
  const rows = db.prepare(query).all(...params) as UserProfile[];
  const enriched = rows.map(enrichUserProfile);
  res.json({ users: enriched });
});

app.post('/api/admin/users', requireAuth, requireApproved, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  if (!isCoreAdmin(req.user!.id)) {
    return res.status(403).json({ error: 'Hanya Administrator Inti yang dapat membuat akun baru.' });
  }
  const {
    email,
    password,
    full_name,
    role,
    grade_level,
    phone,
    birth_date,
    child_id,
    child_name,
    child_grade_level,
    child_notes,
    child_birth_date,
    mentor_teacher_id,
    mentor_group_id,
  } = req.body ?? {};
  const allowedRoles: UserRole[] = ['admin', 'teacher', 'parent', 'student'];
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ error: 'Peran pengguna tidak valid.' });
  }
  const cleanEmail = sanitizeEmail(email);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Email tidak valid.' });
  }
  if (typeof full_name !== 'string' || full_name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
  }
  const userBirthCheck = validateBirthDate(birth_date);
  if (!userBirthCheck.valid) {
    return res.status(400).json({ error: 'Format tanggal lahir pengguna tidak valid (YYYY-MM-DD).' });
  }
  const childBirthCheck = validateBirthDate(child_birth_date);
  if (!childBirthCheck.valid) {
    return res.status(400).json({ error: 'Format tanggal lahir anak tidak valid (YYYY-MM-DD).' });
  }
  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'Email sudah terdaftar.' });
  }

  const tx = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO profiles (email, password_hash, full_name, role, status, grade_level, phone, birth_date)
        VALUES (?, ?, ?, ?, 'approved', ?, ?, ?)
      `)
      .run(
        cleanEmail,
        hashPassword(password),
        full_name.trim(),
        role,
        typeof grade_level === 'string' ? grade_level.trim() || null : null,
        typeof phone === 'string' ? phone.trim() || null : null,
        userBirthCheck.value
      );

    const newId = Number(info.lastInsertRowid);

    if (role === 'parent') {
      let resolvedChildId: number | null = null;

      if (typeof child_name === 'string' && child_name.trim().length >= 2) {
        const internalChildEmail = `anak.${Date.now()}.${crypto.randomBytes(3).toString('hex')}@anak.ruangbelajar.local`;
        const childHash = hashPassword(crypto.randomBytes(16).toString('hex'));
        const childInfo = db
          .prepare(`
            INSERT INTO profiles (email, password_hash, full_name, role, status, grade_level, bio, birth_date)
            VALUES (?, ?, ?, 'student', 'approved', ?, ?, ?)
          `)
          .run(
            internalChildEmail,
            childHash,
            child_name.trim(),
            typeof child_grade_level === 'string' && child_grade_level.trim() ? child_grade_level.trim() : null,
            typeof child_notes === 'string' && child_notes.trim() ? child_notes.trim() : null,
            childBirthCheck.value
          );
        resolvedChildId = Number(childInfo.lastInsertRowid);
        db.prepare('INSERT INTO parent_children (parent_id, child_id) VALUES (?, ?)').run(newId, resolvedChildId);
      } else if (child_id) {
        const childRow = db
          .prepare("SELECT id FROM profiles WHERE id = ? AND role = 'student'")
          .get(Number(child_id)) as { id: number } | undefined;
        if (!childRow) {
          throw new Error('Akun siswa yang dipilih tidak ditemukan.');
        }
        const alreadyLinked = db.prepare('SELECT id FROM parent_children WHERE child_id = ?').get(childRow.id);
        if (alreadyLinked) {
          throw new Error('Siswa tersebut sudah terhubung dengan akun orang tua lain.');
        }
        resolvedChildId = childRow.id;
        db.prepare('INSERT INTO parent_children (parent_id, child_id) VALUES (?, ?)').run(newId, resolvedChildId);
      }

      if (resolvedChildId && (mentor_group_id || mentor_teacher_id)) {
        let targetGroupId: number | null = mentor_group_id ? Number(mentor_group_id) : null;
        if (!targetGroupId && mentor_teacher_id) {
          const teacher = getProfileById(Number(mentor_teacher_id));
          if (!teacher || teacher.role !== 'teacher') {
            throw new Error('Guru pendamping yang dipilih tidak valid.');
          }
          const existingGroup = db
            .prepare('SELECT id FROM mentor_groups WHERE teacher_id = ? ORDER BY id ASC LIMIT 1')
            .get(teacher.id) as { id: number } | undefined;
          if (existingGroup) {
            targetGroupId = existingGroup.id;
          } else {
            const gInfo = db
              .prepare('INSERT INTO mentor_groups (name, teacher_id, description) VALUES (?, ?, ?)')
              .run(`Kelompok ${teacher.full_name}`, teacher.id, `Kelompok pendampingan oleh ${teacher.full_name}.`);
            targetGroupId = Number(gInfo.lastInsertRowid);
          }
        }
        if (targetGroupId) {
          db.prepare(`
            INSERT INTO mentor_group_members (group_id, parent_id, child_id)
            VALUES (?, ?, ?)
            ON CONFLICT(parent_id) DO UPDATE SET group_id = excluded.group_id, child_id = excluded.child_id
          `).run(targetGroupId, newId, resolvedChildId);
        }
      }
    }

    createNotification(
      newId,
      'Akun Ruang Belajar Dibuat',
      `Akun Anda telah dibuat oleh Administrator (${req.user!.full_name}) dan siap digunakan.`
    );

    return newId;
  });

  try {
    const newId = tx();
    const user = getProfileById(newId)!;
    res.status(201).json({ user: enrichUserProfile(user) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membuat akun pengguna.';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/admin/users/:id', requireAuth, requireApproved, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  const target = getProfileById(targetId);
  if (!target) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
  }
  const {
    full_name,
    phone,
    grade_level,
    bio,
    birth_date,
    child_name,
    child_grade_level,
    child_notes,
    child_birth_date,
  } = req.body ?? {};

  if (full_name !== undefined && (typeof full_name !== 'string' || full_name.trim().length < 2)) {
    return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
  }
  const birthCheck =
    birth_date !== undefined ? validateBirthDate(birth_date) : { valid: true, value: target.birth_date ?? null };
  if (!birthCheck.valid) {
    return res.status(400).json({ error: 'Format tanggal lahir pengguna tidak valid (YYYY-MM-DD).' });
  }
  const childBirthCheck =
    child_birth_date !== undefined ? validateBirthDate(child_birth_date) : { valid: true, value: undefined };
  if (!childBirthCheck.valid) {
    return res.status(400).json({ error: 'Format tanggal lahir anak tidak valid (YYYY-MM-DD).' });
  }

  db.prepare(`
    UPDATE profiles
    SET full_name = ?, phone = ?, grade_level = ?, bio = ?, birth_date = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    typeof full_name === 'string' ? full_name.trim() : target.full_name,
    phone !== undefined ? (typeof phone === 'string' ? phone.trim() || null : null) : target.phone,
    grade_level !== undefined ? (typeof grade_level === 'string' ? grade_level.trim() || null : null) : target.grade_level,
    bio !== undefined ? (typeof bio === 'string' ? bio.trim() || null : null) : target.bio,
    birthCheck.value,
    targetId
  );

  if (target.role === 'parent') {
    const linked = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(targetId) as
      | { child_id: number }
      | undefined;
    if (linked) {
      const child = getProfileById(linked.child_id);
      if (child) {
        db.prepare(`
          UPDATE profiles
          SET full_name = ?, grade_level = ?, bio = ?, birth_date = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(
          typeof child_name === 'string' && child_name.trim().length >= 2 ? child_name.trim() : child.full_name,
          child_grade_level !== undefined
            ? typeof child_grade_level === 'string'
              ? child_grade_level.trim() || null
              : null
            : child.grade_level,
          child_notes !== undefined
            ? typeof child_notes === 'string'
              ? child_notes.trim() || null
              : null
            : child.bio,
          childBirthCheck.value !== undefined ? childBirthCheck.value : child.birth_date ?? null,
          child.id
        );
      }
    }
  }

  const updated = getProfileById(targetId)!;
  res.json({ user: enrichUserProfile(updated) });
});

app.patch('/api/admin/users/:id/approval', requireAuth, requireApproved, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  const { status, notes } = req.body ?? {};

  if (!['approved', 'rejected', 'pending'].includes(status)) {
    return res.status(400).json({ error: 'Status persetujuan tidak valid.' });
  }

  const target = getProfileById(targetId);
  if (!target) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
  }
  if (target.id === req.user!.id && status !== 'approved') {
    return res.status(400).json({ error: 'Tidak dapat menonaktifkan akun administrator Anda sendiri.' });
  }

  db.prepare(`UPDATE profiles SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status as AccountStatus, targetId);

  const existingApproval = db.prepare('SELECT id FROM account_approvals WHERE user_id = ?').get(targetId) as { id: number } | undefined;
  if (existingApproval) {
    db.prepare(`
      UPDATE account_approvals
      SET status = ?, reviewed_by = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(status, req.user!.id, typeof notes === 'string' ? notes.trim() : null, existingApproval.id);
  } else {
    db.prepare(`
      INSERT INTO account_approvals (user_id, reviewed_by, status, notes)
      VALUES (?, ?, ?, ?)
    `).run(targetId, req.user!.id, status, typeof notes === 'string' ? notes.trim() : null);
  }

  createNotification(
    targetId,
    status === 'approved' ? 'Akun Disetujui' : 'Pembaruan Status Akun',
    status === 'approved'
      ? 'Selamat! Akun Anda telah disetujui oleh Administrator dan kini dapat mengakses Ruang Belajar.'
      : 'Status akun Anda diperbarui menjadi ditolak/tertunda oleh Administrator.'
  );

  res.json({ user: enrichUserProfile(getProfileById(targetId)!) });
});

app.post('/api/admin/parent-child', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const { parent_id, child_id } = req.body ?? {};
  const pId = Number(parent_id);
  const cId = Number(child_id);

  const parent = getProfileById(pId);
  const child = getProfileById(cId);
  if (!parent || parent.role !== 'parent') {
    return res.status(400).json({ error: 'Akun orang tua tidak valid.' });
  }
  if (!child || child.role !== 'student') {
    return res.status(400).json({ error: 'Akun siswa tidak valid.' });
  }

  // Enforce 1 parent <-> 1 child relationship cleanly
  const otherParentForChild = db
    .prepare('SELECT parent_id FROM parent_children WHERE child_id = ? AND parent_id != ?')
    .get(cId, pId);
  if (otherParentForChild) {
    return res.status(409).json({ error: 'Siswa tersebut sudah terhubung dengan akun orang tua lain.' });
  }

  db.prepare('DELETE FROM parent_children WHERE parent_id = ?').run(pId);
  db.prepare('INSERT INTO parent_children (parent_id, child_id) VALUES (?, ?)').run(pId, cId);

  createNotification(pId, 'Penautan Akun Anak', `Akun Anda telah ditautkan dengan siswa ${child.full_name}.`);
  res.json({ ok: true, parent: enrichUserProfile(parent) });
});

app.delete('/api/admin/users/:id', requireAuth, requireApproved, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  if (!isCoreAdmin(req.user!.id)) {
    return res.status(403).json({ error: 'Hanya Administrator Inti yang dapat menghapus akun.' });
  }
  const targetId = Number(req.params.id);
  if (targetId === req.user!.id) {
    return res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang aktif digunakan.' });
  }
  const target = getProfileById(targetId);
  if (!target) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
  }

  const internalChildProfile = db.transaction((): { id: number; avatar_url: string | null } | null => {
    let childProf: { id: number; avatar_url: string | null } | null = null;
    if (target.role === 'parent') {
      const link = db
        .prepare(`
          SELECT ch.id, ch.email, ch.avatar_url
          FROM parent_children pc
          JOIN profiles ch ON ch.id = pc.child_id
          WHERE pc.parent_id = ?
        `)
        .get(targetId) as { id: number; email: string; avatar_url: string | null } | undefined;
      if (link && link.email.endsWith('@anak.ruangbelajar.local')) {
        childProf = { id: link.id, avatar_url: link.avatar_url };
      }
    }
    db.prepare('DELETE FROM profiles WHERE id = ?').run(targetId);
    if (childProf) {
      db.prepare('DELETE FROM profiles WHERE id = ?').run(childProf.id);
    }
    return childProf;
  })();

  deleteLocalAvatarIfPresent(target.id, target.avatar_url);
  if (internalChildProfile) {
    deleteLocalAvatarIfPresent(internalChildProfile.id, internalChildProfile.avatar_url);
  }

  res.json({ ok: true });
});

app.put('/api/admin/customizer', requireAuth, requireApproved, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  if (!isCoreAdmin(req.user!.id)) {
    return res.status(403).json({ error: 'Hanya Administrator Inti yang dapat mengubah Website Customizer.' });
  }
  const {
    platform_name,
    tagline,
    logo_url,
    hero_banner_url,
    welcome_headline,
    welcome_subheadline,
    show_hero_banner,
    show_ai_panel,
    show_stats_cards,
    show_recent_activity,
    template_variant,
    primary_color,
    secondary_color,
    accent_color,
    default_mode,
  } = req.body ?? {};

  if (typeof platform_name !== 'string' || platform_name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama platform minimal 2 karakter.' });
  }
  if (!isValidImageSource(logo_url) || !isValidImageSource(hero_banner_url)) {
    return res.status(400).json({ error: 'URL logo atau banner harus berupa URL HTTPS yang valid.' });
  }
  if (
    (primary_color && !isValidHexColor(primary_color)) ||
    (secondary_color && !isValidHexColor(secondary_color)) ||
    (accent_color && !isValidHexColor(accent_color))
  ) {
    return res.status(400).json({ error: 'Format warna harus berupa kode hex 6 digit (contoh: #172554).' });
  }

  const validVariant = ['minimalist', 'editorial', 'warm_studio'].includes(template_variant)
    ? template_variant
    : 'minimalist';
  const validMode = default_mode === 'dark' ? 'dark' : 'light';

  db.prepare(`
    UPDATE platform_settings SET
      platform_name = ?,
      tagline = ?,
      logo_url = ?,
      hero_banner_url = ?,
      welcome_headline = ?,
      welcome_subheadline = ?,
      show_hero_banner = ?,
      show_ai_panel = ?,
      show_stats_cards = ?,
      show_recent_activity = ?,
      template_variant = ?,
      updated_at = datetime('now')
    WHERE id = 1
  `).run(
    platform_name.trim(),
    typeof tagline === 'string' && tagline.trim() ? tagline.trim() : 'Belajar Seru, Tumbuh Bersama!',
    logo_url ? String(logo_url).trim() : null,
    hero_banner_url ? String(hero_banner_url).trim() : null,
    typeof welcome_headline === 'string' && welcome_headline.trim()
      ? welcome_headline.trim()
      : 'Belajar Seru, Tumbuh Bersama!',
    typeof welcome_subheadline === 'string' ? welcome_subheadline.trim() : '',
    show_hero_banner ? 1 : 0,
    show_ai_panel ? 1 : 0,
    show_stats_cards ? 1 : 0,
    show_recent_activity ? 1 : 0,
    validVariant
  );

  db.prepare(`
    UPDATE theme_settings SET
      primary_color = ?,
      secondary_color = ?,
      accent_color = ?,
      default_mode = ?,
      updated_at = datetime('now')
    WHERE id = 1
  `).run(
    primary_color?.trim() || '#172554',
    secondary_color?.trim() || '#2563EB',
    accent_color?.trim() || '#16A34A',
    validMode
  );

  const platform = db.prepare('SELECT * FROM platform_settings WHERE id = 1').get();
  const theme = db.prepare('SELECT * FROM theme_settings WHERE id = 1').get();
  res.json({ platform, theme });
});

// ==================== BRANDING MEDIA & USER AVATAR UPLOADS ====================

app.post(
  '/api/admin/customizer/upload-media',
  requireAuth,
  requireApproved,
  requireRole('admin'),
  (req, res, next) => {
    mediaImageUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Ukuran gambar maksimal adalah 5 MB.' });
        }
        return res.status(400).json({ error: 'Gagal memproses file gambar.' });
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res) => {
    if (!isCoreAdmin(req.user!.id)) {
      return res.status(403).json({ error: 'Hanya Administrator Inti yang dapat mengunggah media branding.' });
    }
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'Pilih file gambar (.jpg, .jpeg, .png, atau .webp).' });
    }

    const originalName = path.basename(file.originalname || 'logo.png').replace(/[\r\n"]/g, '_');
    const rawExt = path.extname(originalName).toLowerCase().replace(/^\./, '');
    if (!ALLOWED_RASTER_EXTS.includes(rawExt as RasterImageExt)) {
      return res.status(400).json({
        error: 'Format gambar tidak didukung. Gunakan file JPG, PNG, atau WEBP.',
      });
    }
    const cleanExt = rawExt as RasterImageExt;
    if (!hasValidRasterImageMagicBytes(file.buffer, cleanExt)) {
      return res.status(400).json({
        error: 'Isi file tidak valid atau tidak sesuai dengan ekstensi gambar.',
      });
    }

    const storedName = `${crypto.randomUUID()}.${cleanExt}`;
    const targetPath = resolveConfinedMediaPath(BRANDING_UPLOAD_DIR, storedName);
    if (!targetPath) {
      return res.status(500).json({ error: 'Gagal menyiapkan lokasi penyimpanan aman.' });
    }

    fs.writeFileSync(targetPath, file.buffer);
    res.status(201).json({ url: `/api/public/branding/${storedName}` });
  }
);

app.get('/api/public/branding/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  const filePath = resolveConfinedMediaPath(BRANDING_UPLOAD_DIR, filename);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Media branding tidak ditemukan.' });
  }

  const ext = path.extname(filename).toLowerCase().replace(/^\./, '') as RasterImageExt;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', RASTER_MIME_MAP[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(filePath);
});

function canManageUserAvatar(actor: UserProfile, targetId: number): boolean {
  if (actor.role === 'admin') return true;
  if (actor.id === targetId) return true;
  if (actor.role === 'parent') {
    const link = db
      .prepare('SELECT 1 FROM parent_children WHERE parent_id = ? AND child_id = ?')
      .get(actor.id, targetId);
    if (link) return true;
  }
  return false;
}

app.post(
  '/api/users/:id/avatar',
  requireAuth,
  requireApproved,
  (req, res, next) => {
    mediaImageUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Ukuran foto maksimal adalah 5 MB.' });
        }
        return res.status(400).json({ error: 'Gagal memproses foto unggahan.' });
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res) => {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'ID pengguna tidak valid.' });
    }
    if (!canManageUserAvatar(req.user!, targetId)) {
      return res.status(403).json({ error: 'Anda tidak memiliki izin mengubah foto profil pengguna ini.' });
    }
    const target = getProfileById(targetId);
    if (!target) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    }

    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'Pilih foto berformat JPG, PNG, atau WEBP.' });
    }

    const originalName = path.basename(file.originalname || 'avatar.jpg').replace(/[\r\n"]/g, '_');
    const rawExt = path.extname(originalName).toLowerCase().replace(/^\./, '');
    if (!ALLOWED_RASTER_EXTS.includes(rawExt as RasterImageExt)) {
      return res.status(400).json({
        error: 'Format foto tidak didukung. Gunakan file JPG, PNG, atau WEBP.',
      });
    }
    const cleanExt = rawExt as RasterImageExt;
    if (!hasValidRasterImageMagicBytes(file.buffer, cleanExt)) {
      return res.status(400).json({
        error: 'Isi file foto tidak cocok dengan format gambar yang diizinkan.',
      });
    }

    const storedName = `${crypto.randomUUID()}.${cleanExt}`;
    const targetPath = resolveConfinedMediaPath(AVATAR_UPLOAD_DIR, storedName);
    if (!targetPath) {
      return res.status(500).json({ error: 'Gagal menyiapkan lokasi penyimpanan foto.' });
    }

    fs.writeFileSync(targetPath, file.buffer);
    deleteLocalAvatarIfPresent(targetId, target.avatar_url);

    const newAvatarUrl = `/api/users/${targetId}/avatar/${storedName}`;
    db.prepare(`UPDATE profiles SET avatar_url = ?, updated_at = datetime('now') WHERE id = ?`).run(
      newAvatarUrl,
      targetId
    );

    const updated = getProfileById(targetId)!;
    res.json({ avatar_url: newAvatarUrl, user: enrichUserProfile(updated) });
  }
);

app.get('/api/users/:id/avatar/:filename', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  const filename = String(req.params.filename || '');
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: 'ID pengguna tidak valid.' });
  }

  const target = getProfileById(targetId);
  const expectedUrl = `/api/users/${targetId}/avatar/${filename}`;
  if (!target || target.avatar_url !== expectedUrl) {
    return res.status(404).json({ error: 'Foto profil tidak ditemukan.' });
  }

  const filePath = resolveConfinedMediaPath(AVATAR_UPLOAD_DIR, filename);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Berkas foto tidak ditemukan.' });
  }

  const ext = path.extname(filename).toLowerCase().replace(/^\./, '') as RasterImageExt;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', RASTER_MIME_MAP[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(filePath);
});

app.delete('/api/users/:id/avatar', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: 'ID pengguna tidak valid.' });
  }
  if (!canManageUserAvatar(req.user!, targetId)) {
    return res.status(403).json({ error: 'Anda tidak memiliki izin menghapus foto profil pengguna ini.' });
  }
  const target = getProfileById(targetId);
  if (!target) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
  }

  deleteLocalAvatarIfPresent(targetId, target.avatar_url);
  db.prepare(`UPDATE profiles SET avatar_url = NULL, updated_at = datetime('now') WHERE id = ?`).run(targetId);
  const updated = getProfileById(targetId)!;
  res.json({ ok: true, user: enrichUserProfile(updated) });
});

// ==================== SUBJECTS (MATA PELAJARAN) ====================

app.get('/api/subjects', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const onlyActive = req.user!.role === 'student' || req.user!.role === 'parent';
  const query = `
    SELECT s.*, COUNT(CASE WHEN l.status = 'published' THEN l.id END) as lesson_count
    FROM subjects s
    LEFT JOIN lessons l ON l.subject_id = s.id
    ${onlyActive ? 'WHERE s.is_active = 1' : ''}
    GROUP BY s.id
    ORDER BY s.name ASC
  `;
  const subjects = db.prepare(query).all();
  res.json({ subjects });
});

app.post('/api/subjects', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const { name, description, icon_name, thumbnail_url, is_active } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama mata pelajaran minimal 2 karakter.' });
  }
  if (!isValidImageSource(thumbnail_url)) {
    return res.status(400).json({ error: 'URL gambar harus menggunakan HTTPS yang valid.' });
  }
  try {
    const info = db
      .prepare(`
        INSERT INTO subjects (name, description, icon_name, thumbnail_url, is_active)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(
        name.trim(),
        typeof description === 'string' ? description.trim() : '',
        typeof icon_name === 'string' && icon_name.trim() ? icon_name.trim() : 'BookOpen',
        thumbnail_url ? String(thumbnail_url).trim() : null,
        is_active === false || is_active === 0 ? 0 : 1
      );
    const created = db.prepare('SELECT * FROM subjects WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ subject: created });
  } catch {
    res.status(409).json({ error: 'Mata pelajaran dengan nama tersebut sudah ada.' });
  }
});

app.put('/api/subjects/:id', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const { name, description, icon_name, thumbnail_url, is_active } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama mata pelajaran minimal 2 karakter.' });
  }
  if (!isValidImageSource(thumbnail_url)) {
    return res.status(400).json({ error: 'URL gambar harus menggunakan HTTPS yang valid.' });
  }
  const info = db
    .prepare(`
      UPDATE subjects
      SET name = ?, description = ?, icon_name = ?, thumbnail_url = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `)
    .run(
      name.trim(),
      typeof description === 'string' ? description.trim() : '',
      typeof icon_name === 'string' && icon_name.trim() ? icon_name.trim() : 'BookOpen',
      thumbnail_url ? String(thumbnail_url).trim() : null,
      is_active === false || is_active === 0 ? 0 : 1,
      id
    );
  if (info.changes === 0) return res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
  const updated = db.prepare('SELECT * FROM subjects WHERE id = ?').get(id);
  res.json({ subject: updated });
});

app.delete('/api/subjects/:id', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM subjects WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
  res.json({ ok: true });
});

// ==================== CLASSES & ENROLLMENTS ====================

app.get('/api/classes', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  let query = `
    SELECT c.*, p.full_name as teacher_name,
           (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) as student_count
    FROM learning_classes c
    LEFT JOIN profiles p ON p.id = c.teacher_id
  `;
  const params: unknown[] = [];

  if (req.user!.role === 'teacher') {
    query += ' WHERE c.teacher_id = ? OR c.teacher_id IS NULL';
    params.push(req.user!.id);
  }
  query += ' ORDER BY c.name ASC';
  const classes = db.prepare(query).all(...params);
  res.json({ classes });
});

app.post('/api/classes', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const { name, grade_level, description, teacher_id } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama kelas minimal 2 karakter.' });
  }
  if (typeof grade_level !== 'string' || !grade_level.trim()) {
    return res.status(400).json({ error: 'Jenjang kelas wajib diisi.' });
  }
  const tId = teacher_id ? Number(teacher_id) : null;
  if (tId) {
    const teacher = getProfileById(tId);
    if (!teacher || teacher.role !== 'teacher') {
      return res.status(400).json({ error: 'Wali/pengajar kelas harus memiliki peran Guru.' });
    }
  }
  const info = db
    .prepare(`
      INSERT INTO learning_classes (name, grade_level, description, teacher_id, is_active)
      VALUES (?, ?, ?, ?, 1)
    `)
    .run(name.trim(), grade_level.trim(), typeof description === 'string' ? description.trim() : '', tId);
  const created = db
    .prepare(`
      SELECT c.*, p.full_name as teacher_name, 0 as student_count
      FROM learning_classes c
      LEFT JOIN profiles p ON p.id = c.teacher_id
      WHERE c.id = ?
    `)
    .get(info.lastInsertRowid);
  res.status(201).json({ learningClass: created });
});

app.put('/api/classes/:id', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const { name, grade_level, description, teacher_id, is_active } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama kelas minimal 2 karakter.' });
  }
  const tId = teacher_id ? Number(teacher_id) : null;
  const info = db
    .prepare(`
      UPDATE learning_classes
      SET name = ?, grade_level = ?, description = ?, teacher_id = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `)
    .run(
      name.trim(),
      typeof grade_level === 'string' ? grade_level.trim() : '',
      typeof description === 'string' ? description.trim() : '',
      tId,
      is_active === false || is_active === 0 ? 0 : 1,
      id
    );
  if (info.changes === 0) return res.status(404).json({ error: 'Kelas tidak ditemukan.' });
  const updated = db
    .prepare(`
      SELECT c.*, p.full_name as teacher_name,
             (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) as student_count
      FROM learning_classes c
      LEFT JOIN profiles p ON p.id = c.teacher_id
      WHERE c.id = ?
    `)
    .get(id);
  res.json({ learningClass: updated });
});

app.delete('/api/classes/:id', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM learning_classes WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Kelas tidak ditemukan.' });
  res.json({ ok: true });
});

app.get('/api/classes/:id/students', requireAuth, requireApproved, requireRole('admin', 'teacher'), (req, res) => {
  const classId = Number(req.params.id);
  const students = db
    .prepare(`
      SELECT p.id, p.email, p.full_name, p.grade_level, p.status, ce.created_at as enrolled_at
      FROM class_enrollments ce
      JOIN profiles p ON p.id = ce.student_id
      WHERE ce.class_id = ?
      ORDER BY p.full_name ASC
    `)
    .all(classId);
  res.json({ students });
});

app.post('/api/classes/:id/enroll', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const classId = Number(req.params.id);
  const studentId = Number(req.body?.student_id);
  const student = getProfileById(studentId);
  if (!student || student.role !== 'student') {
    return res.status(400).json({ error: 'Siswa tidak valid.' });
  }
  db.prepare('INSERT OR IGNORE INTO class_enrollments (class_id, student_id) VALUES (?, ?)').run(classId, studentId);
  res.json({ ok: true });
});

app.delete('/api/classes/:id/enroll/:studentId', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM class_enrollments WHERE class_id = ? AND student_id = ?').run(
    Number(req.params.id),
    Number(req.params.studentId)
  );
  res.json({ ok: true });
});

// ==================== LESSONS (MATERI BERBASIS LINK) ====================

app.get('/api/lessons', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const isStudentOrParent = req.user!.role === 'student' || req.user!.role === 'parent';
  const subjectId = req.query.subject_id ? Number(req.query.subject_id) : null;
  const materialType = typeof req.query.material_type === 'string' ? req.query.material_type : null;

  let targetStudentId: number | null = null;
  if (req.user!.role === 'student') {
    targetStudentId = req.user!.id;
  } else if (req.user!.role === 'parent') {
    const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(req.user!.id) as
      | { child_id: number }
      | undefined;
    targetStudentId = link?.child_id ?? null;
  }

  let query = `
    SELECT l.*, s.name as subject_name, lc.name as class_name, p.full_name as creator_name,
           (SELECT COUNT(*) FROM lesson_access_logs lal WHERE lal.lesson_id = l.id) as access_count
           ${
             targetStudentId
               ? `, (SELECT sp.status FROM student_progress sp WHERE sp.lesson_id = l.id AND sp.student_id = ?) as my_progress_status`
               : ''
           }
    FROM lessons l
    JOIN subjects s ON s.id = l.subject_id
    LEFT JOIN learning_classes lc ON lc.id = l.class_id
    LEFT JOIN profiles p ON p.id = l.created_by
    WHERE 1=1
  `;

  const params: unknown[] = [];
  if (targetStudentId) {
    params.push(targetStudentId);
  }
  if (isStudentOrParent) {
    query += " AND l.status = 'published' AND s.is_active = 1";
  }
  if (subjectId) {
    query += ' AND l.subject_id = ?';
    params.push(subjectId);
  }
  if (materialType && materialType !== 'all') {
    query += ' AND l.material_type = ?';
    params.push(materialType);
  }

  query += ' ORDER BY l.created_at DESC';
  const lessons = db.prepare(query).all(...params);
  res.json({ lessons });
});

app.post('/api/lessons', requireAuth, requireApproved, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const { title, description, subject_id, class_id, thumbnail_url, external_url, material_type, grade_level, status } =
    req.body ?? {};

  if (typeof title !== 'string' || title.trim().length < 3) {
    return res.status(400).json({ error: 'Judul materi minimal 3 karakter.' });
  }
  if (!subject_id || !db.prepare('SELECT id FROM subjects WHERE id = ?').get(Number(subject_id))) {
    return res.status(400).json({ error: 'Mata pelajaran wajib dipilih.' });
  }
  if (typeof external_url !== 'string' || !isValidHttpsUrl(external_url)) {
    return res.status(400).json({ error: 'Link materi wajib menggunakan URL HTTPS yang valid (diawali https://).' });
  }
  if (!isValidImageSource(thumbnail_url)) {
    return res.status(400).json({ error: 'Thumbnail harus berupa URL HTTPS yang valid.' });
  }

  const validTypes: MaterialType[] = [
    'Website',
    'Video',
    'Dokumen PDF',
    'Canva',
    'Kuis',
    'Game Edukasi',
    'Google Drive',
    'Lainnya',
  ];
  const cleanType = validTypes.includes(material_type) ? material_type : 'Website';
  const cleanStatus = status === 'draft' ? 'draft' : 'published';

  const info = db
    .prepare(`
      INSERT INTO lessons (title, description, subject_id, class_id, thumbnail_url, external_url, material_type, grade_level, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      title.trim(),
      typeof description === 'string' ? description.trim() : '',
      Number(subject_id),
      class_id ? Number(class_id) : null,
      thumbnail_url ? String(thumbnail_url).trim() : null,
      external_url.trim(),
      cleanType,
      typeof grade_level === 'string' && grade_level.trim() ? grade_level.trim() : null,
      cleanStatus,
      req.user!.id
    );

  const created = db
    .prepare(`
      SELECT l.*, s.name as subject_name, lc.name as class_name, p.full_name as creator_name, 0 as access_count
      FROM lessons l
      JOIN subjects s ON s.id = l.subject_id
      LEFT JOIN learning_classes lc ON lc.id = l.class_id
      LEFT JOIN profiles p ON p.id = l.created_by
      WHERE l.id = ?
    `)
    .get(info.lastInsertRowid);

  res.status(201).json({ lesson: created });
});

app.put('/api/lessons/:id', requireAuth, requireApproved, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as { created_by: number | null } | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Materi tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.created_by !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat mengedit materi yang dibuatnya sendiri.' });
  }

  const { title, description, subject_id, class_id, thumbnail_url, external_url, material_type, grade_level, status } =
    req.body ?? {};

  if (typeof title !== 'string' || title.trim().length < 3) {
    return res.status(400).json({ error: 'Judul materi minimal 3 karakter.' });
  }
  if (typeof external_url !== 'string' || !isValidHttpsUrl(external_url)) {
    return res.status(400).json({ error: 'Link materi wajib menggunakan URL HTTPS yang valid.' });
  }
  if (!isValidImageSource(thumbnail_url)) {
    return res.status(400).json({ error: 'Thumbnail harus berupa URL HTTPS yang valid.' });
  }

  db.prepare(`
    UPDATE lessons
    SET title = ?, description = ?, subject_id = ?, class_id = ?, thumbnail_url = ?,
        external_url = ?, material_type = ?, grade_level = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    title.trim(),
    typeof description === 'string' ? description.trim() : '',
    Number(subject_id),
    class_id ? Number(class_id) : null,
    thumbnail_url ? String(thumbnail_url).trim() : null,
    external_url.trim(),
    material_type || 'Website',
    typeof grade_level === 'string' && grade_level.trim() ? grade_level.trim() : null,
    status === 'draft' ? 'draft' : 'published',
    id
  );

  const updated = db
    .prepare(`
      SELECT l.*, s.name as subject_name, lc.name as class_name, p.full_name as creator_name
      FROM lessons l
      JOIN subjects s ON s.id = l.subject_id
      LEFT JOIN learning_classes lc ON lc.id = l.class_id
      LEFT JOIN profiles p ON p.id = l.created_by
      WHERE l.id = ?
    `)
    .get(id);

  res.json({ lesson: updated });
});

app.delete('/api/lessons/:id', requireAuth, requireApproved, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as { created_by: number | null } | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Materi tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.created_by !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat menghapus materi yang dibuatnya sendiri.' });
  }
  db.prepare('DELETE FROM lessons WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==================== LESSON ACCESS LOGS & STUDENT PROGRESS ====================

app.post('/api/lessons/:id/access', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const lessonId = Number(req.params.id);
  const lesson = db.prepare('SELECT id, status FROM lessons WHERE id = ?').get(lessonId) as
    | { id: number; status: string }
    | undefined;
  if (!lesson) {
    return res.status(404).json({ error: 'Materi tidak ditemukan.' });
  }
  if ((req.user!.role === 'student' || req.user!.role === 'parent') && lesson.status !== 'published') {
    return res.status(403).json({ error: 'Materi belum dipublikasikan.' });
  }

  let studentId: number | null = null;
  if (req.user!.role === 'student') {
    studentId = req.user!.id;
  } else if (req.user!.role === 'parent') {
    const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(req.user!.id) as
      | { child_id: number }
      | undefined;
    studentId = link?.child_id ?? null;
  }

  db.prepare(`
    INSERT INTO lesson_access_logs (lesson_id, user_id, student_id)
    VALUES (?, ?, ?)
  `).run(lessonId, req.user!.id, studentId);

  if (studentId) {
    db.prepare(`
      INSERT INTO student_progress (lesson_id, student_id, status)
      VALUES (?, ?, 'in_progress')
      ON CONFLICT(lesson_id, student_id) DO UPDATE SET updated_at = datetime('now')
    `).run(lessonId, studentId);
  }

  res.json({ ok: true });
});

app.post('/api/lessons/:id/complete', requireAuth, requireApproved, requireRole('student', 'parent'), (req: AuthenticatedRequest, res) => {
  const lessonId = Number(req.params.id);
  const lesson = db.prepare("SELECT id FROM lessons WHERE id = ? AND status = 'published'").get(lessonId);
  if (!lesson) {
    return res.status(404).json({ error: 'Materi tidak ditemukan.' });
  }

  let studentId: number | null = null;
  if (req.user!.role === 'student') {
    studentId = req.user!.id;
  } else if (req.user!.role === 'parent') {
    const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(req.user!.id) as
      | { child_id: number }
      | undefined;
    if (!link) {
      return res.status(400).json({ error: 'Akun orang tua belum terhubung dengan akun anak.' });
    }
    studentId = link.child_id;
  }

  db.prepare(`
    INSERT INTO student_progress (lesson_id, student_id, status, completed_at, updated_at)
    VALUES (?, ?, 'completed', datetime('now'), datetime('now'))
    ON CONFLICT(lesson_id, student_id) DO UPDATE SET
      status = 'completed',
      completed_at = COALESCE(student_progress.completed_at, datetime('now')),
      updated_at = datetime('now')
  `).run(lessonId, studentId);

  res.json({ ok: true, status: 'completed' });
});

// ==================== TEACHER DASHBOARD & PROGRESS ====================

app.get('/api/teacher/overview', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const isTeacher = req.user!.role === 'teacher';
  const classes = db
    .prepare(`
      SELECT c.*, (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) as student_count
      FROM learning_classes c
      ${isTeacher ? 'WHERE c.teacher_id = ? OR c.teacher_id IS NULL' : ''}
    `)
    .all(...(isTeacher ? [req.user!.id] : []));

  const mentorGroupsRaw = db
    .prepare(`
      SELECT mg.*, t.full_name as teacher_name, t.email as teacher_email
      FROM mentor_groups mg
      LEFT JOIN profiles t ON t.id = mg.teacher_id
      ${isTeacher ? 'WHERE mg.teacher_id = ?' : ''}
      ORDER BY mg.name ASC
    `)
    .all(...(isTeacher ? [req.user!.id] : [])) as Array<{ id: number }>;

  const mentorGroups = mentorGroupsRaw.map((g) => {
    const members = db
      .prepare(`
        SELECT mgm.*, par.full_name as parent_name, par.email as parent_email, par.phone as parent_phone,
               ch.full_name as child_name, ch.avatar_url as child_avatar_url,
               ch.grade_level as child_grade_level, ch.birth_date as child_birth_date, ch.bio as child_bio
        FROM mentor_group_members mgm
        JOIN profiles par ON par.id = mgm.parent_id
        JOIN profiles ch ON ch.id = mgm.child_id
        WHERE mgm.group_id = ?
        ORDER BY ch.full_name ASC
      `)
      .all(g.id);
    return { ...g, member_count: members.length, members };
  });

  const students = isTeacher
    ? db
        .prepare(`
          SELECT DISTINCT p.id, p.email, p.full_name, p.avatar_url, p.grade_level, p.bio, p.status,
                 par.id as parent_id, par.full_name as parent_name, par.email as parent_email, par.phone as parent_phone,
                 mg.name as group_name,
                 (SELECT COUNT(*) FROM student_progress sp WHERE sp.student_id = p.id AND sp.status = 'completed') as completed_count,
                 (SELECT COUNT(*) FROM lesson_access_logs lal WHERE lal.student_id = p.id) as access_count
          FROM mentor_group_members mgm
          JOIN mentor_groups mg ON mg.id = mgm.group_id
          JOIN profiles p ON p.id = mgm.child_id
          JOIN profiles par ON par.id = mgm.parent_id
          WHERE mg.teacher_id = ? AND p.status = 'approved'
          ORDER BY p.full_name ASC
        `)
        .all(req.user!.id)
    : db
        .prepare(`
          SELECT DISTINCT p.id, p.email, p.full_name, p.avatar_url, p.grade_level, p.bio, p.status,
                 par.id as parent_id, par.full_name as parent_name, par.email as parent_email, par.phone as parent_phone,
                 mg.name as group_name,
                 (SELECT COUNT(*) FROM student_progress sp WHERE sp.student_id = p.id AND sp.status = 'completed') as completed_count,
                 (SELECT COUNT(*) FROM lesson_access_logs lal WHERE lal.student_id = p.id) as access_count
          FROM profiles p
          LEFT JOIN parent_children pc ON pc.child_id = p.id
          LEFT JOIN profiles par ON par.id = pc.parent_id
          LEFT JOIN mentor_group_members mgm ON mgm.child_id = p.id
          LEFT JOIN mentor_groups mg ON mg.id = mgm.group_id
          WHERE p.role = 'student' AND p.status = 'approved'
          ORDER BY p.full_name ASC
        `)
        .all();

  const progressRecords = isTeacher
    ? db
        .prepare(`
          SELECT sp.*, l.title as lesson_title, s.name as subject_name, l.material_type, p.full_name as student_name
          FROM student_progress sp
          JOIN lessons l ON l.id = sp.lesson_id
          JOIN subjects s ON s.id = l.subject_id
          JOIN profiles p ON p.id = sp.student_id
          JOIN mentor_group_members mgm ON mgm.child_id = p.id
          JOIN mentor_groups mg ON mg.id = mgm.group_id
          WHERE mg.teacher_id = ?
          ORDER BY sp.updated_at DESC
          LIMIT 40
        `)
        .all(req.user!.id)
    : db
        .prepare(`
          SELECT sp.*, l.title as lesson_title, s.name as subject_name, l.material_type, p.full_name as student_name
          FROM student_progress sp
          JOIN lessons l ON l.id = sp.lesson_id
          JOIN subjects s ON s.id = l.subject_id
          JOIN profiles p ON p.id = sp.student_id
          ORDER BY sp.updated_at DESC
          LIMIT 40
        `)
        .all();

  const recentLogs = isTeacher
    ? db
        .prepare(`
          SELECT lal.*, l.title as lesson_title, s.name as subject_name, l.material_type, l.external_url,
                 p.full_name as user_name, p.role as user_role, sp.full_name as student_name
          FROM lesson_access_logs lal
          JOIN lessons l ON l.id = lal.lesson_id
          JOIN subjects s ON s.id = l.subject_id
          JOIN profiles p ON p.id = lal.user_id
          LEFT JOIN profiles sp ON sp.id = lal.student_id
          WHERE lal.student_id IN (
            SELECT mgm.child_id FROM mentor_group_members mgm
            JOIN mentor_groups mg ON mg.id = mgm.group_id
            WHERE mg.teacher_id = ?
          )
          ORDER BY lal.accessed_at DESC
          LIMIT 20
        `)
        .all(req.user!.id)
    : db
        .prepare(`
          SELECT lal.*, l.title as lesson_title, s.name as subject_name, l.material_type, l.external_url,
                 p.full_name as user_name, p.role as user_role, sp.full_name as student_name
          FROM lesson_access_logs lal
          JOIN lessons l ON l.id = lal.lesson_id
          JOIN subjects s ON s.id = l.subject_id
          JOIN profiles p ON p.id = lal.user_id
          LEFT JOIN profiles sp ON sp.id = lal.student_id
          ORDER BY lal.accessed_at DESC
          LIMIT 20
        `)
        .all();

  res.json({ classes, mentorGroups, students, progressRecords, recentLogs });
});

// ==================== PARENT & STUDENT LEARNING SUMMARY ====================

app.get('/api/learning/my-summary', requireAuth, requireApproved, requireRole('student', 'parent'), (req: AuthenticatedRequest, res) => {
  let studentId: number | null = null;
  let childProfile: UserProfile | null = null;

  if (req.user!.role === 'student') {
    studentId = req.user!.id;
    childProfile = req.user!;
  } else {
    const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(req.user!.id) as
      | { child_id: number }
      | undefined;
    if (link) {
      studentId = link.child_id;
      childProfile = getProfileById(link.child_id);
    }
  }

  if (!studentId) {
    return res.json({
      linked: false,
      child: null,
      progress: [],
      accessLogs: [],
      subjectStats: [],
    });
  }

  const progress = db
    .prepare(`
      SELECT sp.*, l.title as lesson_title, l.subject_id, s.name as subject_name, l.material_type
      FROM student_progress sp
      JOIN lessons l ON l.id = sp.lesson_id
      JOIN subjects s ON s.id = l.subject_id
      WHERE sp.student_id = ?
      ORDER BY sp.updated_at DESC
    `)
    .all(studentId);

  const accessLogs = db
    .prepare(`
      SELECT lal.*, l.title as lesson_title, s.name as subject_name, l.material_type, l.external_url,
             p.full_name as user_name, p.role as user_role
      FROM lesson_access_logs lal
      JOIN lessons l ON l.id = lal.lesson_id
      JOIN subjects s ON s.id = l.subject_id
      JOIN profiles p ON p.id = lal.user_id
      WHERE lal.student_id = ? OR lal.user_id = ?
      ORDER BY lal.accessed_at DESC
      LIMIT 30
    `)
    .all(studentId, studentId);

  const subjectStats = db
    .prepare(`
      SELECT s.name as label,
             COUNT(CASE WHEN sp.status = 'completed' THEN 1 END) as value
      FROM subjects s
      LEFT JOIN lessons l ON l.subject_id = s.id AND l.status = 'published'
      LEFT JOIN student_progress sp ON sp.lesson_id = l.id AND sp.student_id = ?
      WHERE s.is_active = 1
      GROUP BY s.id
      ORDER BY s.name ASC
      LIMIT 6
    `)
    .all(studentId);

  res.json({
    linked: true,
    child: childProfile,
    progress,
    accessLogs,
    subjectStats,
  });
});

// ==================== STUDENT SCHEDULES (JADWAL SISWA) ====================

const VALID_DAYS: ScheduleDay[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const VALID_COMPETENCIES: CompetencyLevel[] = ['Sangat Baik', 'Baik', 'Cukup', 'Perlu Pendampingan'];
const VALID_LEAVE_CATEGORIES: LeaveCategory[] = [
  'Sakit',
  'Izin Pribadi',
  'Dinas / Tugas Luar',
  'Keperluan Keluarga',
  'Lainnya',
];
const VALID_CALENDAR_CATEGORIES: CalendarEventCategory[] = [
  'Hari Besar / Nasional',
  'Hari Libur',
  'Ujian & Evaluasi',
  'Kegiatan Sekolah',
  'Pengingat Guru',
];

function isValidDateStr(raw: unknown): raw is string {
  return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
}

function isValidTimeStr(raw: unknown): raw is string {
  return typeof raw === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.trim());
}

app.get('/api/schedules', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const baseSelect = `
    SELECT sc.*, lc.name as class_name, sp.full_name as student_name,
           par.full_name as parent_name, sub.name as subject_name, cr.full_name as creator_name
    FROM student_schedules sc
    LEFT JOIN learning_classes lc ON lc.id = sc.class_id
    LEFT JOIN profiles sp ON sp.id = sc.student_id
    LEFT JOIN parent_children pc ON pc.child_id = sc.student_id
    LEFT JOIN profiles par ON par.id = pc.parent_id
    LEFT JOIN subjects sub ON sub.id = sc.subject_id
    LEFT JOIN profiles cr ON cr.id = sc.created_by
  `;

  let schedules: unknown[] = [];
  if (req.user!.role === 'admin') {
    schedules = db.prepare(`${baseSelect} ORDER BY sc.start_time ASC, sc.id DESC`).all();
  } else if (req.user!.role === 'teacher') {
    schedules = db
      .prepare(`
        ${baseSelect}
        WHERE sc.created_by = ?
           OR sc.student_id IN (
             SELECT mgm.child_id FROM mentor_group_members mgm
             JOIN mentor_groups mg ON mg.id = mgm.group_id
             WHERE mg.teacher_id = ?
           )
           OR (sc.student_id IS NULL)
        ORDER BY sc.start_time ASC, sc.id DESC
      `)
      .all(req.user!.id, req.user!.id);
  } else {
    let targetStudentId: number | null = null;
    if (req.user!.role === 'student') {
      targetStudentId = req.user!.id;
    } else if (req.user!.role === 'parent') {
      const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(req.user!.id) as
        | { child_id: number }
        | undefined;
      targetStudentId = link?.child_id ?? null;
    }

    if (!targetStudentId) {
      schedules = db
        .prepare(`${baseSelect} WHERE sc.class_id IS NULL AND sc.student_id IS NULL ORDER BY sc.start_time ASC`)
        .all();
    } else {
      schedules = db
        .prepare(`
          ${baseSelect}
          WHERE sc.student_id = ?
             OR sc.class_id IN (SELECT class_id FROM class_enrollments WHERE student_id = ?)
             OR (sc.class_id IS NULL AND sc.student_id IS NULL)
          ORDER BY sc.start_time ASC, sc.id DESC
        `)
        .all(targetStudentId, targetStudentId);
    }
  }

  res.json({ schedules });
});

app.post('/api/schedules', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const { title, class_id, student_id, subject_id, day_of_week, start_time, end_time, room_or_link, notes } =
    req.body ?? {};

  if (typeof title !== 'string' || title.trim().length < 2) {
    return res.status(400).json({ error: 'Judul jadwal minimal 2 karakter.' });
  }
  if (!VALID_DAYS.includes(day_of_week)) {
    return res.status(400).json({ error: 'Hari jadwal tidak valid.' });
  }
  if (!isValidTimeStr(start_time) || !isValidTimeStr(end_time)) {
    return res.status(400).json({ error: 'Format jam harus HH:MM (contoh: 07:30).' });
  }
  if (start_time.trim() >= end_time.trim()) {
    return res.status(400).json({ error: 'Jam selesai harus lebih besar dari jam mulai.' });
  }

  const cleanClassId = class_id ? Number(class_id) : null;
  const cleanStudentId = student_id ? Number(student_id) : null;
  const cleanSubjectId = subject_id ? Number(subject_id) : null;

  if (cleanStudentId) {
    const st = getProfileById(cleanStudentId);
    if (!st || st.role !== 'student') {
      return res.status(400).json({ error: 'Siswa yang dipilih tidak valid.' });
    }
  }

  const info = db
    .prepare(`
      INSERT INTO student_schedules (title, class_id, student_id, subject_id, day_of_week, start_time, end_time, room_or_link, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      title.trim(),
      cleanClassId,
      cleanStudentId,
      cleanSubjectId,
      day_of_week,
      start_time.trim(),
      end_time.trim(),
      typeof room_or_link === 'string' && room_or_link.trim() ? room_or_link.trim() : null,
      typeof notes === 'string' ? notes.trim() : '',
      req.user!.id
    );

  if (cleanStudentId) {
    const linkedParent = db.prepare('SELECT parent_id FROM parent_children WHERE child_id = ?').get(cleanStudentId) as
      | { parent_id: number }
      | undefined;
    if (linkedParent) {
      createNotification(
        linkedParent.parent_id,
        'Jadwal Belajar Anak Baru',
        `${req.user!.full_name} menambahkan jadwal "${title.trim()}" (${day_of_week}, ${start_time.trim()}–${end_time.trim()}).`
      );
    }
  }

  const created = db
    .prepare(`
      SELECT sc.*, lc.name as class_name, sp.full_name as student_name,
             par.full_name as parent_name, sub.name as subject_name, cr.full_name as creator_name
      FROM student_schedules sc
      LEFT JOIN learning_classes lc ON lc.id = sc.class_id
      LEFT JOIN profiles sp ON sp.id = sc.student_id
      LEFT JOIN parent_children pc ON pc.child_id = sc.student_id
      LEFT JOIN profiles par ON par.id = pc.parent_id
      LEFT JOIN subjects sub ON sub.id = sc.subject_id
      LEFT JOIN profiles cr ON cr.id = sc.created_by
      WHERE sc.id = ?
    `)
    .get(info.lastInsertRowid);

  res.status(201).json({ schedule: created });
});

app.put('/api/schedules/:id', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM student_schedules WHERE id = ?').get(id) as
    | { created_by: number | null }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.created_by !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat mengedit jadwal yang dibuatnya sendiri.' });
  }

  const { title, class_id, student_id, subject_id, day_of_week, start_time, end_time, room_or_link, notes } =
    req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 2) {
    return res.status(400).json({ error: 'Judul jadwal minimal 2 karakter.' });
  }
  if (!VALID_DAYS.includes(day_of_week)) {
    return res.status(400).json({ error: 'Hari jadwal tidak valid.' });
  }
  if (!isValidTimeStr(start_time) || !isValidTimeStr(end_time) || start_time.trim() >= end_time.trim()) {
    return res.status(400).json({ error: 'Rentang jam mulai dan selesai tidak valid.' });
  }

  db.prepare(`
    UPDATE student_schedules
    SET title = ?, class_id = ?, student_id = ?, subject_id = ?, day_of_week = ?,
        start_time = ?, end_time = ?, room_or_link = ?, notes = ?
    WHERE id = ?
  `).run(
    title.trim(),
    class_id ? Number(class_id) : null,
    student_id ? Number(student_id) : null,
    subject_id ? Number(subject_id) : null,
    day_of_week,
    start_time.trim(),
    end_time.trim(),
    typeof room_or_link === 'string' && room_or_link.trim() ? room_or_link.trim() : null,
    typeof notes === 'string' ? notes.trim() : '',
    id
  );

  const updated = db
    .prepare(`
      SELECT sc.*, lc.name as class_name, sp.full_name as student_name,
             sub.name as subject_name, cr.full_name as creator_name
      FROM student_schedules sc
      LEFT JOIN learning_classes lc ON lc.id = sc.class_id
      LEFT JOIN profiles sp ON sp.id = sc.student_id
      LEFT JOIN subjects sub ON sub.id = sc.subject_id
      LEFT JOIN profiles cr ON cr.id = sc.created_by
      WHERE sc.id = ?
    `)
    .get(id);

  res.json({ schedule: updated });
});

app.delete('/api/schedules/:id', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM student_schedules WHERE id = ?').get(id) as
    | { created_by: number | null }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.created_by !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat menghapus jadwal yang dibuatnya sendiri.' });
  }
  db.prepare('DELETE FROM student_schedules WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==================== SCHEDULE IMAGES (GAMBAR JADWAL KELAS KHUSUS) ====================

const SCHEDULE_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'schedules');
fs.mkdirSync(SCHEDULE_UPLOAD_DIR, { recursive: true });

const ALLOWED_SCHEDULE_EXTS: ScheduleImageExt[] = ['jpg', 'jpeg', 'png', 'webp'];
const SCHEDULE_MIME_MAP: Record<ScheduleImageExt, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const scheduleUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function hasValidScheduleImageMagicBytes(buffer: Buffer, ext: ScheduleImageExt): boolean {
  if (!buffer || buffer.length < 12) return false;
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'png':
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'webp':
      return (
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    default:
      return false;
  }
}

function resolveConfinedSchedulePath(storedName: string): string | null {
  const safeBase = path.basename(storedName);
  if (!safeBase || safeBase !== storedName) return null;
  const resolved = path.resolve(SCHEDULE_UPLOAD_DIR, safeBase);
  if (!resolved.startsWith(SCHEDULE_UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

interface ScheduleImageRow {
  id: number;
  title: string;
  period_label: string;
  description: string;
  class_id: number | null;
  class_name?: string | null;
  group_id: number | null;
  group_name?: string | null;
  student_id: number | null;
  student_name?: string | null;
  parent_name?: string | null;
  file_name: string;
  stored_name: string;
  file_ext: ScheduleImageExt;
  mime_type: string;
  file_size: number;
  uploaded_by: number | null;
  uploader_name?: string | null;
  created_at: string;
}

const SCHEDULE_IMAGE_BASE_SELECT = `
  SELECT si.*,
         lc.name as class_name,
         mg.name as group_name,
         st.full_name as student_name,
         par.full_name as parent_name,
         up.full_name as uploader_name
  FROM schedule_images si
  LEFT JOIN learning_classes lc ON lc.id = si.class_id
  LEFT JOIN mentor_groups mg ON mg.id = si.group_id
  LEFT JOIN profiles st ON st.id = si.student_id
  LEFT JOIN parent_children pc ON pc.child_id = si.student_id
  LEFT JOIN profiles par ON par.id = pc.parent_id
  LEFT JOIN profiles up ON up.id = si.uploaded_by
`;

function canAccessScheduleImage(user: UserProfile, img: ScheduleImageRow): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') {
    if (img.uploaded_by === user.id) return true;
    if (img.group_id === null && img.student_id === null && img.class_id === null) return true;
    if (img.class_id) {
      const teachesClass = db
        .prepare('SELECT 1 FROM learning_classes WHERE id = ? AND teacher_id = ?')
        .get(img.class_id, user.id);
      if (teachesClass) return true;
    }
    if (img.group_id) {
      const ownsGroup = db
        .prepare('SELECT 1 FROM mentor_groups WHERE id = ? AND teacher_id = ?')
        .get(img.group_id, user.id);
      if (ownsGroup) return true;
    }
    if (img.student_id) {
      const mentorsStudent = db
        .prepare(`
          SELECT 1 FROM mentor_group_members mgm
          JOIN mentor_groups mg ON mg.id = mgm.group_id
          WHERE mgm.child_id = ? AND mg.teacher_id = ?
        `)
        .get(img.student_id, user.id);
      if (mentorsStudent) return true;
    }
    return false;
  }

  if (user.role === 'parent') {
    if (img.group_id === null && img.student_id === null && img.class_id === null) return true;
    const childLink = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(user.id) as
      | { child_id: number }
      | undefined;
    if (img.student_id && childLink && img.student_id === childLink.child_id) return true;
    if (img.group_id) {
      const inGroup = db
        .prepare('SELECT 1 FROM mentor_group_members WHERE group_id = ? AND parent_id = ?')
        .get(img.group_id, user.id);
      if (inGroup) return true;
    }
    if (img.class_id && childLink) {
      const inClass = db
        .prepare('SELECT 1 FROM class_enrollments WHERE class_id = ? AND student_id = ?')
        .get(img.class_id, childLink.child_id);
      if (inClass) return true;
    }
    return false;
  }

  if (user.role === 'student') {
    if (img.group_id === null && img.student_id === null && img.class_id === null) return true;
    if (img.student_id === user.id) return true;
    if (img.group_id) {
      const inGroup = db
        .prepare('SELECT 1 FROM mentor_group_members WHERE group_id = ? AND child_id = ?')
        .get(img.group_id, user.id);
      if (inGroup) return true;
    }
    if (img.class_id) {
      const inClass = db
        .prepare('SELECT 1 FROM class_enrollments WHERE class_id = ? AND student_id = ?')
        .get(img.class_id, user.id);
      if (inClass) return true;
    }
    return false;
  }

  return false;
}

app.get('/api/schedule-images', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(`${SCHEDULE_IMAGE_BASE_SELECT} ORDER BY si.created_at DESC, si.id DESC`)
    .all() as ScheduleImageRow[];

  const visible = rows
    .filter((row) => canAccessScheduleImage(req.user!, row))
    .map(({ stored_name: _omitted, ...publicRow }) => publicRow);

  res.json({ scheduleImages: visible });
});

app.post(
  '/api/schedule-images',
  requireAuth,
  requireApproved,
  requireRole('teacher', 'admin'),
  (req, res, next) => {
    scheduleUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Ukuran gambar jadwal maksimal 10 MB.' });
        }
        return res.status(400).json({ error: 'Gagal memproses gambar jadwal.' });
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res) => {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'Pilih gambar jadwal berformat JPG, PNG, atau WEBP.' });
    }

    const { title, period_label, description, class_id, group_id, student_id } = req.body ?? {};
    if (typeof title !== 'string' || title.trim().length < 3) {
      return res.status(400).json({ error: 'Judul jadwal gambar minimal 3 karakter.' });
    }

    const originalName = path.basename(file.originalname || 'jadwal.jpg').replace(/[\r\n"]/g, '_');
    const rawExt = path.extname(originalName).toLowerCase().replace(/^\./, '');
    if (!ALLOWED_SCHEDULE_EXTS.includes(rawExt as ScheduleImageExt)) {
      return res.status(400).json({
        error: 'Format gambar tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.',
      });
    }
    const cleanExt = rawExt as ScheduleImageExt;

    if (!hasValidScheduleImageMagicBytes(file.buffer, cleanExt)) {
      return res.status(400).json({
        error: 'Isi berkas tidak sesuai dengan format gambar yang dipilih.',
      });
    }

    const classIdNum = class_id ? Number(class_id) : null;
    if (classIdNum) {
      const clsExists = db.prepare('SELECT id FROM learning_classes WHERE id = ?').get(classIdNum);
      if (!clsExists) return res.status(400).json({ error: 'Kelas tujuan tidak ditemukan.' });
    }

    const groupIdNum = group_id ? Number(group_id) : null;
    if (groupIdNum) {
      const grpExists = db.prepare('SELECT id FROM mentor_groups WHERE id = ?').get(groupIdNum);
      if (!grpExists) return res.status(400).json({ error: 'Kelompok pendampingan tidak ditemukan.' });
    }

    const studentIdNum = student_id ? Number(student_id) : null;
    if (studentIdNum) {
      const stExists = getProfileById(studentIdNum);
      if (!stExists || stExists.role !== 'student') {
        return res.status(400).json({ error: 'Anak / siswa tujuan tidak ditemukan.' });
      }
    }

    const storedName = `${crypto.randomUUID()}.${cleanExt}`;
    const targetPath = resolveConfinedSchedulePath(storedName);
    if (!targetPath) {
      return res.status(500).json({ error: 'Gagal menyiapkan lokasi penyimpanan aman.' });
    }

    fs.writeFileSync(targetPath, file.buffer);

    const mimeType = SCHEDULE_MIME_MAP[cleanExt];
    const cleanPeriod = typeof period_label === 'string' ? period_label.trim().slice(0, 120) : '';
    const info = db
      .prepare(`
        INSERT INTO schedule_images (
          title, period_label, description, class_id, group_id, student_id,
          file_name, stored_name, file_ext, mime_type, file_size, uploaded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        title.trim().slice(0, 180),
        cleanPeriod,
        typeof description === 'string' ? description.trim().slice(0, 1000) : '',
        classIdNum,
        groupIdNum,
        studentIdNum,
        originalName.slice(0, 180),
        storedName,
        cleanExt,
        mimeType,
        file.size,
        req.user!.id
      );

    // Notify targeted parents
    const parentIdsToNotify = new Set<number>();
    if (studentIdNum) {
      const linked = db.prepare('SELECT parent_id FROM parent_children WHERE child_id = ?').get(studentIdNum) as
        | { parent_id: number }
        | undefined;
      if (linked) parentIdsToNotify.add(linked.parent_id);
    } else if (groupIdNum) {
      const members = db
        .prepare('SELECT parent_id FROM mentor_group_members WHERE group_id = ?')
        .all(groupIdNum) as Array<{ parent_id: number }>;
      for (const m of members) parentIdsToNotify.add(m.parent_id);
    } else if (classIdNum) {
      const enrolledParents = db
        .prepare(`
          SELECT pc.parent_id FROM class_enrollments ce
          JOIN parent_children pc ON pc.child_id = ce.student_id
          WHERE ce.class_id = ?
        `)
        .all(classIdNum) as Array<{ parent_id: number }>;
      for (const ep of enrolledParents) parentIdsToNotify.add(ep.parent_id);
    } else {
      const allParents = db
        .prepare("SELECT id FROM profiles WHERE role = 'parent' AND status = 'approved'")
        .all() as Array<{ id: number }>;
      for (const p of allParents) parentIdsToNotify.add(p.id);
    }

    for (const pid of parentIdsToNotify) {
      createNotification(
        pid,
        'Gambar Jadwal Kelas Khusus Baru',
        `${req.user!.full_name} mengunggah jadwal "${title.trim()}"${cleanPeriod ? ` (${cleanPeriod})` : ''}.`
      );
    }

    const created = db
      .prepare(`${SCHEDULE_IMAGE_BASE_SELECT} WHERE si.id = ?`)
      .get(info.lastInsertRowid) as ScheduleImageRow;
    const { stored_name: _omitted, ...publicRow } = created;
    res.status(201).json({ scheduleImage: publicRow });
  }
);

app.get('/api/schedule-images/:id/file', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const img = db.prepare(`${SCHEDULE_IMAGE_BASE_SELECT} WHERE si.id = ?`).get(id) as ScheduleImageRow | undefined;
  if (!img) {
    return res.status(404).json({ error: 'Gambar jadwal tidak ditemukan.' });
  }
  if (!canAccessScheduleImage(req.user!, img)) {
    return res.status(403).json({ error: 'Anda tidak memiliki izin melihat gambar jadwal ini.' });
  }

  const filePath = resolveConfinedSchedulePath(img.stored_name);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Berkas gambar tidak ditemukan di server.' });
  }

  const isDownload = req.query.download === '1' || req.query.download === 'true';
  const asciiFallback = img.file_name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const disposition = isDownload ? 'attachment' : 'inline';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', img.mime_type || SCHEDULE_MIME_MAP[img.file_ext]);
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(img.file_name)}`
  );

  res.sendFile(filePath);
});

app.delete('/api/schedule-images/:id', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM schedule_images WHERE id = ?').get(id) as ScheduleImageRow | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Gambar jadwal tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.uploaded_by !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat menghapus gambar jadwal yang diunggah sendiri.' });
  }

  db.prepare('DELETE FROM schedule_images WHERE id = ?').run(id);
  const filePath = resolveConfinedSchedulePath(existing.stored_name);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore disk cleanup error
    }
  }
  res.json({ ok: true });
});

// ==================== LEARNING ACHIEVEMENTS (CAPAIAN BELAJAR) ====================

app.get('/api/achievements', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const baseSelect = `
    SELECT la.*, st.full_name as student_name, par.full_name as parent_name,
           sub.name as subject_name, tc.full_name as teacher_name
    FROM learning_achievements la
    JOIN profiles st ON st.id = la.student_id
    LEFT JOIN parent_children pc ON pc.child_id = la.student_id
    LEFT JOIN profiles par ON par.id = pc.parent_id
    LEFT JOIN subjects sub ON sub.id = la.subject_id
    LEFT JOIN profiles tc ON tc.id = la.teacher_id
  `;

  if (req.user!.role === 'admin') {
    const studentId = req.query.student_id ? Number(req.query.student_id) : null;
    const rows = studentId
      ? db.prepare(`${baseSelect} WHERE la.student_id = ? ORDER BY la.assessed_at DESC, la.id DESC`).all(studentId)
      : db.prepare(`${baseSelect} ORDER BY la.assessed_at DESC, la.id DESC`).all();
    return res.json({ achievements: rows });
  }

  if (req.user!.role === 'teacher') {
    const studentId = req.query.student_id ? Number(req.query.student_id) : null;
    const rows = studentId
      ? db
          .prepare(`
            ${baseSelect}
            WHERE la.student_id = ?
              AND (la.teacher_id = ? OR la.student_id IN (
                SELECT mgm.child_id FROM mentor_group_members mgm
                JOIN mentor_groups mg ON mg.id = mgm.group_id
                WHERE mg.teacher_id = ?
              ))
            ORDER BY la.assessed_at DESC, la.id DESC
          `)
          .all(studentId, req.user!.id, req.user!.id)
      : db
          .prepare(`
            ${baseSelect}
            WHERE la.teacher_id = ?
               OR la.student_id IN (
                 SELECT mgm.child_id FROM mentor_group_members mgm
                 JOIN mentor_groups mg ON mg.id = mgm.group_id
                 WHERE mg.teacher_id = ?
               )
            ORDER BY la.assessed_at DESC, la.id DESC
          `)
          .all(req.user!.id, req.user!.id);
    return res.json({ achievements: rows });
  }

  let targetStudentId: number | null = null;
  if (req.user!.role === 'student') {
    targetStudentId = req.user!.id;
  } else if (req.user!.role === 'parent') {
    const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(req.user!.id) as
      | { child_id: number }
      | undefined;
    targetStudentId = link?.child_id ?? null;
  }

  if (!targetStudentId) {
    return res.json({ achievements: [] });
  }

  const rows = db
    .prepare(`${baseSelect} WHERE la.student_id = ? ORDER BY la.assessed_at DESC, la.id DESC`)
    .all(targetStudentId);
  res.json({ achievements: rows });
});

app.post('/api/achievements', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const { student_id, subject_id, title, competency_level, score, period, notes, home_guidance, assessed_at } =
    req.body ?? {};

  const sId = Number(student_id);
  const student = getProfileById(sId);
  if (!student || student.role !== 'student') {
    return res.status(400).json({ error: 'Siswa wajib dipilih dengan benar.' });
  }
  if (typeof title !== 'string' || title.trim().length < 3) {
    return res.status(400).json({ error: 'Judul capaian belajar minimal 3 karakter.' });
  }
  if (!VALID_COMPETENCIES.includes(competency_level)) {
    return res.status(400).json({ error: 'Tingkat capaian belajar tidak valid.' });
  }

  let cleanScore: number | null = null;
  if (score !== null && score !== undefined && score !== '') {
    const num = Number(score);
    if (Number.isNaN(num) || num < 0 || num > 100) {
      return res.status(400).json({ error: 'Nilai capaian harus berada di rentang 0 sampai 100.' });
    }
    cleanScore = Math.round(num);
  }

  const cleanDate = isValidDateStr(assessed_at) ? assessed_at.trim() : new Date().toISOString().slice(0, 10);
  const cleanHomeGuidance = typeof home_guidance === 'string' ? home_guidance.trim().slice(0, 2000) : '';

  const info = db
    .prepare(`
      INSERT INTO learning_achievements (student_id, subject_id, teacher_id, title, competency_level, score, period, notes, home_guidance, assessed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      sId,
      subject_id ? Number(subject_id) : null,
      req.user!.id,
      title.trim(),
      competency_level,
      cleanScore,
      typeof period === 'string' && period.trim() ? period.trim() : 'Semester Berjalan',
      typeof notes === 'string' ? notes.trim() : '',
      cleanHomeGuidance,
      cleanDate
    );

  createNotification(
    sId,
    'Capaian Belajar Baru',
    `${req.user!.full_name} mencatat capaian belajar "${title.trim()}" (${competency_level}).`
  );

  const linkedParent = db.prepare('SELECT parent_id FROM parent_children WHERE child_id = ?').get(sId) as
    | { parent_id: number }
    | undefined;
  if (linkedParent) {
    createNotification(
      linkedParent.parent_id,
      'Laporan Perkembangan & Panduan Rumah',
      `${student.full_name} memperoleh catatan "${title.trim()}" (${competency_level})${
        cleanHomeGuidance ? ' beserta arahan aktivitas orang tua di rumah.' : '.'
      }`
    );
  }

  const created = db
    .prepare(`
      SELECT la.*, st.full_name as student_name, par.full_name as parent_name,
             sub.name as subject_name, tc.full_name as teacher_name
      FROM learning_achievements la
      JOIN profiles st ON st.id = la.student_id
      LEFT JOIN parent_children pc ON pc.child_id = la.student_id
      LEFT JOIN profiles par ON par.id = pc.parent_id
      LEFT JOIN subjects sub ON sub.id = la.subject_id
      LEFT JOIN profiles tc ON tc.id = la.teacher_id
      WHERE la.id = ?
    `)
    .get(info.lastInsertRowid);

  res.status(201).json({ achievement: created });
});

app.put('/api/achievements/:id', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM learning_achievements WHERE id = ?').get(id) as
    | { teacher_id: number | null }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Capaian belajar tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.teacher_id !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat mengedit capaian belajar yang dibuatnya sendiri.' });
  }

  const { student_id, subject_id, title, competency_level, score, period, notes, home_guidance, assessed_at } =
    req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 3) {
    return res.status(400).json({ error: 'Judul capaian belajar minimal 3 karakter.' });
  }
  if (!VALID_COMPETENCIES.includes(competency_level)) {
    return res.status(400).json({ error: 'Tingkat capaian tidak valid.' });
  }

  let cleanScore: number | null = null;
  if (score !== null && score !== undefined && score !== '') {
    const num = Number(score);
    if (Number.isNaN(num) || num < 0 || num > 100) {
      return res.status(400).json({ error: 'Nilai harus antara 0 dan 100.' });
    }
    cleanScore = Math.round(num);
  }

  const cleanHomeGuidance = typeof home_guidance === 'string' ? home_guidance.trim().slice(0, 2000) : '';

  db.prepare(`
    UPDATE learning_achievements
    SET student_id = COALESCE(?, student_id), subject_id = ?, title = ?, competency_level = ?,
        score = ?, period = ?, notes = ?, home_guidance = ?, assessed_at = ?
    WHERE id = ?
  `).run(
    student_id ? Number(student_id) : null,
    subject_id ? Number(subject_id) : null,
    title.trim(),
    competency_level,
    cleanScore,
    typeof period === 'string' && period.trim() ? period.trim() : 'Semester Berjalan',
    typeof notes === 'string' ? notes.trim() : '',
    cleanHomeGuidance,
    isValidDateStr(assessed_at) ? assessed_at.trim() : new Date().toISOString().slice(0, 10),
    id
  );

  const updated = db
    .prepare(`
      SELECT la.*, st.full_name as student_name, par.full_name as parent_name,
             sub.name as subject_name, tc.full_name as teacher_name
      FROM learning_achievements la
      JOIN profiles st ON st.id = la.student_id
      LEFT JOIN parent_children pc ON pc.child_id = la.student_id
      LEFT JOIN profiles par ON par.id = pc.parent_id
      LEFT JOIN subjects sub ON sub.id = la.subject_id
      LEFT JOIN profiles tc ON tc.id = la.teacher_id
      WHERE la.id = ?
    `)
    .get(id);

  res.json({ achievement: updated });
});

app.delete('/api/achievements/:id', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM learning_achievements WHERE id = ?').get(id) as
    | { teacher_id: number | null }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Capaian belajar tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.teacher_id !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat menghapus capaian belajar yang dibuatnya sendiri.' });
  }
  db.prepare('DELETE FROM learning_achievements WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==================== LEAVE REQUESTS (PENGAJUAN IZIN & ALASAN) ====================

app.get('/api/leave-requests', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const baseSelect = `
    SELECT lr.*, rq.full_name as requester_name, rq.role as requester_role,
           st.full_name as target_student_name, rv.full_name as reviewer_name,
           mg.name as group_name
    FROM leave_requests lr
    JOIN profiles rq ON rq.id = lr.requester_id
    LEFT JOIN profiles st ON st.id = lr.target_student_id
    LEFT JOIN profiles rv ON rv.id = lr.reviewed_by
    LEFT JOIN mentor_group_members mgm ON mgm.child_id = lr.target_student_id
    LEFT JOIN mentor_groups mg ON mg.id = mgm.group_id
  `;

  if (req.user!.role === 'admin') {
    const rows = db.prepare(`${baseSelect} ORDER BY lr.created_at DESC`).all();
    return res.json({ leaveRequests: rows });
  }

  if (req.user!.role === 'teacher') {
    const rows = db
      .prepare(`
        ${baseSelect}
        WHERE lr.requester_id = ? OR rq.role IN ('student', 'parent')
        ORDER BY lr.created_at DESC
      `)
      .all(req.user!.id);
    return res.json({ leaveRequests: rows });
  }

  if (req.user!.role === 'parent') {
    const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(req.user!.id) as
      | { child_id: number }
      | undefined;
    const rows = link
      ? db
          .prepare(`${baseSelect} WHERE lr.requester_id = ? OR lr.target_student_id = ? ORDER BY lr.created_at DESC`)
          .all(req.user!.id, link.child_id)
      : db.prepare(`${baseSelect} WHERE lr.requester_id = ? ORDER BY lr.created_at DESC`).all(req.user!.id);
    return res.json({ leaveRequests: rows });
  }

  const rows = db
    .prepare(`${baseSelect} WHERE lr.requester_id = ? OR lr.target_student_id = ? ORDER BY lr.created_at DESC`)
    .all(req.user!.id, req.user!.id);
  res.json({ leaveRequests: rows });
});

app.post('/api/leave-requests', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const { category, start_date, end_date, reason } = req.body ?? {};

  if (!VALID_LEAVE_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Kategori izin tidak valid.' });
  }
  if (!isValidDateStr(start_date) || !isValidDateStr(end_date)) {
    return res.status(400).json({ error: 'Tanggal mulai dan selesai wajib diisi (YYYY-MM-DD).' });
  }
  if (start_date.trim() > end_date.trim()) {
    return res.status(400).json({ error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
  }
  if (typeof reason !== 'string' || reason.trim().length < 5) {
    return res.status(400).json({ error: 'Alasan izin wajib diisi minimal 5 karakter.' });
  }

  let targetStudentId: number | null = null;
  if (req.user!.role === 'student') {
    targetStudentId = req.user!.id;
  } else if (req.user!.role === 'parent') {
    const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(req.user!.id) as
      | { child_id: number }
      | undefined;
    targetStudentId = link?.child_id ?? null;
  }

  const info = db
    .prepare(`
      INSERT INTO leave_requests (requester_id, target_student_id, category, start_date, end_date, reason, status)
      VALUES (?, ?, ?, ?, ?, ?, 'pending')
    `)
    .run(req.user!.id, targetStudentId, category, start_date.trim(), end_date.trim(), reason.trim());

  const targetStudent = targetStudentId ? getProfileById(targetStudentId) : null;
  const studentLabel = targetStudent ? ` (Siswa: ${targetStudent.full_name})` : '';

  // Notify admins
  const admins = db.prepare("SELECT id FROM profiles WHERE role = 'admin' AND status = 'approved'").all() as Array<{
    id: number;
  }>;
  for (const adm of admins) {
    if (adm.id !== req.user!.id) {
      createNotification(
        adm.id,
        'Pengajuan Izin Baru',
        `${req.user!.full_name}${studentLabel} mengajukan izin ${category} (${start_date.trim()} s.d. ${end_date.trim()}). Alasan: ${reason.trim()}`
      );
    }
  }

  // Notify assigned mentor teacher (and class teachers) when parent/student submits leave
  if (targetStudentId) {
    const mentorTeachers = db
      .prepare(`
        SELECT DISTINCT mg.teacher_id as id
        FROM mentor_group_members mgm
        JOIN mentor_groups mg ON mg.id = mgm.group_id
        WHERE mgm.child_id = ? AND mg.teacher_id IS NOT NULL
      `)
      .all(targetStudentId) as Array<{ id: number }>;

    const notifiedIds = new Set<number>();
    for (const mt of mentorTeachers) {
      if (mt.id !== req.user!.id && !notifiedIds.has(mt.id)) {
        notifiedIds.add(mt.id);
        createNotification(
          mt.id,
          'Izin Siswa Dampingan',
          `${targetStudent?.full_name || req.user!.full_name} izin ${category} (${start_date.trim()} s.d. ${end_date.trim()}). Alasan: ${reason.trim()}`
        );
      }
    }
  }

  const created = db
    .prepare(`
      SELECT lr.*, rq.full_name as requester_name, rq.role as requester_role,
             st.full_name as target_student_name, rv.full_name as reviewer_name,
             mg.name as group_name
      FROM leave_requests lr
      JOIN profiles rq ON rq.id = lr.requester_id
      LEFT JOIN profiles st ON st.id = lr.target_student_id
      LEFT JOIN profiles rv ON rv.id = lr.reviewed_by
      LEFT JOIN mentor_group_members mgm ON mgm.child_id = lr.target_student_id
      LEFT JOIN mentor_groups mg ON mg.id = mgm.group_id
      WHERE lr.id = ?
    `)
    .get(info.lastInsertRowid);

  res.status(201).json({ leaveRequest: created });
});

app.patch('/api/leave-requests/:id/review', requireAuth, requireApproved, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status, review_note } = req.body ?? {};
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status tinjauan harus approved atau rejected.' });
  }

  const existing = db
    .prepare(`
      SELECT lr.*, rq.role as requester_role
      FROM leave_requests lr
      JOIN profiles rq ON rq.id = lr.requester_id
      WHERE lr.id = ?
    `)
    .get(id) as ( { requester_id: number; requester_role: UserRole; category: string } ) | undefined;

  if (!existing) {
    return res.status(404).json({ error: 'Pengajuan izin tidak ditemukan.' });
  }
  if (existing.requester_id === req.user!.id) {
    return res.status(403).json({ error: 'Anda tidak dapat menyetujui pengajuan izin Anda sendiri.' });
  }
  if (req.user!.role === 'teacher' && !['student', 'parent'].includes(existing.requester_role)) {
    return res.status(403).json({ error: 'Guru hanya dapat meninjau pengajuan izin dari siswa atau orang tua.' });
  }

  db.prepare(`
    UPDATE leave_requests
    SET status = ?, reviewed_by = ?, review_note = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(status, req.user!.id, typeof review_note === 'string' && review_note.trim() ? review_note.trim() : null, id);

  createNotification(
    existing.requester_id,
    status === 'approved' ? 'Pengajuan Izin Disetujui' : 'Pengajuan Izin Ditolak',
    `Pengajuan izin ${existing.category} Anda telah ${status === 'approved' ? 'disetujui' : 'ditolak'} oleh ${req.user!.full_name}.`
  );

  const updated = db
    .prepare(`
      SELECT lr.*, rq.full_name as requester_name, rq.role as requester_role,
             st.full_name as target_student_name, rv.full_name as reviewer_name
      FROM leave_requests lr
      JOIN profiles rq ON rq.id = lr.requester_id
      LEFT JOIN profiles st ON st.id = lr.target_student_id
      LEFT JOIN profiles rv ON rv.id = lr.reviewed_by
      WHERE lr.id = ?
    `)
    .get(id);

  res.json({ leaveRequest: updated });
});

app.delete('/api/leave-requests/:id', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT requester_id, status FROM leave_requests WHERE id = ?').get(id) as
    | { requester_id: number; status: AccountStatus }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Pengajuan izin tidak ditemukan.' });
  }
  const isOwnerPending = existing.requester_id === req.user!.id && existing.status === 'pending';
  if (req.user!.role !== 'admin' && !isOwnerPending) {
    return res.status(403).json({ error: 'Anda hanya dapat membatalkan pengajuan izin milik sendiri yang masih menunggu.' });
  }
  db.prepare('DELETE FROM leave_requests WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==================== ANNUAL ACADEMIC CALENDAR (KALENDER PENGINGAT SETAHUN) ====================

app.get('/api/calendar-events', requireAuth, requireApproved, (req, res) => {
  const yearParam = typeof req.query.year === 'string' && /^\d{4}$/.test(req.query.year) ? req.query.year : null;
  let query = `
    SELECT ev.*, cr.full_name as creator_name
    FROM academic_calendar_events ev
    LEFT JOIN profiles cr ON cr.id = ev.created_by
  `;
  const params: unknown[] = [];
  if (yearParam) {
    query += ' WHERE substr(ev.event_date, 1, 4) = ?';
    params.push(yearParam);
  }
  query += ' ORDER BY ev.event_date ASC, ev.id ASC';
  const events = db.prepare(query).all(...params);
  res.json({ events });
});

app.post('/api/calendar-events', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const { title, event_date, end_date, category, description, remind_days_before } = req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 2) {
    return res.status(400).json({ error: 'Nama hari/agenda minimal 2 karakter.' });
  }
  if (!isValidDateStr(event_date)) {
    return res.status(400).json({ error: 'Tanggal mulai wajib diisi dengan format YYYY-MM-DD.' });
  }
  const cleanEnd = isValidDateStr(end_date) ? end_date.trim() : null;
  if (cleanEnd && cleanEnd < event_date.trim()) {
    return res.status(400).json({ error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
  }
  if (!VALID_CALENDAR_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Kategori pengingat kalender tidak valid.' });
  }
  const remindDays = Math.max(0, Math.min(30, Number(remind_days_before ?? 3) || 0));

  const info = db
    .prepare(`
      INSERT INTO academic_calendar_events (title, event_date, end_date, category, description, remind_days_before, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      title.trim(),
      event_date.trim(),
      cleanEnd,
      category,
      typeof description === 'string' ? description.trim() : '',
      remindDays,
      req.user!.id
    );

  const created = db
    .prepare(`
      SELECT ev.*, cr.full_name as creator_name
      FROM academic_calendar_events ev
      LEFT JOIN profiles cr ON cr.id = ev.created_by
      WHERE ev.id = ?
    `)
    .get(info.lastInsertRowid);

  res.status(201).json({ event: created });
});

app.put('/api/calendar-events/:id', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT created_by FROM academic_calendar_events WHERE id = ?').get(id) as
    | { created_by: number | null }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Agenda kalender tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.created_by !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat mengedit pengingat kalender yang dibuatnya sendiri.' });
  }

  const { title, event_date, end_date, category, description, remind_days_before } = req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 2) {
    return res.status(400).json({ error: 'Nama hari/agenda minimal 2 karakter.' });
  }
  if (!isValidDateStr(event_date) || !VALID_CALENDAR_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Tanggal atau kategori agenda tidak valid.' });
  }
  const cleanEnd = isValidDateStr(end_date) ? end_date.trim() : null;
  const remindDays = Math.max(0, Math.min(30, Number(remind_days_before ?? 3) || 0));

  db.prepare(`
    UPDATE academic_calendar_events
    SET title = ?, event_date = ?, end_date = ?, category = ?, description = ?, remind_days_before = ?
    WHERE id = ?
  `).run(
    title.trim(),
    event_date.trim(),
    cleanEnd,
    category,
    typeof description === 'string' ? description.trim() : '',
    remindDays,
    id
  );

  const updated = db
    .prepare(`
      SELECT ev.*, cr.full_name as creator_name
      FROM academic_calendar_events ev
      LEFT JOIN profiles cr ON cr.id = ev.created_by
      WHERE ev.id = ?
    `)
    .get(id);

  res.json({ event: updated });
});

app.delete('/api/calendar-events/:id', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT created_by FROM academic_calendar_events WHERE id = ?').get(id) as
    | { created_by: number | null }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Agenda kalender tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.created_by !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat menghapus pengingat kalender yang dibuatnya sendiri.' });
  }
  db.prepare('DELETE FROM academic_calendar_events WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==================== MENTOR GROUPS & MENTOR ASSIGNMENTS (SISTEM KELOMPOK) ====================

app.get('/api/mentor-groups', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const baseQuery = `
    SELECT mg.*, t.full_name as teacher_name, t.email as teacher_email
    FROM mentor_groups mg
    LEFT JOIN profiles t ON t.id = mg.teacher_id
  `;

  let groupsRaw: Array<{ id: number }> = [];
  if (req.user!.role === 'admin') {
    groupsRaw = db.prepare(`${baseQuery} ORDER BY mg.name ASC`).all() as Array<{ id: number }>;
  } else if (req.user!.role === 'teacher') {
    groupsRaw = db
      .prepare(`${baseQuery} WHERE mg.teacher_id = ? ORDER BY mg.name ASC`)
      .all(req.user!.id) as Array<{ id: number }>;
  } else if (req.user!.role === 'parent') {
    groupsRaw = db
      .prepare(`
        ${baseQuery}
        JOIN mentor_group_members mgm ON mgm.group_id = mg.id
        WHERE mgm.parent_id = ?
      `)
      .all(req.user!.id) as Array<{ id: number }>;
  }

  const groups = groupsRaw.map((g) => {
    const members = db
      .prepare(`
        SELECT mgm.*, par.full_name as parent_name, par.email as parent_email, par.phone as parent_phone,
               ch.full_name as child_name, ch.avatar_url as child_avatar_url,
               ch.grade_level as child_grade_level, ch.birth_date as child_birth_date, ch.bio as child_bio
        FROM mentor_group_members mgm
        JOIN profiles par ON par.id = mgm.parent_id
        JOIN profiles ch ON ch.id = mgm.child_id
        WHERE mgm.group_id = ?
        ORDER BY ch.full_name ASC
      `)
      .all(g.id);
    return { ...g, member_count: members.length, members };
  });

  res.json({ groups });
});

app.post('/api/mentor-groups', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const { name, teacher_id, description } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama kelompok pendampingan minimal 2 karakter.' });
  }
  const tId = teacher_id ? Number(teacher_id) : null;
  if (tId) {
    const teacher = getProfileById(tId);
    if (!teacher || teacher.role !== 'teacher') {
      return res.status(400).json({ error: 'Guru pendamping harus memiliki peran Guru.' });
    }
  }
  const info = db
    .prepare('INSERT INTO mentor_groups (name, teacher_id, description) VALUES (?, ?, ?)')
    .run(name.trim(), tId, typeof description === 'string' ? description.trim() : '');

  const created = db
    .prepare(`
      SELECT mg.*, t.full_name as teacher_name, t.email as teacher_email
      FROM mentor_groups mg
      LEFT JOIN profiles t ON t.id = mg.teacher_id
      WHERE mg.id = ?
    `)
    .get(info.lastInsertRowid);
  res.status(201).json({ group: created });
});

app.put('/api/mentor-groups/:id', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const { name, teacher_id, description } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Nama kelompok pendampingan minimal 2 karakter.' });
  }
  const tId = teacher_id ? Number(teacher_id) : null;
  if (tId) {
    const teacher = getProfileById(tId);
    if (!teacher || teacher.role !== 'teacher') {
      return res.status(400).json({ error: 'Guru pendamping harus memiliki peran Guru.' });
    }
  }
  const info = db
    .prepare('UPDATE mentor_groups SET name = ?, teacher_id = ?, description = ? WHERE id = ?')
    .run(name.trim(), tId, typeof description === 'string' ? description.trim() : '', id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Kelompok pendampingan tidak ditemukan.' });
  }
  res.json({ ok: true });
});

app.delete('/api/mentor-groups/:id', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM mentor_groups WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Kelompok pendampingan tidak ditemukan.' });
  }
  res.json({ ok: true });
});

app.post('/api/mentor-groups/:id/members', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const groupId = Number(req.params.id);
  const parentId = Number(req.body?.parent_id);

  const group = db
    .prepare(`
      SELECT mg.*, t.full_name as teacher_name
      FROM mentor_groups mg
      LEFT JOIN profiles t ON t.id = mg.teacher_id
      WHERE mg.id = ?
    `)
    .get(groupId) as { id: number; name: string; teacher_id: number | null; teacher_name: string | null } | undefined;
  if (!group) {
    return res.status(404).json({ error: 'Kelompok pendampingan tidak ditemukan.' });
  }

  const parent = getProfileById(parentId);
  if (!parent || parent.role !== 'parent') {
    return res.status(400).json({ error: 'Akun orang tua tidak valid.' });
  }

  const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(parentId) as
    | { child_id: number }
    | undefined;
  if (!link) {
    return res.status(400).json({ error: 'Orang tua tersebut belum memiliki data anak terhubung.' });
  }

  db.prepare(`
    INSERT INTO mentor_group_members (group_id, parent_id, child_id)
    VALUES (?, ?, ?)
    ON CONFLICT(parent_id) DO UPDATE SET group_id = excluded.group_id, child_id = excluded.child_id
  `).run(groupId, parentId, link.child_id);

  const child = getProfileById(link.child_id);
  createNotification(
    parentId,
    'Penugasan Guru Pendamping',
    `Anda tergabung dalam ${group.name}${group.teacher_name ? ` bersama Guru Pendamping ${group.teacher_name}` : ''}.`
  );
  if (group.teacher_id) {
    createNotification(
      group.teacher_id,
      'Anggota Kelompok Pendampingan Baru',
      `Ananda ${child?.full_name || 'Siswa'} (Orang Tua: ${parent.full_name}) ditambahkan ke ${group.name}.`
    );
  }

  res.json({ ok: true });
});

app.delete('/api/mentor-groups/:id/members/:parentId', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM mentor_group_members WHERE group_id = ? AND parent_id = ?').run(
    Number(req.params.id),
    Number(req.params.parentId)
  );
  res.json({ ok: true });
});

app.post('/api/admin/assign-mentor', requireAuth, requireApproved, requireRole('admin'), (req, res) => {
  const { parent_id, teacher_id, group_id } = req.body ?? {};
  const parentId = Number(parent_id);
  const parent = getProfileById(parentId);
  if (!parent || parent.role !== 'parent') {
    return res.status(400).json({ error: 'Akun orang tua tidak valid.' });
  }
  const link = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(parentId) as
    | { child_id: number }
    | undefined;
  if (!link) {
    return res.status(400).json({ error: 'Tambahkan/tautkan data anak untuk orang tua ini terlebih dahulu.' });
  }

  let targetGroupId: number | null = group_id ? Number(group_id) : null;
  let teacherName: string | null = null;
  let teacherIdNum: number | null = null;

  if (!targetGroupId && teacher_id) {
    const tId = Number(teacher_id);
    const teacher = getProfileById(tId);
    if (!teacher || teacher.role !== 'teacher') {
      return res.status(400).json({ error: 'Guru pendamping tidak valid.' });
    }
    teacherIdNum = teacher.id;
    teacherName = teacher.full_name;
    const existingGroup = db
      .prepare('SELECT id FROM mentor_groups WHERE teacher_id = ? ORDER BY id ASC LIMIT 1')
      .get(teacher.id) as { id: number } | undefined;
    if (existingGroup) {
      targetGroupId = existingGroup.id;
    } else {
      const gInfo = db
        .prepare('INSERT INTO mentor_groups (name, teacher_id, description) VALUES (?, ?, ?)')
        .run(`Kelompok ${teacher.full_name}`, teacher.id, `Kelompok pendampingan oleh ${teacher.full_name}.`);
      targetGroupId = Number(gInfo.lastInsertRowid);
    }
  } else if (targetGroupId) {
    const grp = db
      .prepare(`
        SELECT mg.id, mg.teacher_id, t.full_name as teacher_name
        FROM mentor_groups mg
        LEFT JOIN profiles t ON t.id = mg.teacher_id
        WHERE mg.id = ?
      `)
      .get(targetGroupId) as { id: number; teacher_id: number | null; teacher_name: string | null } | undefined;
    if (!grp) {
      return res.status(404).json({ error: 'Kelompok tidak ditemukan.' });
    }
    teacherIdNum = grp.teacher_id;
    teacherName = grp.teacher_name;
  }

  if (!targetGroupId) {
    db.prepare('DELETE FROM mentor_group_members WHERE parent_id = ?').run(parentId);
    return res.json({ ok: true });
  }

  db.prepare(`
    INSERT INTO mentor_group_members (group_id, parent_id, child_id)
    VALUES (?, ?, ?)
    ON CONFLICT(parent_id) DO UPDATE SET group_id = excluded.group_id, child_id = excluded.child_id
  `).run(targetGroupId, parentId, link.child_id);

  const child = getProfileById(link.child_id);
  createNotification(
    parentId,
    'Guru Pendamping Diperbarui',
    `Guru pendamping Anda sekarang adalah ${teacherName || 'Guru Terdaftar'}.`
  );
  if (teacherIdNum) {
    createNotification(
      teacherIdNum,
      'Penugasan Keluarga Dampingan',
      `Anda ditugaskan mendampingi ananda ${child?.full_name || 'Siswa'} (Orang Tua: ${parent.full_name}).`
    );
  }

  res.json({ ok: true });
});

// ==================== LEARNING HANDOUTS (UPLOAD & PRINT WORD / PDF / JPG) ====================

const HANDOUT_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'handouts');
fs.mkdirSync(HANDOUT_UPLOAD_DIR, { recursive: true });

const ALLOWED_HANDOUT_EXTS: HandoutFileExt[] = ['pdf', 'docx', 'doc', 'jpg', 'jpeg'];
const HANDOUT_MIME_MAP: Record<HandoutFileExt, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

const handoutUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function hasValidHandoutMagicBytes(buffer: Buffer, ext: HandoutFileExt): boolean {
  if (!buffer || buffer.length < 4) return false;
  switch (ext) {
    case 'pdf':
      return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'jpg':
    case 'jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'docx':
      return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
    case 'doc':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0xd0 &&
        buffer[1] === 0xcf &&
        buffer[2] === 0x11 &&
        buffer[3] === 0xe0 &&
        buffer[4] === 0xa1 &&
        buffer[5] === 0xb1 &&
        buffer[6] === 0x1a &&
        buffer[7] === 0xe1
      );
    default:
      return false;
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeDocxHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|input|textarea|button|meta|link|base)\b[^>]*>.*?<\/\1>/gis, '')
    .replace(/<(iframe|object|embed|meta|link|base|input)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(href|src)\s*=\s*(['"])\s*(?:javascript:|vbscript:|data:text\/html)[^'"]*\2/gi, ' $1="#"');
}

function resolveConfinedHandoutPath(storedName: string): string | null {
  const safeBase = path.basename(storedName);
  if (!safeBase || safeBase !== storedName) return null;
  const resolved = path.resolve(HANDOUT_UPLOAD_DIR, safeBase);
  if (!resolved.startsWith(HANDOUT_UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

interface HandoutRow {
  id: number;
  title: string;
  description: string;
  subject_id: number | null;
  subject_name?: string | null;
  group_id: number | null;
  group_name?: string | null;
  student_id: number | null;
  student_name?: string | null;
  parent_name?: string | null;
  file_name: string;
  stored_name: string;
  file_ext: HandoutFileExt;
  mime_type: string;
  file_size: number;
  uploaded_by: number | null;
  uploader_name?: string | null;
  created_at: string;
}

const HANDOUT_BASE_SELECT = `
  SELECT lh.*,
         sub.name as subject_name,
         mg.name as group_name,
         st.full_name as student_name,
         par.full_name as parent_name,
         up.full_name as uploader_name
  FROM learning_handouts lh
  LEFT JOIN subjects sub ON sub.id = lh.subject_id
  LEFT JOIN mentor_groups mg ON mg.id = lh.group_id
  LEFT JOIN profiles st ON st.id = lh.student_id
  LEFT JOIN parent_children pc ON pc.child_id = lh.student_id
  LEFT JOIN profiles par ON par.id = pc.parent_id
  LEFT JOIN profiles up ON up.id = lh.uploaded_by
`;

function canAccessHandout(user: UserProfile, handout: HandoutRow): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') {
    if (handout.uploaded_by === user.id) return true;
    if (handout.group_id === null && handout.student_id === null) return true;
    if (handout.group_id) {
      const ownsGroup = db
        .prepare('SELECT 1 FROM mentor_groups WHERE id = ? AND teacher_id = ?')
        .get(handout.group_id, user.id);
      if (ownsGroup) return true;
    }
    if (handout.student_id) {
      const mentorsStudent = db
        .prepare(`
          SELECT 1 FROM mentor_group_members mgm
          JOIN mentor_groups mg ON mg.id = mgm.group_id
          WHERE mgm.child_id = ? AND mg.teacher_id = ?
        `)
        .get(handout.student_id, user.id);
      if (mentorsStudent) return true;
    }
    return false;
  }

  if (user.role === 'parent') {
    if (handout.group_id === null && handout.student_id === null) return true;
    const childLink = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(user.id) as
      | { child_id: number }
      | undefined;
    if (handout.student_id && childLink && handout.student_id === childLink.child_id) return true;
    if (handout.group_id) {
      const inGroup = db
        .prepare('SELECT 1 FROM mentor_group_members WHERE group_id = ? AND parent_id = ?')
        .get(handout.group_id, user.id);
      if (inGroup) return true;
    }
    return false;
  }

  if (user.role === 'student') {
    if (handout.group_id === null && handout.student_id === null) return true;
    if (handout.student_id === user.id) return true;
    if (handout.group_id) {
      const inGroup = db
        .prepare('SELECT 1 FROM mentor_group_members WHERE group_id = ? AND child_id = ?')
        .get(handout.group_id, user.id);
      if (inGroup) return true;
    }
    return false;
  }

  return false;
}

app.get('/api/handouts', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(`${HANDOUT_BASE_SELECT} ORDER BY lh.created_at DESC, lh.id DESC`)
    .all() as HandoutRow[];

  const visible = rows
    .filter((row) => canAccessHandout(req.user!, row))
    .map(({ stored_name: _omitted, ...publicRow }) => publicRow);

  res.json({ handouts: visible });
});

app.post(
  '/api/handouts',
  requireAuth,
  requireApproved,
  requireRole('teacher', 'admin'),
  (req, res, next) => {
    handoutUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Ukuran file maksimal adalah 10 MB.' });
        }
        return res.status(400).json({ error: 'Gagal memproses file unggahan.' });
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res) => {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'Pilih file Word (.doc/.docx), PDF (.pdf), atau gambar JPG (.jpg).' });
    }

    const { title, description, subject_id, group_id, student_id } = req.body ?? {};
    if (typeof title !== 'string' || title.trim().length < 3) {
      return res.status(400).json({ error: 'Judul materi cetak minimal 3 karakter.' });
    }

    const originalName = path.basename(file.originalname || 'dokumen').replace(/[\r\n"]/g, '_');
    const rawExt = path.extname(originalName).toLowerCase().replace(/^\./, '');
    if (!ALLOWED_HANDOUT_EXTS.includes(rawExt as HandoutFileExt)) {
      return res.status(400).json({
        error: 'Format file tidak didukung. Hanya file Word (.doc, .docx), PDF (.pdf), atau JPG (.jpg, .jpeg) yang diizinkan.',
      });
    }
    const cleanExt = rawExt as HandoutFileExt;

    if (!hasValidHandoutMagicBytes(file.buffer, cleanExt)) {
      return res.status(400).json({
        error: 'Isi file tidak cocok dengan ekstensi yang dipilih. Pastikan file valid dan tidak rusak.',
      });
    }

    const subjectIdNum = subject_id ? Number(subject_id) : null;
    if (subjectIdNum) {
      const subExists = db.prepare('SELECT id FROM subjects WHERE id = ?').get(subjectIdNum);
      if (!subExists) {
        return res.status(400).json({ error: 'Mata pelajaran tidak ditemukan.' });
      }
    }

    const groupIdNum = group_id ? Number(group_id) : null;
    if (groupIdNum) {
      const grpExists = db.prepare('SELECT id FROM mentor_groups WHERE id = ?').get(groupIdNum);
      if (!grpExists) {
        return res.status(400).json({ error: 'Kelompok pendampingan tidak ditemukan.' });
      }
    }

    const studentIdNum = student_id ? Number(student_id) : null;
    if (studentIdNum) {
      const studentExists = getProfileById(studentIdNum);
      if (!studentExists || studentExists.role !== 'student') {
        return res.status(400).json({ error: 'Anak / siswa tujuan tidak ditemukan.' });
      }
    }

    const storedName = `${crypto.randomUUID()}.${cleanExt}`;
    const targetPath = resolveConfinedHandoutPath(storedName);
    if (!targetPath) {
      return res.status(500).json({ error: 'Gagal menyiapkan lokasi penyimpanan aman.' });
    }

    fs.writeFileSync(targetPath, file.buffer);

    const mimeType = HANDOUT_MIME_MAP[cleanExt];
    const info = db
      .prepare(`
        INSERT INTO learning_handouts (
          title, description, subject_id, group_id, student_id,
          file_name, stored_name, file_ext, mime_type, file_size, uploaded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        title.trim().slice(0, 180),
        typeof description === 'string' ? description.trim().slice(0, 1000) : '',
        subjectIdNum,
        groupIdNum,
        studentIdNum,
        originalName.slice(0, 180),
        storedName,
        cleanExt,
        mimeType,
        file.size,
        req.user!.id
      );

    // Notify targeted parents
    const parentIdsToNotify = new Set<number>();
    if (studentIdNum) {
      const linked = db.prepare('SELECT parent_id FROM parent_children WHERE child_id = ?').get(studentIdNum) as
        | { parent_id: number }
        | undefined;
      if (linked) parentIdsToNotify.add(linked.parent_id);
    } else if (groupIdNum) {
      const members = db
        .prepare('SELECT parent_id FROM mentor_group_members WHERE group_id = ?')
        .all(groupIdNum) as Array<{ parent_id: number }>;
      for (const m of members) parentIdsToNotify.add(m.parent_id);
    } else {
      const allParents = db
        .prepare("SELECT id FROM profiles WHERE role = 'parent' AND status = 'approved'")
        .all() as Array<{ id: number }>;
      for (const p of allParents) parentIdsToNotify.add(p.id);
    }

    for (const pid of parentIdsToNotify) {
      createNotification(
        pid,
        'File Materi Cetak Baru',
        `${req.user!.full_name} mengunggah file "${title.trim()}" (${cleanExt.toUpperCase()}) yang siap dilihat dan dicetak.`
      );
    }

    const created = db.prepare(`${HANDOUT_BASE_SELECT} WHERE lh.id = ?`).get(info.lastInsertRowid) as HandoutRow;
    const { stored_name: _omitted, ...publicRow } = created;
    res.status(201).json({ handout: publicRow });
  }
);

app.get('/api/handouts/:id/file', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const handout = db.prepare(`${HANDOUT_BASE_SELECT} WHERE lh.id = ?`).get(id) as HandoutRow | undefined;
  if (!handout) {
    return res.status(404).json({ error: 'File tidak ditemukan.' });
  }
  if (!canAccessHandout(req.user!, handout)) {
    return res.status(403).json({ error: 'Anda tidak memiliki izin mengakses file ini.' });
  }

  const filePath = resolveConfinedHandoutPath(handout.stored_name);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Berkas fisik tidak ditemukan pada server.' });
  }

  const isDownload = req.query.download === '1' || req.query.download === 'true';
  const asciiFallback = handout.file_name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const disposition = isDownload ? 'attachment' : 'inline';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', handout.mime_type || HANDOUT_MIME_MAP[handout.file_ext]);
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(handout.file_name)}`
  );

  res.sendFile(filePath);
});

app.get('/api/handouts/:id/print-preview', requireAuth, requireApproved, async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const handout = db.prepare(`${HANDOUT_BASE_SELECT} WHERE lh.id = ?`).get(id) as HandoutRow | undefined;
  if (!handout) {
    return res.status(404).json({ error: 'File tidak ditemukan.' });
  }
  if (!canAccessHandout(req.user!, handout)) {
    return res.status(403).json({ error: 'Anda tidak memiliki izin melihat file ini.' });
  }

  const filePath = resolveConfinedHandoutPath(handout.stored_name);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Berkas fisik tidak ditemukan pada server.' });
  }

  if (handout.file_ext === 'pdf') {
    return res.json({ kind: 'pdf' });
  }
  if (handout.file_ext === 'jpg' || handout.file_ext === 'jpeg') {
    return res.json({ kind: 'image' });
  }
  if (handout.file_ext === 'doc') {
    return res.json({
      kind: 'unsupported_doc',
      message:
        'Format Word lama (.doc) tidak dapat dirender langsung di browser. Silakan unduh file untuk membukanya dan mencetak lewat Microsoft Word atau LibreOffice, atau minta guru mengunggah ulang sebagai .docx / .pdf.',
    });
  }

  try {
    const result = await mammoth.convertToHtml({ path: filePath });
    const safeBodyHtml = sanitizeDocxHtml(result.value || '<p>(Dokumen kosong)</p>');
    const safeTitle = escapeHtml(handout.title);
    const safeMeta = escapeHtml(
      [handout.subject_name || 'Materi Umum', handout.uploader_name ? `Oleh ${handout.uploader_name}` : '']
        .filter(Boolean)
        .join(' · ')
    );

    const fullHtml = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { margin: 18mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 24px;
      line-height: 1.65;
      font-size: 14px;
    }
    .doc-header {
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .doc-title { font-size: 18px; font-weight: 700; margin: 0 0 4px 0; color: #172554; }
    .doc-meta { font-size: 12px; color: #475569; margin: 0; }
    img { max-width: 100%; height: auto; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    h1, h2, h3 { color: #172554; margin-top: 1.2em; margin-bottom: 0.4em; }
    p { margin: 0.5em 0; }
  </style>
</head>
<body>
  <div class="doc-header">
    <h1 class="doc-title">${safeTitle}</h1>
    <p class="doc-meta">${safeMeta}</p>
  </div>
  <div class="doc-content">${safeBodyHtml}</div>
</body>
</html>`;

    return res.json({ kind: 'html', html: fullHtml });
  } catch (err) {
    console.error('Mammoth convert error:', err);
    return res.status(500).json({ error: 'Gagal memproses isi dokumen Word (.docx).' });
  }
});

app.delete('/api/handouts/:id', requireAuth, requireApproved, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM learning_handouts WHERE id = ?').get(id) as HandoutRow | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'File tidak ditemukan.' });
  }
  if (req.user!.role === 'teacher' && existing.uploaded_by !== req.user!.id) {
    return res.status(403).json({ error: 'Guru hanya dapat menghapus file yang diunggah sendiri.' });
  }

  db.prepare('DELETE FROM learning_handouts WHERE id = ?').run(id);
  const filePath = resolveConfinedHandoutPath(existing.stored_name);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore disk cleanup error after DB removal
    }
  }
  res.json({ ok: true });
});

// ==================== AI ASSISTANT ====================

app.get('/api/ai/status', requireAuth, requireApproved, (_req, res) => {
  res.json({ configured: isAiConfigured() });
});

app.post('/api/ai/chat', requireAuth, requireApproved, async (req: AuthenticatedRequest, res) => {
  if (!isAiConfigured()) {
    return res.status(503).json({
      configured: false,
      error: 'AI Assistant belum diaktifkan karena GEMINI_API_KEY belum dikonfigurasi pada server.',
    });
  }

  const { message, history } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
  }

  const cleanHistory = Array.isArray(history)
    ? history
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
        .map((h) => ({ role: h.role as 'user' | 'assistant', content: h.content.slice(0, 1500) }))
    : [];

  try {
    const reply = await generateAiAssistantReply({
      message: message.trim().slice(0, 2000),
      history: cleanHistory,
      userRole: req.user!.role,
      userName: req.user!.full_name,
    });
    res.json({ reply, configured: true });
  } catch (err: unknown) {
    console.error('Gemini AI error:', err);
    const errMsg = err instanceof Error ? err.message : 'Terjadi kendala saat menghubungi layanan AI.';
    res.status(502).json({ error: errMsg, configured: true });
  }
});

// ==================== EMERGENCY CALLS & ALERTS TO WALI SANTRI ====================

function getEnrichedCallById(callId: number) {
  return db
    .prepare(`
      SELECT ec.*,
             caller.full_name as caller_name, caller.role as caller_role, caller.avatar_url as caller_avatar_url,
             COALESCE(ec.caller_phone, caller.phone) as caller_phone,
             par.full_name as target_parent_name, par.phone as target_parent_phone, par.avatar_url as target_parent_avatar_url,
             stu.full_name as student_name, stu.avatar_url as student_avatar_url
      FROM emergency_calls ec
      JOIN profiles caller ON caller.id = ec.caller_id
      JOIN profiles par ON par.id = ec.target_parent_id
      LEFT JOIN profiles stu ON stu.id = ec.student_id
      WHERE ec.id = ?
    `)
    .get(callId);
}

app.get('/api/calls', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const baseSql = `
    SELECT ec.*,
           caller.full_name as caller_name, caller.role as caller_role, caller.avatar_url as caller_avatar_url,
           COALESCE(ec.caller_phone, caller.phone) as caller_phone,
           par.full_name as target_parent_name, par.phone as target_parent_phone, par.avatar_url as target_parent_avatar_url,
           stu.full_name as student_name, stu.avatar_url as student_avatar_url
    FROM emergency_calls ec
    JOIN profiles caller ON caller.id = ec.caller_id
    JOIN profiles par ON par.id = ec.target_parent_id
    LEFT JOIN profiles stu ON stu.id = ec.student_id
  `;

  if (req.user!.role === 'admin') {
    const calls = db.prepare(`${baseSql} ORDER BY ec.created_at DESC LIMIT 60`).all();
    return res.json({ calls });
  }
  if (req.user!.role === 'teacher') {
    const calls = db
      .prepare(`
        ${baseSql}
        WHERE ec.caller_id = ?
           OR ec.target_parent_id IN (
             SELECT mgm.parent_id
             FROM mentor_group_members mgm
             JOIN mentor_groups mg ON mg.id = mgm.group_id
             WHERE mg.teacher_id = ?
           )
        ORDER BY ec.created_at DESC
        LIMIT 60
      `)
      .all(req.user!.id, req.user!.id);
    return res.json({ calls });
  }
  if (req.user!.role === 'parent') {
    const calls = db
      .prepare(`${baseSql} WHERE ec.target_parent_id = ? ORDER BY ec.created_at DESC LIMIT 40`)
      .all(req.user!.id);
    return res.json({ calls });
  }
  return res.json({ calls: [] });
});

app.post('/api/calls', requireAuth, requireApproved, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const { target_parent_id, student_id, severity, reason, caller_phone } = req.body ?? {};
  const parentId = Number(target_parent_id);
  if (!Number.isInteger(parentId) || parentId <= 0) {
    return res.status(400).json({ error: 'Wali santri tujuan harus dipilih.' });
  }

  const parent = getProfileById(parentId);
  if (!parent || parent.role !== 'parent' || parent.status !== 'approved') {
    return res.status(404).json({ error: 'Akun wali santri tidak ditemukan atau belum aktif.' });
  }

  if (req.user!.role === 'teacher') {
    const allowed = db
      .prepare(`
        SELECT 1 FROM mentor_group_members mgm
        JOIN mentor_groups mg ON mg.id = mgm.group_id
        WHERE mg.teacher_id = ? AND mgm.parent_id = ?
        LIMIT 1
      `)
      .get(req.user!.id, parentId);
    if (!allowed) {
      return res.status(403).json({ error: 'Guru hanya dapat menghubungi wali santri pada kelompok pendampingannya.' });
    }
  }

  const cleanReason = typeof reason === 'string' ? reason.trim() : '';
  if (cleanReason.length < 3 || cleanReason.length > 500) {
    return res.status(400).json({ error: 'Alasan panggilan harus diisi (3–500 karakter).' });
  }

  const cleanSeverity = severity === 'info' ? 'info' : 'urgent';
  let resolvedStudentId: number | null = student_id ? Number(student_id) : null;
  if (!resolvedStudentId) {
    const linked = db.prepare('SELECT child_id FROM parent_children WHERE parent_id = ?').get(parentId) as
      | { child_id: number }
      | undefined;
    resolvedStudentId = linked?.child_id ?? null;
  }

  const cleanCallerPhone =
    typeof caller_phone === 'string' && caller_phone.trim()
      ? caller_phone.trim().slice(0, 30)
      : req.user!.phone ?? null;

  const info = db
    .prepare(`
      INSERT INTO emergency_calls (caller_id, target_parent_id, student_id, severity, reason, caller_phone, status)
      VALUES (?, ?, ?, ?, ?, ?, 'ringing')
    `)
    .run(req.user!.id, parentId, resolvedStudentId, cleanSeverity, cleanReason, cleanCallerPhone);

  const enriched = getEnrichedCallById(Number(info.lastInsertRowid)) as {
    id: number;
    student_name?: string | null;
    caller_name: string;
  };

  const title =
    cleanSeverity === 'urgent'
      ? `Panggilan Darurat Sekolah (${req.user!.full_name})`
      : `Panggilan dari Sekolah (${req.user!.full_name})`;
  const childLabel = enriched.student_name ? ` terkait ananda ${enriched.student_name}` : '';
  createNotification(parentId, title, `${cleanReason}${childLabel}`);
  pushRealtimeEvent(parentId, 'call:incoming', enriched);

  res.status(201).json({ call: enriched });
});

app.patch('/api/calls/:id/acknowledge', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM emergency_calls WHERE id = ?').get(id) as
    | { id: number; caller_id: number; target_parent_id: number; status: string }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Data panggilan tidak ditemukan.' });
  }
  if (req.user!.id !== existing.target_parent_id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Anda tidak memiliki izin mengonfirmasi panggilan ini.' });
  }
  if (existing.status === 'ringing') {
    db.prepare(`UPDATE emergency_calls SET status = 'acknowledged', acknowledged_at = datetime('now') WHERE id = ?`).run(id);
  }
  const updated = getEnrichedCallById(id);
  pushRealtimeEvent(existing.caller_id, 'call:updated', updated);
  pushRealtimeEvent(existing.target_parent_id, 'call:updated', updated);
  res.json({ call: updated });
});

app.patch('/api/calls/:id/end', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM emergency_calls WHERE id = ?').get(id) as
    | { id: number; caller_id: number; target_parent_id: number }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Data panggilan tidak ditemukan.' });
  }
  if (req.user!.id !== existing.caller_id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Hanya pemanggil atau administrator yang dapat menutup panggilan.' });
  }
  db.prepare(`UPDATE emergency_calls SET status = 'ended', ended_at = datetime('now') WHERE id = ?`).run(id);
  const updated = getEnrichedCallById(id);
  pushRealtimeEvent(existing.caller_id, 'call:updated', updated);
  pushRealtimeEvent(existing.target_parent_id, 'call:updated', updated);
  res.json({ call: updated });
});

// ==================== ADMIN BROADCAST NOTIFICATIONS ====================

app.post('/api/admin/notifications/broadcast', requireAuth, requireApproved, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const { title, message, target_role } = req.body ?? {};
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanMessage = typeof message === 'string' ? message.trim() : '';
  if (cleanTitle.length < 2 || cleanTitle.length > 120) {
    return res.status(400).json({ error: 'Judul pengumuman harus 2–120 karakter.' });
  }
  if (cleanMessage.length < 3 || cleanMessage.length > 600) {
    return res.status(400).json({ error: 'Isi pengumuman harus 3–600 karakter.' });
  }

  let query = "SELECT id FROM profiles WHERE status = 'approved' AND id != ?";
  const params: unknown[] = [req.user!.id];
  if (target_role && ['teacher', 'parent', 'student'].includes(target_role)) {
    query += ' AND role = ?';
    params.push(target_role);
  }
  const recipients = db.prepare(query).all(...params) as Array<{ id: number }>;
  for (const r of recipients) {
    createNotification(r.id, cleanTitle, cleanMessage);
  }
  res.status(201).json({ ok: true, sent_count: recipients.length });
});

// ==================== BIRTHDAYS & GREETINGS (ANAK, GURU, ORANG TUA) ====================

function syncTodayBirthdayAutoGreetings() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const todayMd = `-${mm}-${dd}`;

  const birthdayUsers = db
    .prepare(`
      SELECT p.id, p.full_name, p.role, pc.parent_id
      FROM profiles p
      LEFT JOIN parent_children pc ON pc.child_id = p.id
      WHERE p.status = 'approved'
        AND p.birth_date IS NOT NULL
        AND substr(p.birth_date, 5) = ?
    `)
    .all(todayMd) as Array<{ id: number; full_name: string; role: UserRole; parent_id: number | null }>;

  for (const u of birthdayUsers) {
    const already = db
      .prepare('SELECT id FROM birthday_greetings_log WHERE user_id = ? AND year = ? AND is_auto = 1')
      .get(u.id, currentYear);
    if (already) continue;

    const greetingMsg =
      u.role === 'student'
        ? `Selamat ulang tahun untuk ananda ${u.full_name}! Semoga tumbuh sehat, ceria, dan semakin semangat belajar bersama Ruang Belajar.`
        : `Selamat ulang tahun, ${u.full_name}! Semoga selalu diberi kesehatan, kebahagiaan, dan keberkahan setiap hari.`;

    db.prepare(`
      INSERT OR IGNORE INTO birthday_greetings_log (user_id, year, is_auto, greeted_by, message)
      VALUES (?, ?, 1, NULL, ?)
    `).run(u.id, currentYear, greetingMsg);

    createNotification(u.id, `Selamat Ulang Tahun, ${u.full_name}!`, greetingMsg);
    if (u.role === 'student' && u.parent_id) {
      createNotification(u.parent_id, `Selamat Ulang Tahun untuk ${u.full_name}!`, greetingMsg);
    }
  }
}

app.get('/api/birthdays', requireAuth, requireApproved, (req: AuthenticatedRequest, res) => {
  syncTodayBirthdayAutoGreetings();

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const currentYear = now.getFullYear();

  const greetedRows = db
    .prepare('SELECT DISTINCT user_id FROM birthday_greetings_log WHERE year = ?')
    .all(currentYear) as Array<{ user_id: number }>;
  const greetedSet = new Set(greetedRows.map((r) => r.user_id));

  let rows: Array<{
    id: number;
    full_name: string;
    role: UserRole;
    avatar_url: string | null;
    birth_date: string;
    grade_level: string | null;
    parent_id: number | null;
    parent_name: string | null;
  }> = [];

  if (req.user!.role === 'admin') {
    rows = db
      .prepare(`
        SELECT p.id, p.full_name, p.role, p.avatar_url, p.birth_date, p.grade_level,
               par.id as parent_id, par.full_name as parent_name
        FROM profiles p
        LEFT JOIN parent_children pc ON pc.child_id = p.id
        LEFT JOIN profiles par ON par.id = pc.parent_id
        WHERE p.status = 'approved' AND p.birth_date IS NOT NULL
      `)
      .all() as typeof rows;
  } else if (req.user!.role === 'teacher') {
    rows = db
      .prepare(`
        SELECT DISTINCT p.id, p.full_name, p.role, p.avatar_url, p.birth_date, p.grade_level,
               par.id as parent_id, par.full_name as parent_name
        FROM profiles p
        LEFT JOIN parent_children pc ON pc.child_id = p.id
        LEFT JOIN profiles par ON par.id = pc.parent_id
        WHERE p.status = 'approved'
          AND p.birth_date IS NOT NULL
          AND (
            p.role IN ('teacher', 'admin')
            OR p.id IN (
              SELECT mgm.child_id FROM mentor_group_members mgm
              JOIN mentor_groups mg ON mg.id = mgm.group_id
              WHERE mg.teacher_id = ?
            )
            OR p.id IN (
              SELECT mgm.parent_id FROM mentor_group_members mgm
              JOIN mentor_groups mg ON mg.id = mgm.group_id
              WHERE mg.teacher_id = ?
            )
          )
      `)
      .all(req.user!.id, req.user!.id) as typeof rows;
  } else if (req.user!.role === 'parent') {
    rows = db
      .prepare(`
        SELECT DISTINCT p.id, p.full_name, p.role, p.avatar_url, p.birth_date, p.grade_level,
               par.id as parent_id, par.full_name as parent_name
        FROM profiles p
        LEFT JOIN parent_children pc ON pc.child_id = p.id
        LEFT JOIN profiles par ON par.id = pc.parent_id
        WHERE p.status = 'approved'
          AND p.birth_date IS NOT NULL
          AND (
            p.id = ?
            OR p.id IN (SELECT child_id FROM parent_children WHERE parent_id = ?)
            OR p.id IN (
              SELECT mg.teacher_id FROM mentor_group_members mgm
              JOIN mentor_groups mg ON mg.id = mgm.group_id
              WHERE mgm.parent_id = ? AND mg.teacher_id IS NOT NULL
            )
          )
      `)
      .all(req.user!.id, req.user!.id, req.user!.id) as typeof rows;
  } else {
    rows = db
      .prepare(`
        SELECT p.id, p.full_name, p.role, p.avatar_url, p.birth_date, p.grade_level,
               par.id as parent_id, par.full_name as parent_name
        FROM profiles p
        LEFT JOIN parent_children pc ON pc.child_id = p.id
        LEFT JOIN profiles par ON par.id = pc.parent_id
        WHERE p.status = 'approved' AND p.birth_date IS NOT NULL AND p.id = ?
      `)
      .all(req.user!.id) as typeof rows;
  }

  const entries = rows
    .map((r) => {
      const parts = r.birth_date.split('-').map(Number);
      if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
      const [bYear, bMonth, bDay] = parts;
      let targetYear = currentYear;
      let nextBday = new Date(targetYear, bMonth - 1, bDay);
      if (nextBday.getTime() < todayStart.getTime()) {
        targetYear += 1;
        nextBday = new Date(targetYear, bMonth - 1, bDay);
      }
      const daysUntil = Math.round((nextBday.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
      return {
        user_id: r.id,
        full_name: r.full_name,
        role: r.role,
        avatar_url: r.avatar_url,
        birth_date: r.birth_date,
        age_turning: bYear > 1920 ? targetYear - bYear : null,
        days_until: daysUntil,
        is_today: daysUntil === 0,
        parent_id: r.parent_id,
        parent_name: r.parent_name,
        grade_level: r.grade_level,
        greeted_this_year: greetedSet.has(r.id),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.days_until - b.days_until || a.full_name.localeCompare(b.full_name));

  res.json({
    today: entries.filter((e) => e.is_today),
    upcoming: entries.filter((e) => !e.is_today && e.days_until <= 60),
    all: entries,
  });
});

app.post('/api/birthdays/:userId/greet', requireAuth, requireApproved, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.userId);
  const target = getProfileById(targetId);
  if (!target || target.status !== 'approved') {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
  }

  if (req.user!.role === 'teacher' && target.role !== 'teacher' && target.role !== 'admin') {
    const allowed = db
      .prepare(`
        SELECT 1 FROM mentor_group_members mgm
        JOIN mentor_groups mg ON mg.id = mgm.group_id
        WHERE mg.teacher_id = ? AND (mgm.child_id = ? OR mgm.parent_id = ?)
        LIMIT 1
      `)
      .get(req.user!.id, targetId, targetId);
    if (!allowed) {
      return res.status(403).json({ error: 'Guru hanya dapat mengirim ucapan ke rekan guru atau kelompoknya.' });
    }
  }

  const customMsg = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const finalMsg =
    customMsg.length >= 3
      ? customMsg.slice(0, 400)
      : target.role === 'student'
      ? `Selamat ulang tahun untuk ananda ${target.full_name}! Doa terbaik dari ${req.user!.full_name} agar selalu ceria dan bersemangat belajar.`
      : `Selamat ulang tahun untuk ${target.full_name}! Salam hangat dan doa terbaik dari ${req.user!.full_name}.`;

  const year = new Date().getFullYear();
  db.prepare(`
    INSERT INTO birthday_greetings_log (user_id, year, is_auto, greeted_by, message)
    VALUES (?, ?, 0, ?, ?)
  `).run(target.id, year, req.user!.id, finalMsg);

  createNotification(target.id, `Ucapan Ulang Tahun dari ${req.user!.full_name}`, finalMsg);
  if (target.role === 'student') {
    const linked = db.prepare('SELECT parent_id FROM parent_children WHERE child_id = ?').get(target.id) as
      | { parent_id: number }
      | undefined;
    if (linked) {
      createNotification(
        linked.parent_id,
        `Ucapan Ulang Tahun untuk ${target.full_name}`,
        `${req.user!.full_name}: "${finalMsg}"`
      );
    }
  }

  res.status(201).json({ ok: true, message: finalMsg });
});

// ==================== VITE / STATIC SERVER & WEBSOCKET SETUP ====================

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, userId: number) => {
    let set = wsClients.get(userId);
    if (!set) {
      set = new Set();
      wsClients.set(userId, set);
    }
    set.add(ws);

    ws.send(JSON.stringify({ event: 'ws:connected', data: { userId } }));

    ws.on('close', () => {
      const current = wsClients.get(userId);
      if (current) {
        current.delete(ws);
        if (current.size === 0) wsClients.delete(userId);
      }
    });

    ws.on('error', () => {
      const current = wsClients.get(userId);
      if (current) {
        current.delete(ws);
        if (current.size === 0) wsClients.delete(userId);
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      return;
    }

    const tokenParam = url.searchParams.get('token')?.trim() || '';
    const payload = tokenParam ? verifyToken(tokenParam) : null;
    if (!payload) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    const user = getProfileById(payload.sub);
    if (!user || user.status !== 'approved') {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, user.id);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ruang Belajar server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export { app, initDatabase };
export default app;
