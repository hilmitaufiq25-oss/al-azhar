import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import type { UserRole } from '../types/index.ts';

export function TeacherTogaSilhouette({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Siluet Guru Bertoga"
    >
      {/* Topi Toga (Mortarboard) */}
      <path d="M32 8L55 16.5L32 25L9 16.5L32 8Z" fill="currentColor" />
      <path d="M19 21.5V27C19 29.8 45 29.8 45 27V21.5L32 26.2L19 21.5Z" fill="currentColor" opacity="0.9" />
      {/* Tali Rumbai Topi Toga */}
      <path d="M51 18V29" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="51" cy="30.5" r="2.2" fill="currentColor" />
      {/* Siluet Kepala */}
      <circle cx="32" cy="34.5" r="8.8" fill="currentColor" />
      {/* Siluet Jubah / Toga Akademik */}
      <path
        d="M11 60C11.8 49.2 19.8 44 32 44C44.2 44 52.2 49.2 53 60H11Z"
        fill="currentColor"
      />
      {/* Kerah / Selempang V Toga */}
      <path
        d="M24.5 44.8L32 56.5L39.5 44.8"
        stroke="white"
        strokeOpacity="0.45"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<AvatarSize, { box: string; text: string; svg: string }> = {
  xs: { box: 'w-7 h-7', text: 'text-[10px]', svg: 'w-5 h-5' },
  sm: { box: 'w-8 h-8', text: 'text-xs', svg: 'w-6 h-6' },
  md: { box: 'w-10 h-10', text: 'text-sm', svg: 'w-7 h-7' },
  lg: { box: 'w-14 h-14', text: 'text-lg', svg: 'w-10 h-10' },
  xl: { box: 'w-20 h-20', text: 'text-xl', svg: 'w-14 h-14' },
};

interface UserAvatarProps {
  avatarUrl?: string | null;
  name: string;
  role?: UserRole;
  size?: AvatarSize;
  rounded?: 'full' | 'xl';
  className?: string;
}

export function UserAvatar({
  avatarUrl,
  name,
  role,
  size = 'sm',
  rounded = 'full',
  className = '',
}: UserAvatarProps) {
  const { token } = useAuth();
  const [blobSrc, setBlobSrc] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const isPrivateApiAvatar = Boolean(avatarUrl && avatarUrl.startsWith('/api/users/'));

  useEffect(() => {
    setImgFailed(false);
    if (!avatarUrl || !isPrivateApiAvatar) {
      setBlobSrc(null);
      return;
    }
    if (!token) {
      setBlobSrc(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    fetch(avatarUrl, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Avatar fetch failed');
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setBlobSrc(null);
          setImgFailed(true);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [avatarUrl, isPrivateApiAvatar, token]);

  const dims = SIZE_CLASSES[size];
  const radiusClass = rounded === 'xl' ? 'rounded-2xl' : 'rounded-full';
  const resolvedSrc = !imgFailed ? (isPrivateApiAvatar ? blobSrc : avatarUrl || null) : null;

  if (resolvedSrc) {
    return (
      <img
        src={resolvedSrc}
        alt={`Foto ${name}`}
        onError={() => setImgFailed(true)}
        className={`${dims.box} ${radiusClass} object-cover border border-slate-200 dark:border-slate-700 shrink-0 ${className}`}
      />
    );
  }

  if (role === 'teacher') {
    return (
      <div
        className={`${dims.box} ${radiusClass} bg-[#EFF6FF] dark:bg-slate-800 border border-blue-200/80 dark:border-slate-700 text-[#172554] dark:text-blue-300 flex items-center justify-center shrink-0 overflow-hidden ${className}`}
        title={`${name} (Guru)`}
      >
        <TeacherTogaSilhouette className={dims.svg} />
      </div>
    );
  }

  const initials = (name || '?').trim().slice(0, 2).toUpperCase();
  return (
    <div
      className={`${dims.box} ${radiusClass} flex items-center justify-center ${dims.text} font-bold text-white shrink-0 ${className}`}
      style={{ backgroundColor: 'var(--brand-primary, #172554)' }}
      title={name}
    >
      {initials}
    </div>
  );
}
