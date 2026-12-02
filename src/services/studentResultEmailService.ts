import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { EMAIL_PATTERN } from './emailDigestService';

/** การตั้งค่าแจ้งผลถึงนักศึกษา (เก็บในตาราง email_digest_settings แถว id = 1) */
export interface StudentNotifySettings {
  enabled: boolean;
  sendTime: string;
  notifyApproved: boolean;
  notifyInterview: boolean;
  since: string | null;
  lastNotifyDate: string | null;
  lastNotifyAt: string | null;
  lastStatus: string | null;
  previewRequestedAt: string | null;
  lastRunAt: string | null;
  /** false = ยังไม่ได้รัน supabase/student_result_emails_test.sql */
  testColumnsReady: boolean;
  testEmail: string;
  testRunRequestedAt: string | null;
  /** เวอร์ชันของ Apps Script ที่ทำงานล่าสุด (null = ยังเป็นสคริปต์เวอร์ชันเก่า) */
  scriptVersion: string | null;
}

export type ResultKind = 'approved' | 'interview';

/** สถานะของแต่ละคนในคิว */
export type QueueState = 'will_send' | 'skipped' | 'no_email' | 'past_interview';

export interface ResultQueueItem {
  applicationId: string;
  trackingId: string;
  kind: ResultKind;
  signature: string;
  state: QueueState;
  /** เคยแจ้งนัดสัมภาษณ์ไปแล้ว รอบนี้จะเป็นอีเมล "เปลี่ยนแปลงนัด" */
  isChange: boolean;
  fullName: string;
  studentId: string;
  email: string;
  scholarshipName: string;
  interviewDate: string;
  interviewLocation: string;
  updatedAt: string;
}

export interface SentResultItem {
  id: number;
  kind: ResultKind;
  createdAt: string;
  fullName: string;
  scholarshipName: string;
}

interface DbCandidate {
  id: string;
  status: string;
  updated_at: string;
  form_data: Record<string, unknown> | null;
  program: { name: string } | null;
  student: { student_code: string | null; first_name: string; last_name: string; email: string | null } | null;
}

interface DbHandled {
  application_id: string;
  signature: string;
  kind: ResultKind;
  skipped: boolean;
}

const cleanName = (name: string) => name.replace(/\s*\([A-Z0-9-]+\)\s*$/, '').trim();

/** ต้องตรงกับ resultSignature_ ใน apps-script/Code.gs */
export const resultSignature = (kind: ResultKind, fd: Record<string, unknown>): string =>
  kind === 'approved'
    ? 'approved'
    : `interview|${String(fd.interviewDate || '')}|${String(fd.interviewLocation || '').trim()}`;

const kindOf = (dbStatus: string): ResultKind | null =>
  dbStatus === 'approved' ? 'approved' : dbStatus === 'interview_scheduled' ? 'interview' : null;

/** "2026-12-10T13:15" (เวลาไทย) → เวลาจริง */
const interviewTime = (value: string): number | null => {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return null;
  return Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+07:00`);
};

export const studentResultEmailService = {
  isAvailable: isSupabaseConfigured,

  /** คืนค่า null ถ้ายังไม่ได้รัน supabase/student_result_emails.sql */
  async getSettings(): Promise<StudentNotifySettings | null> {
    const { data, error } = await supabase
      .from('email_digest_settings')
      .select('student_notify_enabled, student_notify_time, student_notify_approved, student_notify_interview, student_notify_since, student_last_notify_date, student_last_notify_at, student_last_notify_status, student_preview_requested_at, last_run_at')
      .eq('id', 1)
      .maybeSingle();
    if (error || !data) {
      if (error) console.warn('โหลดการตั้งค่าแจ้งผลนักศึกษาไม่สำเร็จ:', error.message);
      return null;
    }
    const row = data as Record<string, unknown>;

    // ช่องทดสอบ (มีเมื่อรัน student_result_emails_test.sql แล้ว)
    const test = await supabase
      .from('email_digest_settings')
      .select('student_test_email, student_test_run_requested_at, student_script_version')
      .eq('id', 1)
      .maybeSingle();
    const testRow = (test.error ? null : test.data) as Record<string, unknown> | null;

    return {
      testColumnsReady: !!testRow,
      testEmail: String(testRow?.student_test_email || ''),
      testRunRequestedAt: (testRow?.student_test_run_requested_at as string) || null,
      scriptVersion: (testRow?.student_script_version as string) || null,
      enabled: Boolean(row.student_notify_enabled),
      sendTime: String(row.student_notify_time || '16:00'),
      notifyApproved: row.student_notify_approved !== false,
      notifyInterview: row.student_notify_interview !== false,
      since: (row.student_notify_since as string) || null,
      lastNotifyDate: (row.student_last_notify_date as string) || null,
      lastNotifyAt: (row.student_last_notify_at as string) || null,
      lastStatus: (row.student_last_notify_status as string) || null,
      previewRequestedAt: (row.student_preview_requested_at as string) || null,
      lastRunAt: (row.last_run_at as string) || null
    };
  },

  async saveSettings(
    input: { enabled: boolean; sendTime: string; notifyApproved: boolean; notifyInterview: boolean },
    wasEnabled: boolean
  ): Promise<boolean> {
    const update: Record<string, unknown> = {
      student_notify_enabled: input.enabled,
      student_notify_time: input.sendTime,
      student_notify_approved: input.notifyApproved,
      student_notify_interview: input.notifyInterview,
      updated_at: new Date().toISOString()
    };
    // เพิ่งเปิดใช้: แจ้งเฉพาะผลที่ตั้งหลังจากนี้ ไม่ส่งย้อนหลังทั้งหมด
    if (input.enabled && !wasEnabled) update.student_notify_since = new Date().toISOString();
    const { error } = await supabase.from('email_digest_settings').update(update).eq('id', 1);
    if (error) console.error('บันทึกการตั้งค่าแจ้งผลนักศึกษาไม่สำเร็จ:', error.message);
    return !error;
  },

  async saveTestEmail(email: string): Promise<boolean> {
    const { error } = await supabase
      .from('email_digest_settings')
      .update({ student_test_email: email.trim() || null, updated_at: new Date().toISOString() })
      .eq('id', 1);
    if (error) console.error('บันทึกอีเมลทดสอบไม่สำเร็จ:', error.message);
    return !error;
  },

  /** ทดลองส่งอีเมลของคนในคิวจริงไปที่อีเมลทดสอบ (ไม่ถึงนักศึกษา และไม่นับว่าส่งแล้ว) */
  async requestTestRun(): Promise<boolean> {
    const { error } = await supabase
      .from('email_digest_settings')
      .update({ student_test_run_requested_at: new Date().toISOString() })
      .eq('id', 1);
    return !error;
  },

  /** ยกเลิกคำขอที่ค้างอยู่ (เช่น Apps Script ยังเป็นเวอร์ชันเก่าจึงไม่เคยประมวลผล) */
  async cancelPendingRequests(includeTestRun: boolean): Promise<boolean> {
    const update: Record<string, unknown> = { student_preview_requested_at: null };
    if (includeTestRun) update.student_test_run_requested_at = null;
    const { error } = await supabase.from('email_digest_settings').update(update).eq('id', 1);
    return !error;
  },

  async requestPreview(): Promise<boolean> {
    const { error } = await supabase
      .from('email_digest_settings')
      .update({ student_preview_requested_at: new Date().toISOString() })
      .eq('id', 1);
    return !error;
  },

  /** รายชื่อที่จะได้รับอีเมลรอบถัดไป คำนวณแบบเดียวกับ Apps Script */
  async getQueue(settings: StudentNotifySettings): Promise<ResultQueueItem[]> {
    const since = settings.since || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('scholarship_applications')
      .select('id, status, updated_at, form_data, program:scholarship_programs ( name ), student:students ( student_code, first_name, last_name, email )')
      .in('status', ['approved', 'interview_scheduled'])
      .gte('updated_at', since)
      .order('updated_at', { ascending: true });
    if (error || !data) return [];

    const rows = (data as unknown as DbCandidate[]).filter(row => {
      const kind = kindOf(row.status);
      return (kind === 'approved' && settings.notifyApproved) || (kind === 'interview' && settings.notifyInterview);
    });
    if (rows.length === 0) return [];

    const handled = new Map<string, DbHandled[]>();
    for (let i = 0; i < rows.length; i += 80) {
      const ids = rows.slice(i, i + 80).map(r => r.id);
      const { data: h } = await supabase
        .from('student_result_emails')
        .select('application_id, signature, kind, skipped')
        .in('application_id', ids);
      ((h || []) as DbHandled[]).forEach(r => {
        handled.set(r.application_id, [...(handled.get(r.application_id) || []), r]);
      });
    }

    const now = Date.now();
    const items: ResultQueueItem[] = [];
    rows.forEach(row => {
      const kind = kindOf(row.status) as ResultKind;
      const fd = row.form_data || {};
      const signature = resultSignature(kind, fd);
      const done = handled.get(row.id) || [];
      const match = done.find(d => d.signature === signature);
      if (match && !match.skipped) return; // ส่งไปแล้ว

      const email = String(row.student?.email || fd.email || '').trim();
      const interviewDate = String(fd.interviewDate || '');
      const at = kind === 'interview' ? interviewTime(interviewDate) : null;

      let state: QueueState = 'will_send';
      if (match?.skipped) state = 'skipped';
      else if (at !== null && at < now) state = 'past_interview';
      else if (!EMAIL_PATTERN.test(email)) state = 'no_email';

      items.push({
        applicationId: row.id,
        trackingId: String(fd.trackingId || ''),
        kind,
        signature,
        state,
        isChange: kind === 'interview' && done.some(d => d.kind === 'interview' && !d.skipped),
        fullName: row.student ? `${row.student.first_name} ${row.student.last_name}` : String(fd.fullName || 'ไม่ระบุชื่อ'),
        studentId: row.student?.student_code || String(fd.studentId || '-'),
        email,
        scholarshipName: cleanName(row.program?.name || String(fd.scholarshipName || 'ไม่ระบุทุน')),
        interviewDate,
        interviewLocation: String(fd.interviewLocation || ''),
        updatedAt: row.updated_at
      });
    });
    return items;
  },

  /** อีเมลแจ้งผลที่ส่งไปล่าสุด */
  async getRecentSent(limit = 15): Promise<SentResultItem[]> {
    const { data, error } = await supabase
      .from('student_result_emails')
      .select('id, kind, created_at, application:scholarship_applications ( form_data, program:scholarship_programs ( name ), student:students ( first_name, last_name ) )')
      .eq('skipped', false)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return (data as unknown as Array<{
      id: number;
      kind: ResultKind;
      created_at: string;
      application: {
        form_data: Record<string, unknown> | null;
        program: { name: string } | null;
        student: { first_name: string; last_name: string } | null;
      } | null;
    }>).map(row => {
      const fd = row.application?.form_data || {};
      const st = row.application?.student;
      return {
        id: row.id,
        kind: row.kind,
        createdAt: row.created_at,
        fullName: st ? `${st.first_name} ${st.last_name}` : String(fd.fullName || '-'),
        scholarshipName: cleanName(row.application?.program?.name || String(fd.scholarshipName || '-'))
      };
    });
  },

  /** อาจารย์กด "ไม่ต้องส่ง" ให้คนนี้ (เฉพาะผลนี้ ถ้าเปลี่ยนนัดภายหลังจะกลับมาอยู่ในคิว) */
  async skip(item: ResultQueueItem): Promise<boolean> {
    const { error } = await supabase
      .from('student_result_emails')
      .upsert(
        { application_id: item.applicationId, tracking_id: item.trackingId, kind: item.kind, signature: item.signature, skipped: true },
        { onConflict: 'application_id,signature', ignoreDuplicates: true }
      );
    if (error) console.error('ตั้งค่า "ไม่ต้องส่ง" ไม่สำเร็จ:', error.message);
    return !error;
  },

  async unskip(item: ResultQueueItem): Promise<boolean> {
    const { error } = await supabase
      .from('student_result_emails')
      .delete()
      .eq('application_id', item.applicationId)
      .eq('signature', item.signature)
      .eq('skipped', true);
    if (error) console.error('ยกเลิก "ไม่ต้องส่ง" ไม่สำเร็จ:', error.message);
    return !error;
  }
};
