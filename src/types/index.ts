export type UserRole = 'admin' | 'teacher' | 'parent' | 'student';
export type AccountStatus = 'pending' | 'approved' | 'rejected';
export type LessonStatus = 'draft' | 'published';
export type MaterialType = 'Website' | 'Video' | 'Dokumen PDF' | 'Canva' | 'Kuis' | 'Game Edukasi' | 'Google Drive' | 'Lainnya';
export type TemplateVariant = 'minimalist' | 'editorial' | 'warm_studio';

export interface UserProfile {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  status: AccountStatus;
  avatar_url: string | null;
  phone: string | null;
  bio: string | null;
  grade_level: string | null;
  birth_date?: string | null;
  created_at: string;
  updated_at: string;
  is_core_admin?: boolean;
  linked_child?: UserProfile | null;
  linked_parent?: UserProfile | null;
  mentor_info?: {
    group_id: number;
    group_name: string;
    teacher_id: number | null;
    teacher_name: string | null;
    teacher_email: string | null;
    teacher_phone: string | null;
    teacher_avatar_url?: string | null;
  } | null;
}

export interface Subject {
  id: number;
  name: string;
  description: string;
  icon_name: string;
  thumbnail_url: string | null;
  is_active: number;
  lesson_count?: number;
  created_at: string;
  updated_at: string;
}

export interface LearningClass {
  id: number;
  name: string;
  grade_level: string;
  description: string;
  teacher_id: number | null;
  teacher_name?: string | null;
  student_count?: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface Lesson {
  id: number;
  title: string;
  description: string;
  subject_id: number;
  subject_name?: string;
  class_id: number | null;
  class_name?: string | null;
  thumbnail_url: string | null;
  external_url: string;
  material_type: MaterialType;
  grade_level: string | null;
  status: LessonStatus;
  created_by: number | null;
  creator_name?: string | null;
  access_count?: number;
  my_progress_status?: 'in_progress' | 'completed' | null;
  created_at: string;
  updated_at: string;
}

export interface LessonAccessLog {
  id: number;
  lesson_id: number;
  lesson_title: string;
  subject_name: string;
  material_type: string;
  external_url: string;
  user_id: number;
  user_name: string;
  user_role: UserRole;
  student_id: number | null;
  student_name?: string | null;
  accessed_at: string;
}

export interface StudentProgressItem {
  id: number;
  lesson_id: number;
  lesson_title: string;
  subject_id: number;
  subject_name: string;
  material_type: string;
  student_id: number;
  student_name?: string;
  status: 'in_progress' | 'completed';
  score: number | null;
  completed_at: string | null;
  updated_at: string;
}

export interface PlatformSettings {
  id: number;
  platform_name: string;
  tagline: string;
  logo_url: string | null;
  hero_banner_url: string | null;
  welcome_headline: string;
  welcome_subheadline: string;
  show_hero_banner: number;
  show_ai_panel: number;
  show_stats_cards: number;
  show_recent_activity: number;
  template_variant: TemplateVariant;
  updated_at: string;
}

export interface ThemeSettings {
  id: number;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  default_mode: 'light' | 'dark';
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface AccountApprovalItem {
  id: number;
  user_id: number;
  email: string;
  full_name: string;
  role: UserRole;
  status: AccountStatus;
  grade_level: string | null;
  phone: string | null;
  notes: string | null;
  created_at: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export type ScheduleDay = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Minggu';

export interface StudentSchedule {
  id: number;
  title: string;
  class_id: number | null;
  class_name?: string | null;
  student_id: number | null;
  student_name?: string | null;
  parent_name?: string | null;
  subject_id: number | null;
  subject_name?: string | null;
  day_of_week: ScheduleDay;
  start_time: string;
  end_time: string;
  room_or_link: string | null;
  notes: string;
  created_by: number | null;
  creator_name?: string | null;
  created_at: string;
}

export type CompetencyLevel = 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pendampingan';

export interface LearningAchievement {
  id: number;
  student_id: number;
  student_name?: string;
  parent_name?: string | null;
  subject_id: number | null;
  subject_name?: string | null;
  teacher_id: number | null;
  teacher_name?: string | null;
  title: string;
  competency_level: CompetencyLevel;
  score: number | null;
  period: string;
  notes: string;
  home_guidance?: string;
  assessed_at: string;
  created_at: string;
}

export type LeaveCategory = 'Sakit' | 'Izin Pribadi' | 'Dinas / Tugas Luar' | 'Keperluan Keluarga' | 'Lainnya';

export interface LeaveRequest {
  id: number;
  requester_id: number;
  requester_name?: string;
  requester_role?: UserRole;
  target_student_id: number | null;
  target_student_name?: string | null;
  group_name?: string | null;
  category: LeaveCategory;
  start_date: string;
  end_date: string;
  reason: string;
  status: AccountStatus;
  reviewed_by: number | null;
  reviewer_name?: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export type CalendarEventCategory =
  | 'Hari Besar / Nasional'
  | 'Hari Libur'
  | 'Ujian & Evaluasi'
  | 'Kegiatan Sekolah'
  | 'Pengingat Guru';

export interface AcademicCalendarEvent {
  id: number;
  title: string;
  event_date: string;
  end_date: string | null;
  category: CalendarEventCategory;
  description: string;
  remind_days_before: number;
  created_by: number | null;
  creator_name?: string | null;
  created_at: string;
}

export interface MentorGroupMember {
  id: number;
  group_id: number;
  parent_id: number;
  parent_name: string;
  parent_email: string;
  parent_phone: string | null;
  child_id: number;
  child_name: string;
  child_avatar_url?: string | null;
  child_grade_level: string | null;
  child_birth_date?: string | null;
  child_bio: string | null;
  created_at: string;
}

export interface MentorGroup {
  id: number;
  name: string;
  teacher_id: number | null;
  teacher_name?: string | null;
  teacher_email?: string | null;
  description: string;
  member_count?: number;
  members?: MentorGroupMember[];
  created_at: string;
}

export type HandoutFileExt = 'pdf' | 'docx' | 'doc' | 'jpg' | 'jpeg';

export interface LearningHandout {
  id: number;
  title: string;
  description: string;
  subject_id: number | null;
  subject_name?: string | null;
  group_id: number | null;
  group_name?: string | null;
  student_id: number | null;
  student_name?: string | null;
  parent_name?: string | null;
  file_name: string;
  file_ext: HandoutFileExt;
  mime_type: string;
  file_size: number;
  uploaded_by: number | null;
  uploader_name?: string | null;
  created_at: string;
}

export type ScheduleImageExt = 'jpg' | 'jpeg' | 'png' | 'webp';

export interface ScheduleImage {
  id: number;
  title: string;
  period_label: string;
  description: string;
  class_id: number | null;
  class_name?: string | null;
  group_id: number | null;
  group_name?: string | null;
  student_id: number | null;
  student_name?: string | null;
  parent_name?: string | null;
  file_name: string;
  file_ext: ScheduleImageExt;
  mime_type: string;
  file_size: number;
  uploaded_by: number | null;
  uploader_name?: string | null;
  created_at: string;
}

export type EmergencyCallSeverity = 'urgent' | 'info';
export type EmergencyCallStatus = 'ringing' | 'acknowledged' | 'ended';

export interface EmergencyCallItem {
  id: number;
  caller_id: number;
  caller_name: string;
  caller_role: UserRole;
  caller_avatar_url?: string | null;
  caller_phone: string | null;
  target_parent_id: number;
  target_parent_name: string;
  target_parent_phone: string | null;
  target_parent_avatar_url?: string | null;
  student_id: number | null;
  student_name?: string | null;
  student_avatar_url?: string | null;
  severity: EmergencyCallSeverity;
  reason: string;
  status: EmergencyCallStatus;
  created_at: string;
  acknowledged_at: string | null;
  ended_at: string | null;
}

export interface BirthdayEntry {
  user_id: number;
  full_name: string;
  role: UserRole;
  avatar_url: string | null;
  birth_date: string;
  age_turning: number | null;
  days_until: number;
  is_today: boolean;
  parent_id?: number | null;
  parent_name?: string | null;
  grade_level?: string | null;
  greeted_this_year?: boolean;
}
