import { useState } from 'react';
import { Bell, BellRing, Check, CheckCheck, PhoneCall, PhoneIncoming, X } from 'lucide-react';
import { useRealtime } from '../context/RealtimeContext.tsx';
import { UserAvatar } from './UserAvatar.tsx';
import { Modal } from './Modal.tsx';

function sanitizeTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
}

export function NotificationBellButton() {
  const {
    notifications,
    unreadCount,
    notificationPermission,
    requestNotificationPermission,
    markNotificationRead,
    markAllNotificationsRead,
  } = useRealtime();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-[#172554] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
        aria-label="Buka notifikasi"
        title="Notifikasi & Pemberitahuan"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Pusat Notifikasi" maxWidthClass="max-w-lg">
        <div className="space-y-4">
          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-[#EFF6FF] dark:bg-blue-950/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#172554] dark:text-blue-100">
                <BellRing className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Aktifkan Notifikasi Perangkat</p>
                  <p className="text-[11px] text-[#475569] dark:text-slate-300 mt-0.5">
                    Agar panggilan darurat sekolah, ucapan ulang tahun, dan pengumuman langsung muncul di layar HP/komputer.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={requestNotificationPermission}
                className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 shrink-0 whitespace-nowrap"
              >
                Aktifkan
              </button>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-[#475569] dark:text-slate-400">
            <span>{unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua notifikasi sudah dibaca'}</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-[#2563EB] dark:text-blue-400 font-medium hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tandai semua dibaca</span>
              </button>
            )}
          </div>

          <div className="max-h-[55vh] overflow-y-auto space-y-2.5 pr-1">
            {notifications.length === 0 ? (
              <p className="text-xs text-[#475569] dark:text-slate-400 text-center py-8">
                Belum ada notifikasi masuk.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-3 text-xs ${
                    n.is_read
                      ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[#475569] dark:text-slate-400'
                      : 'border-blue-200 dark:border-blue-900 bg-[#EFF6FF]/60 dark:bg-blue-950/30 text-[#172554] dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{n.title}</p>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        className="inline-flex items-center gap-1 text-[#2563EB] dark:text-blue-400 hover:underline shrink-0"
                      >
                        <Check className="w-3 h-3" />
                        <span>Dibaca</span>
                      </button>
                    )}
                  </div>
                  <p className="mt-1 leading-relaxed">{n.message}</p>
                  <p className="mt-1.5 text-[10px] text-slate-400">
                    {new Date(n.created_at + 'Z').toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}

export function IncomingCallOverlay() {
  const { activeIncomingCall, acknowledgeCall, dismissIncomingOverlay } = useRealtime();
  const [confirming, setConfirming] = useState(false);

  if (!activeIncomingCall) return null;

  const isUrgent = activeIncomingCall.severity === 'urgent';
  const telHref = sanitizeTelHref(activeIncomingCall.caller_phone);

  const handleAck = async () => {
    setConfirming(true);
    try {
      await acknowledgeCall(activeIncomingCall.id);
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
      role="alertdialog"
      aria-modal="true"
      aria-label="Panggilan Masuk dari Sekolah"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div
          className={`px-5 py-4 flex items-center justify-between text-white ${
            isUrgent ? 'bg-red-600' : 'bg-[#172554]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <PhoneIncoming className="w-5 h-5 animate-pulse" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
                {isUrgent ? 'Panggilan Darurat Sekolah' : 'Panggilan dari Sekolah'}
              </p>
              <p className="text-sm font-bold">{activeIncomingCall.caller_name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissIncomingOverlay}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
            title="Tutup sementara"
            aria-label="Tutup jendela panggilan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <UserAvatar
              avatarUrl={activeIncomingCall.caller_avatar_url}
              name={activeIncomingCall.caller_name}
              role={activeIncomingCall.caller_role}
              size="lg"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#172554] dark:text-slate-100">
                {activeIncomingCall.caller_name} ({activeIncomingCall.caller_role === 'admin' ? 'Administrator' : 'Guru Pendamping'})
              </p>
              {activeIncomingCall.student_name && (
                <p className="text-xs text-[#475569] dark:text-slate-300 mt-0.5">
                  Terkait ananda: <strong>{activeIncomingCall.student_name}</strong>
                </p>
              )}
              {activeIncomingCall.caller_phone && (
                <p className="text-xs font-mono text-[#2563EB] dark:text-blue-400 mt-0.5">
                  Telp: {activeIncomingCall.caller_phone}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950 p-3.5 text-sm text-[#172554] dark:text-slate-100 leading-relaxed">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:text-slate-400 mb-1">
              Keterangan / Alasan Panggilan
            </p>
            <p>{activeIncomingCall.reason}</p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={confirming}
              onClick={handleAck}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>{confirming ? 'Mengirim Konfirmasi...' : 'Konfirmasi Saya Sudah Menerima'}</span>
            </button>

            {telHref && (
              <a
                href={telHref}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-[#172554] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                <PhoneCall className="w-4 h-4 text-[#2563EB]" />
                <span>Telepon Balik</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
