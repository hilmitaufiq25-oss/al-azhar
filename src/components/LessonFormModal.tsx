import React, { useEffect, useState } from 'react';
import { Modal } from './Modal.tsx';
import type { LearningClass, Lesson, LessonStatus, MaterialType, Subject } from '../types/index.ts';

interface LessonFormModalProps {
  open: boolean;
  onClose: () => void;
  subjects: Subject[];
  classes: LearningClass[];
  initialLesson?: Lesson | null;
  defaultType?: MaterialType;
  onSubmit: (payload: {
    title: string;
    description: string;
    subject_id: number;
    class_id: number | null;
    thumbnail_url: string;
    external_url: string;
    material_type: MaterialType;
    grade_level: string;
    status: LessonStatus;
  }) => Promise<void>;
}

const MATERIAL_TYPES: MaterialType[] = [
  'Website',
  'Video',
  'Dokumen PDF',
  'Canva',
  'Kuis',
  'Game Edukasi',
  'Google Drive',
  'Lainnya',
];

const PRESET_THUMBNAILS = [
  { label: 'Matematika & Geometri', url: '/src/assets/images/thumb_matematika_1795836000867.jpg' },
  { label: 'IPA & Laboratorium', url: '/src/assets/images/thumb_ipa_sains_1795836001412.jpg' },
  { label: 'Bahasa & Literasi', url: '/src/assets/images/thumb_bahasa_1795836002432.jpg' },
  { label: 'Edukasi & Permainan', url: '/src/assets/images/thumb_edukasi_interaktif_1795836001911.jpg' },
];

export function LessonFormModal({
  open,
  onClose,
  subjects,
  classes,
  initialLesson,
  defaultType = 'Website',
  onSubmit,
}: LessonFormModalProps) {
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<number>(subjects[0]?.id ?? 0);
  const [classId, setClassId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [materialType, setMaterialType] = useState<MaterialType>(defaultType);
  const [gradeLevel, setGradeLevel] = useState('');
  const [status, setStatus] = useState<LessonStatus>('published');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (initialLesson) {
      setTitle(initialLesson.title);
      setSubjectId(initialLesson.subject_id);
      setClassId(initialLesson.class_id ? String(initialLesson.class_id) : '');
      setDescription(initialLesson.description || '');
      setThumbnailUrl(initialLesson.thumbnail_url || '');
      setExternalUrl(initialLesson.external_url);
      setMaterialType(initialLesson.material_type);
      setGradeLevel(initialLesson.grade_level || '');
      setStatus(initialLesson.status);
    } else {
      setTitle('');
      setSubjectId(subjects[0]?.id ?? 0);
      setClassId('');
      setDescription('');
      setThumbnailUrl('');
      setExternalUrl('');
      setMaterialType(defaultType);
      setGradeLevel('');
      setStatus('published');
    }
  }, [open, initialLesson, subjects, defaultType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    try {
      const parsed = new URL(externalUrl.trim());
      if (parsed.protocol !== 'https:') {
        setErrorMsg('Tautan materi harus menggunakan protokol HTTPS yang aman (contoh: https://...).');
        return;
      }
    } catch {
      setErrorMsg('Format tautan materi tidak valid. Pastikan diawali dengan https://');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        subject_id: Number(subjectId),
        class_id: classId ? Number(classId) : null,
        thumbnail_url: thumbnailUrl.trim(),
        external_url: externalUrl.trim(),
        material_type: materialType,
        grade_level: gradeLevel.trim(),
        status,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan materi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialLesson ? 'Edit Materi Pembelajaran' : 'Tambah Materi Berbasis Tautan'}
      subtitle="Masukkan tautan sumber belajar eksternal yang valid (HTTPS)."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Judul Materi
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Mengenal Bangun Ruang Kubus dan Balok"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Mata Pelajaran
            </label>
            <select
              required
              value={subjectId}
              onChange={(e) => setSubjectId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Kategori / Jenis Materi
            </label>
            <select
              value={materialType}
              onChange={(e) => setMaterialType(e.target.value as MaterialType)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              {MATERIAL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Link Materi (Wajib HTTPS)
            </label>
            <input
              type="url"
              required
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://sumber.belajar.kemdikbud.go.id/..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Deskripsi Materi
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ringkasan singkat mengenai tujuan atau isi materi..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Kelas (Opsional)
            </label>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              <option value="">Semua Kelas</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.grade_level})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Jenjang / Tingkat (Opsional)
            </label>
            <input
              type="text"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              placeholder="Contoh: Kelas 5 SD"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Gambar Thumbnail (Opsional — URL HTTPS atau pilih bawaan)
            </label>
            <input
              type="text"
              value={thumbnailUrl}
              onChange={(e) => setThumbnailUrl(e.target.value)}
              placeholder="https://... atau pilih ilustrasi di bawah"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESET_THUMBNAILS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setThumbnailUrl(preset.url)}
                  className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                    thumbnailUrl === preset.url
                      ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400 font-medium'
                      : 'border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Status Publikasi
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStatus('published')}
                className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  status === 'published'
                    ? 'border-[#16A34A] bg-emerald-50 dark:bg-emerald-950/30 text-[#16A34A] dark:text-emerald-400'
                    : 'border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-400'
                }`}
              >
                Publikasikan (Terlihat oleh Siswa & Orang Tua)
              </button>
              <button
                type="button"
                onClick={() => setStatus('draft')}
                className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  status === 'draft'
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400'
                    : 'border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-400'
                }`}
              >
                Simpan sebagai Draf
              </button>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            {saving ? 'Menyimpan...' : initialLesson ? 'Simpan Perubahan' : 'Simpan Materi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
