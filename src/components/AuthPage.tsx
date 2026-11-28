import React, { useState } from 'react';
import {
  BookOpen,
  Clock,
  Lock,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from './Toast.tsx';

export function AuthPage() {
  const { user, login, bootstrapAdmin, logout, refreshUser, loading } = useAuth();
  const { platform, needsAdminSetup, requiresBootstrapPasscode, darkMode, toggleDarkMode, markAdminClaimed } =
    useTheme();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // If authenticated but pending or rejected
  if (user && user.status !== 'approved') {
    const isPending = user.status === 'pending';
    return (
      <div className="min-h-screen bg-[#FAFAF8] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-[#EFF6FF] dark:bg-slate-800 flex items-center justify-center">
            {isPending ? (
              <Clock className="w-7 h-7 text-[#2563EB] dark:text-blue-400" />
            ) : (
              <XCircle className="w-7 h-7 text-red-600 dark:text-red-400" />
            )}
          </div>
          <h1 className="text-xl font-bold text-[#172554] dark:text-slate-100">
            {isPending ? 'Menunggu Persetujuan Akun' : 'Akses Akun Dinonaktifkan'}
          </h1>
          <p className="mt-2 text-sm text-[#475569] dark:text-slate-400 leading-relaxed">
            {isPending
              ? `Halo ${user.full_name}, akun Anda (${user.email}) saat ini sedang ditinjau oleh Administrator Inti.`
              : `Maaf ${user.full_name}, akses akun Anda belum disetujui. Hubungi Administrator Inti untuk informasi lebih lanjut.`}
          </p>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={async () => {
                try {
                  await refreshUser();
                  showToast('Status akun diperbarui.', 'info');
                } catch (err: unknown) {
                  showToast(err instanceof Error ? err.message : 'Gagal memeriksa status.', 'error');
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Periksa Status</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#172554] dark:bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 transition-opacity"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await bootstrapAdmin({ email, password, full_name: fullName, passcode });
      markAdminClaimed();
      showToast('Akun Administrator Inti berhasil diaktifkan!');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengaktifkan administrator.');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const loggedUser = await login(email, password);
      if (loggedUser.status === 'approved') {
        showToast(`Selamat datang kembali, ${loggedUser.full_name}!`);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Email atau kata sandi tidak sesuai.');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAF8] dark:bg-slate-950 flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {platform.logo_url ? (
            <img
              src={platform.logo_url}
              alt={platform.platform_name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-800 shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: 'var(--brand-primary, #172554)' }}
            >
              <BookOpen className="w-5 h-5" />
            </div>
          )}
          <span className="text-lg font-bold tracking-tight text-[#172554] dark:text-slate-100 truncate">
            {platform.platform_name}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleDarkMode}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-[#475569] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white transition-colors"
          aria-label="Ubah tema tampilan"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span className="hidden sm:inline">{darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pb-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="p-6 sm:p-8">
              <p className="text-xs font-medium text-[#2563EB] dark:text-blue-400 mb-2">
                Platform Pembelajaran Digital Terkurasi
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#172554] dark:text-slate-100 tracking-tight text-balance">
                {platform.welcome_headline || platform.tagline}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[#475569] dark:text-slate-400 leading-relaxed max-w-xl">
                {platform.welcome_subheadline}
              </p>

              <div className="mt-6 grid grid-cols-2 gap-4 pt-6 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-sm font-semibold text-[#172554] dark:text-slate-100">4 Peran Terpadu</p>
                  <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
                    Administrator Inti, Guru, Orang Tua, dan Siswa dalam satu ekosistem.
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#172554] dark:text-slate-100">Materi Berbasis Tautan</p>
                  <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
                    Akses Canva, YouTube, PDF, Google Drive, dan game edukasi secara aman.
                  </p>
                </div>
              </div>
            </div>

            <div className="relative h-56 sm:h-64 lg:h-72 w-full bg-[#EFF6FF] dark:bg-slate-800">
              <img
                src={platform.hero_banner_url || '/src/assets/images/hero_banner_ruang_belajar_1795836001430.jpg'}
                alt="Suasana belajar digital Ruang Belajar"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-6 flex items-center">
            <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
              {needsAdminSetup ? (
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] dark:bg-slate-800 flex items-center justify-center text-[#2563EB] dark:text-blue-400">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[#172554] dark:text-slate-100">
                        Aktivasi Administrator Inti
                      </h2>
                      <p className="text-xs text-[#475569] dark:text-slate-400">
                        Pengaturan awal satu kali untuk mengelola seluruh akun dan platform.
                      </p>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="mb-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
                      {errorMsg}
                    </div>
                  )}

                  <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                        Nama Lengkap Administrator Inti
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Contoh: Budi Santoso"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3 py-2.5 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                        Email Administrator Inti
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="admin@sekolah.sch.id"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3 py-2.5 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                        Kata Sandi (minimal 6 karakter)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Buat kata sandi yang kuat"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3 py-2.5 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                        />
                      </div>
                    </div>

                    {requiresBootstrapPasscode && (
                      <div>
                        <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                          Kode Aktivasi Server
                        </label>
                        <input
                          type="password"
                          required
                          value={passcode}
                          onChange={(e) => setPasscode(e.target.value)}
                          placeholder="Masukkan kode aktivasi administrator"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-lg py-2.5 px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                      style={{ backgroundColor: 'var(--brand-primary, #172554)' }}
                    >
                      {loading ? 'Memproses aktivasi...' : 'Aktifkan Administrator Inti & Masuk'}
                    </button>
                  </form>
                </div>
              ) : (
                <div>
                  <div className="mb-6">
                    <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Masuk ke Ruang Belajar</h2>
                    <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
                      Gunakan akun yang telah dibuatkan oleh Administrator Inti.
                    </p>
                  </div>

                  {errorMsg && (
                    <div className="mb-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
                      {errorMsg}
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                        Alamat Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3 py-2.5 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3 py-2.5 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-lg py-2.5 px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                      style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                    >
                      {loading ? 'Memproses...' : 'Masuk ke Ruang Belajar'}
                    </button>
                  </form>

                  <p className="mt-5 text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
                    Seluruh akun Administrator, Guru, Orang Tua, dan Siswa dibuat secara terpusat oleh Administrator
                    Inti. Hubungi pihak sekolah jika Anda belum memiliki akun.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
