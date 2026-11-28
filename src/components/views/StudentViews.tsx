import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, BookOpen, CheckCircle2, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useToast } from '../Toast.tsx';
import { LessonCard } from '../LessonCard.tsx';
import { SimpleBarChart } from '../SimpleBarChart.tsx';
import { ProfileSection } from '../ProfileSection.tsx';
import { ScheduleManagerView } from '../ScheduleManagerView.tsx';
import { LearningAchievementsView } from '../LearningAchievementsView.tsx';
import { LeaveRequestsView } from '../LeaveRequestsView.tsx';
import { AnnualCalendarView } from '../AnnualCalendarView.tsx';
import { PrintableMaterialsView } from '../PrintableMaterialsView.tsx';
import { TodayBirthdayBanner } from '../BirthdaySection.tsx';
import type { Lesson, LessonAccessLog, StudentProgressItem, Subject } from '../../types/index.ts';

interface LearningSummaryResponse {
  linked: boolean;
  progress: StudentProgressItem[];
  accessLogs: LessonAccessLog[];
  subjectStats: Array<{ label: string; value: number }>;
}

export function StudentViews({ activeTab, onNavigate }: { activeTab: string; onNavigate: (tab: string) => void }) {
  const { apiFetch } = useAuth();
  const { platform } = useTheme();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<LearningSummaryResponse | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, subRes, lesRes] = await Promise.all([
        apiFetch<LearningSummaryResponse>('/api/learning/my-summary'),
        apiFetch<{ subjects: Subject[] }>('/api/subjects'),
        apiFetch<{ lessons: Lesson[] }>('/api/lessons'),
      ]);
      setSummary(sumRes);
      setSubjects(subRes.subjects);
      setLessons(lesRes.lessons);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat materi belajar.', 'error');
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
      showToast(`Hebat! Materi "${lesson.title}" telah ditandai selesai.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menandai selesai.', 'error');
    }
  };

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

  const progress = summary?.progress ?? [];
  const accessLogs = summary?.accessLogs ?? [];
  const completedCount = progress.filter((p) => p.status === 'completed').length;

  const milestones = [
    { title: 'Langkah Pertama', desc: 'Menyelesaikan 1 materi pembelajaran', target: 1 },
    { title: 'Pelajar Tekun', desc: 'Menyelesaikan 3 materi pembelajaran', target: 3 },
    { title: 'Penjelajah Ilmu', desc: 'Menyelesaikan 5 materi pembelajaran', target: 5 },
    { title: 'Bintang Ruang Belajar', desc: 'Menyelesaikan 10 materi pembelajaran', target: 10 },
  ];

  if (activeTab === 'dashboard') {
    return (
      <div className="space-y-6">
        <TodayBirthdayBanner />
        {Boolean(platform.show_hero_banner) && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-7 p-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#2563EB] dark:text-blue-400">Semangat Belajar Hari Ini</p>
              <h2 className="mt-1 text-xl sm:text-2xl font-bold text-[#172554] dark:text-slate-100 text-balance">
                {platform.welcome_headline}
              </h2>
              <p className="mt-2 text-sm text-[#475569] dark:text-slate-400 leading-relaxed">
                Pilih mata pelajaran favoritmu, buka tautan materi dengan aman, dan tandai selesai untuk mengumpulkan
                pencapaian belajarmu.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => onNavigate('lessons')}
                  className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                >
                  <span>Mulai Belajar Sekarang</span>
                </button>
              </div>
            </div>
            <div className="md:col-span-5 min-h-[170px] bg-[#EFF6FF] dark:bg-slate-800">
              <img
                src={platform.hero_banner_url || '/src/assets/images/hero_banner_ruang_belajar_1795836001430.jpg'}
                alt="Ruang belajar siswa"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Mata Pelajaran</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#172554] dark:text-slate-100">
              {subjects.length}
            </p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Tersedia untuk dipelajari</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Materi Tersedia</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#2563EB] dark:text-blue-400">{lessons.length}</p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Siap diakses kapan saja</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Materi Selesai</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#16A34A] dark:text-emerald-400">
              {completedCount}
            </p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Terus tingkatkan capaianmu</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <p className="text-xs text-[#475569] dark:text-slate-400">Pencapaian</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#172554] dark:text-slate-100">
              {milestones.filter((m) => completedCount >= m.target).length}/{milestones.length}
            </p>
            <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">Lencana belajar diraih</p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">Rekomendasi Materi Terbaru</h3>
            <button
              type="button"
              onClick={() => onNavigate('lessons')}
              className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
            >
              Semua materi
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {lessons.slice(0, 6).map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                canComplete
                onOpenLesson={handleOpenLesson}
                onMarkComplete={handleMarkComplete}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'subjects') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Mata Pelajaran</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Pilih mata pelajaran untuk langsung melihat materi yang tersedia.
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
                <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] dark:bg-slate-800 flex items-center justify-center text-[#2563EB] dark:text-blue-400">
                  <BookOpen className="w-5 h-5" />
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

  if (['lessons', 'quizzes', 'games'].includes(activeTab)) {
    const title =
      activeTab === 'quizzes' ? 'Latihan & Kuis' : activeTab === 'games' ? 'Permainan Edukasi' : 'Materi Saya';

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">{title}</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Klik Buka Materi untuk belajar, lalu tekan Tandai Selesai setelah memahami materinya.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari materi..."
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
                canComplete
                onOpenLesson={handleOpenLesson}
                onMarkComplete={handleMarkComplete}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'achievements') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Pencapaian & Riwayat Belajar</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Lencana belajar dan daftar materi yang telah kamu selesaikan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {milestones.map((m) => {
            const achieved = completedCount >= m.target;
            return (
              <div
                key={m.title}
                className={`rounded-xl border p-5 flex items-start gap-4 ${
                  achieved
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-75'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    achieved
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  {achieved ? <CheckCircle2 className="w-5 h-5" /> : <Award className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">{m.title}</h3>
                  <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">{m.desc}</p>
                  <p className="text-xs font-medium mt-2 tabular-nums text-[#2563EB] dark:text-blue-400">
                    {achieved ? 'Tercapai' : `Progres: ${Math.min(completedCount, m.target)} / ${m.target}`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <SimpleBarChart
          title="Materi Selesai per Mata Pelajaran"
          data={summary?.subjectStats || []}
          unitLabel="selesai"
        />

        <LearningAchievementsView />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100 mb-3">
            Riwayat Akses Terakhir
          </h3>
          {accessLogs.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#475569] dark:text-slate-400">
              Belum ada materi yang kamu buka.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {accessLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-medium text-[#172554] dark:text-slate-100">{log.lesson_title}</p>
                    <p className="text-[#475569] dark:text-slate-400">{log.subject_name}</p>
                  </div>
                  <span className="font-mono tabular-nums text-[#475569] dark:text-slate-400">
                    {new Date(log.accessed_at + 'Z').toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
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

  if (activeTab === 'leave-requests') {
    return <LeaveRequestsView />;
  }

  if (activeTab === 'calendar') {
    return <AnnualCalendarView />;
  }

  return <ProfileSection />;
}
