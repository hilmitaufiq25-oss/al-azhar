import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Camera, Check, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRealtime } from '../context/RealtimeContext.tsx';
import { useToast } from './Toast.tsx';
import { UserAvatar } from './UserAvatar.tsx';
import type { NotificationItem } from '../types/index.ts';

export function ProfileSection() {
  const { user, token, apiFetch, refreshUser } = useAuth();
  const { notificationPermission, requestNotificationPermission, refreshBirthdays } = useRealtime();
  const { showToast } = useToast();
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [gradeLevel, setGradeLevel] = useState(user?.grade_level ?? '');
  const [birthDate, setBirthDate] = useState(user?.birth_date ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name);
    setPhone(user.phone ?? '');
    setGradeLevel(user.grade_level ?? '');
    setBirthDate(user.birth_date ?? '');
    setBio(user.bio ?? '');
    apiFetch<{ notifications: NotificationItem[] }>('/api/notifications')
      .then((res) => setNotifications(res.notifications))
      .catch(() => {});
  }, [user, apiFetch]);

  if (!user) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran foto maksimal adalah 5 MB.', 'error');
      return;
    }

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`/api/users/${user.id}/avatar`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengunggah foto profil.');
      }
      await refreshUser();
      showToast('Foto profil berhasil diperbarui.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah foto profil.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setUploadingPhoto(true);
    try {
      await apiFetch(`/api/users/${user.id}/avatar`, { method: 'DELETE' });
      await refreshUser();
      showToast('Foto profil dihapus.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus foto profil.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fullName,
          phone,
          grade_level: gradeLevel,
          birth_date: birthDate || null,
          bio,
        }),
      });
      await refreshUser();
      await refreshBirthdays();
      showToast('Profil Anda berhasil diperbarui.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui profil.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const markRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-4 min-w-0">
            <UserAvatar
              avatarUrl={user.avatar_url}
              name={user.full_name}
              role={user.role}
              size="xl"
              rounded="xl"
            />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#172554] dark:text-slate-100 truncate">
                {user.full_name}
              </h2>
              <p className="text-xs text-[#475569] dark:text-slate-400 truncate">{user.email}</p>
              <p className="text-[11px] text-[#475569] dark:text-slate-400 mt-1">
                {user.role === 'teacher' && !user.avatar_url
                  ? 'Foto belum diunggah — menampilkan siluet guru bertoga.'
                  : 'Format JPG, PNG, atau WEBP (maks. 5 MB).'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{uploadingPhoto ? 'Mengunggah...' : user.avatar_url ? 'Ganti Foto' : 'Upload Foto'}</span>
            </button>
            {user.avatar_url && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={handleRemovePhoto}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60"
                title="Hapus foto profil"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Nomor Telepon
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Jenjang / Keterangan Kelas
              </label>
              <input
                type="text"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder="Contoh: Kelas 5 SD"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Tanggal Lahir (untuk Pengingat Ulang Tahun)
            </label>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Bio Singkat
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Catatan atau minat belajar..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          {user.linked_child && (
            <div className="rounded-lg bg-[#EFF6FF] dark:bg-slate-800 p-3 text-xs text-[#172554] dark:text-slate-200">
              Terhubung dengan akun anak: <strong>{user.linked_child.full_name}</strong> ({user.linked_child.email})
            </div>
          )}

          {user.linked_parent && (
            <div className="rounded-lg bg-[#EFF6FF] dark:bg-slate-800 p-3 text-xs text-[#172554] dark:text-slate-200">
              Terhubung dengan akun orang tua: <strong>{user.linked_parent.full_name}</strong> (
              {user.linked_parent.email})
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Profil'}</span>
          </button>
        </form>
      </div>

      <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center justify-between gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
            <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">Notifikasi</h3>
          </div>
          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={requestNotificationPermission}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Aktifkan Notif HP</span>
            </button>
          )}
        </div>

        <div className="space-y-3">
          {notifications.length === 0 ? (
            <p className="text-xs text-[#475569] dark:text-slate-400 py-6 text-center">
              Belum ada notifikasi baru.
            </p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-lg border p-3 text-xs ${
                  n.is_read
                    ? 'border-slate-100 dark:border-slate-800 bg-transparent text-[#475569] dark:text-slate-400'
                    : 'border-blue-200 dark:border-blue-900 bg-[#EFF6FF]/60 dark:bg-blue-950/30 text-[#172554] dark:text-slate-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{n.title}</p>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      className="text-[#2563EB] dark:text-blue-400 hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <Check className="w-3 h-3" />
                      <span>Tandai dibaca</span>
                    </button>
                  )}
                </div>
                <p className="mt-1 leading-relaxed">{n.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
