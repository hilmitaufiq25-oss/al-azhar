import { useState } from 'react';
import { Download, Smartphone, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { Modal } from './Modal.tsx';

export function PWAInstallButton() {
  const { canPromptInstall, isIOS, isStandalone, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isStandalone) {
    return null;
  }

  const handleClick = async () => {
    if (canPromptInstall) {
      const result = await promptInstall();
      if (result === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-[#172554] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0 whitespace-nowrap"
        title="Pasang aplikasi Ruang Belajar di perangkat Anda"
      >
        <Download className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400" />
        <span className="hidden sm:inline">{canPromptInstall ? 'Pasang Aplikasi' : 'Mode Aplikasi'}</span>
      </button>

      <Modal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title="Pasang Aplikasi Ruang Belajar"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
          <div className="flex items-start gap-3 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/30 p-3 text-[#172554] dark:text-blue-100">
            <Smartphone className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Siap Terhubung ke Perangkat & Play Store (PWA / TWA)</p>
              <p className="mt-1">
                Setelah terpasang, notifikasi panggilan wali santri, pengumuman sekolah, dan ucapan ulang tahun dapat
                langsung muncul sebagai notifikasi perangkat.
              </p>
            </div>
          </div>

          {isIOS ? (
            <div className="space-y-2">
              <p className="font-semibold text-[#172554] dark:text-slate-100">Cara Pasang di iPhone / iPad (Safari):</p>
              <ol className="list-decimal list-inside space-y-1.5">
                <li className="flex items-center gap-1.5">
                  <span>1. Ketuk tombol</span>
                  <Share className="w-3.5 h-3.5 inline text-[#2563EB]" />
                  <strong>Bagikan (Share)</strong> di bilah Safari.
                </li>
                <li>2. Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.</li>
                <li>3. Ketuk <strong>Tambah</strong> untuk menampilkan ikon Ruang Belajar.</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="font-semibold text-[#172554] dark:text-slate-100">
                Cara Pasang di Android / Chrome / Desktop:
              </p>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>1. Buka menu peramban (ikon titik tiga di pojok kanan atas).</li>
                <li>2. Pilih <strong>Instal Aplikasi</strong> atau <strong>Tambahkan ke Layar Utama</strong>.</li>
                <li>3. Jika aplikasi sudah dipublikasikan ke Google Play Store (TWA), gunakan tombol instal Play Store secara langsung.</li>
              </ol>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="rounded-lg bg-[#172554] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              Mengerti
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
