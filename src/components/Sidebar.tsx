import React from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Cake,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Gamepad2,
  GraduationCap,
  History,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Moon,
  Paintbrush,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  PlusCircle,
  Printer,
  School,
  Settings,
  Shield,
  Sun,
  UserCheck,
  UserCog,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { UserAvatar } from './UserAvatar.tsx';
import type { UserRole } from '../types/index.ts';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function getMenuForRole(role: UserRole): NavItem[] {
  switch (role) {
    case 'admin':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'users', label: 'Manajemen Pengguna', icon: Users },
        { id: 'admins', label: 'Data Administrator', icon: Shield },
        { id: 'teachers', label: 'Data Guru', icon: UserCheck },
        { id: 'parents', label: 'Data Orang Tua & Anak', icon: UserCog },
        { id: 'students', label: 'Data Siswa', icon: GraduationCap },
        { id: 'subjects', label: 'Mata Pelajaran', icon: BookOpen },
        { id: 'classes', label: 'Kelas', icon: School },
        { id: 'mentor-groups', label: 'Kelompok Pendampingan', icon: UsersRound },
        { id: 'schedules', label: 'Jadwal Siswa', icon: CalendarClock },
        { id: 'lessons', label: 'Manajemen Materi', icon: Library },
        { id: 'handouts', label: 'Materi Cetak', icon: Printer },
        { id: 'achievements', label: 'Capaian Belajar', icon: Award },
        { id: 'leave-requests', label: 'Pengajuan Izin', icon: ClipboardList },
        { id: 'emergency-calls', label: 'Panggilan Wali', icon: PhoneCall },
        { id: 'birthdays', label: 'Ulang Tahun & Ucapan', icon: Cake },
        { id: 'calendar', label: 'Kalender Setahun', icon: Calendar },
        { id: 'activities', label: 'Aktivitas Pembelajaran', icon: Activity },
        { id: 'reports', label: 'Laporan', icon: BarChart3 },
        { id: 'customizer', label: 'Website Customizer', icon: Paintbrush },
        { id: 'settings', label: 'Pengaturan Platform', icon: Settings },
      ];
    case 'teacher':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'mentor-groups', label: 'Kelompok Saya', icon: UsersRound },
        { id: 'my-classes', label: 'Kelas Saya', icon: School },
        { id: 'schedules', label: 'Jadwal Siswa', icon: CalendarClock },
        { id: 'subjects', label: 'Mata Pelajaran', icon: BookOpen },
        { id: 'lessons', label: 'Materi Pembelajaran', icon: Library },
        { id: 'handouts', label: 'File & Lembar Cetak', icon: Printer },
        { id: 'add-lesson', label: 'Tambah Materi', icon: PlusCircle },
        { id: 'quizzes', label: 'Kuis dan Evaluasi', icon: ClipboardCheck },
        { id: 'games', label: 'Game Edukasi', icon: Gamepad2 },
        { id: 'students', label: 'Daftar Siswa', icon: GraduationCap },
        { id: 'achievements', label: 'Capaian & Laporan', icon: Award },
        { id: 'results', label: 'Hasil Pembelajaran', icon: BarChart3 },
        { id: 'leave-requests', label: 'Izin & Alasan', icon: ClipboardList },
        { id: 'emergency-calls', label: 'Panggilan Wali', icon: PhoneCall },
        { id: 'birthdays', label: 'Ulang Tahun & Ucapan', icon: Cake },
        { id: 'calendar', label: 'Kalender Setahun', icon: Calendar },
        { id: 'profile', label: 'Profil Saya', icon: UserCheck },
      ];
    case 'parent':
      return [
        { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
        { id: 'child-profile', label: 'Profil Anak', icon: GraduationCap },
        { id: 'schedules', label: 'Jadwal Anak', icon: CalendarClock },
        { id: 'lessons', label: 'Pilih Materi', icon: Library },
        { id: 'handouts', label: 'File & Lembar Cetak', icon: Printer },
        { id: 'subjects', label: 'Mata Pelajaran', icon: BookOpen },
        { id: 'achievements', label: 'Laporan & Capaian', icon: Award },
        { id: 'activities', label: 'Aktivitas Belajar', icon: Activity },
        { id: 'progress', label: 'Perkembangan Anak', icon: BarChart3 },
        { id: 'history', label: 'Riwayat Belajar', icon: History },
        { id: 'leave-requests', label: 'Pengajuan Izin', icon: ClipboardList },
        { id: 'emergency-calls', label: 'Panggilan Sekolah', icon: PhoneCall },
        { id: 'birthdays', label: 'Ulang Tahun', icon: Cake },
        { id: 'calendar', label: 'Kalender Setahun', icon: Calendar },
        { id: 'profile', label: 'Profil Saya', icon: UserCheck },
      ];
    case 'student':
      return [
        { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
        { id: 'schedules', label: 'Jadwal Saya', icon: CalendarClock },
        { id: 'subjects', label: 'Mata Pelajaran', icon: BookOpen },
        { id: 'lessons', label: 'Materi Saya', icon: Library },
        { id: 'handouts', label: 'Lembar Cetak', icon: Printer },
        { id: 'quizzes', label: 'Latihan', icon: FileText },
        { id: 'games', label: 'Permainan', icon: Gamepad2 },
        { id: 'achievements', label: 'Pencapaian', icon: Award },
        { id: 'leave-requests', label: 'Pengajuan Izin', icon: ClipboardList },
        { id: 'calendar', label: 'Kalender Setahun', icon: Calendar },
        { id: 'profile', label: 'Profil Saya', icon: UserCheck },
      ];
  }
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  teacher: 'Guru',
  parent: 'Orang Tua',
  student: 'Siswa',
};

interface SidebarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenMobile: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenMobile,
}: SidebarProps) {
  const { user, logout } = useAuth();
  const { platform, darkMode, toggleDarkMode } = useTheme();

  if (!user) return null;
  const baseMenuItems = getMenuForRole(user.role);
  const menuItems =
    user.role === 'admin' && !user.is_core_admin
      ? baseMenuItems.filter((item) => item.id !== 'customizer')
      : baseMenuItems;
  const mobileBottomItems =
    user.role === 'admin'
      ? [
          menuItems.find((m) => m.id === 'dashboard')!,
          menuItems.find((m) => m.id === 'users')!,
          menuItems.find((m) => m.id === 'teachers')!,
          menuItems.find((m) => m.id === 'lessons')!,
        ].filter(Boolean)
      : menuItems.slice(0, 4);

  const shortMobileLabel = (item: NavItem) => {
    if (item.id === 'users') return 'Pengguna';
    if (item.id === 'teachers') return 'Guru';
    if (item.id === 'lessons') return 'Materi';
    return item.label.split(' ')[0];
  };

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          {platform.logo_url ? (
            <img
              src={platform.logo_url}
              alt={platform.platform_name}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: 'var(--brand-primary, #172554)' }}
            >
              <BookOpen className="w-4 h-4" />
            </div>
          )}
          {(!collapsed || isMobileDrawer) && (
            <span className="text-base font-bold tracking-tight text-[#172554] dark:text-slate-100 truncate">
              {platform.platform_name}
            </span>
          )}
        </div>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-[#172554] dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1" aria-label="Menu utama">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                if (isMobileDrawer) onCloseMobile();
              }}
              title={collapsed && !isMobileDrawer ? item.label : undefined}
              className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#EFF6FF] dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400'
                  : 'text-[#475569] dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-[#172554] dark:hover:text-slate-100'
              } ${collapsed && !isMobileDrawer ? 'justify-center px-2' : ''}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobileDrawer) && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Bottom Controls: Theme + User Profile */}
      <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
        <button
          type="button"
          onClick={toggleDarkMode}
          title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
          className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
            collapsed && !isMobileDrawer ? 'justify-center px-2' : ''
          }`}
        >
          {darkMode ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
          {(!collapsed || isMobileDrawer) && <span>{darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>}
        </button>

        <div
          className={`flex items-center gap-2.5 rounded-lg p-2 bg-[#FAFAF8] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 ${
            collapsed && !isMobileDrawer ? 'justify-center' : ''
          }`}
        >
          <UserAvatar avatarUrl={user.avatar_url} name={user.full_name} role={user.role} size="sm" />
          {(!collapsed || isMobileDrawer) && (
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#172554] dark:text-slate-100 truncate">{user.full_name}</p>
              <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate">
                {user.role === 'admin' && user.is_core_admin ? 'Administrator Inti' : ROLE_LABELS[user.role]}
              </p>
            </div>
          )}
          {(!collapsed || isMobileDrawer) && (
            <button
              type="button"
              onClick={logout}
              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-white dark:hover:bg-slate-800 transition-colors"
              title="Keluar"
              aria-label="Keluar dari akun"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={onCloseMobile} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Mobile Bottom Navigation (compact <= 15% viewport height) */}
      <nav
        aria-label="Navigasi cepat seluler"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 px-2 py-1.5 flex items-center justify-around"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-lg min-w-[56px] text-[11px] font-medium ${
                active ? 'text-[#2563EB] dark:text-blue-400' : 'text-[#475569] dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[64px]">{shortMobileLabel(item)}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenMobile}
          className="flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-lg min-w-[56px] text-[11px] font-medium text-[#475569] dark:text-slate-400"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </nav>
    </>
  );
}
