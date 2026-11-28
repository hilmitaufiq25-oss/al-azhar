import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { PlatformSettings, ThemeSettings } from '../types/index.ts';

interface ThemeContextValue {
  platform: PlatformSettings;
  theme: ThemeSettings;
  needsAdminSetup: boolean;
  requiresBootstrapPasscode: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  setDarkMode: (val: boolean) => void;
  refreshPublicConfig: () => Promise<void>;
  applyPlatformAndTheme: (platform: PlatformSettings, theme: ThemeSettings) => void;
  markAdminClaimed: () => void;
}

const DEFAULT_PLATFORM: PlatformSettings = {
  id: 1,
  platform_name: 'Ruang Belajar',
  tagline: 'Belajar Seru, Tumbuh Bersama!',
  logo_url: null,
  hero_banner_url: '/src/assets/images/hero_banner_ruang_belajar_1795836001430.jpg',
  welcome_headline: 'Belajar Seru, Tumbuh Bersama!',
  welcome_subheadline:
    'Platform pembelajaran digital terkurasi untuk siswa, guru, orang tua, dan administrator sekolah.',
  show_hero_banner: 1,
  show_ai_panel: 1,
  show_stats_cards: 1,
  show_recent_activity: 1,
  template_variant: 'minimalist',
  updated_at: '',
};

const DEFAULT_THEME: ThemeSettings = {
  id: 1,
  primary_color: '#172554',
  secondary_color: '#2563EB',
  accent_color: '#16A34A',
  default_mode: 'light',
  updated_at: '',
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [platform, setPlatform] = useState<PlatformSettings>(DEFAULT_PLATFORM);
  const [theme, setTheme] = useState<ThemeSettings>(DEFAULT_THEME);
  const [needsAdminSetup, setNeedsAdminSetup] = useState<boolean>(false);
  const [requiresBootstrapPasscode, setRequiresBootstrapPasscode] = useState<boolean>(false);
  const [darkMode, setDarkModeState] = useState<boolean>(false);
  const [userOverrodeMode, setUserOverrodeMode] = useState<boolean>(false);

  const applyCssVariables = useCallback((p: PlatformSettings, t: ThemeSettings) => {
    const root = document.documentElement;
    root.style.setProperty('--brand-primary', t.primary_color || '#172554');
    root.style.setProperty('--brand-secondary', t.secondary_color || '#2563EB');
    root.style.setProperty('--brand-accent', t.accent_color || '#16A34A');
    document.title = `${p.platform_name} — ${p.tagline}`;
  }, []);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/platform/public');
      if (!res.ok) return;
      const data = await res.json();
      if (data.platform) setPlatform(data.platform);
      if (data.theme) {
        setTheme(data.theme);
        if (!userOverrodeMode) {
          setDarkModeState(data.theme.default_mode === 'dark');
        }
      }
      if (data.platform && data.theme) {
        applyCssVariables(data.platform, data.theme);
      }
      setNeedsAdminSetup(Boolean(data.needsAdminSetup));
      setRequiresBootstrapPasscode(Boolean(data.requiresBootstrapPasscode));
    } catch {
      // keep defaults if offline
    }
  }, [applyCssVariables, userOverrodeMode]);

  useEffect(() => {
    refreshPublicConfig();
  }, [refreshPublicConfig]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  const toggleDarkMode = () => {
    setUserOverrodeMode(true);
    setDarkModeState((prev) => !prev);
  };

  const setDarkMode = (val: boolean) => {
    setUserOverrodeMode(true);
    setDarkModeState(val);
  };

  const applyPlatformAndTheme = (nextPlatform: PlatformSettings, nextTheme: ThemeSettings) => {
    setPlatform(nextPlatform);
    setTheme(nextTheme);
    applyCssVariables(nextPlatform, nextTheme);
  };

  const markAdminClaimed = () => {
    setNeedsAdminSetup(false);
  };

  return (
    <ThemeContext.Provider
      value={{
        platform,
        theme,
        needsAdminSetup,
        requiresBootstrapPasscode,
        darkMode,
        toggleDarkMode,
        setDarkMode,
        refreshPublicConfig,
        applyPlatformAndTheme,
        markAdminClaimed,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
