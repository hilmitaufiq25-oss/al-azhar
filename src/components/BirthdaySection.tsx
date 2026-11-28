import React, { useState } from 'react';
import { Cake, Gift, PartyPopper, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRealtime } from '../context/RealtimeContext.tsx';
import { useToast } from './Toast.tsx';
import { UserAvatar } from './UserAvatar.tsx';
import { Modal } from './Modal.tsx';
import type { BirthdayEntry, UserRole } from '../types/index.ts';

const ROLE_BADGES: Record<UserRole, string> = {
  admin: 'Admin',
  teacher: 'Guru',
  parent: 'Orang Tua',
  student: 'Siswa / Anak',
};

function formatBirthDateShort(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long' }).format(d);
}

export function TodayBirthdayBanner() {
  const { user } = useAuth();
  const { birthdays } = useRealtime();

  if (!user) return null;

  const personalToday = birthdays.today.find(
    (b) => b.user_id === user.id || (user.linked_child && b.user_id === user.linked_child.id)
  );

  if (!personalToday) return null;

  const isChildBirthday = user.linked_child && personalToday.user_id === user.linked_child.id;

  return (
    <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-gradient-to-r from-amber-50 via-white to-emerald-50 dark:from-amber-950/40 dark:via-slate-900 dark:to-emerald-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
          <PartyPopper className="w-6 h-6" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Selamat Ulang Tahun!
          </p>
          <h3 className="text-base font-bold text-[#172554] dark:text-slate-100 mt-0.5">
            {isChildBirthday
              ? `Selamat Ulang Tahun untuk Ananda ${personalToday.full_name}!`
              : `Selamat Ulang Tahun, ${personalToday.full_name}!`}
          </h3>
          <p className="text-xs text-[#475569] dark:text-slate-300 mt-1">
            {personalToday.age_turning
              ? `Genap berusia ${personalToday.age_turning} tahun hari ini. Semoga selalu sehat, bahagia, dan bersemangat bersama Ruang Belajar.`
              : 'Semoga selalu diberi kesehatan, kebahagiaan, dan keberkahan setiap hari.'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function BirthdaySection({ compact = false }: { compact?: boolean }) {
  const { user, apiFetch } = useAuth();
  const { birthdays, refreshBirthdays } = useRealtime();
  const { showToast } = useToast();

  const [greetTarget, setGreetTarget] = useState<BirthdayEntry | null>(null);
  const [customMessage, setCustomMessage] = useState('');
  const [sending, setSending] = useState(false);

  if (!user) return null;

  const canGreet = user.role === 'admin' || user.role === 'teacher';

  const openGreetModal = (entry: BirthdayEntry) => {
    setGreetTarget(entry);
    setCustomMessage(
      entry.role === 'student'
        ? `Selamat ulang tahun untuk ananda ${entry.full_name}! Semoga tumbuh sehat, ceria, dan semakin semangat belajar.`
        : `Selamat ulang tahun untuk ${entry.full_name}! Doa terbaik dari kami agar selalu sehat dan bahagia.`
    );
  };

  const handleSendGreeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!greetTarget) return;
    setSending(true);
    try {
      await apiFetch(`/api/birthdays/${greetTarget.user_id}/greet`, {
        method: 'POST',
        body: JSON.stringify({ message: customMessage }),
      });
      await refreshBirthdays();
      showToast(`Ucapan ulang tahun dikirim kepada ${greetTarget.full_name}.`);
      setGreetTarget(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim ucapan ulang tahun.', 'error');
    } finally {
      setSending(false);
    }
  };

  const todayList = birthdays.today;
  const upcomingList = compact ? birthdays.upcoming.slice(0, 5) : birthdays.upcoming;

  return (
    <div className="space-y-5">
      <TodayBirthdayBanner />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Cake className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100">
                Ulang Tahun Anak, Guru & Orang Tua
              </h3>
              <p className="text-xs text-[#475569] dark:text-slate-400">
                Pengingat otomatis & kirim ucapan hangat langsung ke notifikasi perangkat.
              </p>
            </div>
          </div>
        </div>

        {/* Today's Birthdays */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Berulang Tahun Hari Ini ({todayList.length})</span>
          </p>

          {todayList.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-[#475569] dark:text-slate-400 text-center">
              Tidak ada yang berulang tahun hari ini. Pastikan tanggal lahir diisi pada data pengguna atau profil.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {todayList.map((entry) => (
                <div
                  key={entry.user_id}
                  className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar avatarUrl={entry.avatar_url} name={entry.full_name} role={entry.role} size="md" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#172554] dark:text-slate-100 truncate">
                        {entry.full_name}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-slate-300 truncate">
                        {ROLE_BADGES[entry.role]}
                        {entry.age_turning ? ` · Ke-${entry.age_turning} tahun` : ''}
                        {entry.parent_name ? ` · Wali: ${entry.parent_name}` : ''}
                      </p>
                    </div>
                  </div>

                  {canGreet && (
                    <button
                      type="button"
                      onClick={() => openGreetModal(entry)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 shrink-0"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Kirim Ucapan</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Birthdays */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#475569] dark:text-slate-400">
            Ulang Tahun Mendatang (60 Hari ke Depan)
          </p>

          {upcomingList.length === 0 ? (
            <p className="text-xs text-[#475569] dark:text-slate-400 py-3">
              Belum ada jadwal ulang tahun dalam 60 hari mendatang.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {upcomingList.map((entry) => (
                <div
                  key={entry.user_id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950 p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar avatarUrl={entry.avatar_url} name={entry.full_name} role={entry.role} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#172554] dark:text-slate-100 truncate">
                        {entry.full_name}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate">
                        {ROLE_BADGES[entry.role]} · {formatBirthDateShort(entry.birth_date)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 text-[10px] font-semibold text-[#2563EB] dark:text-blue-400">
                      {entry.days_until} hr lagi
                    </span>
                    {canGreet && (
                      <button
                        type="button"
                        onClick={() => openGreetModal(entry)}
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                        title="Kirim ucapan lebih awal"
                      >
                        <Gift className="w-3.5 h-3.5 text-amber-600" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(greetTarget)}
        onClose={() => setGreetTarget(null)}
        title={`Kirim Ucapan Ulang Tahun — ${greetTarget?.full_name ?? ''}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSendGreeting} className="space-y-4">
          <p className="text-xs text-[#475569] dark:text-slate-300">
            Ucapan akan masuk ke daftar notifikasi aplikasi dan perangkat{' '}
            {greetTarget?.role === 'student' ? 'serta diteruskan ke akun orang tua.' : 'penerima.'}
          </p>
          <textarea
            rows={4}
            required
            minLength={3}
            value={customMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setGreetTarget(null)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-[#475569] dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Mengirim...' : 'Kirim Ucapan'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
