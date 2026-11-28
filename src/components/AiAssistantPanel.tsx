import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bot, Send, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { AiChatMessage, UserRole } from '../types/index.ts';

interface AiAssistantPanelProps {
  open: boolean;
  onClose: () => void;
}

const SUGGESTIONS_BY_ROLE: Record<UserRole, string[]> = {
  student: [
    'Jelaskan konsep pecahan dengan contoh kehidupan sehari-hari',
    'Bagaimana cara memahami proses fotosintesis dengan cepat?',
    'Berikan tips belajar efektif sebelum kuis matematika',
  ],
  teacher: [
    'Buatkan 3 ide aktivitas kelas interaktif untuk materi IPA SD',
    'Rekomendasikan struktur materi tautan yang menarik bagi siswa',
    'Bagaimana cara mengevaluasi pemahaman siswa secara ringkas?',
  ],
  parent: [
    'Bagaimana cara mendampingi anak belajar di rumah tanpa stres?',
    'Jelaskan cara memantau perkembangan literasi anak',
    'Tips membangun rutinitas belajar harian yang konsisten',
  ],
  admin: [
    'Bagaimana strategi meningkatkan keaktifan guru dan siswa di LMS?',
    'Checklist kurasi tautan materi pembelajaran yang aman',
    'Cara menyusun laporan perkembangan belajar bulanan yang efektif',
  ],
};

export function AiAssistantPanel({ open, onClose }: AiAssistantPanelProps) {
  const { user, apiFetch } = useAuth();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !user) return;
    let active = true;
    apiFetch<{ configured: boolean }>('/api/ai/status')
      .then((res) => {
        if (active) setConfigured(res.configured);
      })
      .catch(() => {
        if (active) setConfigured(false);
      });
    return () => {
      active = false;
    };
  }, [open, user, apiFetch]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  if (!open || !user) return null;

  const suggestions = SUGGESTIONS_BY_ROLE[user.role];

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending || configured === false) return;

    setErrorMsg(null);
    const userMsg: AiChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!promptText) setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{ reply: string; configured: boolean }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const assistantMsg: AiChatMessage = {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: res.reply,
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghubungi AI Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend();
  };

  return (
    <aside
      aria-label="Panel AI Assistant"
      className="fixed inset-y-0 right-0 z-40 w-full sm:w-[340px] xl:static xl:w-[340px] xl:shrink-0 h-screen flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
          >
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#172554] dark:text-slate-100 truncate">AI Assistant</h2>
            <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate">Pendamping belajar Ruang Belajar</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-slate-400 hover:text-[#172554] dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          aria-label="Tutup panel AI"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Conversation Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {configured === null && (
          <div className="space-y-3 animate-pulse">
            <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 w-3/4" />
          </div>
        )}

        {configured === false && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>AI Assistant Belum Diaktifkan</span>
            </div>
            <p className="text-xs text-amber-900/90 dark:text-amber-200/80 leading-relaxed">
              Layanan AI belum terhubung karena kunci API AI pada server belum dikonfigurasi. Setelah dikonfigurasi di
              pengaturan Secrets server, Anda dapat langsung berdiskusi dengan AI Assistant di panel ini.
            </p>
          </div>
        )}

        {configured === true && messages.length === 0 && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#EFF6FF] dark:bg-slate-800/80 p-4 text-xs text-[#172554] dark:text-slate-200 leading-relaxed">
              Halo <strong>{user.full_name}</strong>, ada materi atau topik belajar yang ingin kita bahas hari ini?
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#475569] dark:text-slate-400">Saran pertanyaan:</p>
              <div className="space-y-2">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => handleSend(suggestion)}
                    className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-xs text-[#172554] dark:text-slate-200 hover:bg-[#EFF6FF]/60 dark:hover:bg-slate-800 transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'text-white'
                  : 'bg-[#FAFAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-100'
              }`}
              style={msg.role === 'user' ? { backgroundColor: 'var(--brand-secondary, #2563EB)' } : undefined}
            >
              {msg.content}
            </div>
            <span className="mt-1 text-[10px] font-mono tabular-nums text-slate-400">{msg.timestamp}</span>
          </div>
        ))}

        {sending && (
          <div className="flex items-start">
            <div className="rounded-xl bg-[#FAFAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs text-[#475569] dark:text-slate-400">
              Sedang menyusun jawaban...
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={configured === false || sending}
            placeholder={configured === false ? 'AI belum diaktifkan' : 'Tulis pertanyaan Anda...'}
            className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#172554] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={configured === false || sending || !input.trim()}
            className="p-2.5 rounded-lg text-white transition-opacity hover:opacity-90 disabled:opacity-40 shrink-0"
            style={{ backgroundColor: 'var(--brand-secondary, #2563EB)' }}
            aria-label="Kirim pesan"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
