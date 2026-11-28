import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Clock,
  Download,
  ImagePlus,
  MapPin,
  Maximize2,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from './Toast.tsx';
import { Modal } from './Modal.tsx';
import type {
  LearningClass,
  MentorGroup,
  ScheduleDay,
  ScheduleImage,
  StudentSchedule,
  Subject,
} from '../types/index.ts';

const DAYS_OF_WEEK: ScheduleDay[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

interface StudentOption {
  id: number;
  full_name: string;
  email: string;
  grade_level: string | null;
  parent_name?: string | null;
  group_name?: string | null;
}

export function ScheduleManagerView() {
  const { user, token, apiFetch } = useAuth();
  const { showToast } = useToast();

  const canManage = user?.role === 'teacher' || user?.role === 'admin';

  const [loading, setLoading] = useState(true);
  const [schedules, setSchedules] = useState<StudentSchedule[]>([]);
  const [scheduleImages, setScheduleImages] = useState<ScheduleImage[]>([]);
  const [imageBlobUrls, setImageBlobUrls] = useState<Record<number, string>>({});
  const blobUrlsRef = useRef<Record<number, string>>({});

  const [classes, setClasses] = useState<LearningClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [groups, setGroups] = useState<MentorGroup[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);

  const [selectedDay, setSelectedDay] = useState<'all' | ScheduleDay>('all');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');

  // Structured schedule modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudentSchedule | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState<ScheduleDay>('Senin');
  const [startTime, setStartTime] = useState('07:30');
  const [endTime, setEndTime] = useState('09:00');
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [roomOrLink, setRoomOrLink] = useState('');
  const [notes, setNotes] = useState('');

  // Schedule image upload modal state
  const [imgModalOpen, setImgModalOpen] = useState(false);
  const [imgUploading, setImgUploading] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [imgTitle, setImgTitle] = useState('');
  const [imgPeriodLabel, setImgPeriodLabel] = useState('Senin s.d. Jumat');
  const [imgDescription, setImgDescription] = useState('');
  const [imgTargetMode, setImgTargetMode] = useState<'all' | 'group' | 'class' | 'student'>('all');
  const [imgGroupId, setImgGroupId] = useState('');
  const [imgClassId, setImgClassId] = useState('');
  const [imgStudentId, setImgStudentId] = useState('');
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgLocalPreview, setImgLocalPreview] = useState<string | null>(null);

  // Zoom & print modal for schedule images
  const [zoomImage, setZoomImage] = useState<ScheduleImage | null>(null);
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    return () => {
      for (const url of Object.values(blobUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
      blobUrlsRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!imgFile) {
      setImgLocalPreview(null);
      return;
    }
    const localUrl = URL.createObjectURL(imgFile);
    setImgLocalPreview(localUrl);
    return () => URL.revokeObjectURL(localUrl);
  }, [imgFile]);

  const loadScheduleImageBlobs = useCallback(
    async (items: ScheduleImage[]) => {
      if (!token) return;
      const nextMap: Record<number, string> = {};
      await Promise.all(
        items.map(async (item) => {
          try {
            const res = await fetch(`/api/schedule-images/${item.id}/file`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
              const blob = await res.blob();
              nextMap[item.id] = URL.createObjectURL(blob);
            }
          } catch {
            // skip individual broken image load
          }
        })
      );
      for (const oldUrl of Object.values(blobUrlsRef.current)) {
        URL.revokeObjectURL(oldUrl);
      }
      blobUrlsRef.current = nextMap;
      setImageBlobUrls(nextMap);
    },
    [token]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const requests: Array<Promise<unknown>> = [
        apiFetch<{ schedules: StudentSchedule[] }>('/api/schedules'),
        apiFetch<{ scheduleImages: ScheduleImage[] }>('/api/schedule-images'),
        apiFetch<{ subjects: Subject[] }>('/api/subjects'),
        apiFetch<{ classes: LearningClass[] }>('/api/classes'),
      ];
      if (canManage) {
        requests.push(apiFetch<{ groups: MentorGroup[] }>('/api/mentor-groups'));
        requests.push(apiFetch<{ students: StudentOption[] }>('/api/teacher/overview'));
      }
      const results = await Promise.all(requests);
      const schedRes = results[0] as { schedules: StudentSchedule[] };
      const imgRes = results[1] as { scheduleImages: ScheduleImage[] };
      const subRes = results[2] as { subjects: Subject[] };
      const clsRes = results[3] as { classes: LearningClass[] };
      setSchedules(schedRes.schedules || []);
      const imgs = imgRes.scheduleImages || [];
      setScheduleImages(imgs);
      setSubjects(subRes.subjects || []);
      setClasses(clsRes.classes || []);
      if (canManage) {
        setGroups(((results[4] as { groups: MentorGroup[] })?.groups) || []);
        setStudents(((results[5] as { students: StudentOption[] })?.students) || []);
      }
      void loadScheduleImageBlobs(imgs);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat jadwal siswa.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, canManage, loadScheduleImageBlobs, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditing(null);
    setFormError(null);
    setTitle('');
    setDayOfWeek('Senin');
    setStartTime('07:30');
    setEndTime('09:00');
    setClassId('');
    setStudentId('');
    setSubjectId('');
    setRoomOrLink('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (item: StudentSchedule) => {
    setEditing(item);
    setFormError(null);
    setTitle(item.title);
    setDayOfWeek(item.day_of_week);
    setStartTime(item.start_time);
    setEndTime(item.end_time);
    setClassId(item.class_id ? String(item.class_id) : '');
    setStudentId(item.student_id ? String(item.student_id) : '');
    setSubjectId(item.subject_id ? String(item.subject_id) : '');
    setRoomOrLink(item.room_or_link || '');
    setNotes(item.notes || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 2) {
      setFormError('Judul jadwal minimal 2 karakter.');
      return;
    }
    if (startTime >= endTime) {
      setFormError('Jam selesai harus lebih besar dari jam mulai.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        day_of_week: dayOfWeek,
        start_time: startTime,
        end_time: endTime,
        class_id: classId ? Number(classId) : null,
        student_id: studentId ? Number(studentId) : null,
        subject_id: subjectId ? Number(subjectId) : null,
        room_or_link: roomOrLink.trim() || null,
        notes: notes.trim(),
      };
      if (editing) {
        await apiFetch(`/api/schedules/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Jadwal belajar diperbarui.');
      } else {
        await apiFetch('/api/schedules', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Jadwal siswa berhasil ditambahkan.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: StudentSchedule) => {
    try {
      await apiFetch(`/api/schedules/${item.id}`, { method: 'DELETE' });
      showToast(`Jadwal "${item.title}" dihapus.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus jadwal.', 'error');
    }
  };

  const openUploadImageModal = () => {
    setImgError(null);
    setImgTitle('');
    setImgPeriodLabel('Senin s.d. Jumat');
    setImgDescription('');
    setImgTargetMode('all');
    setImgGroupId(groups[0] ? String(groups[0].id) : '');
    setImgClassId(classes[0] ? String(classes[0].id) : '');
    setImgStudentId(students[0] ? String(students[0].id) : '');
    setImgFile(null);
    setImgModalOpen(true);
  };

  const handleUploadImageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImgError(null);
    if (imgTitle.trim().length < 3) {
      setImgError('Judul gambar jadwal minimal 3 karakter.');
      return;
    }
    if (!imgFile) {
      setImgError('Pilih gambar jadwal (JPG, PNG, atau WEBP).');
      return;
    }
    const fd = new FormData();
    fd.append('title', imgTitle.trim());
    fd.append('period_label', imgPeriodLabel.trim());
    fd.append('description', imgDescription.trim());
    if (imgTargetMode === 'group' && imgGroupId) fd.append('group_id', imgGroupId);
    if (imgTargetMode === 'class' && imgClassId) fd.append('class_id', imgClassId);
    if (imgTargetMode === 'student' && imgStudentId) fd.append('student_id', imgStudentId);
    fd.append('file', imgFile);

    setImgUploading(true);
    try {
      await apiFetch('/api/schedule-images', {
        method: 'POST',
        body: fd,
      });
      showToast('Gambar jadwal kelas khusus berhasil diunggah.');
      setImgModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      setImgError(err instanceof Error ? err.message : 'Gagal mengunggah gambar jadwal.');
    } finally {
      setImgUploading(false);
    }
  };

  const handleDownloadImage = async (img: ScheduleImage) => {
    try {
      const res = await fetch(`/api/schedule-images/${img.id}/file?download=1`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Gagal mengunduh gambar jadwal.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = img.file_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh gambar.', 'error');
    }
  };

  const handleDeleteImage = async (img: ScheduleImage) => {
    try {
      await apiFetch(`/api/schedule-images/${img.id}`, { method: 'DELETE' });
      showToast(`Gambar jadwal "${img.title}" dihapus.`);
      if (zoomImage?.id === img.id) setZoomImage(null);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus gambar jadwal.', 'error');
    }
  };

  const handlePrintZoomedImage = () => {
    try {
      const frame = printFrameRef.current;
      if (!frame || !frame.contentWindow) {
        showToast('Gambar belum siap dicetak.', 'error');
        return;
      }
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      showToast('Gunakan tombol Unduh jika browser memblokir cetak otomatis.', 'error');
    }
  };

  const filteredSchedules = useMemo(() => {
    return schedules.filter((s) => {
      if (selectedDay !== 'all' && s.day_of_week !== selectedDay) return false;
      if (selectedClassFilter !== 'all' && String(s.class_id || '') !== selectedClassFilter) return false;
      return true;
    });
  }, [schedules, selectedDay, selectedClassFilter]);

  const groupedByDay = useMemo(() => {
    const map = new Map<ScheduleDay, StudentSchedule[]>();
    for (const d of DAYS_OF_WEEK) {
      const items = filteredSchedules.filter((s) => s.day_of_week === d);
      if (items.length > 0) map.set(d, items);
    }
    return map;
  }, [filteredSchedules]);

  const zoomPrintHtml = useMemo(() => {
    if (!zoomImage || !imageBlobUrls[zoomImage.id]) return '';
    const safeTitle = zoomImage.title.replace(/[<>&"]/g, '');
    const safePeriod = (zoomImage.period_label || '').replace(/[<>&"]/g, '');
    return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { margin: 12mm; }
    body { margin: 0; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #fff; text-align: center; }
    h2 { font-size: 16px; color: #172554; margin: 0 0 4px 0; text-align: left; }
    p { font-size: 12px; color: #475569; margin: 0 0 12px 0; text-align: left; }
    img { max-width: 100%; max-height: 90vh; height: auto; display: block; margin: 0 auto; }
  </style>
</head>
<body>
  <h2>${safeTitle}</h2>
  ${safePeriod ? `<p>${safePeriod}</p>` : ''}
  <img src="${imageBlobUrls[zoomImage.id]}" alt="${safeTitle}" />
</body>
</html>`;
  }, [zoomImage, imageBlobUrls]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">
            {canManage
              ? 'Jadwal Belajar & Kelas Khusus'
              : user?.role === 'parent'
                ? 'Jadwal Belajar Anak'
                : 'Jadwal Belajar Saya'}
          </h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            {canManage
              ? 'Unggah gambar jadwal harian/mingguan (Senin s.d. kedepan) untuk kelas khusus atau atur sesi per hari.'
              : 'Lihat gambar jadwal kelas khusus dan jadwal sesi belajar mingguan dari guru pendamping.'}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openUploadImageModal}
              className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              <ImagePlus className="w-4 h-4" />
              <span>Upload Gambar Jadwal</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Sesi Harian</span>
            </button>
          </div>
        )}
      </div>

      {/* Section: Gambar Jadwal Kelas Khusus */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100">
              Gambar Jadwal Kelas Khusus (Senin – Kedepan)
            </h3>
            <p className="text-xs text-[#475569] dark:text-slate-400">
              Poster atau foto jadwal kegiatan mingguan kelas khusus yang siap dilihat dan dicetak.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
            <div className="h-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          </div>
        ) : scheduleImages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 py-8 px-4 text-center">
            <ImagePlus className="w-7 h-7 mx-auto text-slate-400 mb-2" />
            <p className="text-xs font-medium text-[#172554] dark:text-slate-100">
              Belum ada gambar jadwal yang diunggah
            </p>
            <p className="text-[11px] text-[#475569] dark:text-slate-400 mt-1">
              {canManage
                ? 'Klik Upload Gambar Jadwal untuk mengunggah foto jadwal Senin s.d. akhir pekan untuk manajemen kelas khusus.'
                : 'Gambar jadwal kelas khusus dari guru akan muncul di sini.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scheduleImages.map((img) => {
              const canDeleteImg =
                user?.role === 'admin' || (user?.role === 'teacher' && img.uploaded_by === user.id);
              const targetLabel = img.student_name
                ? `Anak: ${img.student_name}`
                : img.group_name
                  ? `Kelompok: ${img.group_name}`
                  : img.class_name
                    ? `Kelas: ${img.class_name}`
                    : 'Semua Kelas';
              const blobUrl = imageBlobUrls[img.id];

              return (
                <div
                  key={img.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative bg-slate-50 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 h-56 flex items-center justify-center overflow-hidden">
                      {blobUrl ? (
                        <img
                          src={blobUrl}
                          alt={img.title}
                          onClick={() => setZoomImage(img)}
                          className="w-full h-full object-contain cursor-pointer"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">Memuat gambar jadwal...</span>
                      )}
                    </div>

                    <div className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-[#172554] dark:text-slate-100">{img.title}</h4>
                        {img.period_label && (
                          <span className="text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 shrink-0">
                            {img.period_label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#475569] dark:text-slate-400">
                        {[targetLabel, img.uploader_name ? `Oleh: ${img.uploader_name}` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {img.description && (
                        <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed pt-0.5">
                          {img.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setZoomImage(img)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                        style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Lihat / Cetak</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadImage(img)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh</span>
                      </button>
                    </div>

                    {canDeleteImg && (
                      <button
                        type="button"
                        onClick={() => handleDeleteImage(img)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        title="Hapus gambar jadwal"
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
      </section>

      {/* Section: Jadwal Sesi Terstruktur */}
      <section className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100">Jadwal Sesi Harian Terstruktur</h3>

        {/* Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
            <button
              type="button"
              onClick={() => setSelectedDay('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                selectedDay === 'all'
                  ? 'bg-white dark:bg-slate-900 text-[#172554] dark:text-slate-100 shadow-sm'
                  : 'text-[#475569] dark:text-slate-400'
              }`}
            >
              Semua Hari
            </button>
            {DAYS_OF_WEEK.slice(0, 6).map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedDay === day
                    ? 'bg-white dark:bg-slate-900 text-[#172554] dark:text-slate-100 shadow-sm'
                    : 'text-[#475569] dark:text-slate-400'
                }`}
              >
                {day}
              </button>
            ))}
          </div>

          {canManage && classes.length > 0 && (
            <select
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
            >
              <option value="all">Semua Kelas</option>
              {classes.map((cls) => (
                <option key={cls.id} value={String(cls.id)}>
                  {cls.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {loading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2].map((i) => (
              <div key={i} className="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
            ))}
          </div>
        ) : groupedByDay.size === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-10 px-4 text-center">
            <CalendarClock className="w-8 h-8 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-medium text-[#172554] dark:text-slate-100">Belum ada sesi harian tercatat</p>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
              {canManage
                ? 'Anda bisa menambahkan sesi harian di sini atau cukup mengunggah gambar jadwal kelas khusus di atas.'
                : 'Sesi jadwal harian dari guru akan tampil di sini.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {Array.from(groupedByDay.entries()).map(([day, items]) => (
              <section key={day} className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <h4 className="text-sm font-bold text-[#172554] dark:text-slate-100">{day}</h4>
                  <span className="text-xs text-[#475569] dark:text-slate-400 tabular-nums">{items.length} sesi</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {items.map((item) => {
                    const canEditItem = user?.role === 'admin' || (user?.role === 'teacher' && item.created_by === user.id);
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h5 className="text-sm font-semibold text-[#172554] dark:text-slate-100">{item.title}</h5>
                            <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#2563EB] dark:text-blue-400 shrink-0">
                              <Clock className="w-3.5 h-3.5" />
                              <span>
                                {item.start_time}–{item.end_time}
                              </span>
                            </span>
                          </div>

                          <p className="text-xs text-[#475569] dark:text-slate-400">
                            {[
                              item.subject_name || 'Umum',
                              item.class_name ||
                                (item.student_name
                                  ? `Anak: ${item.student_name}${item.parent_name ? ` (Ortu: ${item.parent_name})` : ''}`
                                  : 'Semua Kelas'),
                              item.creator_name ? `Pendamping: ${item.creator_name}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>

                          {item.room_or_link && (
                            <p className="inline-flex items-center gap-1.5 text-xs text-[#172554] dark:text-slate-300 pt-0.5">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{item.room_or_link}</span>
                            </p>
                          )}

                          {item.notes && (
                            <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed pt-1">{item.notes}</p>
                          )}
                        </div>

                        {canEditItem && (
                          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2.5 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      {/* Modal: Upload Gambar Jadwal */}
      <Modal
        open={imgModalOpen}
        onClose={() => setImgModalOpen(false)}
        title="Upload Gambar Jadwal Kelas Khusus"
        subtitle="Unggah foto/poster jadwal (Senin s.d. kedepan) berformat JPG, PNG, atau WEBP maksimal 10 MB."
      >
        <form onSubmit={handleUploadImageSubmit} className="space-y-4">
          {imgError && (
            <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {imgError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Judul Jadwal
            </label>
            <input
              type="text"
              required
              value={imgTitle}
              onChange={(e) => setImgTitle(e.target.value)}
              placeholder="Contoh: Jadwal Terapi & Kelas Khusus Minggu Ini"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Rentang Hari / Periode
              </label>
              <input
                type="text"
                value={imgPeriodLabel}
                onChange={(e) => setImgPeriodLabel(e.target.value)}
                placeholder="Contoh: Senin s.d. Jumat"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Sasaran Jadwal
              </label>
              <select
                value={imgTargetMode}
                onChange={(e) => setImgTargetMode(e.target.value as 'all' | 'group' | 'class' | 'student')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="all">Semua Kelas / Umum</option>
                <option value="group">Kelompok Pendampingan Tertentu</option>
                <option value="class">Kelas Khusus Tertentu</option>
                <option value="student">Anak / Orang Tua Tertentu</option>
              </select>
            </div>
          </div>

          {imgTargetMode === 'group' && (
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pilih Kelompok Pendampingan
              </label>
              <select
                value={imgGroupId}
                onChange={(e) => setImgGroupId(e.target.value)}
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

          {imgTargetMode === 'class' && (
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pilih Kelas
              </label>
              <select
                value={imgClassId}
                onChange={(e) => setImgClassId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">-- Pilih Kelas --</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {imgTargetMode === 'student' && (
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pilih Anak & Orang Tua
              </label>
              <select
                value={imgStudentId}
                onChange={(e) => setImgStudentId(e.target.value)}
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
              Pilih Gambar Jadwal (JPG, PNG, WEBP)
            </label>
            <input
              type="file"
              required
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(e) => setImgFile(e.target.files?.[0] || null)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#172554] dark:text-slate-100 file:mr-3 file:rounded-md file:border-0 file:bg-[#EFF6FF] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#2563EB]"
            />
            {imgLocalPreview && (
              <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-950 max-h-48 flex items-center justify-center">
                <img src={imgLocalPreview} alt="Pratinjau jadwal" className="max-h-48 object-contain" />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Keterangan Tambahan (Opsional)
            </label>
            <textarea
              rows={2}
              value={imgDescription}
              onChange={(e) => setImgDescription(e.target.value)}
              placeholder="Contoh: Harap bawa baju ganti dan kartu komunikasi visual untuk sesi hari Rabu."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImgModalOpen(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={imgUploading}
              className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              {imgUploading ? 'Mengunggah...' : 'Simpan Gambar Jadwal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Zoom & Cetak Gambar Jadwal */}
      <Modal
        open={Boolean(zoomImage)}
        onClose={() => setZoomImage(null)}
        title={zoomImage?.title || 'Gambar Jadwal'}
        subtitle={zoomImage?.period_label || undefined}
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          {zoomPrintHtml ? (
            <iframe
              ref={printFrameRef}
              sandbox="allow-same-origin allow-modals"
              srcDoc={zoomPrintHtml}
              title={zoomImage?.title || 'Pratinjau Jadwal'}
              className="w-full h-[64vh] rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
            />
          ) : (
            <div className="h-[45vh] flex items-center justify-center text-xs text-[#475569] dark:text-slate-400">
              Memuat gambar jadwal...
            </div>
          )}

          {zoomImage?.description && (
            <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">{zoomImage.description}</p>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {zoomImage && (
              <button
                type="button"
                onClick={() => handleDownloadImage(zoomImage)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-[#172554] dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Gambar</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintZoomedImage}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Jadwal</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Tambah / Edit Sesi Terstruktur */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Jadwal Siswa' : 'Tambah Jadwal Belajar Siswa'}
        subtitle="Tentukan hari, jam belajar, serta sasaran kelas atau siswa tertentu."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Nama Sesi / Mata Pelajaran
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Matematika — Latihan Pecahan"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Hari</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value as ScheduleDay)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Jam Mulai</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Jam Selesai</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>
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
                <option value="">Umum</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Target Kelas (Opsional)
              </label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">Semua Kelas</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Anak / Siswa Khusus (Opsional)
              </label>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">Berlaku untuk seluruh kelas</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name}
                    {st.parent_name ? ` — Ortu: ${st.parent_name}` : ''}
                    {st.grade_level ? ` (${st.grade_level})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Ruang / Lokasi Belajar
              </label>
              <input
                type="text"
                value={roomOrLink}
                onChange={(e) => setRoomOrLink(e.target.value)}
                placeholder="Contoh: Ruang 5A / Daring"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Catatan Perlengkapan / Materi
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Bawa buku tugas dan kerjakan halaman 14."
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
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
