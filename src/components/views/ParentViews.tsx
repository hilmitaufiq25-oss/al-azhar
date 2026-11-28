import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, BookOpen, CalendarClock, Camera, GraduationCap, Printer, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../Toast.tsx';
import { LessonCard } from '../LessonCard.tsx';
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
  LearningAchievement,
  LearningHandout,
  Lesson,
  LessonAccessLog,
  ScheduleImage,
  StudentProgressItem,
  Subject,
  UserProfile,
} from '../../types/index.ts';

interface LearningSummaryResponse {
  linked: boolean;
  child: UserProfile | null;
  progress: StudentProgressItem[];
  accessLogs: LessonAccessLog[];
  subjectStats: Array<{ label: string; value: number }>;
}

export function ParentViews({ activeTab, onNavigate }: { activeTab: string; onNavigate: (tab: string) => void }) {
  const { user, token, apiFetch, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<LearningSummaryResponse | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [achievements, setAchievements] = useState<LearningAchievement[]>([]);
  const [handouts, setHandouts] = useState<LearningHandout[]>([]);
  const [scheduleImages, setScheduleImages] = useState<ScheduleImage[]>([]);
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadingChildPhoto, setUploadingChildPhoto] = useState(false);
  const childPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, subRes, lesRes, achRes, hndRes, schImgRes] = await Promise.all([
        apiFetch<LearningSummaryResponse>('/api/learning/my-summary'),
        apiFetch<{ subjects: Subject[] }>('/api/subjects'),
        apiFetch<{ lessons: Lesson[] }>('/api/lessons'),
        apiFetch<{ achievements: LearningAchievement[] }>('/api/achievements'),
        apiFetch<{ handouts: LearningHandout[] }>('/api/handouts'),
        apiFetch<{ scheduleImages: ScheduleImage[] }>('/api/schedule-images'),
      ]);
      setSummary(sumRes);
      setSubjects(subRes.subjects);
      setLessons(lesRes.lessons);
      setAchievements(achRes.achievements || []);
      setHandouts(hndRes.handouts || []);
      setScheduleImages(schImgRes.scheduleImages || []);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data pembelajaran anak.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenLesson = async (lesson: Lesson) => {
    try {
      await apiFetch(`/api/lessons/${lesson.id}/access`, { method: 'POST' });
      loadData();
    } catch {
      // ignore non-blocking log error
    }
  };

  const handleMarkComplete = async (lesson: Lesson) => {
    try {
      await apiFetch(`/api/lessons/${lesson.id}/complete`, { method: 'POST' });
      showToast(`Materi "${lesson.title}" ditandai selesai.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menandai materi selesai.', 'error');
    }
  };

  const filteredLessons = useMemo(() => {
    return lessons.filter((l) => {
      if (subjectFilter !== 'all' && String(l.subject_id) !== subjectFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return l.title.toLowerCase().includes(q) || (l.subject_name || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [lessons, subjectFilter, searchQuery]);

  if (loading && !summary) {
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

  const child = summary?.child;
  const progress = summary?.progress ?? [];
  const accessLogs = summary?.accessLogs ?? [];
  const completedCount = progress.filter((p) => p.status === 'completed').length;

  const unlinkedBanner = !summary?.linked && (
    <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
      Akun Anda belum ditautkan dengan akun anak oleh Administrator. Anda tetap dapat memilih dan membuka materi
      pembelajaran, namun ringkasan progres anak akan tampil setelah Administrator menautkan akun siswa Anda.
    </div>
  );

  if (activeTab === 'dashboard') {
    const mentor = user?.mentor_info;
    return (
      <div className="space-y-6">
        <TodayBirthdayBanner />
        {unlinkedBanner}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex items-center gap-3">
            <UserAvatar
              avatarUrl={child?.avatar_url}
              name={child ? child.full_name : 'Anak'}
              role="student"
              size="md"
              rounded="xl"
            />
            <div className="min-w-0">
              <p className="text-xs text-[#475569] dark:text-slate-400">Anak Terhubung</p>
              <p className="mt-1 text-base font-bold text-[#172554] dark:text-slate-100 truncate">
                {child ? child.full_name : 'Belum Terhubung'}
              </p>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-400 truncate">
                {child?.grade_level || 'Siswa'}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex items-center gap-3">
            <UserAvatar
              avatarUrl={mentor?.teacher_avatar_url}
              name={mentor?.teacher_name || 'Guru Pendamping'}
              role="teacher"
              size="md"
              rounded="xl"
            />
            <div className="min-w-0">
              <p className="text-xs text-[#475569] dark:text-slate-400">Guru Pendamping</p>
              <p className="mt-1 text-sm font-bold text-[#2563EB] dark:text-blue-400 truncate">
                {mentor?.teacher_name || 'Belum Ditentukan'}
              </p>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-400 truncate">
                {mentor?.group_name || 'Menunggu penugasan admin'}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Laporan & Capaian</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#172554] dark:text-slate-100">
              {achievements.length}
            </p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Laporan dari guru pendamping</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Materi Selesai</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#16A34A] dark:text-emerald-400">
              {completedCount}
            </p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Dari {lessons.length} materi tersedia</p>
          </div>
        </div>

        {/* Laporan Terbaru dari Guru Pendamping */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                Laporan Terbaru dari Guru Pendamping
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('achievements')}
              className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
            >
              Lihat semua laporan
            </button>
          </div>
          {achievements.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#475569] dark:text-slate-400">
              Belum ada laporan capaian belajar dari guru pendamping.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {achievements.slice(0, 4).map((ach) => (
                <div
                  key={ach.id}
                  className="rounded-lg border border-slate-100 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#172554] dark:text-slate-100 truncate">{ach.title}</p>
                      <p className="text-[11px] text-[#475569] dark:text-slate-400">
                        {[ach.subject_name || 'Umum', ach.competency_level, ach.assessed_at].join(' · ')}
                      </p>
                    </div>
                    {ach.score !== null && ach.score !== undefined && (
                      <span className="text-sm font-bold font-mono tabular-nums text-[#2563EB] dark:text-blue-400 shrink-0">
                        {ach.score}
                      </span>
                    )}
                  </div>
                  {ach.notes && (
                    <p className="text-xs text-[#475569] dark:text-slate-400 line-clamp-2 leading-relaxed">{ach.notes}</p>
                  )}
                  {ach.home_guidance && (
                    <div className="rounded-md bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50 px-2.5 py-2">
                      <p className="text-[11px] font-semibold text-[#2563EB] dark:text-blue-400">
                        Yang Harus Dilakukan di Rumah:
                      </p>
                      <p className="text-xs text-[#172554] dark:text-slate-200 leading-relaxed mt-0.5 whitespace-pre-line">
                        {ach.home_guidance}
                      </p>
                    </div>
                  )}
                  {ach.teacher_name && (
                    <p className="text-[11px] text-[#475569] dark:text-slate-400">Oleh: {ach.teacher_name}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* File & Lembar Kerja Siap Cetak */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Printer className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              <div>
                <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                  File & Lembar Kerja Siap Cetak (Word / PDF / JPG)
                </h3>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  Berkas latihan atau panduan aktivitas dari guru yang bisa langsung dicetak di rumah.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('handouts')}
              className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline shrink-0"
            >
              Buka semua file
            </button>
          </div>
          {handouts.length === 0 ? (
            <p className="py-5 text-center text-sm text-[#475569] dark:text-slate-400">
              Belum ada file lembar kerja siap cetak dari guru pendamping.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {handouts.slice(0, 3).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onNavigate('handouts')}
                  className="text-left rounded-lg border border-slate-100 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-3.5 hover:border-[#2563EB] transition-colors space-y-1"
                >
                  <p className="text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 uppercase">
                    {h.file_ext} · {h.subject_name || 'Umum'}
                  </p>
                  <p className="text-xs font-semibold text-[#172554] dark:text-slate-100 truncate">{h.title}</p>
                  <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate">
                    Klik untuk pratinjau & cetak
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Gambar Jadwal Kelas Khusus Terbaru */}
        {scheduleImages.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] dark:bg-slate-800 flex items-center justify-center text-[#2563EB] dark:text-blue-400 shrink-0">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">
                  {scheduleImages[0].title}
                </h3>
                <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
                  {[
                    scheduleImages[0].period_label || 'Jadwal Kelas Khusus',
                    scheduleImages[0].uploader_name ? `Oleh ${scheduleImages[0].uploader_name}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedules')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shrink-0"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              <span>Lihat Gambar Jadwal</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6">
            <SimpleBarChart
              title="Perkembangan Anak per Mata Pelajaran"
              subtitle="Jumlah materi yang telah diselesaikan anak"
              data={summary?.subjectStats || []}
              unitLabel="selesai"
            />
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">Riwayat Belajar Terbaru</h3>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
              >
                Lihat semua
              </button>
            </div>
            {accessLogs.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#475569] dark:text-slate-400">
                Belum ada aktivitas pembukaan materi.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {accessLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#172554] dark:text-slate-100 truncate">{log.lesson_title}</p>
                      <p className="text-[#475569] dark:text-slate-400 truncate">
                        {log.subject_name} · {log.material_type}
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
            <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">Materi Pendampingan Belajar</h3>
            <button
              type="button"
              onClick={() => onNavigate('lessons')}
              className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
            >
              Pilih materi lainnya
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {lessons.slice(0, 3).map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                canComplete={Boolean(summary?.linked)}
                onOpenLesson={handleOpenLesson}
                onMarkComplete={handleMarkComplete}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'child-profile') {
    const mentor = user?.mentor_info;
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Profil Anak & Pendamping</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Data ananda, catatan kebutuhan belajar, dan informasi Guru Pendamping dalam kelompok Anda.
          </p>
        </div>
        {!child ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
            <GraduationCap className="w-10 h-10 mx-auto text-slate-400 mb-3" />
            <p className="text-sm font-semibold text-[#172554] dark:text-slate-100">Belum Ada Data Anak Terhubung</p>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-1 max-w-md mx-auto">
              Hubungi Administrator sekolah untuk melengkapi data putra/putri Anda pada akun orang tua ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-4 min-w-0">
                  <UserAvatar
                    avatarUrl={child.avatar_url}
                    name={child.full_name}
                    role="student"
                    size="lg"
                    rounded="xl"
                  />
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-[#172554] dark:text-slate-100 truncate">{child.full_name}</h3>
                    <p className="text-xs text-[#475569] dark:text-slate-400 truncate">
                      {child.grade_level || 'Jenjang belum ditentukan'}
                      {child.birth_date ? ` · Lahir: ${child.birth_date}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    ref={childPhotoInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    onChange={async (e: React.ChangeEvent<HTMLInputElement>) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (file.size > 5 * 1024 * 1024) {
                        showToast('Ukuran foto maksimal adalah 5 MB.', 'error');
                        return;
                      }
                      setUploadingChildPhoto(true);
                      try {
                        const fd = new FormData();
                        fd.append('file', file);
                        const res = await fetch(`/api/users/${child.id}/avatar`, {
                          method: 'POST',
                          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                          body: fd,
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) throw new Error(data.error || 'Gagal mengunggah foto anak.');
                        await Promise.all([loadData(), refreshUser()]);
                        showToast('Foto anak berhasil diperbarui.');
                      } catch (err: unknown) {
                        showToast(err instanceof Error ? err.message : 'Gagal mengunggah foto anak.', 'error');
                      } finally {
                        setUploadingChildPhoto(false);
                      }
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingChildPhoto}
                    onClick={() => childPhotoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{uploadingChildPhoto ? 'Mengunggah...' : child.avatar_url ? 'Ganti Foto' : 'Upload Foto'}</span>
                  </button>
                  {child.avatar_url && (
                    <button
                      type="button"
                      disabled={uploadingChildPhoto}
                      onClick={async () => {
                        setUploadingChildPhoto(true);
                        try {
                          await apiFetch(`/api/users/${child.id}/avatar`, { method: 'DELETE' });
                          await Promise.all([loadData(), refreshUser()]);
                          showToast('Foto anak dihapus.');
                        } catch (err: unknown) {
                          showToast(err instanceof Error ? err.message : 'Gagal menghapus foto anak.', 'error');
                        } finally {
                          setUploadingChildPhoto(false);
                        }
                      }}
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60"
                      title="Hapus foto anak"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <p className="text-[#475569] dark:text-slate-400">Jenjang / Usia</p>
                  <p className="font-semibold text-[#172554] dark:text-slate-100 mt-0.5">{child.grade_level || '—'}</p>
                </div>
                <div>
                  <p className="text-[#475569] dark:text-slate-400">Materi Selesai</p>
                  <p className="font-semibold tabular-nums text-[#16A34A] dark:text-emerald-400 mt-0.5">
                    {completedCount} materi
                  </p>
                </div>
              </div>
              {child.bio && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <p className="text-[#475569] dark:text-slate-400 mb-1">Catatan Kebutuhan / Pendampingan</p>
                  <p className="text-[#172554] dark:text-slate-200 leading-relaxed">{child.bio}</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  avatarUrl={mentor?.teacher_avatar_url}
                  name={mentor?.teacher_name || 'Guru Pendamping'}
                  role="teacher"
                  size="lg"
                  rounded="xl"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#172554] dark:text-slate-100">Guru Pendamping & Kelompok</h3>
                  <p className="text-xs text-[#475569] dark:text-slate-400 truncate">
                    {mentor?.group_name || 'Belum masuk kelompok pendampingan'}
                  </p>
                  {mentor?.teacher_name && !mentor?.teacher_avatar_url && (
                    <p className="text-[11px] text-[#2563EB] dark:text-blue-400 mt-0.5">
                      Menampilkan siluet guru bertoga bawaan
                    </p>
                  )}
                </div>
              </div>
              {mentor?.teacher_name ? (
                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <p className="text-[#475569] dark:text-slate-400">Nama Guru Pendamping</p>
                    <p className="font-semibold text-[#172554] dark:text-slate-100 mt-0.5">{mentor.teacher_name}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="text-[#475569] dark:text-slate-400">Email</p>
                      <p className="font-medium text-[#172554] dark:text-slate-200 mt-0.5">{mentor.teacher_email || '—'}</p>
                    </div>
                    <div>
                      <p className="text-[#475569] dark:text-slate-400">Telepon / WhatsApp</p>
                      <p className="font-medium text-[#172554] dark:text-slate-200 mt-0.5">{mentor.teacher_phone || '—'}</p>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
                  Administrator akan segera menugaskan guru pendamping khusus untuk mendampingi pembelajaran ananda dan mengirim laporan langsung kepada Anda.
                </p>
              )}
            </div>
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
            Pilih mata pelajaran untuk melihat materi yang sesuai untuk anak.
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
                    {sub.lesson_count ?? 0} materi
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

  if (activeTab === 'lessons') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Pilih Materi Pembelajaran</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Buka tautan materi terkurasi bersama anak dan catat progres belajarnya.
          </p>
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
            Tidak ada materi yang sesuai dengan pencarian.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredLessons.map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                canComplete={Boolean(summary?.linked)}
                onOpenLesson={handleOpenLesson}
                onMarkComplete={handleMarkComplete}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (['activities', 'progress', 'history'].includes(activeTab)) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">
            {activeTab === 'progress'
              ? 'Perkembangan Belajar Anak'
              : activeTab === 'history'
                ? 'Riwayat Belajar Anak'
                : 'Aktivitas Belajar Anak'}
          </h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Pantau materi yang telah dibuka dan diselesaikan secara transparan.
          </p>
        </div>

        {unlinkedBanner}

        <SimpleBarChart
          title="Capaian Penyelesaian Materi per Mata Pelajaran"
          data={summary?.subjectStats || []}
          unitLabel="selesai"
        />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100 mb-4">
            Catatan Akses Materi
          </h3>
          {accessLogs.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#475569] dark:text-slate-400">
              Belum ada materi yang dibuka.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[#475569] dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Materi</th>
                    <th className="py-2.5 pr-4 font-medium">Mata Pelajaran</th>
                    <th className="py-2.5 pr-4 font-medium">Jenis</th>
                    <th className="py-2.5 font-medium text-right">Waktu Dibuka</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {accessLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pr-4 font-medium text-[#172554] dark:text-slate-100">{l.lesson_title}</td>
                      <td className="py-2.5 pr-4 text-[#475569] dark:text-slate-300">{l.subject_name}</td>
                      <td className="py-2.5 pr-4 text-[#475569] dark:text-slate-400">{l.material_type}</td>
                      <td className="py-2.5 font-mono tabular-nums text-right text-[#475569] dark:text-slate-400">
                        {new Date(l.accessed_at + 'Z').toLocaleString('id-ID')}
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
