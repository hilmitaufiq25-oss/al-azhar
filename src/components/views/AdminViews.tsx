import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  Link2,
  Paintbrush,
  Pencil,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useTheme } from '../../context/ThemeContext.tsx';
import { useRealtime } from '../../context/RealtimeContext.tsx';
import { useToast } from '../Toast.tsx';
import { Modal } from '../Modal.tsx';
import { LessonCard } from '../LessonCard.tsx';
import { LessonFormModal } from '../LessonFormModal.tsx';
import { SimpleBarChart } from '../SimpleBarChart.tsx';
import { ProfileSection } from '../ProfileSection.tsx';
import { ScheduleManagerView } from '../ScheduleManagerView.tsx';
import { LearningAchievementsView } from '../LearningAchievementsView.tsx';
import { LeaveRequestsView } from '../LeaveRequestsView.tsx';
import { AnnualCalendarView } from '../AnnualCalendarView.tsx';
import { PrintableMaterialsView } from '../PrintableMaterialsView.tsx';
import { EmergencyCallView } from '../EmergencyCallView.tsx';
import { BirthdaySection, TodayBirthdayBanner } from '../BirthdaySection.tsx';
import { UserAvatar } from '../UserAvatar.tsx';
import type {
  AccountStatus,
  LearningClass,
  Lesson,
  LessonAccessLog,
  MentorGroup,
  Subject,
  TemplateVariant,
  UserProfile,
  UserRole,
} from '../../types/index.ts';

interface AdminStatsPayload {
  stats: {
    totalUsers: number;
    totalAdmins: number;
    totalTeachers: number;
    totalParents: number;
    totalStudents: number;
    pendingApprovals: number;
    totalSubjects: number;
    totalClasses: number;
    totalLessons: number;
    totalAccesses: number;
    completedLessons: number;
  };
  subjectChart: Array<{ label: string; value: number }>;
  recentLogs: LessonAccessLog[];
}

export function AdminViews({ activeTab, onNavigate }: { activeTab: string; onNavigate: (tab: string) => void }) {
  const { user, token, apiFetch, refreshUser } = useAuth();
  const isCoreAdmin = Boolean(user?.is_core_admin);
  const { platform, theme, applyPlatformAndTheme } = useTheme();
  const { refreshBirthdays } = useRealtime();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [statsData, setStatsData] = useState<AdminStatsPayload | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<LearningClass[]>([]);
  const [mentorGroups, setMentorGroups] = useState<MentorGroup[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [lessonSubjectFilter, setLessonSubjectFilter] = useState<string>('all');
  const [lessonStatusFilter, setLessonStatusFilter] = useState<string>('all');

  // Modals
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [newUserRole, setNewUserRole] = useState<UserRole>('parent');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserGrade, setNewUserGrade] = useState('Kelas 5 SD');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserBirthDate, setNewUserBirthDate] = useState('');
  const [newUserChildId, setNewUserChildId] = useState<string>('');
  const [newChildName, setNewChildName] = useState('');
  const [newChildGrade, setNewChildGrade] = useState('Usia 7 Tahun / Kelas 1');
  const [newChildBirthDate, setNewChildBirthDate] = useState('');
  const [newChildNotes, setNewChildNotes] = useState('');
  const [newMentorTeacherId, setNewMentorTeacherId] = useState<string>('');
  const [newUserAvatarFile, setNewUserAvatarFile] = useState<File | null>(null);
  const [newChildAvatarFile, setNewChildAvatarFile] = useState<File | null>(null);

  const [editUserModal, setEditUserModal] = useState<UserProfile | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBirthDate, setEditBirthDate] = useState('');
  const [editGradeLevel, setEditGradeLevel] = useState('');
  const [editChildName, setEditChildName] = useState('');
  const [editChildGrade, setEditChildGrade] = useState('');
  const [editChildBirthDate, setEditChildBirthDate] = useState('');
  const [editChildNotes, setEditChildNotes] = useState('');
  const [savingUserEdit, setSavingUserEdit] = useState(false);

  const [callTargetParentId, setCallTargetParentId] = useState<number | null>(null);

  const [photoModalUser, setPhotoModalUser] = useState<UserProfile | null>(null);
  const [uploadingPhotoTargetId, setUploadingPhotoTargetId] = useState<number | null>(null);

  const [linkModalParent, setLinkModalParent] = useState<UserProfile | null>(null);
  const [linkChildId, setLinkChildId] = useState<string>('');

  const [assignMentorParent, setAssignMentorParent] = useState<UserProfile | null>(null);
  const [assignMentorTeacherId, setAssignMentorTeacherId] = useState<string>('');
  const [savingMentor, setSavingMentor] = useState(false);

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<MentorGroup | null>(null);
  const [grpName, setGrpName] = useState('');
  const [grpTeacherId, setGrpTeacherId] = useState('');
  const [grpDesc, setGrpDesc] = useState('');
  const [manageGroup, setManageGroup] = useState<MentorGroup | null>(null);
  const [selectedMemberParentId, setSelectedMemberParentId] = useState('');

  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subName, setSubName] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [subActive, setSubActive] = useState(true);

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<LearningClass | null>(null);
  const [clsName, setClsName] = useState('');
  const [clsGrade, setClsGrade] = useState('Kelas 5 SD');
  const [clsDesc, setClsDesc] = useState('');
  const [clsTeacherId, setClsTeacherId] = useState<string>('');

  const [enrollClass, setEnrollClass] = useState<LearningClass | null>(null);
  const [enrolledStudents, setEnrolledStudents] = useState<UserProfile[]>([]);
  const [selectedEnrollStudentId, setSelectedEnrollStudentId] = useState<string>('');

  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);

  // Website Customizer state
  const [custPlatformName, setCustPlatformName] = useState(platform.platform_name);
  const [custTagline, setCustTagline] = useState(platform.tagline);
  const [custLogoUrl, setCustLogoUrl] = useState(platform.logo_url || '');
  const [custBannerUrl, setCustBannerUrl] = useState(platform.hero_banner_url || '');
  const [custHeadline, setCustHeadline] = useState(platform.welcome_headline);
  const [custSubheadline, setCustSubheadline] = useState(platform.welcome_subheadline);
  const [custPrimary, setCustPrimary] = useState(theme.primary_color);
  const [custSecondary, setCustSecondary] = useState(theme.secondary_color);
  const [custAccent, setCustAccent] = useState(theme.accent_color);
  const [custDefaultMode, setCustDefaultMode] = useState<'light' | 'dark'>(theme.default_mode);
  const [custTemplate, setCustTemplate] = useState<TemplateVariant>(platform.template_variant);
  const [custShowBanner, setCustShowBanner] = useState(Boolean(platform.show_hero_banner));
  const [custShowAi, setCustShowAi] = useState(Boolean(platform.show_ai_panel));
  const [custShowStats, setCustShowStats] = useState(Boolean(platform.show_stats_cards));
  const [custShowActivity, setCustShowActivity] = useState(Boolean(platform.show_recent_activity));
  const [savingCust, setSavingCust] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes, subjectsRes, classesRes, lessonsRes, groupsRes] = await Promise.all([
        apiFetch<AdminStatsPayload>('/api/admin/stats'),
        apiFetch<{ users: UserProfile[] }>('/api/admin/users'),
        apiFetch<{ subjects: Subject[] }>('/api/subjects'),
        apiFetch<{ classes: LearningClass[] }>('/api/classes'),
        apiFetch<{ lessons: Lesson[] }>('/api/lessons'),
        apiFetch<{ groups: MentorGroup[] }>('/api/mentor-groups'),
      ]);
      setStatsData(statsRes);
      setUsers(usersRes.users);
      setSubjects(subjectsRes.subjects);
      setClasses(classesRes.classes);
      setLessons(lessonsRes.lessons);
      setMentorGroups(groupsRes.groups || []);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data administrator.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setCustPlatformName(platform.platform_name);
    setCustTagline(platform.tagline);
    setCustLogoUrl(platform.logo_url || '');
    setCustBannerUrl(platform.hero_banner_url || '');
    setCustHeadline(platform.welcome_headline);
    setCustSubheadline(platform.welcome_subheadline);
    setCustPrimary(theme.primary_color);
    setCustSecondary(theme.secondary_color);
    setCustAccent(theme.accent_color);
    setCustDefaultMode(theme.default_mode);
    setCustTemplate(platform.template_variant);
    setCustShowBanner(Boolean(platform.show_hero_banner));
    setCustShowAi(Boolean(platform.show_ai_panel));
    setCustShowStats(Boolean(platform.show_stats_cards));
    setCustShowActivity(Boolean(platform.show_recent_activity));
  }, [platform, theme]);

  const teachers = useMemo(() => users.filter((u) => u.role === 'teacher' && u.status === 'approved'), [users]);
  const students = useMemo(() => users.filter((u) => u.role === 'student'), [users]);

  const roleFilterForTab: UserRole | null =
    activeTab === 'admins'
      ? 'admin'
      : activeTab === 'teachers'
        ? 'teacher'
        : activeTab === 'parents'
          ? 'parent'
          : activeTab === 'students'
            ? 'student'
            : null;

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilterForTab && u.role !== roleFilterForTab) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      }
      return true;
    });
  }, [users, roleFilterForTab, statusFilter, searchQuery]);

  const filteredLessons = useMemo(() => {
    return lessons.filter((l) => {
      if (lessonSubjectFilter !== 'all' && String(l.subject_id) !== lessonSubjectFilter) return false;
      if (lessonStatusFilter !== 'all' && l.status !== lessonStatusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return l.title.toLowerCase().includes(q) || (l.subject_name || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [lessons, lessonSubjectFilter, lessonStatusFilter, searchQuery]);

  const handleApproval = async (userId: number, status: AccountStatus) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/approval`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(status === 'approved' ? 'Akun berhasil disetujui.' : 'Status akun diperbarui.');
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui persetujuan.', 'error');
    }
  };

  const uploadAvatarFileForUser = async (targetUserId: number, file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Ukuran foto maksimal adalah 5 MB.');
    }
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`/api/users/${targetUserId}/avatar`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Gagal mengunggah foto profil.');
    }
    return data.user as UserProfile;
  };

  const handleModalAvatarUpload = async (targetUserId: number, file: File | undefined) => {
    if (!file) return;
    setUploadingPhotoTargetId(targetUserId);
    try {
      await uploadAvatarFileForUser(targetUserId, file);
      if (targetUserId === user?.id) {
        await refreshUser();
      }
      const usersRes = await apiFetch<{ users: UserProfile[] }>('/api/admin/users');
      setUsers(usersRes.users);
      if (photoModalUser) {
        const refreshed = usersRes.users.find((x) => x.id === photoModalUser.id) || null;
        setPhotoModalUser(refreshed);
      }
      showToast('Foto wajah berhasil diperbarui.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah foto.', 'error');
    } finally {
      setUploadingPhotoTargetId(null);
    }
  };

  const handleModalAvatarRemove = async (targetUserId: number) => {
    setUploadingPhotoTargetId(targetUserId);
    try {
      await apiFetch(`/api/users/${targetUserId}/avatar`, { method: 'DELETE' });
      if (targetUserId === user?.id) {
        await refreshUser();
      }
      const usersRes = await apiFetch<{ users: UserProfile[] }>('/api/admin/users');
      setUsers(usersRes.users);
      if (photoModalUser) {
        const refreshed = usersRes.users.find((x) => x.id === photoModalUser.id) || null;
        setPhotoModalUser(refreshed);
      }
      showToast('Foto profil dihapus.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus foto.', 'error');
    } finally {
      setUploadingPhotoTargetId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormError(null);
    if (newUserName.trim().length < 2) {
      setUserFormError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (newUserPassword.length < 6) {
      setUserFormError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (newUserRole === 'parent' && newChildName.trim().length === 1) {
      setUserFormError('Nama anak minimal 2 karakter.');
      return;
    }
    setCreatingUser(true);
    try {
      const createdRes = await apiFetch<{ user: UserProfile }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          role: newUserRole,
          full_name: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPassword,
          grade_level: newUserRole === 'student' ? newUserGrade : undefined,
          phone: newUserPhone.trim() || undefined,
          birth_date: newUserBirthDate || undefined,
          child_name: newUserRole === 'parent' && newChildName.trim() ? newChildName.trim() : undefined,
          child_grade_level: newUserRole === 'parent' && newChildGrade.trim() ? newChildGrade.trim() : undefined,
          child_birth_date: newUserRole === 'parent' && newChildBirthDate ? newChildBirthDate : undefined,
          child_notes: newUserRole === 'parent' && newChildNotes.trim() ? newChildNotes.trim() : undefined,
          mentor_teacher_id:
            newUserRole === 'parent' && newMentorTeacherId ? Number(newMentorTeacherId) : undefined,
          child_id:
            newUserRole === 'parent' && !newChildName.trim() && newUserChildId ? Number(newUserChildId) : undefined,
        }),
      });

      if (newUserAvatarFile && createdRes.user?.id) {
        try {
          await uploadAvatarFileForUser(createdRes.user.id, newUserAvatarFile);
        } catch (photoErr: unknown) {
          showToast(
            photoErr instanceof Error ? photoErr.message : 'Akun dibuat, namun foto akun gagal diunggah.',
            'error'
          );
        }
      }
      if (newUserRole === 'parent' && newChildAvatarFile && createdRes.user?.linked_child?.id) {
        try {
          await uploadAvatarFileForUser(createdRes.user.linked_child.id, newChildAvatarFile);
        } catch (photoErr: unknown) {
          showToast(
            photoErr instanceof Error ? photoErr.message : 'Akun dibuat, namun foto anak gagal diunggah.',
            'error'
          );
        }
      }

      showToast(
        newUserRole === 'parent' && newChildName.trim()
          ? 'Akun orang tua & data anak berhasil dibuat.'
          : 'Akun pengguna baru berhasil dibuat.'
      );
      setUserModalOpen(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserPhone('');
      setNewUserBirthDate('');
      setNewUserChildId('');
      setNewChildName('');
      setNewChildBirthDate('');
      setNewChildNotes('');
      setNewMentorTeacherId('');
      setNewUserAvatarFile(null);
      setNewChildAvatarFile(null);
      await loadAll();
      await refreshBirthdays();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat akun.';
      setUserFormError(msg);
      showToast(msg, 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const openEditUserModal = (target: UserProfile) => {
    setEditUserModal(target);
    setEditFullName(target.full_name);
    setEditPhone(target.phone ?? '');
    setEditBirthDate(target.birth_date ?? '');
    setEditGradeLevel(target.grade_level ?? '');
    setEditChildName(target.linked_child?.full_name ?? '');
    setEditChildGrade(target.linked_child?.grade_level ?? '');
    setEditChildBirthDate(target.linked_child?.birth_date ?? '');
    setEditChildNotes(target.linked_child?.bio ?? '');
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUserModal) return;
    setSavingUserEdit(true);
    try {
      await apiFetch(`/api/admin/users/${editUserModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: editFullName.trim(),
          phone: editPhone.trim() || null,
          birth_date: editBirthDate || null,
          grade_level: editGradeLevel.trim() || null,
          ...(editUserModal.role === 'parent' && editUserModal.linked_child
            ? {
                child_name: editChildName.trim(),
                child_grade_level: editChildGrade.trim() || null,
                child_birth_date: editChildBirthDate || null,
                child_notes: editChildNotes.trim() || null,
              }
            : {}),
        }),
      });
      showToast(`Data ${editFullName.trim()} berhasil diperbarui.`);
      setEditUserModal(null);
      await loadAll();
      await refreshBirthdays();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui data pengguna.', 'error');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleDeleteUser = async (target: UserProfile) => {
    try {
      await apiFetch(`/api/admin/users/${target.id}`, { method: 'DELETE' });
      showToast(`Akun ${target.full_name} telah dihapus.`);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus akun.', 'error');
    }
  };

  const handleLinkChildSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkModalParent || !linkChildId) return;
    try {
      await apiFetch('/api/admin/parent-child', {
        method: 'POST',
        body: JSON.stringify({
          parent_id: linkModalParent.id,
          child_id: Number(linkChildId),
        }),
      });
      showToast('Akun orang tua berhasil ditautkan dengan siswa.');
      setLinkModalParent(null);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menautkan akun anak.', 'error');
    }
  };

  const handleAssignMentorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignMentorParent) return;
    setSavingMentor(true);
    try {
      await apiFetch('/api/admin/assign-mentor', {
        method: 'POST',
        body: JSON.stringify({
          parent_id: assignMentorParent.id,
          teacher_id: assignMentorTeacherId ? Number(assignMentorTeacherId) : null,
        }),
      });
      showToast(
        assignMentorTeacherId
          ? `Guru pendamping untuk ${assignMentorParent.full_name} berhasil ditetapkan.`
          : 'Penugasan guru pendamping dihapus.'
      );
      setAssignMentorParent(null);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menetapkan guru pendamping.', 'error');
    } finally {
      setSavingMentor(false);
    }
  };

  const handleGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: grpName.trim(),
        teacher_id: grpTeacherId ? Number(grpTeacherId) : null,
        description: grpDesc.trim(),
      };
      if (editingGroup) {
        await apiFetch(`/api/mentor-groups/${editingGroup.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Kelompok pendampingan diperbarui.');
      } else {
        await apiFetch('/api/mentor-groups', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Kelompok pendampingan baru dibuat.');
      }
      setGroupModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan kelompok.', 'error');
    }
  };

  const handleAddGroupMember = async () => {
    if (!manageGroup || !selectedMemberParentId) return;
    try {
      await apiFetch(`/api/mentor-groups/${manageGroup.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ parent_id: Number(selectedMemberParentId) }),
      });
      showToast('Keluarga ditambahkan ke kelompok pendampingan.');
      setSelectedMemberParentId('');
      const res = await apiFetch<{ groups: MentorGroup[] }>('/api/mentor-groups');
      setMentorGroups(res.groups || []);
      const refreshed = (res.groups || []).find((g) => g.id === manageGroup.id) || null;
      setManageGroup(refreshed);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menambahkan anggota kelompok.', 'error');
    }
  };

  const handleRemoveGroupMember = async (groupId: number, parentId: number) => {
    try {
      await apiFetch(`/api/mentor-groups/${groupId}/members/${parentId}`, { method: 'DELETE' });
      showToast('Anggota dikeluarkan dari kelompok.');
      const res = await apiFetch<{ groups: MentorGroup[] }>('/api/mentor-groups');
      setMentorGroups(res.groups || []);
      const refreshed = (res.groups || []).find((g) => g.id === groupId) || null;
      setManageGroup(refreshed);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengeluarkan anggota.', 'error');
    }
  };

  const handleSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingSubject) {
        await apiFetch(`/api/subjects/${editingSubject.id}`, {
          method: 'PUT',
          body: JSON.stringify({ name: subName, description: subDesc, is_active: subActive }),
        });
        showToast('Mata pelajaran diperbarui.');
      } else {
        await apiFetch('/api/subjects', {
          method: 'POST',
          body: JSON.stringify({ name: subName, description: subDesc, is_active: subActive }),
        });
        showToast('Mata pelajaran baru ditambahkan.');
      }
      setSubjectModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan mata pelajaran.', 'error');
    }
  };

  const handleClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: clsName,
        grade_level: clsGrade,
        description: clsDesc,
        teacher_id: clsTeacherId ? Number(clsTeacherId) : null,
      };
      if (editingClass) {
        await apiFetch(`/api/classes/${editingClass.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Data kelas diperbarui.');
      } else {
        await apiFetch('/api/classes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Kelas baru berhasil ditambahkan.');
      }
      setClassModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan kelas.', 'error');
    }
  };

  const openEnrollmentManager = async (cls: LearningClass) => {
    setEnrollClass(cls);
    try {
      const res = await apiFetch<{ students: UserProfile[] }>(`/api/classes/${cls.id}/students`);
      setEnrolledStudents(res.students);
    } catch {
      setEnrolledStudents([]);
    }
  };

  const handleEnrollStudent = async () => {
    if (!enrollClass || !selectedEnrollStudentId) return;
    try {
      await apiFetch(`/api/classes/${enrollClass.id}/enroll`, {
        method: 'POST',
        body: JSON.stringify({ student_id: Number(selectedEnrollStudentId) }),
      });
      showToast('Siswa ditambahkan ke kelas.');
      setSelectedEnrollStudentId('');
      await openEnrollmentManager(enrollClass);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mendaftarkan siswa.', 'error');
    }
  };

  const handleUploadBrandingMedia = async (kind: 'logo' | 'banner', file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran gambar maksimal adalah 5 MB.', 'error');
      return;
    }
    if (kind === 'logo') setUploadingLogo(true);
    else setUploadingBanner(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/customizer/upload-media', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengunggah gambar branding.');
      }
      if (kind === 'logo') {
        setCustLogoUrl(data.url);
        showToast('Logo berhasil diunggah. Klik "Simpan & Terapkan ke Platform" untuk menyimpan.');
      } else {
        setCustBannerUrl(data.url);
        showToast('Banner berhasil diunggah. Klik "Simpan & Terapkan ke Platform" untuk menyimpan.');
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah gambar.', 'error');
    } finally {
      if (kind === 'logo') setUploadingLogo(false);
      else setUploadingBanner(false);
    }
  };

  const handleSaveCustomizer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCust(true);
    try {
      const res = await apiFetch<{ platform: typeof platform; theme: typeof theme }>('/api/admin/customizer', {
        method: 'PUT',
        body: JSON.stringify({
          platform_name: custPlatformName,
          tagline: custTagline,
          logo_url: custLogoUrl || null,
          hero_banner_url: custBannerUrl || null,
          welcome_headline: custHeadline,
          welcome_subheadline: custSubheadline,
          show_hero_banner: custShowBanner,
          show_ai_panel: custShowAi,
          show_stats_cards: custShowStats,
          show_recent_activity: custShowActivity,
          template_variant: custTemplate,
          primary_color: custPrimary,
          secondary_color: custSecondary,
          accent_color: custAccent,
          default_mode: custDefaultMode,
        }),
      });
      applyPlatformAndTheme(res.platform, res.theme);
      showToast('Pengaturan tampilan Website Customizer berhasil disimpan dan diterapkan!');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan kustomisasi.', 'error');
    } finally {
      setSavingCust(false);
    }
  };

  if (loading && !statsData) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
      </div>
    );
  }

  // ==================== DASHBOARD VIEW ====================
  if (activeTab === 'dashboard') {
    const s = statsData?.stats;

    return (
      <div className="space-y-6">
        <TodayBirthdayBanner />

        {Boolean(platform.show_hero_banner) && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-7 p-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#2563EB] dark:text-blue-400">Ringkasan Ekosistem</p>
              <h2 className="mt-1 text-xl sm:text-2xl font-bold text-[#172554] dark:text-slate-100 text-balance">
                {platform.welcome_headline}
              </h2>
              <p className="mt-2 text-sm text-[#475569] dark:text-slate-400 leading-relaxed">
                {platform.welcome_subheadline}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {isCoreAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('parents');
                      setNewUserRole('parent');
                      setUserFormError(null);
                      setUserModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Tambah Orang Tua & Anak</span>
                  </button>
                )}
                {isCoreAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('teachers');
                      setNewUserRole('teacher');
                      setUserFormError(null);
                      setUserModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Tambah Guru</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('emergency-calls')}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Panggilan Wali Santri</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('mentor-groups')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <UsersRound className="w-3.5 h-3.5" />
                  <span>Kelompok Pendampingan</span>
                </button>
                {isCoreAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate('customizer')}
                    className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: 'var(--brand-primary, #172554)' }}
                  >
                    <Paintbrush className="w-3.5 h-3.5" />
                    <span>Website Customizer</span>
                  </button>
                )}
              </div>
            </div>
            <div className="md:col-span-5 min-h-[180px] bg-[#EFF6FF] dark:bg-slate-800">
              <img
                src={platform.hero_banner_url || '/src/assets/images/hero_banner_ruang_belajar_1795836001430.jpg'}
                alt="Banner utama Ruang Belajar"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        )}

        {Boolean(platform.show_stats_cards) && s && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
              <p className="text-xs text-[#475569] dark:text-slate-400">Keluarga & Pendidik</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#172554] dark:text-slate-100">
                {s.totalParents}
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-slate-400 tabular-nums">
                {s.totalParents} orang tua · {s.totalTeachers} guru
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
              <p className="text-xs text-[#475569] dark:text-slate-400">Kelompok Pendampingan</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#2563EB] dark:text-blue-400">
                {mentorGroups.length}
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-slate-400 tabular-nums">
                {s.totalStudents} anak terdata
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
              <p className="text-xs text-[#475569] dark:text-slate-400">Mata Pelajaran & Materi</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#172554] dark:text-slate-100">{s.totalLessons}</p>
              <p className="mt-1 text-xs text-[#475569] dark:text-slate-400 tabular-nums">
                {s.totalSubjects} mata pelajaran aktif
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
              <p className="text-xs text-[#475569] dark:text-slate-400">Total Akses Materi</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#16A34A] dark:text-emerald-400">
                {s.totalAccesses}
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-slate-400 tabular-nums">
                {s.completedLessons} materi diselesaikan
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6">
            <SimpleBarChart
              title="Distribusi Materi per Mata Pelajaran"
              subtitle="Jumlah tautan materi yang tersedia pada setiap mata pelajaran"
              data={statsData?.subjectChart || []}
              unitLabel="materi"
            />
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                  Ringkasan Kelompok Pendampingan
                </h3>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  Pembagian kelompok anak & orang tua dengan Guru Pendamping
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('mentor-groups')}
                className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
              >
                Kelola Kelompok
              </button>
            </div>

            {mentorGroups.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-sm text-[#475569] dark:text-slate-400">
                  Belum ada kelompok pendampingan yang dibuat.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('mentor-groups')}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Buat Kelompok Pertama</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {mentorGroups.slice(0, 5).map((grp) => (
                  <div key={grp.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#172554] dark:text-slate-100 truncate">{grp.name}</p>
                      <p className="text-xs text-[#475569] dark:text-slate-400 truncate">
                        Guru Pendamping: {grp.teacher_name || 'Belum ditentukan'}
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-[#2563EB] dark:text-blue-400 shrink-0">
                      {grp.member_count ?? grp.members?.length ?? 0} keluarga
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {Boolean(platform.show_recent_activity) && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
                Aktivitas Pembelajaran Terbaru
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('activities')}
                className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
              >
                Riwayat lengkap
              </button>
            </div>
            {statsData?.recentLogs.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#475569] dark:text-slate-400">
                Belum ada catatan akses materi oleh siswa atau orang tua.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[#475569] dark:text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Pengguna</th>
                      <th className="py-2.5 pr-4 font-medium">Materi</th>
                      <th className="py-2.5 pr-4 font-medium">Mata Pelajaran</th>
                      <th className="py-2.5 font-medium text-right">Waktu Akses</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {statsData?.recentLogs.slice(0, 6).map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 font-medium text-[#172554] dark:text-slate-100">{log.user_name}</td>
                        <td className="py-2.5 pr-4 text-[#475569] dark:text-slate-300">{log.lesson_title}</td>
                        <td className="py-2.5 pr-4 text-[#475569] dark:text-slate-400">{log.subject_name}</td>
                        <td className="py-2.5 font-mono tabular-nums text-right text-[#475569] dark:text-slate-400">
                          {new Date(log.accessed_at + 'Z').toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==================== USER MANAGEMENT VIEWS ====================
  if (['users', 'admins', 'teachers', 'parents', 'students'].includes(activeTab)) {
    const titleMap: Record<string, string> = {
      users: 'Manajemen Pengguna',
      admins: 'Data Administrator',
      teachers: 'Data Guru',
      parents: 'Data Orang Tua & Anak',
      students: 'Data Siswa',
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">{titleMap[activeTab]}</h2>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
              Daftarkan akun orang tua sekaligus data anak dan guru pendamping dalam satu langkah terpusat.
            </p>
          </div>
          {isCoreAdmin ? (
            <button
              type="button"
              onClick={() => {
                setNewUserRole(roleFilterForTab || 'parent');
                setUserFormError(null);
                setUserModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            >
              <UserPlus className="w-4 h-4" />
              <span>
                {roleFilterForTab === 'teacher'
                  ? 'Tambah Akun Guru'
                  : roleFilterForTab === 'parent'
                    ? 'Tambah Orang Tua & Anak'
                    : roleFilterForTab === 'student'
                      ? 'Tambah Akun Siswa'
                      : roleFilterForTab === 'admin'
                        ? 'Tambah Akun Admin'
                        : 'Tambah Pengguna'}
              </span>
            </button>
          ) : (
            <span className="text-xs text-[#475569] dark:text-slate-400">
              Pembuatan & penghapusan akun khusus Administrator Inti
            </span>
          )}
        </div>

        {/* Search & Status Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau email pengguna..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            />
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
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
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {filteredUsers.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#475569] dark:text-slate-400">
              Tidak ada data pengguna yang cocok dengan filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[#475569] dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">Nama & Email</th>
                    <th className="py-3 px-4 font-medium">Peran</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Relasi / Kelas</th>
                    <th className="py-3 px-4 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar avatarUrl={u.avatar_url} name={u.full_name} role={u.role} size="sm" />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#172554] dark:text-slate-100 truncate">{u.full_name}</p>
                            <p className="text-[#475569] dark:text-slate-400 truncate">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#172554] dark:text-slate-200">
                        {u.role === 'admin'
                          ? u.is_core_admin
                            ? 'Administrator · Inti'
                            : 'Administrator'
                          : u.role === 'teacher'
                            ? 'Guru'
                            : u.role === 'parent'
                              ? 'Orang Tua'
                              : 'Siswa'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-medium ${
                            u.status === 'approved'
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : u.status === 'pending'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {u.status === 'approved' ? 'Aktif' : u.status === 'pending' ? 'Menunggu' : 'Ditolak'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#475569] dark:text-slate-400">
                        {u.role === 'parent' ? (
                          u.linked_child ? (
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                avatarUrl={u.linked_child.avatar_url}
                                name={u.linked_child.full_name}
                                role="student"
                                size="xs"
                              />
                              <div className="space-y-0.5 min-w-0">
                                <p className="font-medium text-[#172554] dark:text-slate-200 truncate">
                                  Anak: {u.linked_child.full_name}
                                  {u.linked_child.grade_level ? ` (${u.linked_child.grade_level})` : ''}
                                </p>
                                <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate">
                                  Pendamping:{' '}
                                  {u.mentor_info?.teacher_name
                                    ? `${u.mentor_info.teacher_name} · ${u.mentor_info.group_name}`
                                    : 'Belum ditentukan'}
                                </p>
                              </div>
                            </div>
                          ) : (
                            'Belum ada data anak'
                          )
                        ) : (
                          u.grade_level || '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                          {u.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleApproval(u.id, 'approved')}
                              className="rounded-md bg-[#16A34A] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                            >
                              Setujui
                            </button>
                          )}
                          {u.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleApproval(u.id, 'rejected')}
                              className="rounded-md border border-red-200 dark:border-red-800 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400"
                            >
                              Tolak
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                            title="Edit nama, nomor telepon, atau tanggal lahir"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPhotoModalUser(u)}
                            className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                            title="Pasang atau ganti foto wajah"
                          >
                            <Camera className="w-3 h-3" />
                            <span>Foto</span>
                          </button>
                          {u.role === 'parent' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCallTargetParentId(u.id);
                                onNavigate('emergency-calls');
                              }}
                              className="rounded-md bg-red-50 dark:bg-red-950/40 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:opacity-90 inline-flex items-center gap-1"
                              title="Hubungi atau kirim panggilan darurat ke wali santri"
                            >
                              <PhoneCall className="w-3 h-3" />
                              <span>Hubungi</span>
                            </button>
                          )}
                          {u.role === 'parent' && u.linked_child && (
                            <button
                              type="button"
                              onClick={() => {
                                setAssignMentorParent(u);
                                setAssignMentorTeacherId(
                                  u.mentor_info?.teacher_id ? String(u.mentor_info.teacher_id) : ''
                                );
                              }}
                              className="rounded-md bg-[#EFF6FF] dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 hover:opacity-90 inline-flex items-center gap-1"
                            >
                              <UsersRound className="w-3 h-3" />
                              <span>Guru Pendamping</span>
                            </button>
                          )}
                          {u.role === 'parent' && (
                            <button
                              type="button"
                              onClick={() => {
                                setLinkModalParent(u);
                                setLinkChildId(u.linked_child ? String(u.linked_child.id) : '');
                              }}
                              className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                            >
                              <Link2 className="w-3 h-3" />
                              <span>Tautkan Anak</span>
                            </button>
                          )}
                          {isCoreAdmin && !u.is_core_admin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                              title="Hapus akun"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Create User Modal */}
        <Modal
          open={userModalOpen}
          onClose={() => setUserModalOpen(false)}
          title="Buat Akun Pengguna Baru"
          subtitle="Seluruh akun dibuat terpusat oleh Administrator Inti dan langsung berstatus aktif."
        >
          <form onSubmit={handleCreateUser} className="space-y-4">
            {userFormError && (
              <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {userFormError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Peran</label>
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="teacher">Guru (Pengajar)</option>
                <option value="student">Siswa</option>
                <option value="parent">Orang Tua</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Nama Lengkap</label>
              <input
                type="text"
                required
                minLength={2}
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Contoh: Siti Aminah, S.Pd."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Email</label>
              <input
                type="email"
                required
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="guru@sekolah.sch.id"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Kata Sandi Awal (min. 6 karakter)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Nomor Telepon (Opsional)
                </label>
                <input
                  type="tel"
                  value={newUserPhone}
                  onChange={(e) => setNewUserPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Tanggal Lahir (Pengingat Ultah)
                </label>
                <input
                  type="date"
                  value={newUserBirthDate}
                  onChange={(e) => setNewUserBirthDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>
            </div>
            {newUserRole === 'student' && (
              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Jenjang / Kelas
                </label>
                <input
                  type="text"
                  value={newUserGrade}
                  onChange={(e) => setNewUserGrade(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>
            )}
            {newUserRole === 'parent' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-4 space-y-3">
                <p className="text-xs font-semibold text-[#172554] dark:text-slate-200">
                  Data Anak & Guru Pendamping (Tanpa Akun Login Anak Terpisah)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                      Nama Lengkap Anak
                    </label>
                    <input
                      type="text"
                      value={newChildName}
                      onChange={(e) => setNewChildName(e.target.value)}
                      placeholder="Contoh: Ananda Rafa Pratama"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                      Jenjang / Usia Anak
                    </label>
                    <input
                      type="text"
                      value={newChildGrade}
                      onChange={(e) => setNewChildGrade(e.target.value)}
                      placeholder="Contoh: Usia 7 Tahun / Kelas 1"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                    Tanggal Lahir Anak (Untuk Ucapan Ulang Tahun)
                  </label>
                  <input
                    type="date"
                    value={newChildBirthDate}
                    onChange={(e) => setNewChildBirthDate(e.target.value)}
                    className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                    Catatan Kebutuhan / Kondisi Anak (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={newChildNotes}
                    onChange={(e) => setNewChildNotes(e.target.value)}
                    placeholder="Contoh: Fokus pendampingan komunikasi visual dan terapi sensori."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                    Pilih Guru Pendamping (Kelompok)
                  </label>
                  <select
                    value={newMentorTeacherId}
                    onChange={(e) => setNewMentorTeacherId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  >
                    <option value="">Tentukan nanti</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.email})
                      </option>
                    ))}
                  </select>
                </div>

                {!newChildName.trim() && students.some((s) => !s.linked_parent) && (
                  <div>
                    <label className="block text-xs font-medium text-[#475569] dark:text-slate-400 mb-1">
                      Atau tautkan ke siswa yang sudah ada:
                    </label>
                    <select
                      value={newUserChildId}
                      onChange={(e) => setNewUserChildId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
                    >
                      <option value="">-- Pilih siswa eksisting (opsional) --</option>
                      {students
                        .filter((s) => !s.linked_parent)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.full_name} ({s.email})
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {newChildName.trim().length >= 2 && (
                  <div>
                    <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                      Foto Wajah Anak (Opsional, JPG/PNG/WEBP)
                    </label>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={(e) => setNewChildAvatarFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-[#475569] dark:text-slate-300 file:mr-3 file:rounded-md file:border file:border-slate-200 dark:file:border-slate-700 file:bg-white dark:file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#172554] dark:file:text-slate-200"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                {newUserRole === 'teacher'
                  ? 'Foto Wajah Guru (Opsional — jika kosong tampil siluet bertoga)'
                  : newUserRole === 'student'
                    ? 'Foto Wajah Siswa (Opsional)'
                    : 'Foto Profil Akun (Opsional)'}
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => setNewUserAvatarFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-[#475569] dark:text-slate-300 file:mr-3 file:rounded-md file:border file:border-slate-200 dark:file:border-slate-700 file:bg-white dark:file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#172554] dark:file:text-slate-200"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creatingUser}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                {creatingUser ? 'Menyimpan...' : 'Buat Akun'}
              </button>
            </div>
          </form>
        </Modal>

        {/* Link Parent to Child Modal */}
        <Modal
          open={Boolean(linkModalParent)}
          onClose={() => setLinkModalParent(null)}
          title="Tautkan Orang Tua dengan Akun Anak"
          subtitle={`Orang tua: ${linkModalParent?.full_name || ''}`}
        >
          <form onSubmit={handleLinkChildSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pilih Akun Siswa
              </label>
              <select
                required
                value={linkChildId}
                onChange={(e) => setLinkChildId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">-- Pilih siswa --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkModalParent(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                Simpan Tautan
              </button>
            </div>
          </form>
        </Modal>

        {/* Assign Guru Pendamping Modal */}
        <Modal
          open={Boolean(assignMentorParent)}
          onClose={() => setAssignMentorParent(null)}
          title="Atur Guru Pendamping"
          subtitle={
            assignMentorParent
              ? `Orang tua: ${assignMentorParent.full_name} · Anak: ${assignMentorParent.linked_child?.full_name || '—'}`
              : ''
          }
        >
          <form onSubmit={handleAssignMentorSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Pilih Guru Pendamping
              </label>
              <select
                value={assignMentorTeacherId}
                onChange={(e) => setAssignMentorTeacherId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">-- Lepas dari kelompok pendampingan --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.email})
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-[#475569] dark:text-slate-400">
                Orang tua dan anak akan otomatis masuk ke kelompok pendampingan guru terpilih dan langsung menerima laporan perkembangan.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignMentorParent(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingMentor}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                {savingMentor ? 'Menyimpan...' : 'Simpan Pendamping'}
              </button>
            </div>
          </form>
        </Modal>

        {/* Manage User & Student Face Photo Modal */}
        <Modal
          open={Boolean(photoModalUser)}
          onClose={() => setPhotoModalUser(null)}
          title="Kelola Foto Profil & Wajah"
          subtitle={photoModalUser ? `${photoModalUser.full_name} (${photoModalUser.email})` : ''}
        >
          {photoModalUser && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <UserAvatar
                    avatarUrl={photoModalUser.avatar_url}
                    name={photoModalUser.full_name}
                    role={photoModalUser.role}
                    size="lg"
                    rounded="xl"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#172554] dark:text-slate-100 truncate">
                      {photoModalUser.full_name}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-slate-400">
                      {photoModalUser.role === 'teacher'
                        ? photoModalUser.avatar_url
                          ? 'Foto Guru terpasang'
                          : 'Belum ada foto — tampil siluet guru bertoga'
                        : photoModalUser.role === 'student'
                          ? 'Foto Siswa'
                          : photoModalUser.role === 'parent'
                            ? 'Foto Akun Orang Tua'
                            : 'Foto Administrator'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingPhotoTargetId === photoModalUser.id
                        ? 'Mengunggah...'
                        : photoModalUser.avatar_url
                          ? 'Ganti Foto'
                          : 'Upload Foto'}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      disabled={uploadingPhotoTargetId === photoModalUser.id}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleModalAvatarUpload(photoModalUser.id, file);
                      }}
                      className="hidden"
                    />
                  </label>
                  {photoModalUser.avatar_url && (
                    <button
                      type="button"
                      disabled={uploadingPhotoTargetId === photoModalUser.id}
                      onClick={() => handleModalAvatarRemove(photoModalUser.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>

              {photoModalUser.role === 'parent' && photoModalUser.linked_child && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <UserAvatar
                      avatarUrl={photoModalUser.linked_child.avatar_url}
                      name={photoModalUser.linked_child.full_name}
                      role="student"
                      size="lg"
                      rounded="xl"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172554] dark:text-slate-100 truncate">
                        Ananda {photoModalUser.linked_child.full_name}
                      </p>
                      <p className="text-xs text-[#475569] dark:text-slate-400">
                        Foto Wajah Siswa ({photoModalUser.linked_child.grade_level || 'Siswa'})
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}>
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {uploadingPhotoTargetId === photoModalUser.linked_child.id
                          ? 'Mengunggah...'
                          : photoModalUser.linked_child.avatar_url
                            ? 'Ganti Foto Anak'
                            : 'Upload Foto Anak'}
                      </span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        disabled={uploadingPhotoTargetId === photoModalUser.linked_child.id}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          handleModalAvatarUpload(photoModalUser.linked_child!.id, file);
                        }}
                        className="hidden"
                      />
                    </label>
                    {photoModalUser.linked_child.avatar_url && (
                      <button
                        type="button"
                        disabled={uploadingPhotoTargetId === photoModalUser.linked_child.id}
                        onClick={() => handleModalAvatarRemove(photoModalUser.linked_child!.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-[#475569] dark:text-slate-400">
                Format yang didukung: JPG, PNG, atau WEBP maksimal 5 MB.
              </p>
            </div>
          )}
        </Modal>

        {/* Edit User / Birth Date / Phone Modal */}
        <Modal
          open={Boolean(editUserModal)}
          onClose={() => setEditUserModal(null)}
          title={`Edit Data Pengguna — ${editUserModal?.full_name ?? ''}`}
          subtitle="Perbarui nama, nomor telepon (untuk panggilan wali santri), atau tanggal lahir."
        >
          {editUserModal && (
            <form onSubmit={handleSaveUserEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Nomor Telepon / HP
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Tanggal Lahir
                  </label>
                  <input
                    type="date"
                    value={editBirthDate}
                    onChange={(e) => setEditBirthDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  />
                </div>
              </div>

              {editUserModal.role === 'student' && (
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Jenjang / Kelas
                  </label>
                  <input
                    type="text"
                    value={editGradeLevel}
                    onChange={(e) => setEditGradeLevel(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  />
                </div>
              )}

              {editUserModal.role === 'parent' && editUserModal.linked_child && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-950/60 p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#172554] dark:text-slate-200">
                    Data Ananda ({editUserModal.linked_child.full_name})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                        Nama Anak
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={editChildName}
                        onChange={(e) => setEditChildName(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                        Tanggal Lahir Anak
                      </label>
                      <input
                        type="date"
                        value={editChildBirthDate}
                        onChange={(e) => setEditChildBirthDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                      Jenjang / Usia Anak
                    </label>
                    <input
                      type="text"
                      value={editChildGrade}
                      onChange={(e) => setEditChildGrade(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1">
                      Catatan Pendampingan Anak
                    </label>
                    <textarea
                      rows={2}
                      value={editChildNotes}
                      onChange={(e) => setEditChildNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUserModal(null)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingUserEdit}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
                >
                  {savingUserEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    );
  }

  // ==================== SUBJECTS CRUD ====================
  if (activeTab === 'subjects') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Mata Pelajaran</h2>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
              Kelola daftar mata pelajaran dinamis beserta status aktif dan materi terkait.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingSubject(null);
              setSubName('');
              setSubDesc('');
              setSubActive(true);
              setSubjectModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Mata Pelajaran</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((sub) => (
            <div
              key={sub.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] dark:bg-slate-800 flex items-center justify-center text-[#2563EB] dark:text-blue-400">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">{sub.name}</h3>
                      <p className="text-xs text-[#475569] dark:text-slate-400 tabular-nums">
                        {sub.lesson_count ?? 0} materi · {sub.is_active ? 'Aktif' : 'Nonaktif'}
                      </p>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
                  {sub.description || 'Belum ada deskripsi mata pelajaran.'}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingSubject(sub);
                    setSubName(sub.name);
                    setSubDesc(sub.description);
                    setSubActive(Boolean(sub.is_active));
                    setSubjectModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-[#172554] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/subjects/${sub.id}`, { method: 'DELETE' });
                    showToast(`Mata pelajaran ${sub.name} dihapus.`);
                    loadAll();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        <Modal
          open={subjectModalOpen}
          onClose={() => setSubjectModalOpen(false)}
          title={editingSubject ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran Baru'}
        >
          <form onSubmit={handleSubjectSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Nama Mata Pelajaran
              </label>
              <input
                type="text"
                required
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                placeholder="Contoh: Informatika Dasar"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Deskripsi</label>
              <textarea
                rows={3}
                value={subDesc}
                onChange={(e) => setSubDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#172554] dark:text-slate-200">
              <input
                type="checkbox"
                checked={subActive}
                onChange={(e) => setSubActive(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Aktifkan mata pelajaran ini untuk guru & siswa</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                Simpan
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // ==================== CLASSES CRUD ====================
  if (activeTab === 'classes') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Manajemen Kelas</h2>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
              Atur rombongan belajar, wali pengajar, dan pendaftaran siswa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingClass(null);
              setClsName('');
              setClsGrade('Kelas 5 SD');
              setClsDesc('');
              setClsTeacherId('');
              setClassModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Kelas</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((cls) => (
            <div
              key={cls.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between"
            >
              <div>
                <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">{cls.name}</h3>
                <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
                  {cls.grade_level} · {cls.student_count ?? 0} siswa
                </p>
                <p className="mt-2 text-xs text-[#475569] dark:text-slate-400">
                  Guru: {cls.teacher_name || 'Belum ditentukan'}
                </p>
                <p className="mt-2 text-xs text-[#475569] dark:text-slate-400 leading-relaxed">{cls.description}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEnrollmentManager(cls)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#EFF6FF] dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-blue-400"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Anggota Siswa</span>
                </button>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingClass(cls);
                      setClsName(cls.name);
                      setClsGrade(cls.grade_level);
                      setClsDesc(cls.description);
                      setClsTeacherId(cls.teacher_id ? String(cls.teacher_id) : '');
                      setClassModalOpen(true);
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-300"
                    title="Edit kelas"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/classes/${cls.id}`, { method: 'DELETE' });
                      showToast(`Kelas ${cls.name} dihapus.`);
                      loadAll();
                    }}
                    className="p-1.5 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400"
                    title="Hapus kelas"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <Modal
          open={classModalOpen}
          onClose={() => setClassModalOpen(false)}
          title={editingClass ? 'Edit Kelas' : 'Tambah Kelas Baru'}
        >
          <form onSubmit={handleClassSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Nama Kelas</label>
              <input
                type="text"
                required
                value={clsName}
                onChange={(e) => setClsName(e.target.value)}
                placeholder="Contoh: Kelas 5B Nusantara"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Jenjang</label>
              <input
                type="text"
                required
                value={clsGrade}
                onChange={(e) => setClsGrade(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Guru Pengampu (Opsional)
              </label>
              <select
                value={clsTeacherId}
                onChange={(e) => setClsTeacherId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">Belum dipilih</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Deskripsi</label>
              <textarea
                rows={2}
                value={clsDesc}
                onChange={(e) => setClsDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                Simpan
              </button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(enrollClass)}
          onClose={() => setEnrollClass(null)}
          title={`Anggota Siswa — ${enrollClass?.name || ''}`}
        >
          <div className="space-y-4">
            <div className="flex gap-2">
              <select
                value={selectedEnrollStudentId}
                onChange={(e) => setSelectedEnrollStudentId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
              >
                <option value="">Pilih siswa untuk dimasukkan...</option>
                {students
                  .filter((s) => s.status === 'approved' && !enrolledStudents.some((e) => e.id === s.id))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.email})
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={handleEnrollStudent}
                disabled={!selectedEnrollStudentId}
                className="rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                Tambah
              </button>
            </div>

            {enrolledStudents.length === 0 ? (
              <p className="text-xs text-[#475569] dark:text-slate-400 py-4 text-center">
                Belum ada siswa terdaftar di kelas ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {enrolledStudents.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-medium text-[#172554] dark:text-slate-100">{s.full_name}</p>
                      <p className="text-[#475569] dark:text-slate-400">{s.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!enrollClass) return;
                        await apiFetch(`/api/classes/${enrollClass.id}/enroll/${s.id}`, { method: 'DELETE' });
                        openEnrollmentManager(enrollClass);
                        loadAll();
                      }}
                      className="text-red-600 dark:text-red-400 hover:underline"
                    >
                      Keluarkan
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      </div>
    );
  }

  // ==================== MENTOR GROUPS CRUD (KELOMPOK PENDAMPINGAN) ====================
  if (activeTab === 'mentor-groups') {
    const eligibleParents = users.filter((u) => u.role === 'parent' && u.linked_child);
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Kelompok Pendampingan</h2>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
              Atur kelompok guru pendamping dan keluarga (orang tua & anak) agar laporan perkembangan langsung diterima orang tua.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingGroup(null);
              setGrpName('');
              setGrpTeacherId('');
              setGrpDesc('');
              setGroupModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Buat Kelompok Baru</span>
          </button>
        </div>

        {mentorGroups.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 px-4 text-center">
            <UsersRound className="w-8 h-8 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-medium text-[#172554] dark:text-slate-100">
              Belum ada kelompok pendampingan
            </p>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
              Buat kelompok baru dan pilih Guru Pendamping untuk mulai mengelompokkan orang tua & anak.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mentorGroups.map((grp) => (
              <div
                key={grp.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#172554] dark:text-slate-100">{grp.name}</h3>
                      <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
                        Guru Pendamping:{' '}
                        <span className="font-semibold text-[#172554] dark:text-slate-200">
                          {grp.teacher_name || 'Belum ditentukan'}
                        </span>
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-[#2563EB] dark:text-blue-400 shrink-0">
                      {grp.member_count ?? grp.members?.length ?? 0} keluarga
                    </span>
                  </div>

                  {grp.description && (
                    <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">{grp.description}</p>
                  )}

                  {grp.members && grp.members.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      {grp.members.slice(0, 4).map((m) => (
                        <div key={m.id} className="text-xs flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              avatarUrl={m.child_avatar_url}
                              name={m.child_name}
                              role="student"
                              size="xs"
                            />
                            <span className="font-medium text-[#172554] dark:text-slate-200 truncate">
                              Ananda {m.child_name}
                            </span>
                          </div>
                          <span className="text-[#475569] dark:text-slate-400 truncate shrink-0">
                            Ortu: {m.parent_name}
                          </span>
                        </div>
                      ))}
                      {grp.members.length > 4 && (
                        <p className="text-[11px] text-[#475569] dark:text-slate-400">
                          +{grp.members.length - 4} keluarga lainnya
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setManageGroup(grp);
                      setSelectedMemberParentId('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#EFF6FF] dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-blue-400"
                  >
                    <UsersRound className="w-3.5 h-3.5" />
                    <span>Kelola Anggota</span>
                  </button>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGroup(grp);
                        setGrpName(grp.name);
                        setGrpTeacherId(grp.teacher_id ? String(grp.teacher_id) : '');
                        setGrpDesc(grp.description || '');
                        setGroupModalOpen(true);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-300"
                      title="Edit kelompok"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/mentor-groups/${grp.id}`, { method: 'DELETE' });
                        showToast(`Kelompok ${grp.name} dihapus.`);
                        loadAll();
                      }}
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400"
                      title="Hapus kelompok"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <Modal
          open={groupModalOpen}
          onClose={() => setGroupModalOpen(false)}
          title={editingGroup ? 'Edit Kelompok Pendampingan' : 'Buat Kelompok Pendampingan Baru'}
        >
          <form onSubmit={handleGroupSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Nama Kelompok
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={grpName}
                onChange={(e) => setGrpName(e.target.value)}
                placeholder="Contoh: Kelompok Bintang Pagi"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Guru Pendamping
              </label>
              <select
                value={grpTeacherId}
                onChange={(e) => setGrpTeacherId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              >
                <option value="">Belum dipilih</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                Deskripsi / Fokus Pendampingan
              </label>
              <textarea
                rows={2}
                value={grpDesc}
                onChange={(e) => setGrpDesc(e.target.value)}
                placeholder="Contoh: Pendampingan belajar visual, komunikasi dasar, dan kemandirian harian."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                Simpan Kelompok
              </button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(manageGroup)}
          onClose={() => setManageGroup(null)}
          title={`Anggota Kelompok — ${manageGroup?.name || ''}`}
          subtitle={
            manageGroup?.teacher_name
              ? `Guru Pendamping: ${manageGroup.teacher_name}`
              : 'Belum ada guru pendamping'
          }
        >
          <div className="space-y-4">
            <div className="flex gap-2">
              <select
                value={selectedMemberParentId}
                onChange={(e) => setSelectedMemberParentId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
              >
                <option value="">Pilih Orang Tua & Anak untuk dimasukkan...</option>
                {eligibleParents
                  .filter((p) => !manageGroup?.members?.some((m) => m.parent_id === p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      Ortu: {p.full_name} — Anak: {p.linked_child?.full_name}
                      {p.mentor_info?.group_name ? ` (Saat ini: ${p.mentor_info.group_name})` : ''}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={handleAddGroupMember}
                disabled={!selectedMemberParentId}
                className="rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
              >
                Tambah
              </button>
            </div>

            {!manageGroup?.members || manageGroup.members.length === 0 ? (
              <p className="text-xs text-[#475569] dark:text-slate-400 py-4 text-center">
                Belum ada keluarga yang tergabung di kelompok ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {manageGroup.members.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#172554] dark:text-slate-100 truncate">
                        Ananda {m.child_name}
                        {m.child_grade_level ? ` (${m.child_grade_level})` : ''}
                      </p>
                      <p className="text-[#475569] dark:text-slate-400 truncate">
                        Orang Tua: {m.parent_name} · {m.parent_email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveGroupMember(manageGroup.id, m.parent_id)}
                      className="text-red-600 dark:text-red-400 hover:underline shrink-0"
                    >
                      Keluarkan
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      </div>
    );
  }

  // ==================== LESSONS CRUD ====================
  if (activeTab === 'lessons') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Manajemen Materi Pembelajaran</h2>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
              Kurasi materi berbasis tautan HTTPS untuk seluruh mata pelajaran dan kelas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingLesson(null);
              setLessonModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Materi</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul materi atau mata pelajaran..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-[#172554] dark:text-slate-100"
            />
          </div>
          <select
            value={lessonSubjectFilter}
            onChange={(e) => setLessonSubjectFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={String(sub.id)}>
                {sub.name}
              </option>
            ))}
          </select>
          <select
            value={lessonStatusFilter}
            onChange={(e) => setLessonStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#172554] dark:text-slate-100"
          >
            <option value="all">Semua Status</option>
            <option value="published">Dipublikasikan</option>
            <option value="draft">Draf</option>
          </select>
        </div>

        {filteredLessons.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center text-sm text-[#475569] dark:text-slate-400">
            Belum ada materi sesuai filter. Klik Tambah Materi untuk menambahkan tautan baru.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredLessons.map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                canManage
                onEdit={(l) => {
                  setEditingLesson(l);
                  setLessonModalOpen(true);
                }}
                onDelete={async (l) => {
                  await apiFetch(`/api/lessons/${l.id}`, { method: 'DELETE' });
                  showToast(`Materi "${l.title}" dihapus.`);
                  loadAll();
                }}
              />
            ))}
          </div>
        )}

        <LessonFormModal
          open={lessonModalOpen}
          onClose={() => setLessonModalOpen(false)}
          subjects={subjects}
          classes={classes}
          initialLesson={editingLesson}
          onSubmit={async (payload) => {
            if (editingLesson) {
              await apiFetch(`/api/lessons/${editingLesson.id}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
              });
              showToast('Materi berhasil diperbarui.');
            } else {
              await apiFetch('/api/lessons', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              showToast('Materi baru berhasil ditambahkan.');
            }
            await loadAll();
          }}
        />
      </div>
    );
  }

  // ==================== ACTIVITIES & REPORTS ====================
  if (activeTab === 'activities' || activeTab === 'reports') {
    const logs = statsData?.recentLogs || [];
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">
            {activeTab === 'activities' ? 'Aktivitas Pembelajaran' : 'Laporan Perkembangan Platform'}
          </h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Pantau riwayat pembukaan tautan materi dan distribusi kurikulum secara real-time.
          </p>
        </div>

        <SimpleBarChart
          title="Distribusi Materi per Mata Pelajaran"
          data={statsData?.subjectChart || []}
          unitLabel="materi"
        />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100 mb-4">
            Log Akses Materi Terbaru
          </h3>
          {logs.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#475569] dark:text-slate-400">
              Belum ada aktivitas pembukaan materi.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[#475569] dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Pengguna</th>
                    <th className="py-2.5 pr-4 font-medium">Peran</th>
                    <th className="py-2.5 pr-4 font-medium">Judul Materi</th>
                    <th className="py-2.5 pr-4 font-medium">Mata Pelajaran</th>
                    <th className="py-2.5 font-medium text-right">Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pr-4 font-medium text-[#172554] dark:text-slate-100">{l.user_name}</td>
                      <td className="py-2.5 pr-4 text-[#475569] dark:text-slate-400">{l.user_role}</td>
                      <td className="py-2.5 pr-4 text-[#172554] dark:text-slate-200">{l.lesson_title}</td>
                      <td className="py-2.5 pr-4 text-[#475569] dark:text-slate-400">{l.subject_name}</td>
                      <td className="py-2.5 font-mono tabular-nums text-right text-[#475569] dark:text-slate-400">
                        {new Date(l.accessed_at + 'Z').toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== WEBSITE CUSTOMIZER (CORE ADMIN ONLY) ====================
  if (activeTab === 'customizer') {
    if (!isCoreAdmin) {
      return (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
          <h2 className="text-lg font-bold text-[#172554] dark:text-slate-100">Akses Khusus Administrator Inti</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 max-w-md mx-auto">
            Halaman Website Customizer hanya dapat diakses dan diubah oleh Administrator Inti untuk menjaga konsistensi identitas platform.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex items-center rounded-lg px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            Kembali ke Dashboard
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[#172554] dark:text-slate-100">Website Customizer</h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            Ubah identitas visual, warna, banner utama, template, dan elemen halaman secara dinamis.
          </p>
        </div>

        <form onSubmit={handleSaveCustomizer} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">Identitas Platform</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Nama Platform
                  </label>
                  <input
                    type="text"
                    required
                    value={custPlatformName}
                    onChange={(e) => setCustPlatformName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">Tagline</label>
                  <input
                    type="text"
                    required
                    value={custTagline}
                    onChange={(e) => setCustTagline(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Logo Platform (Upload Gambar atau URL HTTPS)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={custLogoUrl}
                    onChange={(e) => setCustLogoUrl(e.target.value)}
                    placeholder="https://... atau unggah file logo (kosongkan untuk logo bawaan)"
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  />
                  <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAFAF8] dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-[#172554] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingLogo ? 'Mengunggah...' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      disabled={uploadingLogo}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleUploadBrandingMedia('logo', file);
                      }}
                      className="hidden"
                    />
                  </label>
                  {custLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setCustLogoUrl('')}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
                      title="Gunakan logo bawaan"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[#475569] dark:text-slate-400">
                  Format JPG, PNG, atau WEBP (maks. 5 MB). Setelah diunggah, klik Simpan & Terapkan.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Banner Halaman Utama (Upload Gambar atau URL)
                </label>
                <input
                  type="text"
                  value={custBannerUrl}
                  onChange={(e) => setCustBannerUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-blue-200 dark:border-blue-800 bg-[#EFF6FF] dark:bg-blue-950/40 px-2.5 py-1 text-xs font-semibold text-[#2563EB] dark:text-blue-400">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingBanner ? 'Mengunggah...' : 'Upload Banner Sendiri'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      disabled={uploadingBanner}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleUploadBrandingMedia('banner', file);
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustBannerUrl('/src/assets/images/hero_banner_ruang_belajar_1795836001430.jpg')}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs text-[#475569] dark:text-slate-300"
                  >
                    Banner Ruang Belajar Default
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustBannerUrl('/src/assets/images/thumb_edukasi_interaktif_1795836001911.jpg')}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs text-[#475569] dark:text-slate-300"
                  >
                    Banner Edukasi Interaktif
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Judul Sambutan Halaman Depan
                </label>
                <input
                  type="text"
                  value={custHeadline}
                  onChange={(e) => setCustHeadline(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                  Subjudul Sambutan
                </label>
                <textarea
                  rows={2}
                  value={custSubheadline}
                  onChange={(e) => setCustSubheadline(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#172554] dark:text-slate-100">Warna, Template & Elemen</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Warna Utama
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={custPrimary}
                      onChange={(e) => setCustPrimary(e.target.value)}
                      className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={custPrimary}
                      onChange={(e) => setCustPrimary(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Warna Sekunder
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={custSecondary}
                      onChange={(e) => setCustSecondary(e.target.value)}
                      className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={custSecondary}
                      onChange={(e) => setCustSecondary(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Warna Aksen
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={custAccent}
                      onChange={(e) => setCustAccent(e.target.value)}
                      className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={custAccent}
                      onChange={(e) => setCustAccent(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Template Tampilan
                  </label>
                  <select
                    value={custTemplate}
                    onChange={(e) => setCustTemplate(e.target.value as TemplateVariant)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  >
                    <option value="minimalist">Minimalis Premium</option>
                    <option value="editorial">Editorial Akademik</option>
                    <option value="warm_studio">Warm Studio</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172554] dark:text-slate-300 mb-1.5">
                    Mode Tema Bawaan
                  </label>
                  <select
                    value={custDefaultMode}
                    onChange={(e) => setCustDefaultMode(e.target.value as 'light' | 'dark')}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-[#172554] dark:text-slate-100"
                  >
                    <option value="light">Mode Terang (Light)</option>
                    <option value="dark">Mode Gelap (Dark)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center gap-2 text-xs text-[#172554] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={custShowBanner}
                    onChange={(e) => setCustShowBanner(e.target.checked)}
                  />
                  <span>Tampilkan Banner Halaman Utama</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[#172554] dark:text-slate-200">
                  <input type="checkbox" checked={custShowAi} onChange={(e) => setCustShowAi(e.target.checked)} />
                  <span>Aktifkan Panel AI Assistant</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[#172554] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={custShowStats}
                    onChange={(e) => setCustShowStats(e.target.checked)}
                  />
                  <span>Tampilkan Kartu Statistik</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[#172554] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={custShowActivity}
                    onChange={(e) => setCustShowActivity(e.target.checked)}
                  />
                  <span>Tampilkan Aktivitas Terbaru</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingCust}
              className="rounded-lg px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: custSecondary }}
            >
              {savingCust ? 'Menyimpan Perubahan...' : 'Simpan & Terapkan ke Platform'}
            </button>
          </div>

          {/* Live Preview */}
          <div className="lg:col-span-5">
            <div className="sticky top-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <p className="text-xs font-semibold text-[#475569] dark:text-slate-400">Pratinjau Langsung</p>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-[#FAFAF8] dark:bg-slate-950 p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  {custLogoUrl ? (
                    <img
                      src={custLogoUrl}
                      alt={custPlatformName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: custPrimary }}
                    >
                      <BookOpen className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#172554] dark:text-slate-100 truncate">{custPlatformName}</p>
                    <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate">{custTagline}</p>
                  </div>
                </div>

                {custShowBanner && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                    {custBannerUrl && (
                      <img
                        src={custBannerUrl}
                        alt="Pratinjau banner"
                        referrerPolicy="no-referrer"
                        className="h-28 w-full object-cover rounded-md"
                      />
                    )}
                    <p className="text-sm font-bold text-[#172554] dark:text-slate-100">{custHeadline}</p>
                    <p className="text-xs text-[#475569] dark:text-slate-400 line-clamp-2">{custSubheadline}</p>
                    <span
                      className="inline-block rounded-md px-3 py-1.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: custSecondary }}
                    >
                      Tombol Aksi Utama
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </form>
      </div>
    );
  }

  if (activeTab === 'handouts') {
    return <PrintableMaterialsView />;
  }

  if (activeTab === 'schedules') {
    return <ScheduleManagerView />;
  }

  if (activeTab === 'achievements') {
    return <LearningAchievementsView />;
  }

  if (activeTab === 'leave-requests') {
    return <LeaveRequestsView />;
  }

  if (activeTab === 'emergency-calls') {
    return <EmergencyCallView initialParentId={callTargetParentId} />;
  }

  if (activeTab === 'birthdays') {
    return <BirthdaySection />;
  }

  if (activeTab === 'calendar') {
    return <AnnualCalendarView />;
  }

  // ==================== PLATFORM SETTINGS & ADMIN PROFILE ====================
  return <ProfileSection />;
}
