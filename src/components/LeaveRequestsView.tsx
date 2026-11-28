import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, FileText, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from './Toast.tsx';
import { Modal } from './Modal.tsx';
import type { AccountStatus, LeaveCategory, LeaveRequest } from '../types/index.ts';

const LEAVE_CATEGORIES: LeaveCategory[] = [
  'Sakit',
  'Izin Pribadi',
  'Dinas / Tugas Luar',
  'Keperluan Keluarga',
  'Lainnya',
];

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrator',
  teacher: 'Guru',
  parent: 'Orang Tua',
  student: 'Siswa',
};

export function LeaveRequestsView() {
  const { user, apiFetch } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'students' | 'mine'>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [category, setCategory] = useState<LeaveCategory>('Izin Pribadi');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');

  const [reviewTarget, setReviewTarget] = useState<{ item: LeaveRequest; decision: 'approved' | 'rejected' } | null>(
    null
  );
  const [reviewNote, setReviewNote] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ leaveRequests: LeaveRequest[] }>('/api/leave-requests');
      setRequests(res.leaveRequests);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat daftar pengajuan izin.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (startDate > endDate) {
      setFormError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    if (reason.trim().length < 5) {
      setFormError('Mohon tuliskan alasan izin minimal 5 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify({
          category,
          start_date: startDate,
          end_date: endDate,
          reason: reason.trim(),
        }),
      });
      showToast('Pengajuan izin berhasil dikirim.');
      setCreateOpen(false);
      setReason('');
      await loadData();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan izin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      await apiFetch(`/api/leave-requests/${reviewTarget.item.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: reviewTarget.decision,
          review_note: reviewNote.trim() || undefined,
        }),
      });
      showToast(
        reviewTarget.decision === 'approved' ? 'Pengajuan izin telah disetujui.' : 'Pengajuan izin ditolak.'
      );
      setReviewTarget(null);
      setReviewNote('');
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status izin.', 'error');
    } finally {
      setReviewing(false);
    }
  };

  const handleCancel = async (item: LeaveRequest) => {
    try {
      await apiFetch(`/api/leave-requests/${item.id}`, { method: 'DELETE' });
      showToast('Pengajuan izin dibatalkan.');
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal membatalkan izin.', 'error');
    }
  };

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (user?.role === 'teacher') {
        if (scopeFilter === 'students' && r.requester_role !== 'student' && r.requester_role !== 'parent') {
          return false;
        }
        if (scopeFilter === 'mine' && r.requester_id !== user.id) {
          return false;
        }
      }
      return true;
    });
  }, [requests, statusFilter, scopeFilter, user]);

  const canReviewItem = (item: LeaveRequest) => {
    if (!user || item.requester_id === user.id) return false;
    if (user.role === 'admin') return true;
    if (user.role === 'teacher') {
      return item.requester_role === 'student' || item.requester_role === 'parent';
    }
    return false;
  };

  const statusTextClass = (status: AccountStatus) => {
    if (status === 'approved') return 'text-[#16A34A] dark:text-emerald-400';
    if (status === 'rejected') return 'text-red-600 dark:text-red-400';
    return 'text-amber-600 dark:text-amber-400';
  };

  const statusLabel = (status: AccountStatus) => {
    if (status === 'approved') return 'Disetujui';
    if (status === 'rejected') return 'Ditolak';
    return 'Menunggu Tinjauan';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Pengajuan Izin & Alasan</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            {user?.role === 'admin'
              ? 'Tinjau dan kelola permohonan izin dari guru, orang tua, maupun siswa.'
              : user?.role === 'teacher'
                ? 'Ajukan izin mengajar dengan alasan yang jelas serta tinjau izin dari siswa atau orang tua.'
                : 'Ajukan surat izin ketidakhadiran beserta alasan untuk ditinjau guru atau administrator.'}
          </p>
        </div>

        {user?.role !== 'admin' && (
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Ajukan Izin</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start w-fit">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-900 text-[#172554] dark:text-slate-100 shadow-sm'
                  : 'text-[#475569] dark:text-slate-400'
              }`}
            >
              {st === 'all' ? 'Semua' : st === 'pending' ? 'Menunggu' : st === 'approved' ? 'Disetujui' : 'Ditolak'}
            </button>
          ))}
        </div>

        {user?.role === 'teacher' && (
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
            {([
              { id: 'all', label: 'Semua' },
              { id: 'students', label: 'Izin Siswa & Orang Tua' },
              { id: 'mine', label: 'Izin Saya' },
            ] as const).map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setScopeFilter(sc.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  scopeFilter === sc.id
                    ? 'bg-white dark:bg-slate-900 text-[#2563EB] dark:text-blue-400 shadow-sm'
                    : 'text-[#475569] dark:text-slate-400'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 px-4 text-center">
          <FileText className="w-8 h-8 mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-medium text-[#172554] dark:text-slate-100">Belum ada pengajuan izin</p>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
            {user?.role === 'admin'
              ? 'Pengajuan izin baru dari guru, orang tua, atau siswa akan muncul di sini.'
              : 'Klik Ajukan Izin jika Anda berhalangan hadir atau membutuhkan izin kegiatan.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isOwn = item.requester_id === user?.id;
            const allowReview = canReviewItem(item);
            const allowDelete = user?.role === 'admin' || (isOwn && item.status === 'pending');

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-xs text-[#475569] dark:text-slate-400">
                      {[
                        item.target_student_name
                          ? `Siswa: ${item.target_student_name}`
                          : `${item.requester_name}`,
                        item.requester_role === 'parent'
                          ? `Diajukan Orang Tua: ${item.requester_name}`
                          : item.requester_role
                            ? ROLE_LABEL[item.requester_role]
                            : null,
                        item.group_name ? `Kelompok: ${item.group_name}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <h3 className="text-sm font-bold text-[#172554] dark:text-slate-100">
                      {item.category} ·{' '}
                      <span className="font-mono tabular-nums font-semibold">
                        {item.start_date === item.end_date
                          ? item.start_date
                          : `${item.start_date} s.d. ${item.end_date}`}
                      </span>
                    </h3>
                  </div>

                  <span className={`text-xs font-semibold shrink-0 ${statusTextClass(item.status)}`}>
                    {statusLabel(item.status)}
                  </span>
                </div>

                <div className="rounded-lg bg-[#FAFAF8] dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 px-3 py-2">
                  <p className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">Alasan Izin:</p>
                  <p className="text-xs text-[#172554] dark:text-slate-200 leading-relaxed mt-0.5">{item.reason}</p>
                </div>

                {item.review_note && (
                  <p className="text-xs text-[#475569] dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    Catatan peninjau ({item.reviewer_name || 'Admin'}): {item.review_note}
                  </p>
                )}

                {(allowReview || allowDelete) && (
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
                    {allowReview && item.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ item, decision: 'approved' });
                            setReviewNote('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ item, decision: 'rejected' });
                            setReviewNote('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Tolak</span>
                        </button>
                      </>
                    )}
                    {allowDelete && (
                      <button
                        type="button"
                        onClick={() => handleCancel(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isOwn ? 'Batalkan' : 'Hapus'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Leave Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Ajukan Permohonan Izin"
        subtitle="Isi kategori izin, rentang tanggal, dan alasan yang jelas."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Kategori Izin</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as LeaveCategory)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            >
              {LEAVE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Tanggal Mulai
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Tanggal Selesai
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-[#172554] dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Alasan Lengkap
            </label>
            <textarea
              rows={3}
              required
              minLength={5}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Jelaskan alasan izin beserta rencana tindak lanjut atau tugas kelas jika ada..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              {submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Decision Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget?.decision === 'approved' ? 'Setujui Pengajuan Izin' : 'Tolak Pengajuan Izin'}
        subtitle={`Pemohon: ${reviewTarget?.item.requester_name || ''}`}
      >
        <form onSubmit={handleReviewSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
              Catatan Peninjau (Opsional)
            </label>
            <textarea
              rows={3}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Tambahkan arahan atau catatan konfirmasi..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={reviewing}
              className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                reviewTarget?.decision === 'approved' ? 'bg-[#16A34A]' : 'bg-red-600'
              }`}
            >
              {reviewing ? 'Menyimpan...' : reviewTarget?.decision === 'approved' ? 'Konfirmasi Setujui' : 'Konfirmasi Tolak'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
