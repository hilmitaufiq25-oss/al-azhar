import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Megaphone,
  MessageSquare,
  Phone,
  PhoneCall,
  PhoneOff,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRealtime } from '../context/RealtimeContext.tsx';
import { useToast } from './Toast.tsx';
import { UserAvatar } from './UserAvatar.tsx';
import type { EmergencyCallSeverity, MentorGroup, UserProfile } from '../types/index.ts';

function sanitizeTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
}

function formatWhatsAppHref(phone: string | null | undefined, message: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

interface ParentContactOption {
  parent_id: number;
  parent_name: string;
  parent_phone: string | null;
  parent_avatar_url?: string | null;
  child_id: number | null;
  child_name: string | null;
  group_name?: string | null;
}

const QUICK_REASONS = [
  'Kondisi kesehatan anak kurang sehat / perlu perhatian di sekolah.',
  'Mohon penjemputan lebih awal karena kondisi mendesak di kelas.',
  'Koordinasi mendadak bersama guru pendamping mengenai kondisi anak.',
];

export function EmergencyCallView({ initialParentId }: { initialParentId?: number | null }) {
  const { user, apiFetch } = useAuth();
  const {
    calls,
    wsConnected,
    notificationPermission,
    requestNotificationPermission,
    acknowledgeCall,
    endCall,
    refreshCalls,
  } = useRealtime();
  const { showToast } = useToast();

  const [contacts, setContacts] = useState<ParentContactOption[]>([]);
  const [selectedParentId, setSelectedParentId] = useState<string>(initialParentId ? String(initialParentId) : '');
  const [severity, setSeverity] = useState<EmergencyCallSeverity>('urgent');
  const [reason, setReason] = useState('');
  const [callerPhone, setCallerPhone] = useState(user?.phone ?? '');
  const [submitting, setSubmitting] = useState(false);

  // Admin Broadcast form
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'parent' | 'teacher' | 'student'>('all');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  useEffect(() => {
    if (initialParentId) {
      setSelectedParentId(String(initialParentId));
    }
  }, [initialParentId]);

  useEffect(() => {
    setCallerPhone(user?.phone ?? '');
  }, [user?.phone]);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'admin') {
      apiFetch<{ users: UserProfile[] }>('/api/admin/users?role=parent&status=approved')
        .then((res) => {
          const mapped: ParentContactOption[] = res.users.map((p) => ({
            parent_id: p.id,
            parent_name: p.full_name,
            parent_phone: p.phone,
            parent_avatar_url: p.avatar_url,
            child_id: p.linked_child?.id ?? null,
            child_name: p.linked_child?.full_name ?? null,
            group_name: p.mentor_info?.group_name ?? null,
          }));
          setContacts(mapped);
          if (!selectedParentId && mapped.length > 0 && !initialParentId) {
            setSelectedParentId(String(mapped[0].parent_id));
          }
        })
        .catch(() => {});
    } else if (user.role === 'teacher') {
      apiFetch<{ groups: MentorGroup[] }>('/api/mentor-groups')
        .then((res) => {
          const list: ParentContactOption[] = [];
          const seen = new Set<number>();
          for (const g of res.groups) {
            for (const m of g.members ?? []) {
              if (seen.has(m.parent_id)) continue;
              seen.add(m.parent_id);
              list.push({
                parent_id: m.parent_id,
                parent_name: m.parent_name,
                parent_phone: m.parent_phone,
                child_id: m.child_id,
                child_name: m.child_name,
                group_name: g.name,
              });
            }
          }
          setContacts(list);
          if (!selectedParentId && list.length > 0 && !initialParentId) {
            setSelectedParentId(String(list[0].parent_id));
          }
        })
        .catch(() => {});
    }
  }, [user, apiFetch]);

  const selectedContact = useMemo(
    () => contacts.find((c) => String(c.parent_id) === selectedParentId) ?? null,
    [contacts, selectedParentId]
  );

  if (!user) return null;

  const canInitiateCall = user.role === 'admin' || user.role === 'teacher';

  const handleSendCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContact) {
      showToast('Pilih wali santri terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/calls', {
        method: 'POST',
        body: JSON.stringify({
          target_parent_id: selectedContact.parent_id,
          student_id: selectedContact.child_id,
          severity,
          reason,
          caller_phone: callerPhone,
        }),
      });
      setReason('');
      await refreshCalls();
      showToast(`Panggilan / peringatan terkirim ke ${selectedContact.parent_name}.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim panggilan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingBroadcast(true);
    try {
      const res = await apiFetch<{ ok: boolean; sent_count: number }>('/api/admin/notifications/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: broadcastTitle,
          message: broadcastMessage,
          target_role: broadcastTarget,
        }),
      });
      setBroadcastTitle('');
      setBroadcastMessage('');
      showToast(`Pengumuman dikirim ke ${res.sent_count} pengguna aktif.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim pengumuman.', 'error');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const telHref = sanitizeTelHref(selectedContact?.parent_phone);
  const waHref = formatWhatsAppHref(
    selectedContact?.parent_phone,
    `Assalamu'alaikum Bapak/Ibu ${selectedContact?.parent_name || ''}, kami dari ${
      user.role === 'admin' ? 'Admin' : 'Guru Pendamping'
    } Ruang Belajar ingin menyampaikan informasi terkait ananda ${selectedContact?.child_name || ''}.`
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-[#2563EB]" />
            <h2 className="text-base font-bold text-[#172554] dark:text-slate-100">
              {canInitiateCall ? 'Panggilan & Peringatan Wali Santri' : 'Panggilan & Pemberitahuan Sekolah'}
            </h2>
          </div>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
            {canInitiateCall
              ? 'Hubungi wali santri secara langsung lewat telepon atau kirim peringatan darurat real-time ke aplikasi.'
              : 'Pantau panggilan mendesak dan pemberitahuan langsung dari pihak sekolah atau guru pendamping.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
              wsConnected
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-[#16A34A]'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-[#16A34A]' : 'bg-slate-400'}`} />
            <span>{wsConnected ? 'Siap Real-Time' : 'Menghubungkan...'}</span>
          </span>

          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={requestNotificationPermission}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Aktifkan Notif HP/Play Store</span>
            </button>
          )}
        </div>
      </div>

      {canInitiateCall && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSendCall}
            className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100">
              Panggil Wali Santri Sekarang
            </h3>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pilih Wali Santri & Anak
              </label>
              <select
                value={selectedParentId}
                onChange={(e) => setSelectedParentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                {contacts.length === 0 ? (
                  <option value="">Belum ada wali santri terdaftar</option>
                ) : (
                  contacts.map((c) => (
                    <option key={c.parent_id} value={c.parent_id}>
                      {c.parent_name} {c.child_name ? `— Anak: ${c.child_name}` : ''}{' '}
                      {c.parent_phone ? `(${c.parent_phone})` : '(Belum ada No. HP)'}
                    </option>
                  ))
                )}
              </select>
            </div>

            {selectedContact && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    avatarUrl={selectedContact.parent_avatar_url}
                    name={selectedContact.parent_name}
                    role="parent"
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#172554] dark:text-slate-100 truncate">
                      {selectedContact.parent_name}
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate">
                      {selectedContact.child_name ? `Wali dari ${selectedContact.child_name}` : 'Orang Tua / Wali'}
                      {selectedContact.group_name ? ` · ${selectedContact.group_name}` : ''}
                    </p>
                    <p className="text-[11px] font-mono text-[#2563EB] dark:text-blue-400 mt-0.5">
                      {selectedContact.parent_phone || 'Nomor telepon belum diisi (atur di Data Orang Tua)'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {telHref && (
                    <a
                      href={telHref}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Telepon</span>
                    </a>
                  )}
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-[#16A34A]"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Tingkat Urgensi
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSeverity('urgent')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      severity === 'urgent'
                        ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        : 'border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-400'
                    }`}
                  >
                    Darurat / Segera
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeverity('info')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      severity === 'info'
                        ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-400'
                    }`}
                  >
                    Koordinasi Biasa
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Nomor Telepon Pemanggil (Opsional)
                </label>
                <input
                  type="tel"
                  value={callerPhone}
                  onChange={(e) => setCallerPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Alasan Panggilan / Kondisi Anak
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {QUICK_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReason(preset)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-[#FAFAF8] dark:bg-slate-800 px-2.5 py-1 text-[11px] text-[#475569] dark:text-slate-300 hover:border-[#2563EB]"
                  >
                    {preset.slice(0, 42)}...
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Jelaskan kondisi anak atau keperluan panggilan agar wali santri segera merespons..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedContact}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 ${
                severity === 'urgent' ? 'bg-red-600' : 'bg-[#2563EB]'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>{submitting ? 'Mengirim Peringatan...' : 'Kirim Panggilan & Notifikasi Aplikasi'}</span>
            </button>
          </form>

          {user.role === 'admin' ? (
            <form
              onSubmit={handleSendBroadcast}
              className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100">
                  Kirim Pengumuman & Notifikasi Massal
                </h3>
              </div>
              <p className="text-xs text-[#475569] dark:text-slate-400">
                Kirim info penting sekolah, pengingat kegiatan, atau pengumuman resmi ke perangkat wali santri, guru, dan siswa.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Target Penerima
                </label>
                <select
                  value={broadcastTarget}
                  onChange={(e) => setBroadcastTarget(e.target.value as typeof broadcastTarget)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                >
                  <option value="all">Semua Pengguna Aktif</option>
                  <option value="parent">Semua Orang Tua / Wali Santri</option>
                  <option value="teacher">Semua Guru</option>
                  <option value="student">Semua Siswa</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Judul Pengumuman
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder="Contoh: Jadwal Kepulangan Lebih Awal"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Isi Pesan Notifikasi
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  placeholder="Tulis pengumuman lengkap..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={sendingBroadcast}
                className="inline-flex items-center gap-2 rounded-lg bg-[#172554] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingBroadcast ? 'Mengirim...' : 'Kirim Pengumuman Sekarang'}</span>
              </button>
            </form>
          ) : (
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100">Panduan Panggilan Cepat</h3>
              <ul className="text-xs text-[#475569] dark:text-slate-400 space-y-2 leading-relaxed">
                <li>• Gunakan tombol <strong>Telepon</strong> atau <strong>WhatsApp</strong> untuk panggilan suara langsung melalui operator seluler.</li>
                <li>• Gunakan <strong>Kirim Panggilan & Notifikasi Aplikasi</strong> agar layar aplikasi Orang Tua langsung berbunyi dan memunculkan peringatan darurat meski nomor sedang sibuk.</li>
                <li>• Status di bawah akan otomatis berubah menjadi <strong>Sudah Dikonfirmasi</strong> saat orang tua menekan tombol konfirmasi.</li>
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Call History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100 mb-4">Riwayat Panggilan & Peringatan</h3>

        {calls.length === 0 ? (
          <p className="text-xs text-[#475569] dark:text-slate-400 py-8 text-center">
            Belum ada catatan panggilan wali santri.
          </p>
        ) : (
          <div className="space-y-3">
            {calls.map((c) => {
              const callBackHref = sanitizeTelHref(c.caller_phone);
              const targetTelHref = sanitizeTelHref(c.target_parent_phone);
              return (
                <div
                  key={c.id}
                  className={`rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    c.status === 'ringing' && c.severity === 'urgent'
                      ? 'border-red-300 dark:border-red-900 bg-red-50/40 dark:bg-red-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          c.severity === 'urgent'
                            ? 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300'
                            : 'bg-blue-100 dark:bg-blue-950 text-[#2563EB] dark:text-blue-300'
                        }`}
                      >
                        {c.severity === 'urgent' ? 'Darurat' : 'Koordinasi'}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          c.status === 'ringing'
                            ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                            : c.status === 'acknowledged'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-[#16A34A]'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {c.status === 'ringing'
                          ? 'Menunggu Respons Wali'
                          : c.status === 'acknowledged'
                          ? 'Sudah Dikonfirmasi Wali'
                          : 'Selesai'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(c.created_at + 'Z').toLocaleString('id-ID', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-[#172554] dark:text-slate-100">
                      {canInitiateCall
                        ? `Kepada: ${c.target_parent_name}${c.student_name ? ` (Ananda ${c.student_name})` : ''}`
                        : `Dari: ${c.caller_name}${c.student_name ? ` · Ananda ${c.student_name}` : ''}`}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-slate-300">{c.reason}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {user.role === 'parent' && c.status === 'ringing' && (
                      <button
                        type="button"
                        onClick={() => acknowledgeCall(c.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Konfirmasi</span>
                      </button>
                    )}

                    {user.role === 'parent' && callBackHref && (
                      <a
                        href={callBackHref}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#172554] dark:text-slate-100"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Telepon Balik</span>
                      </a>
                    )}

                    {canInitiateCall && targetTelHref && (
                      <a
                        href={targetTelHref}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#172554] dark:text-slate-100"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#16A34A]" />
                        <span>Telepon</span>
                      </a>
                    )}

                    {canInitiateCall && c.status !== 'ended' && (user.role === 'admin' || c.caller_id === user.id) && (
                      <button
                        type="button"
                        onClick={() => endCall(c.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                        <span>Tutup</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
