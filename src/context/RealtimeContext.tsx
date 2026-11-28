import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../components/Toast.tsx';
import type { BirthdayEntry, EmergencyCallItem, NotificationItem } from '../types/index.ts';

interface BirthdaysState {
  today: BirthdayEntry[];
  upcoming: BirthdayEntry[];
  all: BirthdayEntry[];
}

interface RealtimeContextValue {
  wsConnected: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  calls: EmergencyCallItem[];
  activeIncomingCall: EmergencyCallItem | null;
  birthdays: BirthdaysState;
  notificationPermission: NotificationPermission | 'unsupported';
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  acknowledgeCall: (callId: number) => Promise<void>;
  endCall: (callId: number) => Promise<void>;
  dismissIncomingOverlay: () => void;
  refreshNotifications: () => Promise<void>;
  refreshCalls: () => Promise<void>;
  refreshBirthdays: () => Promise<void>;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

function playAlertTone(urgent: boolean) {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const notes = urgent ? [880, 1046.5, 880, 1046.5] : [659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // ignore autoplay restriction before user gesture
  }
}

async function showDeviceNotification(title: string, body: string, urgent = false) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions & { vibrate?: number[] } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: urgent ? 'ruang-belajar-urgent-call' : `ruang-belajar-${Date.now()}`,
    requireInteraction: urgent,
    vibrate: urgent ? [280, 100, 280, 100, 280] : [160, 80, 160],
    data: { url: '/' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, options);
        return;
      }
    }
    new Notification(title, options);
  } catch {
    // ignore browser notification errors
  }
}

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { user, token, apiFetch } = useAuth();
  const { showToast } = useToast();

  const [wsConnected, setWsConnected] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [calls, setCalls] = useState<EmergencyCallItem[]>([]);
  const [dismissedCallIds, setDismissedCallIds] = useState<Set<number>>(new Set());
  const [birthdays, setBirthdays] = useState<BirthdaysState>({ today: [], upcoming: [], all: [] });
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const reconnectAttemptRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const seenCallIdsRef = useRef<Set<number>>(new Set());

  const refreshNotifications = useCallback(async () => {
    if (!token || user?.status !== 'approved') return;
    try {
      const data = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(data.notifications);
    } catch {
      // ignore transient error
    }
  }, [apiFetch, token, user?.status]);

  const refreshCalls = useCallback(async () => {
    if (!token || user?.status !== 'approved') return;
    try {
      const data = await apiFetch<{ calls: EmergencyCallItem[] }>('/api/calls');
      setCalls(data.calls);
      for (const c of data.calls) {
        seenCallIdsRef.current.add(c.id);
      }
    } catch {
      // ignore
    }
  }, [apiFetch, token, user?.status]);

  const refreshBirthdays = useCallback(async () => {
    if (!token || user?.status !== 'approved') return;
    try {
      const data = await apiFetch<BirthdaysState>('/api/birthdays');
      setBirthdays(data);
    } catch {
      // ignore
    }
  }, [apiFetch, token, user?.status]);

  useEffect(() => {
    if (!token || !user || user.status !== 'approved') {
      setNotifications([]);
      setCalls([]);
      setBirthdays({ today: [], upcoming: [], all: [] });
      setWsConnected(false);
      return;
    }

    refreshNotifications();
    refreshCalls();
    refreshBirthdays();
  }, [token, user, refreshNotifications, refreshCalls, refreshBirthdays]);

  useEffect(() => {
    if (!token || !user || user.status !== 'approved') {
      return;
    }

    let unmounted = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttemptRef.current = 0;
        setWsConnected(true);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as { event: string; data: unknown };
          if (msg.event === 'notification:new') {
            const notif = msg.data as NotificationItem;
            setNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)].slice(0, 40));
            showToast(notif.title);
            showDeviceNotification(notif.title, notif.message, notif.title.toLowerCase().includes('darurat'));
          } else if (msg.event === 'call:incoming') {
            const call = msg.data as EmergencyCallItem;
            setCalls((prev) => [call, ...prev.filter((c) => c.id !== call.id)]);
            setDismissedCallIds((prev) => {
              const next = new Set(prev);
              next.delete(call.id);
              return next;
            });
            playAlertTone(call.severity === 'urgent');
            const notifTitle =
              call.severity === 'urgent'
                ? `Panggilan Darurat dari ${call.caller_name}`
                : `Panggilan Sekolah dari ${call.caller_name}`;
            const notifBody = `${call.reason}${call.student_name ? ` — Ananda ${call.student_name}` : ''}`;
            showDeviceNotification(notifTitle, notifBody, call.severity === 'urgent');
          } else if (msg.event === 'call:updated') {
            const call = msg.data as EmergencyCallItem;
            setCalls((prev) => prev.map((c) => (c.id === call.id ? call : c)));
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        wsRef.current = null;
        if (!unmounted) {
          const delay = Math.min(15000, 1500 * Math.pow(1.6, reconnectAttemptRef.current));
          reconnectAttemptRef.current += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [token, user, showToast]);

  const requestNotificationPermission = async (): Promise<NotificationPermission | 'unsupported'> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      await showDeviceNotification(
        'Notifikasi Ruang Belajar Aktif',
        'Anda akan menerima pemberitahuan panggilan wali santri, pengumuman, dan ulang tahun.'
      );
      showToast('Notifikasi perangkat berhasil diaktifkan.');
    } else if (perm === 'denied') {
      showToast('Izin notifikasi ditolak di pengaturan browser.', 'error');
    }
    return perm;
  };

  const markNotificationRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  const markAllNotificationsRead = async () => {
    const unread = notifications.filter((n) => !n.is_read);
    await Promise.all(unread.map((n) => apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {})));
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  const acknowledgeCall = async (callId: number) => {
    const res = await apiFetch<{ call: EmergencyCallItem }>(`/api/calls/${callId}/acknowledge`, {
      method: 'PATCH',
    });
    setCalls((prev) => prev.map((c) => (c.id === callId ? res.call : c)));
    showToast('Panggilan telah dikonfirmasi ke pihak sekolah.');
  };

  const endCall = async (callId: number) => {
    const res = await apiFetch<{ call: EmergencyCallItem }>(`/api/calls/${callId}/end`, {
      method: 'PATCH',
    });
    setCalls((prev) => prev.map((c) => (c.id === callId ? res.call : c)));
    showToast('Panggilan selesai ditutup.');
  };

  const activeIncomingCall =
    user?.role === 'parent'
      ? calls.find((c) => c.target_parent_id === user.id && c.status === 'ringing' && !dismissedCallIds.has(c.id)) ??
        null
      : null;

  const dismissIncomingOverlay = () => {
    if (activeIncomingCall) {
      setDismissedCallIds((prev) => new Set(prev).add(activeIncomingCall.id));
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <RealtimeContext.Provider
      value={{
        wsConnected,
        notifications,
        unreadCount,
        calls,
        activeIncomingCall,
        birthdays,
        notificationPermission,
        requestNotificationPermission,
        markNotificationRead,
        markAllNotificationsRead,
        acknowledgeCall,
        endCall,
        dismissIncomingOverlay,
        refreshNotifications,
        refreshCalls,
        refreshBirthdays,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used inside RealtimeProvider');
  return ctx;
}
