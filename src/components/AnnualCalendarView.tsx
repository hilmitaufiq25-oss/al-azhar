import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Cake, CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRealtime } from '../context/RealtimeContext.tsx';
import { useToast } from './Toast.tsx';
import { Modal } from './Modal.tsx';
import type { AcademicCalendarEvent, BirthdayEntry, CalendarEventCategory } from '../types/index.ts';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const CATEGORIES: CalendarEventCategory[] = [
  'Hari Besar / Nasional',
  'Hari Libur',
  'Ujian & Evaluasi',
  'Kegiatan Sekolah',
  'Pengingat Guru',
];

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function formatDateYMD(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function getMondayStartOffset(year: number, monthIndex: number): number {
  const jsDay = new Date(year, monthIndex, 1).getDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 6 : jsDay - 1; // 0=Mon..6=Sun
}

function diffDaysFromToday(dateStr: string): number {
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  return Math.round((target.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
}

export function AnnualCalendarView() {
  const { user, apiFetch } = useAuth();
  const { birthdays } = useRealtime();
  const { showToast } = useToast();
  const canManage = user?.role === 'teacher' || user?.role === 'admin';

  const currentYear = new Date().getFullYear();
  const todayStr = formatDateYMD(currentYear, new Date().getMonth(), new Date().getDate());

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CalendarEventCategory>('all');
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<AcademicCalendarEvent[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicCalendarEvent | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(todayStr);
  const [endDate, setEndDate] = useState('');
  const [category, setCategory] = useState<CalendarEventCategory>('Pengingat Guru');
  const [remindDaysBefore, setRemindDaysBefore] = useState('3');
  const [description, setDescription] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ events: AcademicCalendarEvent[] }>(`/api/calendar-events?year=${selectedYear}`);
      setEvents(res.events);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat kalender tahunan.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, selectedYear, showToast]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const openCreateModal = (prefillDate?: string) => {
    setEditing(null);
    setFormError(null);
    setTitle('');
    setEventDate(prefillDate || `${selectedYear}-${pad2(new Date().getMonth() + 1)}-${pad2(new Date().getDate())}`);
    setEndDate('');
    setCategory('Pengingat Guru');
    setRemindDaysBefore('3');
    setDescription('');
    setModalOpen(true);
  };

  const openEditModal = (ev: AcademicCalendarEvent) => {
    setEditing(ev);
    setFormError(null);
    setTitle(ev.title);
    setEventDate(ev.event_date);
    setEndDate(ev.end_date || '');
    setCategory(ev.category);
    setRemindDaysBefore(String(ev.remind_days_before ?? 3));
    setDescription(ev.description || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 2) {
      setFormError('Nama hari atau agenda minimal 2 karakter.');
      return;
    }
    if (endDate && endDate < eventDate) {
      setFormError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        event_date: eventDate,
        end_date: endDate.trim() || null,
        category,
        remind_days_before: Number(remindDaysBefore) || 0,
        description: description.trim(),
      };
      if (editing) {
        await apiFetch(`/api/calendar-events/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Pengingat kalender diperbarui.');
      } else {
        await apiFetch('/api/calendar-events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Pengingat hari penting berhasil ditambahkan ke kalender.');
      }
      setModalOpen(false);
      await loadEvents();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan pengingat kalender.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev: AcademicCalendarEvent) => {
    try {
      await apiFetch(`/api/calendar-events/${ev.id}`, { method: 'DELETE' });
      showToast(`Agenda "${ev.title}" dihapus.`);
      await loadEvents();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus agenda kalender.', 'error');
    }
  };

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => (categoryFilter === 'all' ? true : ev.category === categoryFilter));
  }, [events, categoryFilter]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, AcademicCalendarEvent[]>();
    for (const ev of filteredEvents) {
      const start = ev.event_date;
      const end = ev.end_date || ev.event_date;
      const startObj = new Date(start + 'T00:00:00');
      const endObj = new Date(end + 'T00:00:00');
      const cursor = new Date(startObj);
      let guard = 0;
      while (cursor <= endObj && guard < 60) {
        const key = formatDateYMD(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
        const arr = map.get(key) || [];
        arr.push(ev);
        map.set(key, arr);
        cursor.setDate(cursor.getDate() + 1);
        guard++;
      }
    }
    return map;
  }, [filteredEvents]);

  const upcomingReminders = useMemo(() => {
    return filteredEvents
      .map((ev) => ({ ev, daysLeft: diffDaysFromToday(ev.event_date) }))
      .filter(({ daysLeft }) => daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 5);
  }, [filteredEvents]);

  const birthdaysByDate = useMemo(() => {
    const map = new Map<string, BirthdayEntry[]>();
    for (const b of birthdays.all) {
      const parts = b.birth_date.split('-');
      if (parts.length !== 3) continue;
      const key = `${selectedYear}-${parts[1]}-${parts[2]}`;
      const arr = map.get(key) || [];
      arr.push(b);
      map.set(key, arr);
    }
    return map;
  }, [birthdays.all, selectedYear]);

  const selectedDateBirthdays = useMemo(() => {
    if (!selectedDate) return [];
    return birthdaysByDate.get(selectedDate) || [];
  }, [birthdaysByDate, selectedDate]);

  const selectedDateEvents = useMemo(() => {
    if (!selectedDate) return [];
    return eventsByDate.get(selectedDate) || [];
  }, [eventsByDate, selectedDate]);

  const categoryColorClass = (cat: CalendarEventCategory) => {
    switch (cat) {
      case 'Hari Libur':
        return 'text-red-600 dark:text-red-400';
      case 'Hari Besar / Nasional':
        return 'text-[#2563EB] dark:text-blue-400';
      case 'Ujian & Evaluasi':
        return 'text-amber-600 dark:text-amber-400';
      case 'Kegiatan Sekolah':
        return 'text-[#16A34A] dark:text-emerald-400';
      case 'Pengingat Guru':
        return 'text-[#172554] dark:text-slate-200';
    }
  };

  const dayHighlightClass = (
    evList: AcademicCalendarEvent[],
    bdayList: BirthdayEntry[],
    isSelected: boolean,
    isToday: boolean
  ) => {
    if (isSelected) {
      return 'bg-[#172554] text-white dark:bg-blue-600 font-bold';
    }
    if (bdayList.length > 0 && evList.length === 0) {
      return 'bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold';
    }
    if (evList.length > 0) {
      const hasHoliday = evList.some((e) => e.category === 'Hari Libur');
      const hasExam = evList.some((e) => e.category === 'Ujian & Evaluasi');
      if (hasHoliday) return 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-semibold';
      if (hasExam) return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-semibold';
      return 'bg-[#EFF6FF] dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-300 font-semibold';
    }
    if (isToday) {
      return 'ring-1 ring-[#2563EB] text-[#2563EB] dark:text-blue-400 font-bold';
    }
    return 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800';
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">
            Kalender Pengingat Setahun ({selectedYear})
          </h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Pantau hari besar nasional, hari libur, jadwal evaluasi, dan pengingat kegiatan sepanjang tahun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setSelectedYear((y) => y - 1)}
              className="p-2 text-[#475569] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white"
              aria-label="Tahun sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-bold font-mono tabular-nums text-[#172554] dark:text-slate-100">
              {selectedYear}
            </span>
            <button
              type="button"
              onClick={() => setSelectedYear((y) => y + 1)}
              className="p-2 text-[#475569] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white"
              aria-label="Tahun berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pengingat</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Filter + Legend */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | CalendarEventCategory)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#172554] dark:text-slate-100 w-full sm:w-auto"
        >
          <option value="all">Semua Kategori Hari & Pengingat</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#475569] dark:text-slate-400">
          <span className="text-red-600 dark:text-red-400 font-medium">Merah: Hari Libur</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-600 dark:text-amber-400 font-medium">Kuning: Ujian & Evaluasi</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#2563EB] dark:text-blue-400 font-medium">Biru: Hari Besar / Pengingat</span>
        </div>
      </div>

      {/* Upcoming Reminders */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">
              Pengingat Terdekat ({selectedYear})
            </h3>
          </div>
          <span className="text-xs text-[#475569] dark:text-slate-400 tabular-nums">
            Total {filteredEvents.length} agenda setahun
          </span>
        </div>

        {upcomingReminders.length === 0 ? (
          <p className="text-xs text-[#475569] dark:text-slate-400 py-2">
            Tidak ada agenda mendatang pada tahun {selectedYear}.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {upcomingReminders.map(({ ev, daysLeft }) => (
              <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[#172554] dark:text-slate-100 truncate">{ev.title}</p>
                  <p className="text-[#475569] dark:text-slate-400 truncate">
                    <span className={categoryColorClass(ev.category)}>{ev.category}</span>
                    <span> · </span>
                    <span className="font-mono tabular-nums">{ev.event_date}</span>
                    {ev.end_date ? ` s.d. ${ev.end_date}` : ''}
                  </p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#2563EB] dark:text-blue-400 shrink-0">
                  {daysLeft === 0 ? 'Hari Ini' : daysLeft === 1 ? 'Besok' : `${daysLeft} hari lagi`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selected Date Detail Drawer/Card */}
      {selectedDate && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs text-[#475569] dark:text-slate-400">Detail Tanggal Dipilih</p>
              <h3 className="text-base font-bold font-mono tabular-nums text-[#172554] dark:text-slate-100">
                {selectedDate}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {canManage && (
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDate)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Pengingat di Tanggal Ini</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-[#475569] dark:text-slate-300"
              >
                Tutup
              </button>
            </div>
          </div>

          {selectedDateBirthdays.length > 0 && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <Cake className="w-3.5 h-3.5" />
                <span>Ulang Tahun pada Tanggal Ini</span>
              </p>
              {selectedDateBirthdays.map((b) => (
                <p key={b.user_id} className="text-xs text-[#172554] dark:text-slate-200">
                  <strong>{b.full_name}</strong> ({b.role === 'student' ? 'Siswa' : b.role === 'teacher' ? 'Guru' : b.role === 'parent' ? 'Orang Tua' : 'Admin'})
                </p>
              ))}
            </div>
          )}

          {selectedDateEvents.length === 0 && selectedDateBirthdays.length === 0 ? (
            <p className="text-xs text-[#475569] dark:text-slate-400">
              Tidak ada pengingat atau hari penting tercatat pada tanggal {selectedDate}.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {selectedDateEvents.map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#172554] dark:text-slate-100">{ev.title}</p>
                    <p className={`font-medium ${categoryColorClass(ev.category)}`}>{ev.category}</p>
                    {ev.description && <p className="text-[#475569] dark:text-slate-400 mt-1">{ev.description}</p>}
                  </div>
                  {(user?.role === 'admin' || (user?.role === 'teacher' && ev.created_by === user.id)) && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-300"
                        title="Edit agenda"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev)}
                        className="p-1.5 rounded-md border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400"
                        title="Hapus agenda"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Full 12-Month Calendar Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-pulse">
          {MONTH_NAMES.map((m) => (
            <div key={m} className="h-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {MONTH_NAMES.map((monthName, monthIdx) => {
            const daysCount = getDaysInMonth(selectedYear, monthIdx);
            const offset = getMondayStartOffset(selectedYear, monthIdx);
            const cells: Array<number | null> = [
              ...Array.from({ length: offset }, () => null),
              ...Array.from({ length: daysCount }, (_, i) => i + 1),
            ];
            const monthPrefix = `${selectedYear}-${pad2(monthIdx + 1)}-`;
            const monthEventCount = filteredEvents.filter((ev) => ev.event_date.startsWith(monthPrefix)).length;

            return (
              <div
                key={monthName}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100">{monthName}</h3>
                  {monthEventCount > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-[#2563EB] dark:text-blue-400">
                      {monthEventCount} agenda
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
                  {WEEKDAY_SHORT.map((wd) => (
                    <span key={wd} className="text-[10px] font-medium text-[#475569] dark:text-slate-500">
                      {wd}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  {cells.map((day, idx) => {
                    if (!day) return <span key={`empty-${idx}`} className="h-7" />;
                    const dateKey = formatDateYMD(selectedYear, monthIdx, day);
                    const evList = eventsByDate.get(dateKey) || [];
                    const bdayList = birthdaysByDate.get(dateKey) || [];
                    const isSelected = selectedDate === dateKey;
                    const isToday = todayStr === dateKey;
                    const tooltipParts = [
                      ...evList.map((e) => e.title),
                      ...bdayList.map((b) => `Ulang Tahun: ${b.full_name}`),
                    ];

                    return (
                      <button
                        key={dateKey}
                        type="button"
                        onClick={() => setSelectedDate(dateKey)}
                        title={tooltipParts.length > 0 ? tooltipParts.join(' | ') : dateKey}
                        className={`h-7 w-full rounded-md text-[11px] font-mono tabular-nums transition-colors ${dayHighlightClass(
                          evList,
                          bdayList,
                          isSelected,
                          isToday
                        )}`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Chronological Annual List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center gap-2 mb-4">
          <CalendarDays className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
            Daftar Hari Penting & Pengingat Tahun {selectedYear}
          </h3>
        </div>

        {filteredEvents.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#475569] dark:text-slate-400">
            Belum ada agenda kalender pada tahun {selectedYear}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[#475569] dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Tanggal</th>
                  <th className="py-2.5 pr-4 font-medium">Nama Hari / Agenda</th>
                  <th className="py-2.5 pr-4 font-medium">Kategori</th>
                  <th className="py-2.5 pr-4 font-medium">Keterangan</th>
                  {canManage && <th className="py-2.5 font-medium text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEvents.map((ev) => {
                  const canEditEv =
                    user?.role === 'admin' || (user?.role === 'teacher' && ev.created_by === user.id);
                  return (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-[#172554] dark:text-slate-200 whitespace-nowrap">
                        {ev.event_date}
                        {ev.end_date ? ` – ${ev.end_date}` : ''}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-[#172554] dark:text-slate-100">{ev.title}</td>
                      <td className={`py-2.5 pr-4 font-medium whitespace-nowrap ${categoryColorClass(ev.category)}`}>
                        {ev.category}
                      </td>
                      <td className="py-2.5 pr-4 text-[#475569] dark:text-slate-400">{ev.description || '—'}</td>
                      {canManage && (
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {canEditEv ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(ev)}
                                className="p-1.5 rounded-md text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="Edit pengingat"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(ev)}
                                className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                                title="Hapus pengingat"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[#475569] dark:text-slate-500">Bawaan</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Event Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Pengingat Kalender' : 'Tambah Pengingat Kalender'}
        subtitle="Tandai hari penting, ujian, libur, atau agenda kelas sepanjang tahun."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Nama Hari / Pengingat
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Hari Kartini / Ulangan Harian Matematika"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Tanggal Mulai
              </label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Tanggal Selesai (Opsional)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CalendarEventCategory)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pengingat (Hari Sebelumnya)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={remindDaysBefore}
                onChange={(e) => setRemindDaysBefore(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Catatan / Keterangan
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tuliskan keterangan acara, dress code, atau persiapan yang perlu diingat..."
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
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Pengingat'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
