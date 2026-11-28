import { useState } from 'react';
import { BookOpen, CheckCircle2, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import type { Lesson } from '../types/index.ts';

interface LessonCardProps {
  lesson: Lesson;
  onOpenLesson?: (lesson: Lesson) => void;
  onMarkComplete?: (lesson: Lesson) => void;
  onEdit?: (lesson: Lesson) => void;
  onDelete?: (lesson: Lesson) => void;
  canManage?: boolean;
  canComplete?: boolean;
}

function getSafeExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function LessonCard({
  lesson,
  onOpenLesson,
  onMarkComplete,
  onEdit,
  onDelete,
  canManage = false,
  canComplete = false,
}: LessonCardProps) {
  const [imgError, setImgError] = useState(false);
  const safeHref = getSafeExternalUrl(lesson.external_url);
  const isCompleted = lesson.my_progress_status === 'completed';

  return (
    <article className="group flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden transition-colors hover:border-slate-300 dark:hover:border-slate-700">
      <div className="relative aspect-[4/3] w-full bg-[#EFF6FF] dark:bg-slate-800 overflow-hidden">
        {lesson.thumbnail_url && !imgError ? (
          <img
            src={lesson.thumbnail_url}
            alt={lesson.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#EFF6FF] to-slate-100 dark:from-slate-800 dark:to-slate-900">
            <BookOpen className="w-8 h-8 text-[#2563EB] dark:text-blue-400 mb-2" />
            <span className="text-xs font-medium text-[#475569] dark:text-slate-300 line-clamp-1">
              {lesson.subject_name || 'Materi Pembelajaran'}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {/* Zero-pill unboxed metadata with typographic separators */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#475569] dark:text-slate-400 mb-1.5">
          <span className="font-medium text-[#2563EB] dark:text-blue-400">{lesson.subject_name || 'Umum'}</span>
          <span aria-hidden="true">·</span>
          <span>{lesson.material_type}</span>
          {lesson.grade_level && (
            <>
              <span aria-hidden="true">·</span>
              <span>{lesson.grade_level}</span>
            </>
          )}
          {lesson.status === 'draft' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 dark:text-amber-400 font-medium">Draf</span>
            </>
          )}
        </div>

        <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100 leading-snug line-clamp-2">
          {lesson.title}
        </h3>

        <p className="mt-1.5 text-sm text-[#475569] dark:text-slate-400 line-clamp-2 flex-1">
          {lesson.description || 'Klik Buka Materi untuk mengakses sumber belajar eksternal secara aman.'}
        </p>

        {isCompleted && (
          <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#16A34A] dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Materi telah diselesaikan</span>
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
          {safeHref ? (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onOpenLesson?.(lesson)}
              className="inline-flex flex-1 min-w-[130px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              <span>Buka Materi</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          ) : (
            <span className="inline-flex flex-1 items-center justify-center rounded-lg px-3 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30">
              Tautan tidak valid
            </span>
          )}

          {canComplete && !isCompleted && onMarkComplete && (
            <button
              type="button"
              onClick={() => onMarkComplete(lesson)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>Tandai Selesai</span>
            </button>
          )}

          {canManage && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(lesson)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              aria-label={`Edit ${lesson.title}`}
              title="Edit materi"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}

          {canManage && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(lesson)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              aria-label={`Hapus ${lesson.title}`}
              title="Hapus materi"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
