import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileImage, FileSpreadsheet, FileText, Printer, Search, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from './Toast.tsx';
import { Modal } from './Modal.tsx';
import type { HandoutFileExt, LearningHandout, MentorGroup, Subject } from '../types/index.ts';

interface StudentOption {
  id: number;
  full_name: string;
  grade_level: string | null;
  parent_name?: string | null;
}

type PreviewPayload =
  | { kind: 'pdf'; blobUrl: string }
  | { kind: 'image'; blobUrl: string; printHtml: string }
  | { kind: 'html'; html: string }
  | { kind: 'unsupported_doc'; message: string };

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getExtLabel(ext: HandoutFileExt): string {
  switch (ext) {
    case 'pdf':
      return 'PDF';
    case 'docx':
    case 'doc':
      return `WORD (${ext.toUpperCase()})`;
    case 'jpg':
    case 'jpeg':
      return `GAMBAR (${ext.toUpperCase()})`;
  }
}

export function PrintableMaterialsView() {
  const { user, token, apiFetch } = useAuth();
  const { showToast } = useToast();
  const canUpload = user?.role === 'teacher' || user?.role === 'admin';

  const [loading, setLoading] = useState(true);
  const [handouts, setHandouts] = useState<LearningHandout[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [groups, setGroups] = useState<MentorGroup[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'pdf' | 'word' | 'image'>('all');

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [targetMode, setTargetMode] = useState<'all' | 'group' | 'student'>('all');
  const [groupId, setGroupId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Print preview modal state
  const [previewHandout, setPreviewHandout] = useState<LearningHandout | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewPayload | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  const revokePreviewBlob = useCallback((payload: PreviewPayload | null) => {
    if (payload && (payload.kind === 'pdf' || payload.kind === 'image')) {
      URL.revokeObjectURL(payload.blobUrl);
    }
  }, []);

  useEffect(() => {
    return () => {
      revokePreviewBlob(previewData);
    };
  }, [previewData, revokePreviewBlob]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const requests: Array<Promise<unknown>> = [
        apiFetch<{ handouts: LearningHandout[] }>('/api/handouts'),
        apiFetch<{ subjects: Subject[] }>('/api/subjects'),
      ];
      if (canUpload) {
        requests.push(apiFetch<{ groups: MentorGroup[] }>('/api/mentor-groups'));
        requests.push(apiFetch<{ students: StudentOption[] }>('/api/teacher/overview'));
      }
      const results = await Promise.all(requests);
      setHandouts((results[0] as { handouts: LearningHandout[] }).handouts || []);
      setSubjects((results[1] as { subjects: Subject[] }).subjects || []);
      if (canUpload) {
        setGroups(((results[2] as { groups: MentorGroup[] })?.groups) || []);
        setStudents(((results[3] as { students: StudentOption[] })?.students) || []);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat daftar materi cetak.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, canUpload, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    return handouts.filter((h) => {
      if (typeFilter === 'pdf' && h.file_ext !== 'pdf') return false;
      if (typeFilter === 'word' && h.file_ext !== 'doc' && h.file_ext !== 'docx') return false;
      if (typeFilter === 'image' && h.file_ext !== 'jpg' && h.file_ext !== 'jpeg') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          h.title.toLowerCase().includes(q) ||
          h.file_name.toLowerCase().includes(q) ||
          (h.subject_name || '').toLowerCase().includes(q) ||
          (h.student_name || '').toLowerCase().includes(q) ||
          (h.group_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [handouts, typeFilter, searchQuery]);

  const openUploadModal = () => {
    setUploadError(null);
    setTitle('');
    setDescription('');
    setSubjectId('');
    setTargetMode('all');
    setGroupId(groups[0] ? String(groups[0].id) : '');
    setStudentId(students[0] ? String(students[0].id) : '');
    setSelectedFile(null);
    setUploadOpen(true);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (title.trim().length < 3) {
      setUploadError('Judul dokumen minimal 3 karakter.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Pilih file Word (.doc/.docx), PDF (.pdf), atau gambar JPG (.jpg/.jpeg).');
      return;
    }

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('description', description.trim());
    if (subjectId) formData.append('subject_id', subjectId);
    if (targetMode === 'group' && groupId) formData.append('group_id', groupId);
    if (targetMode === 'student' && studentId) formData.append('student_id', studentId);
    formData.append('file', selectedFile);

    setUploading(true);
    try {
      await apiFetch('/api/handouts', {
        method: 'POST',
        body: formData,
      });
      showToast('File berhasil diunggah dan siap dicetak oleh orang tua.');
      setUploadOpen(false);
      await loadData();
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah file.');
    } finally {
      setUploading(false);
    }
  };

  const fetchAuthenticatedBlob = async (handoutId: number, download = false): Promise<Blob> => {
    const res = await fetch(`/api/handouts/${handoutId}/file${download ? '?download=1' : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let msg = 'Gagal mengambil berkas dari server.';
      try {
        const json = await res.json();
        if (json?.error) msg = json.error;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(msg);
    }
    return res.blob();
  };

  const handleDownload = async (handout: LearningHandout) => {
    try {
      const blob = await fetchAuthenticatedBlob(handout.id, true);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = handout.file_name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh file.', 'error');
    }
  };

  const handleOpenPreview = async (handout: LearningHandout) => {
    revokePreviewBlob(previewData);
    setPreviewData(null);
    setPreviewError(null);
    setPreviewHandout(handout);
    setPreviewLoading(true);

    try {
      const meta = await apiFetch<{
        kind: 'pdf' | 'image' | 'html' | 'unsupported_doc';
        html?: string;
        message?: string;
      }>(`/api/handouts/${handout.id}/print-preview`);

      if (meta.kind === 'html' && meta.html) {
        setPreviewData({ kind: 'html', html: meta.html });
      } else if (meta.kind === 'unsupported_doc') {
        setPreviewData({
          kind: 'unsupported_doc',
          message: meta.message || 'File .doc lama perlu diunduh terlebih dahulu untuk dicetak.',
        });
      } else if (meta.kind === 'pdf') {
        const blob = await fetchAuthenticatedBlob(handout.id, false);
        const blobUrl = URL.createObjectURL(blob);
        setPreviewData({ kind: 'pdf', blobUrl });
      } else if (meta.kind === 'image') {
        const blob = await fetchAuthenticatedBlob(handout.id, false);
        const blobUrl = URL.createObjectURL(blob);
        const safeTitle = handout.title.replace(/[<>&"]/g, '');
        const printHtml = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { margin: 12mm; }
    body { margin: 0; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #fff; text-align: center; }
    h2 { font-size: 16px; color: #172554; margin: 0 0 12px 0; text-align: left; }
    img { max-width: 100%; max-height: 92vh; height: auto; display: block; margin: 0 auto; }
  </style>
</head>
<body>
  <h2>${safeTitle}</h2>
  <img src="${blobUrl}" alt="${safeTitle}" />
</body>
</html>`;
        setPreviewData({ kind: 'image', blobUrl, printHtml });
      }
    } catch (err: unknown) {
      setPreviewError(err instanceof Error ? err.message : 'Gagal membuka pratinjau dokumen.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePreview = () => {
    revokePreviewBlob(previewData);
    setPreviewData(null);
    setPreviewHandout(null);
    setPreviewError(null);
  };

  const handlePrintNow = () => {
    try {
      const frame = printFrameRef.current;
      if (!frame || !frame.contentWindow) {
        showToast('Pratinjau belum siap dicetak.', 'error');
        return;
      }
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      showToast('Browser memblokir dialog cetak otomatis. Silakan klik tombol Unduh lalu cetak file.', 'error');
    }
  };

  const handleDelete = async (handout: LearningHandout) => {
    try {
      await apiFetch(`/api/handouts/${handout.id}`, { method: 'DELETE' });
      showToast(`File "${handout.title}" dihapus.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus file.', 'error');
    }
  };

  const renderFileIcon = (ext: HandoutFileExt) => {
    if (ext === 'jpg' || ext === 'jpeg') {
      return <FileImage className="w-5 h-5 text-[#2563EB] dark:text-blue-400" />;
    }
    if (ext === 'docx' || ext === 'doc') {
      return <FileSpreadsheet className="w-5 h-5 text-[#2563EB] dark:text-blue-400" />;
    }
    return <FileText className="w-5 h-5 text-[#2563EB] dark:text-blue-400" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">
            File & Lembar Kerja Siap Cetak
          </h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            {canUpload
              ? 'Unggah file Word (.doc/.docx), PDF (.pdf), atau gambar JPG (.jpg) agar orang tua dapat melihat dan mencetaknya langsung dari aplikasi.'
              : 'Lihat, cetak langsung, atau unduh lembar kerja dan panduan pendampingan dari guru (Word, PDF, JPG).'}
          </p>
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={openUploadModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Upload className="w-4 h-4" />
            <span>Upload Word / PDF / JPG</span>
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul lembar kerja, nama file, mata pelajaran, atau nama anak..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-[#172554] dark:text-slate-100"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | 'pdf' | 'word' | 'image')}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
        >
          <option value="all">Semua Format</option>
          <option value="pdf">PDF (.pdf)</option>
          <option value="word">Word (.doc / .docx)</option>
          <option value="image">Gambar JPG (.jpg / .jpeg)</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 px-4 text-center">
          <Printer className="w-8 h-8 mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-medium text-[#172554] dark:text-slate-100">
            Belum ada file lembar cetak yang tersedia
          </p>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
            {canUpload
              ? 'Klik Upload Word / PDF / JPG untuk membagikan lembar aktivitas yang bisa langsung dicetak orang tua.'
              : 'Lembar kerja Word, PDF, atau gambar dari guru pendamping akan tampil di sini.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const canDeleteItem =
              user?.role === 'admin' || (user?.role === 'teacher' && item.uploaded_by === user.id);
            const targetText = item.student_name
              ? `Khusus Ananda ${item.student_name}`
              : item.group_name
                ? `Kelompok: ${item.group_name}`
                : 'Semua Keluarga';

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] dark:bg-slate-800 flex items-center justify-center shrink-0">
                      {renderFileIcon(item.file_ext)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 tabular-nums">
                        {getExtLabel(item.file_ext)} · {formatFileSize(item.file_size)}
                      </p>
                      <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100 mt-0.5 leading-snug">
                        {item.title}
                      </h3>
                    </div>
                  </div>

                  {item.description && (
                    <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed line-clamp-3">
                      {item.description}
                    </p>
                  )}

                  <div className="text-[11px] text-[#475569] dark:text-slate-400 space-y-0.5">
                    <p className="truncate">
                      {[item.subject_name || 'Umum', targetText].join(' · ')}
                    </p>
                    <p className="truncate">
                      File: {item.file_name}
                      {item.uploader_name ? ` · Oleh ${item.uploader_name}` : ''}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                      style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak / Pratinjau</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh</span>
                    </button>
                  </div>

                  {canDeleteItem && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                      title="Hapus file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload File Materi Cetak"
        subtitle="Mendukung Word (.doc, .docx), PDF (.pdf), dan gambar JPG (.jpg, .jpeg) maksimal 10 MB."
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          {uploadError && (
            <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {uploadError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Judul Lembar Kerja / Dokumen
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Kartu Gambar Rutinitas Sore di Rumah"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Pilih File (Word, PDF, atau JPG)
            </label>
            <input
              type="file"
              required
              accept=".pdf,.doc,.docx,.jpg,.jpeg,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#172554] dark:text-slate-100 file:mr-3 file:rounded-md file:border-0 file:bg-[#EFF6FF] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#2563EB]"
            />
            {selectedFile && (
              <p className="text-[11px] text-[#475569] dark:text-slate-400 mt-1 tabular-nums">
                Terpilih: {selectedFile.name} ({formatFileSize(selectedFile.size)})
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Mata Pelajaran (Opsional)
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">Umum / Lintas Mapel</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Tujuan Pengiriman
              </label>
              <select
                value={targetMode}
                onChange={(e) => setTargetMode(e.target.value as 'all' | 'group' | 'student')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="all">Semua Keluarga</option>
                <option value="group">Kelompok Pendampingan Tertentu</option>
                <option value="student">Anak / Orang Tua Tertentu</option>
              </select>
            </div>
          </div>

          {targetMode === 'group' && (
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pilih Kelompok Pendampingan
              </label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">-- Pilih Kelompok --</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {targetMode === 'student' && (
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pilih Anak & Orang Tua
              </label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">-- Pilih Anak --</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name}
                    {st.parent_name ? ` — Ortu: ${st.parent_name}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Petunjuk Penggunaan / Cetak (Opsional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Cetak di kertas A4 lalu tempel di ruang belajar anak sebelum tidur."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              {uploading ? 'Mengunggah...' : 'Simpan & Bagikan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Print Preview Modal */}
      <Modal
        open={Boolean(previewHandout)}
        onClose={closePreview}
        title={previewHandout?.title || 'Pratinjau Cetak'}
        subtitle={
          previewHandout
            ? `${previewHandout.file_name} · ${formatFileSize(previewHandout.file_size)}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          {previewLoading && (
            <div className="h-[50vh] flex items-center justify-center text-xs text-[#475569] dark:text-slate-400">
              Mempersiapkan pratinjau dokumen siap cetak...
            </div>
          )}

          {previewError && (
            <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-red-700 dark:text-red-300">
              {previewError}
            </div>
          )}

          {!previewLoading && previewData?.kind === 'pdf' && (
            <iframe
              ref={printFrameRef}
              src={previewData.blobUrl}
              title={previewHandout?.title || 'Pratinjau PDF'}
              className="w-full h-[62vh] rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
            />
          )}

          {!previewLoading && previewData?.kind === 'image' && (
            <iframe
              ref={printFrameRef}
              sandbox="allow-same-origin allow-modals"
              srcDoc={previewData.printHtml}
              title={previewHandout?.title || 'Pratinjau Gambar'}
              className="w-full h-[62vh] rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
            />
          )}

          {!previewLoading && previewData?.kind === 'html' && (
            <iframe
              ref={printFrameRef}
              sandbox="allow-same-origin allow-modals"
              srcDoc={previewData.html}
              title={previewHandout?.title || 'Pratinjau Word'}
              className="w-full h-[62vh] rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
            />
          )}

          {!previewLoading && previewData?.kind === 'unsupported_doc' && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-5 space-y-3 text-xs text-amber-900 dark:text-amber-200">
              <p className="leading-relaxed">{previewData.message}</p>
              {previewHandout && (
                <button
                  type="button"
                  onClick={() => handleDownload(previewHandout)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh File ({previewHandout.file_name})</span>
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] text-[#475569] dark:text-slate-400">
              Klik Cetak Sekarang untuk membuka dialog printer perangkat Anda.
            </p>
            <div className="flex items-center gap-2">
              {previewHandout && (
                <button
                  type="button"
                  onClick={() => handleDownload(previewHandout)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-[#172554] dark:text-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Asli</span>
                </button>
              )}
              {previewData && previewData.kind !== 'unsupported_doc' && (
                <button
                  type="button"
                  onClick={handlePrintNow}
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Sekarang</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
