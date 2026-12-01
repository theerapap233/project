-- =====================================================================
-- แจ้งผลทางอีเมลถึงนักศึกษา (อนุมัติทุน / นัดสัมภาษณ์) แบบตั้งเวลาส่ง
-- รันไฟล์นี้ครั้งเดียวใน Supabase Dashboard > SQL Editor
-- ต้องรัน supabase/email_digest_settings.sql มาก่อนแล้ว
--
-- หลักการ: อาจารย์ตั้งผลในเว็บได้ตามปกติ ระบบยังไม่ส่งทันที
-- พอถึงเวลาที่ตั้ง Apps Script จะอ่าน "สถานะล่าสุด" แล้วค่อยส่ง
-- ถ้ากดผิดแล้วแก้ก่อนถึงเวลา จะไม่มีอีเมลผิดหลุดไป
-- =====================================================================

-- 1) ช่องตั้งค่าเพิ่มในตารางเดิม
ALTER TABLE public.email_digest_settings
  ADD COLUMN IF NOT EXISTS student_notify_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS student_notify_time CHARACTER VARYING(5) NOT NULL DEFAULT '16:00',
  ADD COLUMN IF NOT EXISTS student_notify_approved BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS student_notify_interview BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS student_notify_since TIMESTAMP WITH TIME ZONE,      -- แจ้งเฉพาะผลที่ตั้งหลังเวลานี้ (กันส่งย้อนหลังทั้งหมดตอนเปิดใช้ครั้งแรก)
  ADD COLUMN IF NOT EXISTS student_last_notify_date DATE,                      -- วันที่ (เวลาไทย) ที่ส่งรอบประจำวันไปแล้ว
  ADD COLUMN IF NOT EXISTS student_last_notify_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS student_last_notify_status TEXT,
  ADD COLUMN IF NOT EXISTS student_preview_requested_at TIMESTAMP WITH TIME ZONE; -- ปุ่ม "ส่งตัวอย่างถึงอาจารย์"

ALTER TABLE public.email_digest_settings
  DROP CONSTRAINT IF EXISTS email_digest_settings_student_time_check;
ALTER TABLE public.email_digest_settings
  ADD CONSTRAINT email_digest_settings_student_time_check
  CHECK (student_notify_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- 2) ประวัติว่าใบสมัครไหนแจ้งผลไปแล้ว (หรืออาจารย์กด "ไม่ต้องส่ง")
--    ไม่เก็บอีเมลนักศึกษาในตารางนี้
--    signature = ผลที่แจ้ง เช่น "approved" หรือ "interview|2026-12-10T13:00|ห้อง 705"
--    ถ้าเลื่อนนัดสัมภาษณ์ signature จะเปลี่ยน ระบบจึงส่งอีเมลแจ้งนัดใหม่ให้เอง
CREATE TABLE IF NOT EXISTS public.student_result_emails (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  application_id UUID NOT NULL REFERENCES public.scholarship_applications(id) ON DELETE CASCADE,
  tracking_id CHARACTER VARYING,
  kind CHARACTER VARYING(10) NOT NULL CHECK (kind IN ('approved', 'interview')),
  signature TEXT NOT NULL,
  skipped BOOLEAN NOT NULL DEFAULT false,   -- true = อาจารย์กด "ไม่ต้องส่ง"
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT student_result_emails_unique UNIQUE (application_id, signature)
);

CREATE INDEX IF NOT EXISTS student_result_emails_app_idx ON public.student_result_emails (application_id);

-- 3) ให้ตารางประวัติเดิมเก็บประเภทใหม่ได้
ALTER TABLE public.email_digest_logs ALTER COLUMN kind TYPE CHARACTER VARYING(20);
ALTER TABLE public.email_digest_logs DROP CONSTRAINT IF EXISTS email_digest_logs_kind_check;
ALTER TABLE public.email_digest_logs
  ADD CONSTRAINT email_digest_logs_kind_check
  CHECK (kind IN ('daily', 'test', 'student', 'student_test'));

-- 4) สิทธิ์การเข้าถึง (แบบเดียวกับตารางอื่นในโปรเจกต์ที่ใช้ anon key)
ALTER TABLE public.student_result_emails ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public select student_result_emails" ON public.student_result_emails;
DROP POLICY IF EXISTS "Public insert student_result_emails" ON public.student_result_emails;
DROP POLICY IF EXISTS "Public delete skipped student_result_emails" ON public.student_result_emails;
CREATE POLICY "Public select student_result_emails" ON public.student_result_emails FOR SELECT USING (true);
CREATE POLICY "Public insert student_result_emails" ON public.student_result_emails FOR INSERT WITH CHECK (true);
-- ลบได้เฉพาะแถว "ไม่ต้องส่ง" (ยกเลิกการข้าม) แถวที่ส่งไปแล้วลบไม่ได้
CREATE POLICY "Public delete skipped student_result_emails" ON public.student_result_emails FOR DELETE USING (skipped = true);

-- ตรวจสอบ: ควรเห็น student_notify_enabled = false, student_notify_time = 16:00
SELECT student_notify_enabled, student_notify_time, student_notify_approved, student_notify_interview
FROM public.email_digest_settings;
