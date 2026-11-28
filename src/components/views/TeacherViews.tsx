import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, BookOpen, CalendarClock, ClipboardList, PhoneCall, Plus, Printer, Search, Users, UsersRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../Toast.tsx';
import { LessonCard } from '../LessonCard.tsx';
import { LessonFormModal } from '../LessonFormModal.tsx';
import { SimpleBarChart } from '../SimpleBarChart.tsx';
import { ProfileSection } from '../ProfileSection.tsx';
import { ScheduleManagerView } from '../ScheduleManagerView.tsx';
import { LearningAchievementsView } from '../LearningAchievementsView.tsx';
import { LeaveRequestsView } from '../LeaveRequestsView.tsx';
import { AnnualCalendarView } from '../AnnualCalendarView.tsx';
import { PrintableMaterialsView } from '../PrintableMaterialsView.tsx';
import { EmergencyCallView } from '../EmergencyCallView.tsx';
import { BirthdaySection, TodayBirthdayBanner } from '../BirthdaySection.tsx';
import { UserAvatar } from '../UserAvatar.tsx';
import type {
  LearningClass,
  LeaveRequest,
  Lesson,
  LessonAccessLog,
  MaterialType,
  MentorGroup,
  StudentProgressItem,
  Subject,
} from '../../types/index.ts';

interface TeacherOverviewResponse {
  classes: LearningClass[];
  mentorGroups: MentorGroup[];
  students: Array<{
    id: number;
    email: string;
    full_name: string;
    avatar_url?: string | null;
    grade_level: string | null;
    bio?: string | null;
    parent_id?: number | null;
    parent_name?: string | null;
    parent_email?: string | null;
    parent_phone?: string | null;
    group_name?: string | null;
    completed_count: number;
    access_count: number;
  }>;
  progressRecords: StudentProgressItem[];
  recentLogs: LessonAccessLog[];
}

export function TeacherViews({ activeTab, onNavigate }: { activeTab: string; onNavigate: (tab: string) => void }) {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<TeacherOverviewResponse | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');

  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [modalDefaultType, setModalDefaultType] = useState<MaterialType>('Website');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, subRes, lesRes, lrRes] = await Promise.all([
        apiFetch<TeacherOverviewResponse>('/api/teacher/overview'),
        apiFetch<{ subjects: Subject[] }>('/api/subjects'),
        apiFetch<{ lessons: Lesson[] }>('/api/lessons'),
        apiFetch<{ leaveRequests: LeaveRequest[] }>('/api/leave-requests'),
      ]);
      setOverview(ovRes);
      setSubjects(subRes.subjects);
      setLessons(lesRes.lessons);
      setLeaveRequests(lrRes.leaveRequests || []);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data guru.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeTab === 'add-lesson') {
      setEditingLesson(null);
      setModalDefaultType('Website');
      setLessonModalOpen(true);
      onNavigate('lessons');
    }
  }, [activeTab, onNavigate]);

  const filteredLessons = useMemo(() => {
    return lessons.filter((l) => {
      if (activeTab === 'quizzes' && l.material_type !== 'Kuis') return false;
      if (activeTab === 'games' && l.material_type !== 'Game Edukasi') return false;
      if (subjectFilter !== 'all' && String(l.subject_id) !== subjectFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return l.title.toLowerCase().includes(q) || (l.subject_name || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [lessons, activeTab, subjectFilter, searchQuery]);

  const subjectChart = useMemo(() => {
    return subjects.slice(0, 6).map((s) => ({
      label: s.name,
      value: lessons.filter((l) => l.subject_id === s.id).length,
    }));
  }, [subjects, lessons]);

  const handleOpenAddModal = (type: MaterialType = 'Website') => {
    setEditingLesson(null);
    setModalDefaultType(type);
    setLessonModalOpen(true);
  };

  if (loading && !overview) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
      </div>
    );
  }

  const classes = overview?.classes ?? [];
  const mentorGroups = overview?.mentorGroups ?? [];
  const students = overview?.students ?? [];
  const logs = overview?.recentLogs ?? [];
  const progressRecords = overview?.progressRecords ?? [];

  if (activeTab === 'dashboard') {
    return (
      <div className="space-y-6">
        <TodayBirthdayBanner />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Kelompok Saya</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#172554] dark:text-slate-100">
              {mentorGroups.length}
            </p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Kelompok pendampingan</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Anak Dampingan</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#2563EB] dark:text-blue-400">
              {students.length}
            </p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Siswa terhubung orang tua</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Total Materi</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#172554] dark:text-slate-100">{lessons.length}</p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Tautan pembelajaran</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Aktivitas Belajar</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#16A34A] dark:text-emerald-400">{logs.length}</p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Akses materi tercatat</p>
          </div>
        </div>

        {/* Kelompok Pendampingan Saya */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <UsersRound className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              <div>
                <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">Kelompok Pendampingan Saya</h3>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  Daftar ananda dan orang tua yang menjadi tanggung jawab pendampingan Anda.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                <Award className="w-3.5 h-3.5" />
                <span>Kirim Laporan ke Orang Tua</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('handouts')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Upload Word / PDF / JPG</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('schedules')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Jadwal Anak</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('emergency-calls')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Hubungi Wali</span>
              </button>
            </div>
          </div>

          {students.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#475569] dark:text-slate-400">
              Belum ada keluarga/anak yang ditugaskan ke kelompok pendampingan Anda oleh Administrator.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {students.slice(0, 6).map((st) => (
                <div
                  key={st.id}
                  className="rounded-lg border border-slate-100 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-3.5 flex items-start gap-3"
                >
                  <UserAvatar avatarUrl={st.avatar_url} name={st.full_name} role="student" size="sm" />
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-[#172554] dark:text-slate-100 truncate">
                      Ananda {st.full_name}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-slate-400 truncate">
                      Orang Tua: {st.parent_name || '—'}
                      {st.group_name ? ` · ${st.group_name}` : ''}
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-slate-400 tabular-nums">
                      {st.grade_level || 'Umum'} · {st.completed_count} materi selesai
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Siswa & Orang Tua yang Mengajukan Izin */}
        {(() => {
          const studentLeaves = leaveRequests.filter(
            (lr) => lr.requester_role === 'student' || lr.requester_role === 'parent'
          );
          return (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
                  <div>
                    <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                      Siswa yang Mengajukan Izin & Alasannya
                    </h3>
                    <p className="text-xs text-[#475569] dark:text-slate-400">
                      Pantau siswa atau orang tua yang berhalangan hadir beserta alasan izinnya.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('leave-requests')}
                  className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline shrink-0"
                >
                  Lihat & Tinjau Semua
                </button>
              </div>

              {studentLeaves.length === 0 ? (
                <p className="py-5 text-center text-sm text-[#475569] dark:text-slate-400">
                  Belum ada pengajuan izin dari siswa atau orang tua saat ini.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {studentLeaves.slice(0, 4).map((lr) => (
                    <div
                      key={lr.id}
                      className="rounded-lg border border-slate-100 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#172554] dark:text-slate-100 truncate">
                            {lr.target_student_name ? `Siswa: ${lr.target_student_name}` : lr.requester_name}
                          </p>
                          <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate">
                            {[
                              lr.requester_role === 'parent' ? `Ortu: ${lr.requester_name}` : null,
                              lr.category,
                              lr.start_date === lr.end_date ? lr.start_date : `${lr.start_date} s.d. ${lr.end_date}`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            lr.status === 'approved'
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : lr.status === 'rejected'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {lr.status === 'approved' ? 'Disetujui' : lr.status === 'rejected' ? 'Ditolak' : 'Menunggu'}
                        </span>
                      </div>
                      <p className="text-xs text-[#172554] dark:text-slate-300 leading-relaxed line-clamp-2">
                        Alasan: {lr.reason}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6">
            <SimpleBarChart
              title="Materi Berdasarkan Mata Pelajaran"
              subtitle="Jumlah tautan pembelajaran yang tersedia"
              data={subjectChart}
              unitLabel="materi"
            />
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">Aktivitas Siswa Terbaru</h3>
              <button
                type="button"
                onClick={() => onNavigate('results')}
                className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
              >
                Lihat hasil
              </button>
            </div>
            {logs.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#475569] dark:text-slate-400">
                Belum ada aktivitas pembukaan materi oleh siswa.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.slice(0, 6).map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#172554] dark:text-slate-100 truncate">{log.user_name}</p>
                      <p className="text-[#475569] dark:text-slate-400 truncate">
                        {log.lesson_title} · {log.subject_name}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-[#475569] dark:text-slate-400 shrink-0">
                      {new Date(log.accessed_at + 'Z').toLocaleDateString('id-ID')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">Materi Terbaru</h3>
            <button
              type="button"
              onClick={() => handleOpenAddModal('Website')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Materi</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {lessons.slice(0, 3).map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                canManage={lesson.created_by === user?.id}
                onEdit={(l) => {
                  setEditingLesson(l);
                  setLessonModalOpen(true);
                }}
                onDelete={async (l) => {
                  await apiFetch(`/api/lessons/${l.id}`, { method: 'DELETE' });
                  showToast(`Materi "${l.title}" dihapus.`);
                  loadData();
                }}
              />
            ))}
          </div>
        </div>

        <LessonFormModal
          open={lessonModalOpen}
          onClose={() => setLessonModalOpen(false)}
          subjects={subjects}
          classes={classes}
          initialLesson={editingLesson}
          defaultType={modalDefaultType}
          onSubmit={async (payload) => {
            if (editingLesson) {
              await apiFetch(`/api/lessons/${editingLesson.id}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
              });
              showToast('Materi diperbarui.');
            } else {
              await apiFetch('/api/lessons', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              showToast('Materi baru berhasil ditambahkan.');
            }
            await loadData();
          }}
        />
      </div>
    );
  }

  if (activeTab === 'mentor-groups') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Kelompok Pendampingan Saya</h2>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
              Pantau ananda dan hubungi orang tua dalam kelompok pendampingan yang ditetapkan Administrator.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('achievements')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Kirim Laporan ke Orang Tua</span>
            </button>
          </div>
        </div>

        {mentorGroups.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 px-4 text-center">
            <UsersRound className="w-8 h-8 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-medium text-[#172554] dark:text-slate-100">Belum Ada Kelompok Pendampingan</p>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
              Administrator akan menetapkan kelompok anak dan orang tua yang menjadi tanggung jawab Anda.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {mentorGroups.map((grp) => (
              <div
                key={grp.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="text-base font-bold text-[#172554] dark:text-slate-100">{grp.name}</h3>
                    {grp.description && (
                      <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">{grp.description}</p>
                    )}
                  </div>
                  <span className="text-xs font-medium text-[#2563EB] dark:text-blue-400 tabular-nums shrink-0">
                    {grp.member_count ?? grp.members?.length ?? 0} keluarga dampingan
                  </span>
                </div>

                {!grp.members || grp.members.length === 0 ? (
                  <p className="text-xs text-[#475569] dark:text-slate-400 py-4 text-center">
                    Belum ada anggota dalam kelompok ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {grp.members.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg border border-slate-100 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-4 space-y-2"
                      >
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            avatarUrl={m.child_avatar_url}
                            name={m.child_name}
                            role="student"
                            size="md"
                            rounded="xl"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#172554] dark:text-slate-100 truncate">
                              Ananda {m.child_name}
                            </p>
                            <p className="text-xs text-[#475569] dark:text-slate-400 truncate">
                              {m.child_grade_level || 'Jenjang belum diisi'}
                            </p>
                          </div>
                        </div>
                        {m.child_bio && (
                          <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                            Catatan: {m.child_bio}
                          </p>
                        )}
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs text-[#475569] dark:text-slate-400 space-y-0.5">
                          <p>
                            Orang Tua: <span className="font-semibold text-[#172554] dark:text-slate-200">{m.parent_name}</span>
                          </p>
                          <p>
                            {m.parent_email}
                            {m.parent_phone ? ` · ${m.parent_phone}` : ''}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'my-classes') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Kelas Saya</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Daftar kelas yang dapat Anda kelola dan pantau perkembangannya.
          </p>
        </div>

        {classes.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center text-sm text-[#475569] dark:text-slate-400">
            Belum ada kelas yang ditugaskan kepada Anda.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {classes.map((cls) => (
              <div
                key={cls.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
              >
                <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">{cls.name}</h3>
                <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
                  {cls.grade_level} · {cls.student_count ?? 0} siswa
                </p>
                <p className="mt-3 text-xs text-[#475569] dark:text-slate-400 leading-relaxed">{cls.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'subjects') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Mata Pelajaran</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Pilih mata pelajaran untuk mengelompokkan atau melihat materi.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                setSubjectFilter(String(sub.id));
                onNavigate('lessons');
              }}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-[#2563EB] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] dark:bg-slate-800 flex items-center justify-center text-[#2563EB] dark:text-blue-400">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">{sub.name}</h3>
                  <p className="text-xs text-[#475569] dark:text-slate-400 tabular-nums">
                    {sub.lesson_count ?? 0} materi tersedia
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#475569] dark:text-slate-400 line-clamp-2">{sub.description}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (['lessons', 'quizzes', 'games'].includes(activeTab)) {
    const title =
      activeTab === 'quizzes'
        ? 'Kuis dan Evaluasi'
        : activeTab === 'games'
          ? 'Game Edukasi'
          : 'Materi Pembelajaran';
    const defaultCreateType: MaterialType =
      activeTab === 'quizzes' ? 'Kuis' : activeTab === 'games' ? 'Game Edukasi' : 'Website';

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">{title}</h2>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
              Tambahkan dan kelola tautan sumber belajar untuk siswa Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenAddModal(defaultCreateType)}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Tambah {activeTab === 'quizzes' ? 'Kuis' : activeTab === 'games' ? 'Game' : 'Materi'}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul materi..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-[#172554] dark:text-slate-100"
            />
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={String(sub.id)}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>

        {filteredLessons.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center text-sm text-[#475569] dark:text-slate-400">
            Belum ada materi pada kategori ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredLessons.map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                canManage={lesson.created_by === user?.id}
                onEdit={(l) => {
                  setEditingLesson(l);
                  setLessonModalOpen(true);
                }}
                onDelete={async (l) => {
                  await apiFetch(`/api/lessons/${l.id}`, { method: 'DELETE' });
                  showToast(`Materi "${l.title}" dihapus.`);
                  loadData();
                }}
              />
            ))}
          </div>
        )}

        <LessonFormModal
          open={lessonModalOpen}
          onClose={() => setLessonModalOpen(false)}
          subjects={subjects}
          classes={classes}
          initialLesson={editingLesson}
          defaultType={modalDefaultType}
          onSubmit={async (payload) => {
            if (editingLesson) {
              await apiFetch(`/api/lessons/${editingLesson.id}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
              });
              showToast('Materi diperbarui.');
            } else {
              await apiFetch('/api/lessons', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              showToast('Materi baru berhasil ditambahkan.');
            }
            await loadData();
          }}
        />
      </div>
    );
  }

  if (activeTab === 'students') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Daftar Anak & Orang Tua</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Pantau perkembangan ananda dan kontak orang tua dalam kelompok pendampingan Anda.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {students.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#475569] dark:text-slate-400">
              <Users className="w-8 h-8 mx-auto mb-2 text-slate-400" />
              Belum ada siswa aktif dalam kelompok pendampingan Anda.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[#475569] dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">Nama Anak</th>
                    <th className="py-3 px-4 font-medium">Orang Tua & Kontak</th>
                    <th className="py-3 px-4 font-medium">Kelompok</th>
                    <th className="py-3 px-4 font-medium">Catatan</th>
                    <th className="py-3 px-4 font-medium text-right">Materi Dibuka</th>
                    <th className="py-3 px-4 font-medium text-right">Selesai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {students.map((st) => (
                    <tr key={st.id}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar avatarUrl={st.avatar_url} name={st.full_name} role="student" size="sm" />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#172554] dark:text-slate-100 truncate">{st.full_name}</p>
                            <p className="text-[#475569] dark:text-slate-400 truncate">{st.grade_level || 'Umum'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#172554] dark:text-slate-200">{st.parent_name || '—'}</p>
                        <p className="text-[#475569] dark:text-slate-400">
                          {[st.parent_email, st.parent_phone].filter(Boolean).join(' · ') || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#475569] dark:text-slate-300">{st.group_name || '—'}</td>
                      <td className="py-3 px-4 text-[#475569] dark:text-slate-400 max-w-xs truncate">
                        {st.bio || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#172554] dark:text-slate-200">
                        {st.access_count}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#16A34A] dark:text-emerald-400 font-semibold">
                        {st.completed_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'results') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Hasil Pembelajaran</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Catatan progres materi yang telah dibuka dan diselesaikan oleh siswa.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {progressRecords.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#475569] dark:text-slate-400">
              Belum ada progres belajar yang tercatat.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[#475569] dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">Siswa</th>
                    <th className="py-3 px-4 font-medium">Materi</th>
                    <th className="py-3 px-4 font-medium">Mata Pelajaran</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Diperbarui</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {progressRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-3 px-4 font-semibold text-[#172554] dark:text-slate-100">{rec.student_name}</td>
                      <td className="py-3 px-4 text-[#172554] dark:text-slate-200">{rec.lesson_title}</td>
                      <td className="py-3 px-4 text-[#475569] dark:text-slate-400">{rec.subject_name}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-medium ${
                            rec.status === 'completed'
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : 'text-[#2563EB] dark:text-blue-400'
                          }`}
                        >
                          {rec.status === 'completed' ? 'Selesai' : 'Sedang Dipelajari'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#475569] dark:text-slate-400">
                        {new Date(rec.updated_at + 'Z').toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'handouts') {
    return <PrintableMaterialsView />;
  }

  if (activeTab === 'schedules') {
    return <ScheduleManagerView />;
  }

  if (activeTab === 'achievements') {
    return <LearningAchievementsView />;
  }

  if (activeTab === 'leave-requests') {
    return <LeaveRequestsView />;
  }

  if (activeTab === 'emergency-calls') {
    return <EmergencyCallView />;
  }

  if (activeTab === 'birthdays') {
    return <BirthdaySection />;
  }

  if (activeTab === 'calendar') {
    return <AnnualCalendarView />;
  }

  return <ProfileSection />;
}
