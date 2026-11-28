import { useEffect, useState } from 'react';
import { Bot, Menu } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider, useTheme } from './context/ThemeContext.tsx';
import { RealtimeProvider } from './context/RealtimeContext.tsx';
import { ToastProvider } from './components/Toast.tsx';
import { AuthPage } from './components/AuthPage.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { AiAssistantPanel } from './components/AiAssistantPanel.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { IncomingCallOverlay, NotificationBellButton } from './components/RealtimeOverlayAndBell.tsx';
import { AdminViews } from './components/views/AdminViews.tsx';
import { TeacherViews } from './components/views/TeacherViews.tsx';
import { ParentViews } from './components/views/ParentViews.tsx';
import { StudentViews } from './components/views/StudentViews.tsx';

function WorkspaceShell() {
  const { user } = useAuth();
  const { platform } = useTheme();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiPanelOpen, setAiPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );

  useEffect(() => {
    setActiveTab('dashboard');
  }, [user?.id, user?.role]);

  if (!user || user.status !== 'approved') {
    return <AuthPage />;
  }

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const showAiFeature = Boolean(platform.show_ai_panel);

  return (
    <div
      className={`min-h-screen flex bg-[#FAFAF8] dark:bg-slate-950 text-[#172554] dark:text-slate-100 ${
        platform.template_variant === 'warm_studio' ? 'bg-[#F8F6F2]' : ''
      }`}
    >
      {/* Left Column: Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenMobile={() => setMobileMenuOpen(true)}
      />

      {/* Middle Column: Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Top Greeting Header */}
        <header className="sticky top-0 z-20 bg-[#FAFAF8]/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[#172554] dark:text-slate-200"
                aria-label="Buka navigasi"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#172554] dark:text-slate-100 truncate">
                  Halo, {user.full_name}
                </h1>
                <p className="text-xs text-[#475569] dark:text-slate-400 truncate">
                  {todayFormatted} · {platform.tagline}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton />
              <NotificationBellButton />
              {showAiFeature && !aiPanelOpen && (
                <button
                  type="button"
                  onClick={() => setAiPanelOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-[#172554] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0 whitespace-nowrap"
                >
                  <Bot className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
                  <span className="hidden sm:inline">AI Assistant</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Active Role Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-6xl w-full mx-auto">
          {user.role === 'admin' && <AdminViews activeTab={activeTab} onNavigate={setActiveTab} />}
          {user.role === 'teacher' && <TeacherViews activeTab={activeTab} onNavigate={setActiveTab} />}
          {user.role === 'parent' && <ParentViews activeTab={activeTab} onNavigate={setActiveTab} />}
          {user.role === 'student' && <StudentViews activeTab={activeTab} onNavigate={setActiveTab} />}
        </main>
      </div>

      {/* Right Column: AI Assistant Panel */}
      {showAiFeature && <AiAssistantPanel open={aiPanelOpen} onClose={() => setAiPanelOpen(false)} />}

      {/* Live Incoming School Call Overlay for Parents */}
      <IncomingCallOverlay />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <RealtimeProvider>
            <WorkspaceShell />
          </RealtimeProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
