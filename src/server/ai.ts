import { GoogleGenAI } from '@google/genai';
import type { UserRole } from '../types/index.ts';

export function isAiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 10 && key !== 'MY_GEMINI_API_KEY');
}

function getSystemInstruction(role: UserRole, userName: string): string {
  const base =
    'Anda adalah Asisten Belajar resmi pada platform pendidikan digital Ruang Belajar (tagline: Belajar Seru, Tumbuh Bersama!). Selalu jawab dalam Bahasa Indonesia yang ramah, jelas, terstruktur, dan mudah dipahami.';

  switch (role) {
    case 'student':
      return `${base} Pengguna saat ini adalah siswa bernama ${userName}. Bantu siswa memahami konsep pelajaran dengan bahasa sederhana, analogi sehari-hari, dan langkah-langkah belajar yang menyenangkan tanpa langsung memberikan jawaban mentah tanpa penjelasan.`;
    case 'teacher':
      return `${base} Pengguna saat ini adalah guru bernama ${userName}. Bantu guru merancang ide materi pembelajaran berbasis tautan, kuis evaluasi, aktivitas kelas, serta strategi pembelajaran yang efektif.`;
    case 'parent':
      return `${base} Pengguna saat ini adalah orang tua bernama ${userName}. Bantu orang tua memahami materi yang sedang dipelajari anak serta cara mendampingi anak belajar di rumah dengan positif.`;
    case 'admin':
      return `${base} Pengguna saat ini adalah administrator sekolah bernama ${userName}. Bantu administrator dalam tata kelola kurikulum digital, strategi pemanfaatan materi, dan evaluasi keaktifan belajar.`;
  }
}

export async function generateAiAssistantReply(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userRole: UserRole;
  userName: string;
}): Promise<string> {
  if (!isAiConfigured()) {
    throw new Error('AI_NOT_CONFIGURED');
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const conversationContext = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Pengguna' : 'Asisten'}: ${m.content}`)
    .join('\n');

  const prompt = conversationContext
    ? `Riwayat percakapan singkat:\n${conversationContext}\n\nPertanyaan terbaru:\n${params.message}`
    : params.message;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: getSystemInstruction(params.userRole, params.userName),
    },
  });

  return response.text?.trim() || 'Maaf, saya belum dapat menyusun jawaban saat ini. Silakan coba ajukan pertanyaan dengan kalimat lain.';
}
