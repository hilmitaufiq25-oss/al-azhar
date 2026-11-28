import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from './Toast.tsx';
import { Modal } from './Modal.tsx';
import type { CompetencyLevel, LearningAchievement, Subject } from '../types/index.ts';

const COMPETENCY_OPTIONS: CompetencyLevel[] = ['Sangat Baik', 'Baik', 'Cukup', 'Perlu Pendampingan'];

interface StudentOption {
  id: number;
  full_name: string;
  email: string;
  grade_level: string | null;
  parent_name?: string | null;
  group_name?: string | null;
}

export function LearningAchievementsView() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();
  const canManage = user?.role === 'teacher' || user?.role === 'admin';

  const [loading, setLoading] = useState(true);
  const [achievements, setAchievements] = useState<LearningAchievement[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | CompetencyLevel>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LearningAchievement | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [studentId, setStudentId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [competencyLevel, setCompetencyLevel] = useState<CompetencyLevel>('Baik');
  const [score, setScore] = useState('');
  const [period, setPeriod] = useState('Semester Ganjil 2026');
  const [assessedAt, setAssessedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [homeGuidance, setHomeGuidance] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const requests: Array<Promise<unknown>> = [
        apiFetch<{ achievements: LearningAchievement[] }>('/api/achievements'),
        apiFetch<{ subjects: Subject[] }>('/api/subjects'),
      ];
      if (canManage) {
        requests.push(apiFetch<{ students: StudentOption[] }>('/api/teacher/overview'));
      }
      const results = await Promise.all(requests);
      const achRes = results[0] as { achievements: LearningAchievement[] };
      const subRes = results[1] as { subjects: Subject[] };
      setAchievements(achRes.achievements);
      setSubjects(subRes.subjects);
      if (canManage && results[2]) {
        const ovRes = results[2] as { students: StudentOption[] };
        setStudents(ovRes.students || []);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat capaian belajar.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, canManage, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditing(null);
    setFormError(null);
    setStudentId(students[0] ? String(students[0].id) : '');
    setSubjectId('');
    setTitle('');
    setCompetencyLevel('Baik');
    setScore('');
    setPeriod('Semester Ganjil 2026');
    setAssessedAt(new Date().toISOString().slice(0, 10));
    setNotes('');
    setHomeGuidance('');
    setModalOpen(true);
  };

  const openEditModal = (item: LearningAchievement) => {
    setEditing(item);
    setFormError(null);
    setStudentId(String(item.student_id));
    setSubjectId(item.subject_id ? String(item.subject_id) : '');
    setTitle(item.title);
    setCompetencyLevel(item.competency_level);
    setScore(item.score !== null && item.score !== undefined ? String(item.score) : '');
    setPeriod(item.period);
    setAssessedAt(item.assessed_at);
    setNotes(item.notes || '');
    setHomeGuidance(item.home_guidance || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!studentId) {
      setFormError('Pilih siswa terlebih dahulu.');
      return;
    }
    if (title.trim().length < 3) {
      setFormError('Judul capaian belajar minimal 3 karakter.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        student_id: Number(studentId),
        subject_id: subjectId ? Number(subjectId) : null,
        title: title.trim(),
        competency_level: competencyLevel,
        score: score.trim() === '' ? null : Number(score),
        period: period.trim() || 'Semester Berjalan',
        assessed_at: assessedAt,
        notes: notes.trim(),
        home_guidance: homeGuidance.trim(),
      };
      if (editing) {
        await apiFetch(`/api/achievements/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Catatan capaian belajar diperbarui.');
      } else {
        await apiFetch('/api/achievements', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Capaian belajar siswa berhasil dicatat.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan capaian belajar.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: LearningAchievement) => {
    try {
      await apiFetch(`/api/achievements/${item.id}`, { method: 'DELETE' });
      showToast(`Capaian "${item.title}" dihapus.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus capaian belajar.', 'error');
    }
  };

  const filtered = useMemo(() => {
    return achievements.filter((item) => {
      if (levelFilter !== 'all' && item.competency_level !== levelFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          (item.student_name || '').toLowerCase().includes(q) ||
          (item.parent_name || '').toLowerCase().includes(q) ||
          (item.subject_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [achievements, levelFilter, searchQuery]);

  const competencyTextColor = (level: CompetencyLevel) => {
    switch (level) {
      case 'Sangat Baik':
        return 'text-[#16A34A] dark:text-emerald-400';
      case 'Baik':
        return 'text-[#2563EB] dark:text-blue-400';
      case 'Cukup':
        return 'text-amber-600 dark:text-amber-400';
      case 'Perlu Pendampingan':
        return 'text-red-600 dark:text-red-400';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">
            Capaian Belajar & Laporan Orang Tua
          </h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            {canManage
              ? 'Catat pencapaian kompetensi, perkembangan harian, dan laporan yang langsung diterima oleh orang tua.'
              : 'Rekam jejak kompetensi dan laporan perkembangan anak dari guru pendamping.'}
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Kirim Laporan / Capaian</span>
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul capaian, mata pelajaran, atau nama siswa..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-[#172554] dark:text-slate-100"
          />
        </div>

        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value as 'all' | CompetencyLevel)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
        >
          <option value="all">Semua Tingkat Capaian</option>
          {COMPETENCY_OPTIONS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 px-4 text-center">
          <Award className="w-8 h-8 mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-medium text-[#172554] dark:text-slate-100">Belum ada catatan capaian belajar</p>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
            {canManage
              ? 'Klik Catat Capaian untuk menambahkan hasil evaluasi kompetensi siswa.'
              : 'Catatan capaian kompetensi dari guru akan muncul di sini.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const canEditItem = user?.role === 'admin' || (user?.role === 'teacher' && item.teacher_id === user.id);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[#475569] dark:text-slate-400">
                        {[item.subject_name || 'Umum', item.period, item.assessed_at].join(' · ')}
                      </p>
                      <h3 className="mt-1 text-sm font-bold text-[#172554] dark:text-slate-100">{item.title}</h3>
                    </div>
                    {item.score !== null && item.score !== undefined && (
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-[#475569] dark:text-slate-400">Skor</p>
                        <p className="text-lg font-bold font-mono tabular-nums text-[#172554] dark:text-slate-100">
                          {item.score}
                        </p>
                      </div>
                    )}
                  </div>

                  <p className="text-xs">
                    <span className={`font-semibold ${competencyTextColor(item.competency_level)}`}>
                      {item.competency_level}
                    </span>
                    {item.student_name && (
                      <span className="text-[#475569] dark:text-slate-400"> · Anak: {item.student_name}</span>
                    )}
                    {canManage && item.parent_name && (
                      <span className="text-[#475569] dark:text-slate-400"> · Orang Tua: {item.parent_name}</span>
                    )}
                    {item.teacher_name && (
                      <span className="text-[#475569] dark:text-slate-400"> · Pendamping: {item.teacher_name}</span>
                    )}
                  </p>

                  {item.notes && (
                    <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">{item.notes}</p>
                  )}

                  {item.home_guidance && (
                    <div className="rounded-lg bg-[#EFF6FF] dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 px-3 py-2.5 space-y-1">
                      <p className="text-[11px] font-semibold text-[#2563EB] dark:text-blue-400">
                        Yang Harus Dilakukan Orang Tua di Rumah:
                      </p>
                      <p className="text-xs text-[#172554] dark:text-slate-200 leading-relaxed whitespace-pre-line">
                        {item.home_guidance}
                      </p>
                    </div>
                  )}
                </div>

                {canEditItem && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2.5 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Capaian Belajar' : 'Catat Capaian Belajar Siswa'}
        subtitle="Siswa dan orang tua terkait akan menerima notifikasi capaian ini."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Anak & Orang Tua
              </label>
              <select
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">-- Pilih Anak --</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name}
                    {st.parent_name ? ` — Ortu: ${st.parent_name}` : ''}
                    {st.grade_level ? ` (${st.grade_level})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Mata Pelajaran
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">Umum / Lintas Mapel</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Judul Capaian / Kompetensi
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Pemahaman Operasi Pecahan & Desimal"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Tingkat Capaian
              </label>
              <select
                value={competencyLevel}
                onChange={(e) => setCompetencyLevel(e.target.value as CompetencyLevel)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                {COMPETENCY_OPTIONS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Nilai (0–100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                placeholder="Opsional"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Tanggal Penilaian
              </label>
              <input
                type="date"
                required
                value={assessedAt}
                onChange={(e) => setAssessedAt(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Periode</label>
            <input
              type="text"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder="Contoh: Semester Ganjil 2026"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Catatan Perkembangan & Evaluasi Guru
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tuliskan perkembangan, kekuatan, dan respon belajar anak di kelas..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Yang Harus Dilakukan Orang Tua di Rumah (Arahan Pulang)
            </label>
            <textarea
              rows={3}
              value={homeGuidance}
              onChange={(e) => setHomeGuidance(e.target.value)}
              placeholder="Contoh: Setelah pulang sekolah, ajak anak menyebutkan 3 gambar benda di rumah dengan suara tenang dan beri pujian saat berhasil."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Capaian'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
