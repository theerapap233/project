-- =====================================================================
-- เพิ่มช่อง "อีเมลสำหรับทดสอบ" และปุ่ม "ทดลองส่งรายชื่อจริงไปที่อีเมลทดสอบ"
-- รันไฟล์นี้ครั้งเดียวใน Supabase Dashboard > SQL Editor
-- ต้องรัน supabase/student_result_emails.sql มาก่อนแล้ว
-- =====================================================================

ALTER TABLE public.email_digest_settings
  ADD COLUMN IF NOT EXISTS student_test_email CHARACTER VARYING(254),               -- อีเมลที่ใช้รับอีเมลทดสอบ
  ADD COLUMN IF NOT EXISTS student_test_run_requested_at TIMESTAMP WITH TIME ZONE,  -- ปุ่ม "ทดลองส่งรายชื่อจริง"
  ADD COLUMN IF NOT EXISTS student_script_version TEXT;                             -- Apps Script เขียนเวอร์ชันของตัวเองไว้ หน้าเว็บใช้เช็กว่าวางโค้ดใหม่แล้วหรือยัง

ALTER TABLE public.email_digest_settings
  DROP CONSTRAINT IF EXISTS email_digest_settings_student_test_email_check;
ALTER TABLE public.email_digest_settings
  ADD CONSTRAINT email_digest_settings_student_test_email_check
  CHECK (student_test_email IS NULL OR student_test_email = '' OR student_test_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$');

-- ล้างคำขอส่งตัวอย่างที่ค้างอยู่จากสคริปต์เวอร์ชันเก่า
UPDATE public.email_digest_settings SET student_preview_requested_at = NULL WHERE id = 1;

-- ตรวจสอบ: ควรเห็น 1 แถว
SELECT student_test_email, student_test_run_requested_at, student_script_version
FROM public.email_digest_settings;
